import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { searchProviders } from '../lib/providers.ts';
import { appendResults, normalizeDoi } from '../lib/research.ts';
const expected = JSON.parse(
  await readFile(
    new URL('../tests/fixtures/literature-benchmark.json', import.meta.url),
    'utf8',
  ),
);
const sources = (
  process.env.BENCHMARK_SOURCES || 'crossref,openaire,doaj'
).split(',');
const base = process.env.BENCHMARK_URL;
const run = async (input) => {
  if (!base) return searchProviders(input);
  const response = await fetch(new URL('/api/search', base), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`Site returned ${response.status}`);
  return response.json();
};
const normalize = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
const match = (p, e) =>
  [e.doi, ...(e.doiAliases || [])]
    .map(normalizeDoi)
    .includes(normalizeDoi(p.doi)) ||
  (normalize(p.title) === normalize(e.title) &&
    p.year === e.year &&
    p.authors.some((a) =>
      e.authors.some((b) => normalize(a) === normalize(b)),
    ));
const groups = [
  ...new Set(
    expected.map((e) =>
      JSON.stringify({ query: e.query, work: e.work, topic: e.topic, sources }),
    ),
  ),
];
const output = {
  date: new Date().toISOString(),
  environment: base || 'local direct API',
  sources,
  pageSize: 50,
  pagesPerSource: 2,
  results: [],
};
for (const group of groups) {
  const input = JSON.parse(group);
  let result = await run(input);
  const first = result;
  for (const report of first.reports) {
    if (report.next) {
      await new Promise((r) => setTimeout(r, 1200));
      result = appendResults(
        result,
        await run({ ...input, cursor: report.next }),
      );
    }
  }
  const known = expected
    .filter(
      (e) =>
        e.query === input.query &&
        e.work === input.work &&
        e.topic === input.topic,
    )
    .map((e) => ({
      id: e.id,
      doi: e.doi,
      firstPageSources: first.records
        .filter((p) => match(p, e))
        .flatMap((p) => p.sources),
      foundSources: [
        ...new Set(
          result.records.filter((p) => match(p, e)).flatMap((p) => p.sources),
        ),
      ],
    }));
  const counts = Object.fromEntries(
    sources.map((s) => [
      s,
      {
        retrieved: result.records.filter((p) => p.sources.includes(s)).length,
        uniqueInRetrieved: result.records.filter(
          (p) => p.sources.length === 1 && p.sources.includes(s),
        ).length,
      },
    ]),
  );
  const added = result.records.filter((p) => !p.sources.includes('crossref'));
  const row = {
    input,
    records: result.records.length,
    reports: result.reports,
    counts,
    known,
    addedBeyondCrossref: added.length,
    addedExamples: added
      .slice(0, 3)
      .map((p) => ({
        title: p.title,
        doi: p.doi,
        url: p.url,
        sources: p.sources,
      })),
  };
  output.results.push(row);
  console.log(
    JSON.stringify({
      query: result.query,
      known: known.map((k) => ({ id: k.id, found: k.foundSources })),
      counts,
      addedBeyondCrossref: added.length,
    }),
  );
}
output.knownFound = output.results
  .flatMap((r) => r.known)
  .filter((k) => k.foundSources.length).length;
output.knownTotal = expected.length;
await mkdir(new URL('../docs/', import.meta.url), { recursive: true });
const path =
  process.env.BENCHMARK_OUTPUT ||
  new URL('../docs/benchmark-results.json', import.meta.url);
await writeFile(path, JSON.stringify(output, null, 2) + '\n');
console.log(
  `Known items found: ${output.knownFound}/${output.knownTotal}. This is not overall recall or a relevance score.`,
);
