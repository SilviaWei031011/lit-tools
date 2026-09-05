"""Reusable search APIs. Importing/searching never writes shared files."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from fetchers.openalex_fetcher import search_works as search_openalex_api
from fetchers.crossref_fetcher import search_works as search_crossref_api
from fetchers.semantic_scholar_fetcher import search_works as search_s2_api
from fetchers.common import SourceError, validate
from utils.dedupe import merge_records
from utils.exporter import export_csv, export_jsonl, export_markdown

MAX_AGGREGATED_RECORDS = 100

class SearchResults(dict):
    """Source-keyed records with explicit source failures (including partial data)."""
    def __init__(self):
        super().__init__()
        self.errors = {}

def search_openalex(query, max_results=100):
    validate(query, max_results)
    return search_openalex_api(query, per_page=min(100, max_results), max_results=max_results)

def search_crossref(query, max_results=100):
    return search_crossref_api(query, max_results=max_results)

def search_semanticscholar(query, max_results=100):
    return search_s2_api(query, max_results=max_results)

def search_all(query, max_results=100):
    validate(query, max_results)
    result = SearchResults()
    with ThreadPoolExecutor(max_workers=3) as executor:
        pending = {name: executor.submit(fn, query, max_results) for name, fn in [
            ("openalex", search_openalex), ("crossref", search_crossref),
            ("semantic_scholar", search_semanticscholar)]}
        for name, future in pending.items():
            try:
                result[name] = future.result()
            except SourceError as exc:
                result[name] = exc.partial
                result.errors[name] = str(exc)
            except (ValueError, TypeError, AttributeError, KeyError):
                result[name] = []
                result.errors[name] = f"{name}: Invalid upstream metadata"
    return result

def export_results(records, output_dir, basename="results"):
    directory = Path(output_dir)
    directory.mkdir(parents=True, exist_ok=True)
    rows = merge_records(records)
    export_csv(rows, directory / f"{basename}.csv")
    export_jsonl(directory / f"{basename}.jsonl", rows)
    export_markdown(rows, directory / f"{basename}.md")
    return rows
