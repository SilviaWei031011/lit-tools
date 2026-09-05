"""OpenAlex metadata adapter with bounded pagination and explicit source errors."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

import requests
from requests.exceptions import RequestException

BASE_URL = "https://api.openalex.org/works"


def _reconstruct_abstract(inv_index: Optional[Dict[str, List[int]]]) -> str:
    """Reconstruct abstract text from OpenAlex abstract_inverted_index.

    The inverted index is a mapping word -> list of positions. This builds a
    token list by placing each word at the given positions and joining by
    spaces. Falls back to empty string if anything is unexpected.
    """
    if not inv_index:
        return ""
    try:
        max_pos = max((p for positions in inv_index.values() for p in positions), default=-1)
        if max_pos < 0:
            return ""
        tokens: List[Optional[str]] = [None] * (max_pos + 1)
        for word, positions in inv_index.items():
            for p in positions:
                if 0 <= p < len(tokens):
                    tokens[p] = word
        return " ".join(t for t in tokens if t)
    except Exception:
        return ""


def _authors_to_str(authorships: List[Dict[str, Any]]) -> str:
    names: List[str] = []
    for a in authorships or []:
        name = (a.get("author") or {}).get("display_name") or a.get("author_name") or ""
        if name:
            names.append(str(name))
    return "; ".join(n for n in names if n)


def _normalize_doi(doi: Optional[str]) -> str:
    if not doi:
        return ""
    d = doi.strip()
    if d.startswith("https://doi.org/"):
        return d[len("https://doi.org/"):]
    if d.startswith("http://doi.org/"):
        return d[len("http://doi.org/"):]
    if d.lower().startswith("doi:"):
        return d.split(":", 1)[1].strip()
    return d


def search_works(query: str, per_page: int = 100, max_pages: int = 1,
                 max_results: Optional[int] = None) -> List[Dict[str, Any]]:
    """Fetch current OpenAlex metadata, retaining partial pages on failure."""
    from .common import SourceError, auth_headers, get_json, validate, records_field
    import time
    limit = max_results if max_results is not None else min(per_page, 100) * max_pages
    query = validate(query, limit)
    per_page = max(1, min(per_page, 100, limit))
    results = []
    for page in range(1, (limit + per_page - 1) // per_page + 1):
        try:
            data = get_json(BASE_URL, params={"search": query, "per_page": per_page,
                "page": page, "select": "id,title,authorships,publication_year,doi,open_access,primary_location"},
                source="OpenAlex", headers=auth_headers("OPENALEX_API_KEY"))
        except SourceError as exc:
            exc.partial = results
            raise
        items = records_field(data, "results", "OpenAlex", results)
        for item in items:
            location = item.get("primary_location") or {}
            oa = item.get("open_access") or {}
            results.append({"title": item.get("title") or "",
                "authors": _authors_to_str(item.get("authorships", [])),
                "year": item.get("publication_year"), "doi": _normalize_doi(item.get("doi")).lower(),
                "is_oa": oa.get("is_oa"), "oa_status": oa.get("oa_status") or "unknown",
                "venue": (location.get("source") or {}).get("display_name") or "",
                "url": item.get("id") or "", "abstract": "",
                "source": "openalex", "sources": ["openalex"]})
        if len(items) < per_page or len(results) >= limit:
            break
        time.sleep(1)
    return results[:limit]
