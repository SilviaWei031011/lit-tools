"""Conservative bibliographic deduplication without fuzzy title deletion."""
import re
import unicodedata

def normalize_doi(value):
    return re.sub(r"^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)", "", str(value or "").strip(), flags=re.I).lower()

def _text(value):
    return "".join(c for c in unicodedata.normalize("NFKC", str(value or "")).casefold() if c.isalnum())

def merge_records(records):
    merged = []
    for raw in records:
        rec = dict(raw)
        rec["doi"] = normalize_doi(rec.get("doi"))
        source = rec.get("source")
        rec["sources"] = list(rec.get("sources") or ([source] if source else []))
        found = None
        for prior in merged:
            both_doi = rec["doi"] and prior["doi"]
            if both_doi:
                match = rec["doi"] == prior["doi"]
            else:
                match = bool(_text(rec.get("title")) and rec.get("year") and _text(rec.get("authors")) and
                    _text(rec.get("title")) == _text(prior.get("title")) and rec.get("year") == prior.get("year") and
                    _text(rec.get("authors")) == _text(prior.get("authors")))
            if match:
                found = prior
                break
        if found is None:
            merged.append(rec)
        else:
            found["sources"] = list(dict.fromkeys(found["sources"] + rec["sources"]))
            for key, value in rec.items():
                if found.get(key) in (None, "", []) and value not in (None, "", []):
                    found[key] = value
    return merged

def dedupe_records(df):
    """Compatibility adapter for callers using pandas DataFrames."""
    if df is None or df.empty:
        return df
    import pandas as pd
    return pd.DataFrame(merge_records(df.to_dict(orient="records")))
