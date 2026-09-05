"""mla_formatter

Provide simple MLA-style reference formatting utilities.
This is a simplified placeholder and does not fully implement the MLA handbook.
"""
from __future__ import annotations

from typing import Dict, List, Optional


def _format_authors(authors: List[str]) -> str:
    if not authors:
        return ""
    if len(authors) == 1:
        return authors[0]
    if len(authors) == 2:
        return f"{authors[0]}, and {authors[1]}"
    return f"{authors[0]}, et al."


def format_mla_citation(record: Dict[str, Optional[str] | list]) -> str:
    """Format a single record into a simplified MLA-like citation.

    Expected keys in record:
      - title: str
      - authors: List[str]
      - venue: Optional[str]
      - publication_year: Optional[int|str]
      - url: Optional[str]
    """
    title = str(record.get("title") or "Untitled")
    raw_authors = record.get("authors") or []
    authors = raw_authors.split("; ") if isinstance(raw_authors, str) else [str(a) for a in raw_authors]
    venue = record.get("venue") or ""
    year = str(record.get("year") or record.get("publication_year") or "")
    url = record.get("url") or ("https://doi.org/" + str(record["doi"]) if record.get("doi") else "")

    parts: List[str] = []
    a = _format_authors(authors)
    if a:
        parts.append(a + ".")
    parts.append(f"\"{title}\".")
    if venue:
        parts.append(venue + ".")
    if year:
        parts.append(year + ".")
    if url:
        parts.append(url)
    return " ".join(p.strip() for p in parts if p.strip())
