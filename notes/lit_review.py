"""lit_review

Generate a structured literature review Markdown from multiple bilingual
reading notes stored in notes/generated/.

Features:
- CLI with argparse: --input_dir, --output, --topic, --max_files
- Loads *.md notes, sorts by filename, and limits to max_files
- Builds a single prompt that includes all notes as context
- Reuses the same LLM backend configuration pattern as notes/auto_notes.py
- Saves the LLM response to notes/literature_review.md (by default)
"""
from __future__ import annotations

from pathlib import Path
from typing import List, Dict, Any, Optional
import argparse
import sys
import os
import requests

# Ensure project root is importable so config_loader can be found
PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from config_loader import get_config, ConfigError  # noqa: E402


# ------------------------------
# LLM Backend Dispatch (same pattern as auto_notes.py)
# ------------------------------

from littools.llm import call_llm


# ------------------------------
# IO helpers
# ------------------------------

def load_notes(input_dir: Path, max_files: int) -> List[Dict[str, str]]:
    """Load up to max_files Markdown notes from input_dir.

    Returns a list of dicts: {"filename": str, "content": str}
    """
    if not input_dir.exists() or not input_dir.is_dir():
        print(f"Notes directory not found: {input_dir}")
        return []

    files = sorted([p for p in input_dir.glob("*.md") if p.is_file()], key=lambda p: p.name)
    if not files:
        return []

    if not isinstance(max_files, int) or not 1 <= max_files <= 20:
        raise ValueError("max_files must be 1 to 20")
    picked = files[:max_files]

    notes: List[Dict[str, str]] = []
    for p in picked:
        if p.stat().st_size > 200_000:
            raise ValueError("Each note must be at most 200 KB")
        content = p.read_text(encoding="utf-8", errors="ignore")
        notes.append({"filename": p.name, "content": content})
    return notes


# ------------------------------
# Prompt construction
# ------------------------------

def build_prompt(notes: List[Dict[str, str]], topic: Optional[str]) -> str:
    """Construct a single prompt with all notes embedded and clear instructions."""
    topic_str = (topic or "").strip()
    topic_line = f"My Topic: {topic_str}" if topic_str else "My Topic: "

    relevance_instruction = (
        "Include a separate section titled 'Relevance to My Topic'."
        if topic_str
        else "No topic provided; omit the 'Relevance to My Topic' section."
    )

    header = (
        "You are a literary scholar. You are given multiple bilingual reading notes, "
        "which may be unverified AI drafts based on metadata. Do not treat them as verified paper evidence. "
        "Never invent citations, quotations or research gaps; identify missing evidence. "
        "Using only explicitly supported information in the notes, write a preliminary "
        "literature review in Markdown.\n"
        f"{topic_line}\n"
        "Your output should include the following sections (English is fine):\n"
        "1. Introduction (define the overall theme or topic)\n"
        "2. Thematic Clusters or Categories of the Literature\n"
        "3. Summary of Key Arguments and Methods\n"
        "4. Comparative Discussion (agreements, tensions, gaps)\n"
        "5. Research Gaps and Future Directions\n"
        "6. Relevance to My Topic (only if topic is provided)\n"
        "7. Conclusion\n"
        f"{relevance_instruction}\n"
        "Below are the notes, delimited clearly:\n"
    )

    body_parts: List[str] = []
    for i, note in enumerate(notes, start=1):
        body_parts.append(
            f"=== NOTE {i}: {note['filename']} ===\n{note['content']}\n"
        )

    prompt = header + "\n".join(body_parts)
    return prompt


# ------------------------------
# Main CLI
# ------------------------------

def main() -> None:
    parser = argparse.ArgumentParser(description="Generate a literature review from bilingual reading notes.")
    parser.add_argument("--input_dir", type=str, default="notes/generated", help="Directory containing Markdown notes")
    parser.add_argument("--output", type=str, default="notes/literature_review.md", help="Output Markdown file path")
    parser.add_argument("--topic", type=str, default=None, help="Optional research topic for a Relevance section")
    parser.add_argument("--max_files", type=int, default=10, help="Max number of notes to include")
    args = parser.parse_args()

    # Resolve paths relative to project root
    input_dir = Path(args.input_dir)
    output_path = Path(args.output)
    if not input_dir.is_absolute():
        input_dir = PROJECT_ROOT / input_dir
    if not output_path.is_absolute():
        output_path = PROJECT_ROOT / output_path

    output_path.parent.mkdir(parents=True, exist_ok=True)

    notes = load_notes(input_dir, max_files=args.max_files)
    if not notes:
        print(f"No markdown notes found in: {input_dir}")
        return

    prompt = build_prompt(notes, topic=args.topic)
    result_md = call_llm(prompt)

    output_path.write_text(result_md, encoding="utf-8")
    print(str(output_path))


if __name__ == "__main__":
    main()
