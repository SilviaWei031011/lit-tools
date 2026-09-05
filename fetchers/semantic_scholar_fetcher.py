"""Semantic Scholar Graph API bibliographic metadata adapter."""
from __future__ import annotations

from typing import Any, Dict, List

import requests
from requests.exceptions import RequestException

BASE_URL = "https://api.semanticscholar.org/graph/v1/paper/search"
FIELDS = "title,authors,year,venue,externalIds,isOpenAccess,url"

def _authors_to_str(authors: Any) -> str:
    if not isinstance(authors, list):
        return ""
    names: List[str] = []
    for a in authors:
        # Prefer firstName + lastName if available; fallback to 'name'
        first = (a or {}).get("firstName") or ""
        last = (a or {}).get("lastName") or ""
        if first or last:
            names.append(" ".join([first, last]).strip())
        else:
            nm = (a or {}).get("name") or ""
            if nm:
                names.append(str(nm))
    return "; ".join(n for n in names if n)


def search_works(query: str, max_results: int = 100) -> List[Dict[str, Any]]:
    """Use Graph API externalIds for DOI and its bounded pagination."""
    from .common import SourceError, get_json, validate, records_field
    import os
    import time
    query = validate(query, max_results)
    headers = {"x-api-key": os.environ["S2_API_KEY"]} if os.environ.get("S2_API_KEY") else {}
    results = []
    offset = 0
    while len(results) < max_results:
        limit = min(100, max_results - len(results))
        try:
            data = get_json(BASE_URL, params={"query": query, "limit": limit,
                "offset": offset, "fields": FIELDS}, source="Semantic Scholar", headers=headers)
        except SourceError as exc:
            exc.partial = results
            raise
        items = records_field(data, "data", "Semantic Scholar", results)
        for it in items:
            is_oa = it.get("isOpenAccess")
            results.append({"title": it.get("title") or "", "authors": _authors_to_str(it.get("authors")),
                "year": it.get("year"), "venue": it.get("venue") or "", "abstract": "",
                "doi": str((it.get("externalIds") or {}).get("DOI") or "").strip().lower(),
                "url": it.get("url") or "", "is_oa": is_oa,
                "oa_status": "open" if is_oa is True else "closed" if is_oa is False else "unknown",
                "source": "semantic_scholar", "sources": ["semantic_scholar"]})
        if not items or data.get("next") is None:
            break
        offset = data["next"]
        time.sleep(1)
    return results[:max_results]
