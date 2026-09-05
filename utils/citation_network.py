import json
import pandas as pd
import tempfile
import os
from itertools import combinations
from typing import List, Dict, Any


def build_citation_network(jsonl_path: str) -> str:
    rows: List[Dict[str, Any]] = []
    with open(jsonl_path, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            try:
                rows.append(json.loads(line))
            except Exception:
                continue

    if len(rows) > 200:
        raise ValueError("At most 200 records allowed")
    for row in rows:
        refs = row.get("references") or []
        if not isinstance(refs, list) or len(refs) > 30 or any(not isinstance(r, str) for r in refs):
            raise ValueError("references must contain at most 30 string identifiers")
    edges: List[Dict[str, Any]] = []

    # co-citation (papers sharing references within the same paper)
    for r in rows:
        refs = r.get("references", []) or []
        try:
            for a, b in combinations(refs, 2):
                edges.append({"type": "co_citation", "source": a, "target": b})
        except Exception:
            continue

    # bibliographic coupling (papers sharing references sets)
    for a, b in combinations(rows, 2):
        refs_a = set(a.get("references", []) or [])
        refs_b = set(b.get("references", []) or [])
        try:
            intersect = refs_a & refs_b
            if intersect:
                edges.append({
                    "type": "coupling",
                    "source": a.get("doi") or a.get("title"),
                    "target": b.get("doi") or b.get("title"),
                    "weight": len(intersect)
                })
        except Exception:
            continue

    df = pd.DataFrame(edges, columns=["type", "source", "target", "weight"])
    from utils.exporter import safe_csv
    df = df.map(safe_csv)
    fd, out = tempfile.mkstemp(suffix=".csv")
    os.close(fd)
    df.to_csv(out, index=False)
    return out
