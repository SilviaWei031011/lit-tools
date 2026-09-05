# Prototype-to-public review · 2026-09-06

## Corrected

- Packaged omitted Python modules; reconciled dependency declarations; removed the invalid `yaml` distribution and conflicting Gradio/client pins. Gradio is an optional local extra.
- Limited default searches to 100 records per source. Updated OpenAlex page size and primary location, S2 externalIds.DOI, and publication dates. Unknown OA/year remain unknown.
- Separated provider failure from a valid zero-hit response; retained completed sources and partial Python pages.
- Removed shared search-file side effects. CLI writes to unique per-run directories; public downloads are browser-generated.
- Added conservative DOI/title-year-author deduplication and retained multi-source provenance. Empty DOI/title cannot erase unrelated papers.
- Added query/body limits, timeouts, bounded in-memory caching, admission control, safe URL handling and CSV formula protection.
- Removed title-based invention in AI prompts. AI utilities remain local and label output as unverified; failures do not become successful notes.
- Excluded private configuration, prior searches, generated notes, local environments and build outputs from Git.
- Added MIT license, third-party notices, contribution/security guidance, regression tests and GitHub CI.
- Updated the generated web stack to the compatible security-fixed versions recorded in package-lock.json; npm audit reported no known vulnerabilities after this update.

## Checks

Offline regression tests cover input validation, missing/normalized DOI, conflicting DOI, missing titles, provenance, provider failures/empty responses, current fields, unknown values, URL filtering, CSV injection, partial results and AI evidence limits. The regression suite includes 17 Python tests and 9 web tests. The full optional Gradio 6.26.0 UI also constructed successfully in a clean Python 3.11 environment. Type checking and the deployment build are required before release.

Live development API checks used the public queries `Virginia Woolf` and `鲁迅`. Both OpenAlex and Crossref returned 100 candidates for each query; the anonymous Semantic Scholar service returned 429. The UI response preserved the two successful sources and explicitly reported the third as limited. Counts are time-specific test observations, not claims of complete coverage.

The local page was compiled and returned HTTP 200. This review did not include a human/browser screenshot or interaction audit. The optional WebMCP tool uses the same validated search action, but no compatible runtime validation context was available; WebMCP behavior is not claimed as verified. These limitations do not replace the API, regression, installation and build checks.

## Remaining boundaries

- API coverage is incomplete for Chinese humanities, theses, regional journals and paid databases; candidates can include primary texts and false matches.
- Free upstream limits and policies can change; the initial host controls are per isolate, not a guaranteed global quota or high-traffic service commitment.
- Historical copied-code provenance could not be established from the original no-history folder. License declarations and obvious source clues were reviewed; this is not a blanket non-infringement certification.
- No automated check proves academic accuracy, copyright clearance of a paper, or absence of unknown security flaws.

The lint configuration excludes unmodified vendored Shadcn components and its use-mobile hook; authored application, provider, test and script code remains checked.
