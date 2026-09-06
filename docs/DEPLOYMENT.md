# Development and deployment

## Architecture

- `app/page.tsx`: Chinese search UI; browser-only result filtering, sample summaries and downloads.
- `app/api/search/route.ts`: bounded same-origin JSON endpoint, fixed provider allowlist, server-side secrets.
- `lib/providers.ts`: current official bibliographic APIs, 18-second per-source timeout, explicit provider statuses.
- `lib/research.ts`: input validation, conservative deduplication, provenance and safe CSV serialization.
- `fetchers/`, `littools/`, `notes/`, `utils/`: installable Python local tools.

The public site has no app-owned accounts or database and does not call an LLM. Do not deploy `python -m littools.web.app` as the public service.

## Local site configuration

`npm ci && npm run dev` starts the development server. Copy `.env.example` to `.dev.vars` for optional local Worker secrets. Secrets are ignored by Git. The five providers support some anonymous access, subject to their current access policies. Keys increase reliability or budget; they are not required from site visitors.

| Server variable    | Purpose                                                        |
| ------------------ | -------------------------------------------------------------- |
| `OPENALEX_API_KEY` | Optional OpenAlex account budget; sent as Bearer authorization |
| `CROSSREF_MAILTO`  | Optional real maintainer contact for Crossref polite requests  |
| `S2_API_KEY`       | Optional Semantic Scholar Graph API access; sent as x-api-key  |

For Python, set these as shell environment variables. LLM variables and `config.yaml` apply only to local Python AI utilities.

## Capacity and privacy

The endpoint accepts at most 24 KiB JSON, a 1–200 character primary query, optional work/topic and publication years, up to two alternative writer/work combinations, and 1–5 allowlisted sources. Initial queries request 50 records per source/combination. A continuation request fetches exactly one source/combination page, from a validated opaque cursor or numeric offset; it never accepts arbitrary URLs. DOAJ and Semantic Scholar are capped at their 1,000-result discovery windows; this implementation uses OpenAIRE numbered pages up to 10,000. Crossref and OpenAlex use cursor paging. These limits are visible and are not completeness claims.

Each Worker isolate holds up to 24 response cache entries / 4,000 cached records, plus up to 60 source cache entries / 1,500 records. Successes are cached for five minutes; failures for 15 seconds. Duplicate in-flight requests are coalesced. The route admits a new unique request at most once per 1.1 seconds with at most four pending searches. DOAJ calls are spaced by at least 550 ms within an isolate. Anonymous OpenAIRE calls are conservatively capped at 55 per hour within an isolate, below its documented anonymous budget of 60 per hour. All these are **per-isolate controls, not globally enforced quotas**; shared outbound IPs, other isolates and other clients can still cause upstream limits.

Search terms go to selected providers. The application does not persist history or analytics. User-imported RIS/BibTeX is parsed only in the browser (2 MB / 2,000 records maximum), with no file uploads, TeX execution, or abstract/full-text import. Imports remain when changing a query, and are cleared by reload or the clear control. Their data is not part of a deployment.

For a heavily used public deployment, add host-level global rate limiting or a shared quota store and arrange suitable upstream budgets. Crossref search/list limits differ from single-record limits; refer to current upstream response headers and documentation. Do not use repeated retries to evade a quota. Current public searches return a useful partial response on a 429; visitors can follow original-source links or try again later.

## Build and hosting

`npm run build` produces a Cloudflare-compatible Worker under `dist/server/` and static assets under `dist/client/`. `npm start` previews the built Worker. Sites manages the production deployment and runtime values for the existing `.openai/hosting.json` project. Its `project_id` is a non-secret deployment identifier, not a credential.

This repository is open source independently of its hosted instance. Forks must create their own Sites project or configure their own Cloudflare Worker and must not reuse the maintainer's project ID. The generated `dist/server/wrangler.json` can be inspected as a starting point for a Cloudflare deployment; configure your own Worker identity and secrets. Do not commit provider credentials or deploy using someone else's account.

GitHub Pages alone cannot host the server-side aggregation endpoint. A source push to GitHub runs CI; it does not automatically publish the maintainer's Sites deployment. The shipped CI has read-only repository permission and no deployment secrets.

## Release checks

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`. Run the live benchmark after provider/query changes; see BENCHMARK.md. Run dependency audit after dependency changes, and Python regression tests / clean wheel installation after Python changes. Recreate notices with `node scripts/dependency-notices.mjs` after a dependency change. Verify `GET /api/health`, a genuine search, source-failure handling and public access after deployment. Never place local outputs, config, secrets, credentials or private notebooks into the repository or deployment archive.
