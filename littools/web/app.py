# littools/web/app.py
"""Gradio Web UI for littools (Gradio 5.x compatible)

Tabs:
1) Search Literature (with pagination using gr.State)
2) Generate Notes
3) Literature Review
4) Citation Network

Run:
    python -m littools.web.app
"""
from __future__ import annotations

from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
import tempfile
import zipfile
import json
import os

import gradio as gr
import pandas as pd

# Package APIs
from littools.search import (
    search_openalex as api_search_openalex,
    search_crossref as api_search_crossref,
    search_semanticscholar as api_search_s2,
    search_all as api_search_all,
)
from littools.notes import generate_notes as api_generate_notes
from littools.review import generate_lit_review as api_generate_review

# Utils
from utils.dedupe import merge_records
from utils.citation_network import build_citation_network as build_citation_network_csv


# ------------------------------
# Constants
# ------------------------------

PAGE_SIZE = 50
SEARCH_SOURCES = ["openalex", "crossref", "semantic-scholar", "all"]


# ------------------------------
# Helpers
# ------------------------------

def _normalize_records(records: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Normalize records to ensure displayable fields as strings."""
    out: List[Dict[str, Any]] = []
    for r in records or []:
        title = str(r.get("title", "") or "")
        authors_val = r.get("authors", "")
        if isinstance(authors_val, list):
            authors = "; ".join(str(x) for x in authors_val)
        else:
            authors = str(authors_val or "")
        year = r.get("year", "")
        try:
            year = int(year) if year not in (None, "", "nan") else ""
        except Exception:
            year = ""
        venue = str(r.get("venue", "") or "")
        doi = str(r.get("doi", "") or "")
        # Keep other fields but ensure dict is JSON-serializable for JSONL
        out.append({
            "title": title,
            "authors": authors,
            "year": year,
            "venue": venue,
            "doi": doi,
            "abstract": r.get("abstract", ""),
            "is_oa": r.get("is_oa", False),
            "oa_status": r.get("oa_status", ""),
            "concepts": r.get("concepts", None),
            "references": r.get("references", None),
            "source": r.get("source", ""),
            "sources": r.get("sources", []),
            "url": r.get("url", ""),
        })
    return out


def _to_dataframe(records: List[Dict[str, Any]]) -> pd.DataFrame:
    """Convert list of dicts to DataFrame for display."""
    cols = ["title", "authors", "year", "venue", "doi"]
    if not records:
        return pd.DataFrame(columns=cols)
    df = pd.DataFrame.from_records(records)
    # Keep only display columns if present
    for c in cols:
        if c not in df.columns:
            df[c] = ""
    return df[cols]


def _write_jsonl_temp(records: List[Dict[str, Any]]) -> Optional[str]:
    """Write records to JSONL temp file."""
    fd, path = tempfile.mkstemp(suffix=".jsonl", prefix="littools_")
    os.close(fd)
    with open(path, "w", encoding="utf-8") as f:
        for r in records or []:
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    return path


def _zip_dir(src_dir: Path) -> str:
    fd, filename = tempfile.mkstemp(suffix=".zip", prefix="littools_notes_")
    os.close(fd)
    zip_path = Path(filename)
    with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
        for p in sorted(src_dir.rglob("*")):
            if p.is_file():
                zf.write(p, arcname=p.relative_to(src_dir))
    return str(zip_path)


def _read_md_previews(md_dir: Path, limit: int = 2) -> str:
    files = sorted([p for p in md_dir.glob("*.md") if p.is_file()])[:limit]
    if not files:
        return "No Markdown notes generated."
    parts: List[str] = []
    for p in files:
        parts.append(f"# Preview: {p.name}\n\n" + p.read_text(encoding="utf-8", errors="ignore"))
        parts.append("\n\n---\n\n")
    return "".join(parts)


# ------------------------------
# Search logic + Pagination
# ------------------------------

def run_search(query: str, source: str) -> Tuple[pd.DataFrame, List[Dict[str, Any]], int, Optional[str], str]:
    """Execute search and return first page df, all_records (list[dict]), current_page, jsonl path, and stats string."""
    errors = {}
    q = (query or "").strip()
    if not q:
        return _to_dataframe([]), [], 1, None, "*No results found.*"

    if source == "openalex":
        records = api_search_openalex(q)
    elif source == "crossref":
        records = api_search_crossref(q)
    elif source == "semantic-scholar":
        records = api_search_s2(q)
    elif source == "all":
        results = api_search_all(q)
        errors = results.errors
        records = []
        for k, lst in (results or {}).items():
            for r in lst:
                rr = dict(r)
                rr["source"] = k
                records.append(rr)
    else:
        records = []

    norm = _normalize_records(merge_records(records))
    all_df = _to_dataframe(norm)
    jsonl_path = _write_jsonl_temp(norm)

    # First page slice and stats
    total_results = len(norm)
    if total_results == 0:
        stats_str = "*No results found.*"
        total_pages = 1
    else:
        total_pages = max(1, (total_results + PAGE_SIZE - 1) // PAGE_SIZE)
        stats_str = f"**Page 1 / {total_pages}** (Total {total_results} results)"
    first_df = all_df.iloc[0:PAGE_SIZE]
    if errors:
        stats_str += "\n\n来源未完成：" + "；".join(errors.values())
    return first_df, norm, 1, jsonl_path, stats_str


def paginate(all_records: List[Dict[str, Any]], current_page: int) -> Tuple[pd.DataFrame, int, str]:
    """Slice DataFrame for current page and return (page_df, new_current_page, stats string)."""
    if not all_records:
        return _to_dataframe([]), 1, "*No search results yet.*"
    all_df = _to_dataframe(all_records)
    total_results = len(all_df)
    total_pages = max(1, (total_results + PAGE_SIZE - 1) // PAGE_SIZE)
    max_page = total_pages
    page = current_page
    if page < 1:
        page = 1
    if page > max_page:
        page = max_page
    stats_str = f"**Page {page} / {total_pages}** (Total {total_results} results)"
    start = (page - 1) * PAGE_SIZE
    end = start + PAGE_SIZE
    return all_df.iloc[start:end], page, stats_str


# ------------------------------
# Notes & Review actions
# ------------------------------

def do_generate_notes(jsonl_file: Optional[str], topic: Optional[str]) -> Tuple[str, Optional[str]]:
    try:
        if not jsonl_file:
            return "Please upload a JSONL file of records.", None
        input_path = Path(jsonl_file)
        out_dir = Path(tempfile.mkdtemp(prefix="littools_gen_notes_"))
        api_generate_notes(input_path, out_dir, topic)
        preview_md = _read_md_previews(out_dir, limit=2)
        zip_path = _zip_dir(out_dir)
        return preview_md, zip_path
    except Exception as e:
        return f"Error generating notes: {e}", None


def do_generate_review(uploaded_files: Optional[List[Any]], topic: Optional[str], max_files: int) -> Tuple[str, Optional[str]]:
    try:
        # Save uploaded files into temp dir
        if not uploaded_files:
            return "Please upload one or more Markdown notes.", None
        tmp_dir = Path(tempfile.mkdtemp(prefix="littools_review_notes_"))
        paths: List[Path] = []
        for f in uploaded_files:
            path = None
            if hasattr(f, "name") and isinstance(f.name, str):
                path = Path(f.name)
            elif hasattr(f, "orig_name"):
                path = Path(getattr(f, "orig_name"))
            else:
                path = Path(str(f))
            if path.exists():
                dest = tmp_dir / path.name
                with open(path, "rb") as fin, open(dest, "wb") as fout:
                    fout.write(fin.read())
                paths.append(dest)
        if not paths:
            return "No valid Markdown files uploaded.", None
        out_path = Path(tempfile.mkdtemp(prefix="littools_review_")) / "literature_review.md"
        # Generate review from temp dir
        api_generate_review(tmp_dir, out_path, topic, max_files)
        md = out_path.read_text(encoding="utf-8", errors="ignore")
        return md, str(out_path)
    except Exception as e:
        return f"Error generating review: {e}", None


def do_build_citation_network(jsonl_file: Optional[Any]) -> Optional[str]:
    """Build a simple citation network CSV from JSONL with references."""
    if not jsonl_file:
        return None
    path = None
    if hasattr(jsonl_file, "name"):
        path = jsonl_file.name
    else:
        path = str(jsonl_file)
    try:
        return build_citation_network_csv(path)
    except Exception:
        return None


# ------------------------------
# UI
# ------------------------------

def build_ui() -> gr.Blocks:
    with gr.Blocks(title="littools Web UI") as demo:
        gr.Markdown("# LitTools 本地工具\n仅供本机使用。AI 笔记是待核查草稿，不是论文证据；公开检索请使用网站。")

        with gr.Tabs():
            # Tab 1: Search
            with gr.Tab("Search Literature"):
                with gr.Row():
                    query = gr.Textbox(label="Query", placeholder="Enter search query...")
                    source = gr.Dropdown(label="Source", choices=SEARCH_SOURCES, value="all")
                search_btn = gr.Button("Search")

                # States
                all_results_state = gr.State([])      # list[dict]
                current_page_state = gr.State(1)      # int

                with gr.Row():
                    prev_btn = gr.Button("Prev")
                    next_btn = gr.Button("Next")
                stats_md = gr.Markdown(label="Results Stats", value="*No search results yet.*")
                paged_df = gr.Dataframe(label="Paged Results")
                jsonl_file = gr.File(label="Download JSONL", interactive=False)

                # Search pipeline: run search => set states => show page1
                def on_search(q: str, src: str):
                    page_df, all_records, cur_page, jsonl_path, stats_str = run_search(q, src)
                    return page_df, all_records, cur_page, jsonl_path, stats_str

                search_btn.click(
                    fn=on_search,
                    inputs=[query, source],
                    outputs=[paged_df, all_results_state, current_page_state, jsonl_file, stats_md],
                )

                # Prev/Next actions
                def on_prev(all_records: List[Dict[str, Any]], cur: int):
                    return paginate(all_records, cur - 1)

                def on_next(all_records: List[Dict[str, Any]], cur: int):
                    return paginate(all_records, cur + 1)

                prev_btn.click(
                    fn=on_prev,
                    inputs=[all_results_state, current_page_state],
                    outputs=[paged_df, current_page_state, stats_md],
                )
                next_btn.click(
                    fn=on_next,
                    inputs=[all_results_state, current_page_state],
                    outputs=[paged_df, current_page_state, stats_md],
                )

            # Tab 2: Generate Notes
            with gr.Tab("Generate Notes"):
                jsonl_upload = gr.File(label="Upload JSONL", file_types=[".jsonl"], file_count="single")
                topic_notes = gr.Textbox(label="Research Topic (optional)")
                notes_btn = gr.Button("Generate Notes")
                notes_preview = gr.Markdown(label="Preview (first notes)")
                notes_zip = gr.File(label="Download Notes (ZIP)", interactive=False)

                notes_btn.click(
                    fn=do_generate_notes,
                    inputs=[jsonl_upload, topic_notes],
                    outputs=[notes_preview, notes_zip],
                )

            # Tab 3: Literature Review
            with gr.Tab("Literature Review"):
                md_files = gr.File(label="Upload Markdown notes", file_count="multiple", file_types=[".md"])
                topic_review = gr.Textbox(label="Research Topic (optional)")
                max_files = gr.Number(label="Max files", value=10, precision=0)
                review_btn = gr.Button("Generate Review")
                review_preview = gr.Markdown(label="Literature Review Preview")
                review_file = gr.File(label="Download Review", interactive=False)

                review_btn.click(
                    fn=do_generate_review,
                    inputs=[md_files, topic_review, max_files],
                    outputs=[review_preview, review_file],
                )

            # Tab 4: Citation Network
            with gr.Tab("Citation Network"):
                jsonl_upload_net = gr.File(label="Upload JSONL (with 'references' field if available)", file_types=[".jsonl"], file_count="single")
                build_net_btn = gr.Button("Build Citation Network")
                net_csv = gr.File(label="Download Network CSV", interactive=False)

                build_net_btn.click(
                    fn=do_build_citation_network,
                    inputs=[jsonl_upload_net],
                    outputs=[net_csv],
                )

    return demo


def main() -> None:
    demo = build_ui()
    demo.launch(
        server_name="127.0.0.1",
        server_port=7870, # 端口已更改为 7870
        share=False,
    )


if __name__ == "__main__":
    main()