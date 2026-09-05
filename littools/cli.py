"""CLI entrypoint for littools

Provides subcommands:
- littools search "query"
- littools notes [--input_jsonl outputs/openalex_results.jsonl] [--output_dir notes/generated] [--topic "..."]
- littools review [--input_dir notes/generated] [--output notes/literature_review.md] [--topic "..."] [--max_files 10]
"""
from __future__ import annotations

from pathlib import Path
import argparse
import sys

# Ensure project root on path so we can import non-packaged modules (fetchers, utils, notes)
PKG_ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = PKG_ROOT.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from .search import (
    search_all as cmd_search_all,
    search_openalex as cmd_search_openalex,
    search_crossref as cmd_search_crossref,
    search_semanticscholar as cmd_search_s2,
)
from .notes import generate_notes as cmd_generate_notes
from .review import generate_lit_review as cmd_generate_lit_review


def main() -> None:
    parser = argparse.ArgumentParser(prog="littools", description="Literature tools: fetch, notes, and review")
    subparsers = parser.add_subparsers(dest="command", required=True)

    # search subcommand
    p_search = subparsers.add_parser("search", help="Fetch from OpenAlex, Crossref, and Semantic Scholar")
    p_search.add_argument("query", type=str, help="Search query")
    p_search.add_argument(
        "--source",
        choices=["openalex", "crossref", "semantic-scholar", "all"],
        default="all",
        help="Data source to fetch (default: all)",
    )

    p_search.add_argument("--limit", type=int, default=100, help="Per-source limit, 1–500")
    p_search.add_argument("--output-dir", default=None, help="Output directory; defaults to a unique directory under outputs/")

    # notes subcommand
    p_notes = subparsers.add_parser("notes", help="Generate bilingual notes from JSONL records")
    p_notes.add_argument(
        "--input_jsonl",
        type=str,
        default="outputs/openalex_results.jsonl",
        help="Input JSONL path (default: outputs/openalex_results.jsonl)",
    )
    p_notes.add_argument(
        "--output_dir",
        type=str,
        default="notes/generated",
        help="Output directory for generated notes (default: notes/generated)",
    )
    p_notes.add_argument(
        "--topic",
        type=str,
        default=None,
        help="Optional research topic to include a Relevance section",
    )

    # review subcommand
    p_review = subparsers.add_parser("review", help="Generate a literature review from notes")
    p_review.add_argument(
        "--input_dir",
        type=str,
        default="notes/generated",
        help="Directory containing Markdown notes (default: notes/generated)",
    )
    p_review.add_argument(
        "--output",
        type=str,
        default="notes/literature_review.md",
        help="Output Markdown file path (default: notes/literature_review.md)",
    )
    p_review.add_argument(
        "--topic",
        type=str,
        default=None,
        help="Optional research topic for a Relevance section",
    )
    p_review.add_argument(
        "--max_files",
        type=int,
        default=10,
        help="Max number of notes to include (default: 10)",
    )

    args = parser.parse_args()

    if args.command == "search":
        from datetime import datetime, timezone
        from uuid import uuid4
        from .search import export_results
        from fetchers.common import SourceError
        errors = {}
        try:
            if args.source == "all":
                result = cmd_search_all(args.query, args.limit)
                records = [r for rows in result.values() for r in rows]
                errors = result.errors
            else:
                fn = {"openalex": cmd_search_openalex, "crossref": cmd_search_crossref,
                      "semantic-scholar": cmd_search_s2}[args.source]
                records = fn(args.query, args.limit)
        except ValueError as exc:
            parser.error(str(exc))
        except SourceError as exc:
            records = exc.partial
            errors = {args.source: str(exc)}
        for error in errors.values():
            print(error, file=sys.stderr)
        if errors and not records:
            raise SystemExit(1)
        stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
        out = Path(args.output_dir or f"outputs/{stamp}-{uuid4().hex[:8]}")
        rows = export_results(records, out)
        print(f"取回并合并 {len(rows)} 条题录（本次检索样本，非完整研究总量）")
        print(f"导出目录：{out.resolve()}")

    elif args.command == "notes":
        in_path = Path(args.input_jsonl)
        out_dir = Path(args.output_dir)
        cmd_generate_notes(in_path, out_dir, args.topic)

    elif args.command == "review":
        input_dir = Path(args.input_dir)
        output_path = Path(args.output)
        cmd_generate_lit_review(input_dir, output_path, args.topic, args.max_files)


if __name__ == "__main__":
    main()
