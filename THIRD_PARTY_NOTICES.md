# Third-party software, sources and data rights

Reviewed 2026-09-06. The MIT license in this repository applies only to code the contributors are entitled to license. It does not relicense dependencies, API data, publications, abstracts, trademarks or user research outputs.

## Code provenance

The original project was a local prototype supplied by its maintainer, without Git history, a license file, or a record of copied snippets. A source scan found no upstream repository links, copyright headers or copied-project attribution in the original Python files. This is not proof of independent authorship. If you recognize incorporated code requiring attribution or a different license, contact the maintainer through the process in SECURITY.md; include the original source and relevant terms. Contributors must disclose borrowed material before submitting it.

The web layer was initialized using OpenAI's `@openai/create-sites` 0.3.0 template (Vinext + Shadcn). Generated Shadcn UI components live in `components/ui/`, `hooks/use-mobile.ts` and `lib/utils.ts`; their upstream MIT copyright notice is preserved in `licenses/shadcn-MIT.txt`. Components compose Base UI rather than reimplementing its accessibility behavior. No third-party images or custom fonts are bundled; Lucide icons are used under their own license. Original local outputs, generated notes and private configuration are excluded from source control.

## Direct dependencies

The complete locked JavaScript dependency inventory is in `docs/DEPENDENCIES.json`; `package-lock.json` is authoritative for versions. The inventory includes package license declarations, not a legal certification. Packages distributed in node_modules retain their upstream LICENSE/NOTICE files. If redistributing a bundle or container containing dependency code, retain applicable notices, including those required by transitive dependencies. `public/third-party-licenses.txt` contains notices from the locked JavaScript packages for the deployed application.

| Software                          | Main upstream license | Official source                                                    |
| --------------------------------- | --------------------- | ------------------------------------------------------------------ |
| React / React DOM                 | MIT                   | https://github.com/facebook/react/blob/main/LICENSE                |
| Vinext                            | MIT                   | https://github.com/cloudflare/vinext                               |
| Shadcn UI                         | MIT                   | https://github.com/shadcn-ui/ui/blob/main/LICENSE.md               |
| Base UI                           | MIT                   | https://github.com/mui/base-ui/blob/master/LICENSE                 |
| Lucide                            | ISC                   | https://github.com/lucide-icons/lucide/blob/main/LICENSE           |
| Vite                              | MIT                   | https://github.com/vitejs/vite/blob/main/LICENSE                   |
| Tailwind CSS                      | MIT                   | https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE      |
| Requests                          | Apache-2.0            | https://github.com/psf/requests/blob/main/LICENSE                  |
| PyYAML                            | MIT                   | https://github.com/yaml/pyyaml/blob/main/LICENSE                   |
| Gradio / gradio-client (optional) | Apache-2.0            | https://github.com/gradio-app/gradio                               |
| pandas (optional)                 | BSD-3-Clause          | https://github.com/pandas-dev/pandas/blob/main/LICENSE             |
| setuptools / wheel (build)        | MIT                   | https://github.com/pypa/setuptools ; https://github.com/pypa/wheel |

The original prototype mentioned `openai`, `huggingface-hub` and RapidFuzz. The current core uses Requests for local OpenAI-compatible calls and conservative deduplication, so these are not independent core dependencies; optional Gradio can still bring Hugging Face dependencies transitively. They retain their own licenses when installed.

## Data services

### OpenAlex

OpenAlex describes its metadata as CC0. Attribution is retained for provenance even where not legally required. We use the Works API for bibliographic metadata and source links. The public app does not reconstruct or redistribute `abstract_inverted_index`. The existence of metadata in an API and an OA flag do not grant rights to the underlying article or abstract.

- https://help.openalex.org/api/
- https://help.openalex.org/api/authentication/
- https://help.openalex.org/data/works/attributes/

### Crossref

Crossref's bibliographic facts are broadly reusable, while abstracts remain subject to publisher/author copyright. The public app explicitly selects bibliographic fields and omits abstracts. Crossref is credited in the UI, source links and exports.

- https://www.crossref.org/documentation/retrieve-metadata/
- https://community.crossref.org/t/refining-rest-api-limits-for-improved-stability-and-reliability/16137

### Semantic Scholar

Optional bibliographic data is provided by **Semantic Scholar**, using its Graph API. The application and this project are not affiliated with or endorsed by Semantic Scholar or Ai2. Source labels, links and attribution are retained. Its Graph API terms and third-party rights remain applicable; the returned data is not relicensed as MIT or CC0. This project does not mirror or distribute the Semantic Scholar dataset, and does not request abstracts or full text.

- Graph API: https://www.semanticscholar.org/product/api
- Graph API license: https://www.semanticscholar.org/product/api/license
- Separate dataset terms (do not conflate with Graph API): https://api.semanticscholar.org/license/

### OpenAIRE Graph

Bibliographic metadata is provided by **OpenAIRE Graph** under **CC BY 4.0**. LitTools normalizes selected fields, omits abstracts and full text, and merges duplicate bibliographic records while retaining source provenance. No affiliation or endorsement is implied. Attribution, this normalization notice and the license link are included in exported records; the website also links to the license. Aggregated upstream content retains any applicable underlying rights.

- License: https://creativecommons.org/licenses/by/4.0/
- Licensing / required attribution: https://graph.openaire.eu/faq
- API terms: https://graph.openaire.eu/docs/apis/terms/
- Documentation: https://graph.openaire.eu/docs/apis/graph-api/

### DOAJ

DOAJ **article metadata** is supplied under CC0. This does not relicense the articles themselves, nor does it conflate article metadata with DOAJ's separate journal-metadata conditions. LitTools retains source attribution and original article links, discards abstracts before responding to the browser, and does not mirror full texts. The discovery API's rate and deep-pagination restrictions are respected within the per-isolate limits described in DEPLOYMENT.md.

- Terms and conditions: https://doaj.org/terms/
- Metadata reuse: https://doaj.org/docs/faq/
- Official API documentation source: https://github.com/DOAJ/doaj/blob/develop/portality/templates-v2/public/api/v4/includes/_extra_docs.html

### Original-site links and user imports

Google Scholar, MLA International Bibliography, JSTOR, Project MUSE, CNKI, Wanfang, VIP, the National Center for Philosophy and Social Sciences Documentation, and ProQuest are **external discovery links**, not automated data providers in this version. Original access and subscription rules apply. Google Scholar's help does not offer bulk access; LitTools does not scrape search pages, bypass robot controls or use an unofficial proxy to obtain them. Users can manually export their own citation files and import standard RIS / BibTeX locally in the browser. Only bibliographic fields are retained; original source terms still apply to those records. Imported materials are not uploaded, bundled or published by the app.

- Google Scholar help: https://scholar.google.com/intl/en/scholar/help.html
- Google Scholar robots: https://scholar.google.com/robots.txt

The benchmark includes short bibliographic facts and links to authoritative publication pages, not copied article text. The machine-readable report includes normalized sample metadata; OpenAIRE attribution and its CC BY 4.0 license apply to OpenAIRE-derived metadata in that report too. It is not relicensed by this repository's MIT code license.

## Scope of the review

This review identifies declared licenses and obvious provenance gaps. It cannot establish the provenance of every historical line, give permission on behalf of a copyright holder, or guarantee that an external service's terms never change. Follow upstream changes and honor removal/correction requests supported by evidence. Never commit real API keys, private research notes, unlicensed assets or full-paper copies.
