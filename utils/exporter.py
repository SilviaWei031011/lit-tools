"""exporter

Export utilities for the literature retrieval system.

Provides:
- export_csv(records, path)  -> CSV with predefined columns
- export_markdown(records, path) -> Markdown list
- export_jsonl(path, records) -> JSON Lines (kept for compatibility with main.py)

Both export_csv and export_markdown will auto-create parent directories and use UTF-8.
They also accept arguments in either order for compatibility: (records, path) or (path, records).
"""
from __future__ import annotations

from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence
import csv
import json


CSV_FIELDS: Sequence[str] = (
    "title",
    "authors",
    "year",
    "doi",
    "is_oa",
    "oa_status",
    "venue",
    "abstract",
    "source",
    "sources",
    "url",
)


def _ensure_records_and_path(a: Any, b: Any) -> tuple[list[Mapping[str, Any]], Path]:
    """Allow calling as (records, path) or (path, records)."""
    if isinstance(a, (str, Path)) and not isinstance(b, (str, Path)):
        path = Path(a)
        records = list(b)
    else:
        records = list(a)
        path = Path(b)
    path.parent.mkdir(parents=True, exist_ok=True)
    return records, path


def _as_str_authors(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, (list, tuple)):
        return "; ".join(str(x) for x in value if str(x))
    return str(value)


def _format_doi_url(doi: Any) -> str:
    d = (str(doi).strip()) if doi is not None else ""
    if not d:
        return ""
    if d.startswith("http://") or d.startswith("https://"):
        return d
    return f"https://doi.org/{d}"


def export_csv(records: Any, path: Any) -> Path:
    """Export records to CSV with fixed columns.

    Accepts (records, path) or (path, records). Auto-creates parent directory.
    UTF-8 encoding, header row included.
    """
    recs, out_path = _ensure_records_and_path(records, path)

    with out_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(CSV_FIELDS))
        writer.writeheader()
        for r in recs:
            title = str(r.get("title") or "")
            authors = _as_str_authors(r.get("authors"))
            year = r.get("year")
            doi = r.get("doi") or ""
            is_oa = r.get("is_oa")
            oa_status = r.get("oa_status") or ""
            venue = r.get("venue") or ""
            abstract = r.get("abstract") or ""

            row = {
                    "title": title,
                    "authors": authors,
                    "year": year if year is not None else "",
                    "doi": doi,
                    "is_oa": is_oa if is_oa is not None else "",
                    "oa_status": oa_status,
                    "venue": venue,
                    "abstract": abstract,
                    "source": r.get("source", ""),
                    "sources": "; ".join(r.get("sources") or []),
                    "url": r.get("url", ""),
                }
            writer.writerow({key: safe_csv(value) for key, value in row.items()})
    return out_path


def export_markdown(records: Any, path: Any) -> Path:
    """Export records to a Markdown file with specified format.

    Format example (single line per item):
    # 文献列表
    ## 1. The Ecology of Memory (2017) - 作者：Alice Smith; Bob Lee - 期刊：Journal of Literary Studies - DOI：https://doi.org/10.1234/abcd - 开放获取：gold - 摘要：This article explores...
    ---

    Rules:
    - Empty authors -> "未知作者"
    - Empty venue -> omit the venue segment
    - Empty doi -> "DOI：无"
    - Empty abstract -> "<暂无摘要>"
    - No extra blank lines
    """
    recs, out_path = _ensure_records_and_path(records, path)

    lines: list[str] = ["# 文献列表"]

    for idx, r in enumerate(recs, start=1):
        title = str(r.get("title") or "Untitled")
        year = r.get("year")
        year_str = f"{year}" if year not in (None, "") else ""

        authors_raw = _as_str_authors(r.get("authors"))
        authors = authors_raw if authors_raw.strip() else "未知作者"

        venue = str(r.get("venue") or "").strip()

        doi_url = _format_doi_url(r.get("doi"))
        doi_part = f"DOI：{doi_url if doi_url else '无'}"

        oa_status = str(r.get("oa_status") or "").strip()
        is_oa = r.get("is_oa")
        if oa_status:
            oa_part = f"开放获取：{oa_status}"
        elif isinstance(is_oa, bool):
            oa_part = f"开放获取：{'是' if is_oa else '否'}"
        else:
            oa_part = "开放获取："

        abstract = str(r.get("abstract") or "").strip() or "<暂无摘要>"

        entry_parts: list[str] = [f"## {idx}. {title}" + (f" ({year_str})" if year_str else "")]
        entry_parts.append(f"- 作者：{authors}")
        if venue:
            entry_parts.append(f"- 期刊：{venue}")
        entry_parts.append(f"- {doi_part}")
        entry_parts.append(f"- {oa_part}")
        entry_parts.append(f"- 摘要：{abstract}")

        lines.append(" ".join(entry_parts))
        lines.append("---")

    content = "\n".join(lines)
    with out_path.open("w", encoding="utf-8") as f:
        f.write(content)
    return out_path


def export_jsonl(path: str | Path, records: Iterable[Mapping[str, Any]]) -> Path:
    """Export records to JSON Lines (one JSON object per line)."""
    out_path = Path(path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    with out_path.open("w", encoding="utf-8") as f:
        for r in records:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    return out_path


def safe_csv(value):
    """Prevent external metadata being interpreted as a spreadsheet formula."""
    if isinstance(value, str) and (value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))):
        return "'" + value
    return value
