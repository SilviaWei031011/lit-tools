"""Crossref bibliographic metadata adapter. Abstracts are deliberately omitted."""
from __future__ import annotations

from typing import Any, Dict, List, Optional
import re

import requests
from requests.exceptions import RequestException

BASE_URL = "https://api.crossref.org/works"


def _first_list_item(obj: Any) -> str:
    if isinstance(obj, list) and obj:
        return str(obj[0])
    return ""


def _parse_year_from_parts(container: Optional[Dict[str, Any]]) -> Optional[int]:
    """Extract year from Crossref date parts container.

    Crossref often stores dates as: {"date-parts": [[YYYY, MM, DD]]}
    """
    if not container:
        return None
    parts = container.get("date-parts") or container.get("date_parts")
    if isinstance(parts, list) and parts and isinstance(parts[0], list) and parts[0]:
        try:
            return int(parts[0][0])
        except Exception:
            return None
    # Some items may provide a string date-time; try to extract the first 4 digits
    dt = container.get("date-time") or container.get("date_time")
    if isinstance(dt, str):
        m = re.search(r"(\d{4})", dt)
        if m:
            try:
                return int(m.group(1))
            except Exception:
                return None
    return None


def _strip_html(text: str) -> str:
    # Crossref abstracts may be in JATS XML; strip tags conservatively
    return re.sub(r"<[^>]+>", "", text or "").strip()


def _format_authors(authors: Any) -> str:
    if not isinstance(authors, list):
        return ""
    names: List[str] = []
    for a in authors:
        given = (a or {}).get("given") or ""
        family = (a or {}).get("family") or ""
        # Join as "family, given" per requirement
        if family and given:
            name = f"{family}, {given}"
        else:
            name = family or given
        name = name.strip()
        if name:
            names.append(name)
    return "; ".join(n for n in names if n)


def search_works(query: str, max_results: int = 100) -> List[Dict[str, Any]]:
    """Return at most 500 bibliographic records; abstracts are not redistributed."""
    from .common import get_json, validate, records_field
    import os
    query = validate(query, max_results)
    params = {"query.bibliographic": query, "rows": max_results}
    if os.environ.get("CROSSREF_MAILTO"):
        params["mailto"] = os.environ["CROSSREF_MAILTO"]
    data = get_json(BASE_URL, params=params, source="Crossref")
    results = []
    for it in records_field(data.get("message"), "items", "Crossref"):
        doi = str(it.get("DOI") or "").strip().lower()
        results.append({
            "title": _first_list_item(it.get("title")),
            "authors": _format_authors(it.get("author")),
            "year": (_parse_year_from_parts(it.get("published")) or
                     _parse_year_from_parts(it.get("published-print")) or
                     _parse_year_from_parts(it.get("published-online"))),
            "venue": _first_list_item(it.get("container-title")),
            "doi": doi, "url": "https://doi.org/" + doi if doi else "",
            "abstract": "", "is_oa": None, "oa_status": "unknown",
            "source": "crossref", "sources": ["crossref"],
        })
    return results[:max_results]
