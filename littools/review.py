"""review

Wrapper around notes/lit_review.py to expose a library function for generating
literature reviews from Markdown notes.
"""
from __future__ import annotations

from pathlib import Path
from typing import Optional
import sys

# Ensure project root for importing the existing script module
PKG_ROOT = Path(__file__).resolve().parent
PROJECT_ROOT = PKG_ROOT.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from notes.lit_review import load_notes, build_prompt, call_llm  # type: ignore


def generate_lit_review(input_dir: Path, output_path: Path, topic: Optional[str] = None, max_files: int = 10) -> None:
    """Generate a literature review from notes using the existing logic."""
    if not input_dir.is_absolute():
        input_dir = Path.cwd() / input_dir
    if not output_path.is_absolute():
        output_path = Path.cwd() / output_path

    output_path.parent.mkdir(parents=True, exist_ok=True)

    notes = load_notes(input_dir, max_files=max_files)
    if not notes:
        print(f"No markdown notes found in: {input_dir}")
        return

    prompt = build_prompt(notes, topic=topic)
    md = call_llm(prompt)

    output_path.write_text(md, encoding="utf-8")
    print(str(output_path))
