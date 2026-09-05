# Development and deployment

## Architecture

- `app/page.tsx`: Chinese search UI; browser-only result filtering, sample summaries and downloads.
- `app/api/search/route.ts`: bounded same-origin JSON endpoint, fixed provider allowlist, server-side secrets.
- `lib/providers.ts`: current official bibliographic APIs, 18-second per-source timeout, explicit provider statuses.
- `lib/research.ts`: input validation, conservative deduplication, provenance and safe CSV serialization.
- `fetchers/`, `littools/`, `notes/`, `utils/`: installable Python local tools.

The public site has no app-owned accounts or database and does not call an LLM. Do not deploy `python -m littools.web.app` as the public service.

## Local site configuration

`npm ci && npm run dev` starts the development server. Copy `.env.example` to `.dev.vars` for optional local Worker secrets. Secrets are ignored by Git. All three providers support some anonymous access, subject to their current access policies. Keys increase reliability or budget; they are not required from site visitors.

| Server variable | Purpose |
| --- | --- |
| `OPENALEX_API_KEY` | Optional OpenAlex account budget; sent as Bearer authorization |
| `CROSSREF_MAILTO` | Optional real maintainer contact for Crossref polite requests |
| `S2_API_KEY` | Optional Semantic Scholar Graph API access; sent as x-api-key |

For Python, set these as shell environment variables. LLM variables and `config.yaml` apply only to local Python AI utilities.

## Capacity and privacy

The endpoint accepts at most 4 KiB JSON, a 1–200 character query and 1–3 allowlisted sources. It fetches at most 100 records per source. There is no unbounded pagination, arbitrary-URL proxy or AI billing endpoint.

Each Worker isolate maintains at most 64 cached queries for up to five minutes (15 seconds when a source fails), coalesces duplicate in-flight queries, and admits a new unique search at most once per 1.1 seconds with at most four pending searches. These are **per-isolate controls, not a globally enforced quota**. Cache and runtime logs may be transiently handled by the hosting provider. The application does not persist user search history or analytics. Search terms are sent to selected providers.

For a heavily used public deployment, add host-level global rate limiting or a shared quota store and arrange suitable upstream budgets. Crossref search/list limits differ from single-record limits; refer to current upstream response headers and documentation. Do not use repeated retries to evade a quota. Current public searches return a useful partial response on a 429; visitors can follow original-source links or try again later.

## Build and hosting

`npm run build` produces a Cloudflare-compatible Worker under `dist/server/` and static assets under `dist/client/`. `npm start` previews the built Worker. Sites manages the production deployment and runtime values for the existing `.openai/hosting.json` project. Its `project_id` is a non-secret deployment identifier, not a credential.

This repository is open source independently of its hosted instance. Forks must create their own Sites project or configure their own Cloudflare Worker and must not reuse the maintainer's project ID. The generated `dist/server/wrangler.json` can be inspected as a starting point for a Cloudflare deployment; configure your own Worker identity and secrets. Do not commit provider credentials or deploy using someone else's account.

GitHub Pages alone cannot host the server-side aggregation endpoint. A source push to GitHub runs CI; it does not automatically publish the maintainer's Sites deployment. The shipped CI has read-only repository permission and no deployment secrets.

## Release checks

Run `npm test`, `npm run typecheck`, `npm run build`, `npm audit`, Python regression tests and a clean wheel installation. Recreate notices with `node scripts/dependency-notices.mjs` after a dependency change. Verify `GET /api/health`, a genuine search, source-failure handling and public access after deployment. Never place local outputs, config, secrets, credentials or private notebooks into the repository or deployment archive.
