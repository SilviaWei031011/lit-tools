"""notes

Wrapper around notes/auto_notes.py to expose a library function for generating
bilingual notes with a configurable topic and locations.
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

# Import helpers from the existing script
from notes.auto_notes import load_records, generate_note_for_record  # type: ignore


def generate_notes(input_jsonl: Path, output_dir: Path, topic: Optional[str] = None) -> None:
    """Generate bilingual notes based on input JSONL using the existing logic."""
    # Resolve paths
    if not input_jsonl.is_absolute():
        input_jsonl = Path.cwd() / input_jsonl
    if not output_dir.is_absolute():
        output_dir = Path.cwd() / output_dir

    records = load_records(input_jsonl)
    if not records:
        print(f"No records loaded from {input_jsonl}. Nothing to generate.")
        return

    output_dir.mkdir(parents=True, exist_ok=True)

    if len(records) > 100:
        raise ValueError("At most 100 notes per run; filter records first.")
    for rec in records:
        generate_note_for_record(rec, topic, output_dir)
