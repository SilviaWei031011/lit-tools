import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendResults,
  isPossiblePrimary,
  mergePapers,
  validateSearch,
  variants,
} from '../../lib/research.ts';
import {
  fetchSource,
  parsePaper,
  searchProviders,
  sourceEndpoint,
} from '../../lib/providers.ts';
import { importBibliography, exportRis } from '../../lib/bibliography.ts';
const input = {
  query: 'Virginia Woolf',
  work: 'Mrs Dalloway',
  topic: 'time',
  yearFrom: 2000,
  yearTo: 2020,
  sources: [
    'crossref',
    'openaire',
    'doaj',
    'openalex',
    'semantic_scholar',
  ] as const,
};
void test('topic, translated combinations and years are sent upstream before retrieval', () => {
  const p = validateSearch({
    ...input,
    sources: [...input.sources],
    aliases: ['伍尔夫 达洛维夫人'],
  });
  assert.deepEqual(variants(p), [
    'Virginia Woolf Mrs Dalloway time',
    '伍尔夫 达洛维夫人 time',
  ]);
  for (const source of input.sources) {
    const url = sourceEndpoint(source, p, 0, '', {});
    assert.match(decodeURIComponent(url.href).replaceAll('+', ' '), /time/);
    assert.match(decodeURIComponent(url.href), /2000/);
    assert.match(decodeURIComponent(url.href), /2020/);
  }
  const alias = sourceEndpoint('openalex', p, 1, '', {}).searchParams.get(
    'search',
  )!;
  assert.ok(alias.includes('"伍尔夫" AND "达洛维夫人"'));
  assert.ok(!alias.includes('Mrs Dalloway'));
  assert.throws(() => validateSearch({ ...p, yearFrom: 2021, yearTo: 2000 }));
  assert.throws(() =>
    validateSearch({
      ...p,
      cursor: { source: 'crossref', variant: 5, token: '', seen: 0 },
    }),
  );
});
void test('cursor fetches records after first page and merging preserves provenance', async () => {
  const p = validateSearch({
    query: 'Morrison',
    topic: 'trauma',
    sources: ['crossref'],
  });
  const fake = (async (url: URL) => {
    const first = url.searchParams.get('cursor') === '*';
    return Response.json({
      message: {
        items: [
          {
            DOI: first ? '10.1/a' : '10.1/b',
            title: [first ? 'First' : 'Later topic'],
          },
        ],
        'total-results': 2,
        'next-cursor': 'opaque-next',
      },
    });
  }) as typeof fetch;
  const first = await searchProviders(p, {}, fake);
  assert.equal(first.reports[0].next?.token, 'opaque-next');
  const second = await searchProviders(
    { ...p, cursor: first.reports[0].next! },
    {},
    fake,
  );
  const merged = appendResults(first, second);
  assert.equal(merged.records.length, 2);
  assert.equal(merged.reports[0].seen, 2);
  assert.equal(merged.reports[0].next, null);
  const failure = await searchProviders(
    { ...p, cursor: first.reports[0].next! },
    {},
    async () => new Response('', { status: 429 }),
  );
  const retained = appendResults(first, failure);
  assert.equal(retained.records.length, 1);
  assert.equal(retained.reports[0].seen, 1);
  assert.equal(retained.reports[0].retry.token, 'opaque-next');
});
void test('OpenAIRE and DOAJ parse sparse metadata without abstract redistribution', () => {
  const a = parsePaper(
    'openaire',
    {
      id: 'test',
      mainTitle: 'Study',
      publicationDate: '2019-01-01',
      authors: [{ fullName: 'Scholar' }],
      pids: null,
      container: null,
      instances: [
        { urls: ['javascript:bad', 'https://repository.example/paper'] },
      ],
      bestAccessRight: { label: 'OPEN' },
      abstract: 'never redistribute',
    },
    0,
  );
  assert.equal(a.url, 'https://repository.example/paper');
  assert.equal(a.doi, '');
  assert.equal(a.isOa, true);
  assert.ok(a.rights?.some((s) => s.includes('CC BY')));
  assert.ok(!('abstract' in a));
  const d = parsePaper(
    'doaj',
    {
      id: 'test',
      bibjson: {
        title: 'Study',
        year: '2016',
        author: [{ name: 'Scholar' }],
        journal: { title: 'Journal' },
        identifier: [{ type: 'doi', id: '10.1/ABC' }],
        abstract: 'private',
      },
    },
    0,
  );
  assert.equal(d.doi, '10.1/abc');
  assert.equal(d.year, 2016);
  assert.ok(!('abstract' in d));
});
void test('DOAJ cannot promise pagination beyond its 1000-record window', async () => {
  const p = validateSearch({
    query: 'Woolf',
    sources: ['doaj'],
    cursor: { source: 'doaj', variant: 0, token: '20', seen: 950 },
  });
  const response = await searchProviders(p, {}, async () =>
    Response.json({
      results: Array.from({ length: 50 }, (_, i) => ({
        id: String(i),
        bibjson: { title: 't' + i },
      })),
      total: 1200,
      next: 'https://not-followed.example/',
    }),
  );
  assert.equal(response.reports[0].next, null);
  assert.equal(response.reports[0].capped, true);
  assert.equal(response.reports[0].seen, 1000);
});
void test('imports normal RIS and nested BibTeX, drops abstracts and unsafe URLs', () => {
  const ris =
    'TY  - JOUR\nTI  - Study of Woolf\nAU  - Scholar, Jane\nPY  - 2016\nDO  - 10.1/ABC\nUR  - javascript:alert(1)\nAB  - Not imported\nER  -';
  const a = importBibliography(ris);
  assert.equal(a.records[0].authors[0], 'Jane Scholar');
  assert.equal(a.records[0].url, 'https://doi.org/10.1/abc');
  assert.ok(!('abstract' in a.records[0]));
  const bib =
    '@article{example, title={Study of {Woolf}}, author={Scholar, Jane and Other, Alex}, year={2016}, doi="10.1/ABC", abstract={Not imported}}';
  const b = importBibliography(bib);
  assert.equal(b.records[0].title, 'Study of Woolf');
  assert.deepEqual(b.records[0].authors, ['Jane Scholar', 'Alex Other']);
  assert.equal(b.records[0].doi, '10.1/abc');
  assert.equal(
    importBibliography(exportRis(b.records)).records[0].doi,
    b.records[0].doi,
  );
  assert.throws(() => importBibliography('@article{x, title={Broken}'));
  assert.throws(() => importBibliography('A plain essay is not bibliography'));
});
void test('primary-author check marks evidence without silently excluding research', () => {
  const p = parsePaper(
    'crossref',
    {
      title: ['Mrs Dalloway'],
      author: [{ given: 'Virginia', family: 'Woolf' }],
    },
    0,
  );
  assert.equal(
    isPossiblePrimary(p, { query: 'Virginia Woolf', sources: ['crossref'] }),
    true,
  );
  assert.equal(
    isPossiblePrimary(
      { ...p, authors: ['Jane Scholar'] },
      { query: 'Virginia Woolf', sources: ['crossref'] },
    ),
    false,
  );
});
void test('metadata enrichment updates title deduplication for subsequent imports', () => {
  const a = parsePaper('crossref', { DOI: '10.1/test', title: ['Study'] }, 0);
  const b = parsePaper(
    'crossref',
    {
      DOI: '10.1/test',
      title: ['Study'],
      published: { 'date-parts': [[2018]] },
      author: [{ given: 'Jane', family: 'Scholar' }],
    },
    1,
  );
  const c = importBibliography(
    'TY  - JOUR\nTI  - Study\nAU  - Jane Scholar\nPY  - 2018\nER  -',
  ).records[0];
  assert.equal(mergePapers([a, b, c]).length, 1);
  const one = importBibliography(
    'TY  - JOUR\nTI  - Introduction\nAU  - A Writer\nPY  - 2018\nER  -',
  ).records[0];
  const two = importBibliography(
    'TY  - JOUR\nTI  - Introduction\nAU  - B Writer\nPY  - 2020\nER  -',
  ).records[0];
  assert.notEqual(one.id, two.id);
});
void test('RIS round trip retains OpenAIRE attribution and license notices', () => {
  const paper = parsePaper(
    'openaire',
    {
      id: 'oa-license',
      mainTitle: 'A study',
      authors: [{ fullName: 'A Scholar' }],
      publicationDate: '2020-01-01',
    },
    0,
  );
  const again = importBibliography(exportRis([paper])).records[0];
  assert.ok(
    again.rights?.some(
      (r) =>
        r.includes('OpenAIRE') &&
        r.includes('https://creativecommons.org/licenses/by/4.0/'),
    ),
  );
  assert.match(exportRis([again]), /OpenAIRE/);
});
void test('Crossref cursor queries explicitly retain relevance ordering', () => {
  const url = sourceEndpoint(
    'crossref',
    { query: 'Morrison', topic: 'trauma', sources: ['crossref'] },
    0,
    '*',
    {},
  );
  assert.equal(url.searchParams.get('sort'), 'score');
  assert.equal(url.searchParams.get('order'), 'desc');
});
void test('source cache cannot reuse the wrong alias continuation index', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      message: {
        items: [{ DOI: '10.1/cache-alias', title: ['Study'] }],
        'total-results': 2,
        'next-cursor': 'next',
      },
    });
  try {
    const one = await fetchSource(
      'crossref',
      { query: 'cache-alias-fixture', sources: ['crossref'] },
      0,
      {},
      globalThis.fetch,
    );
    const two = await fetchSource(
      'crossref',
      {
        query: 'different-fixture',
        aliases: ['cache-alias-fixture'],
        sources: ['crossref'],
      },
      1,
      {},
      globalThis.fetch,
    );
    assert.equal(one.report.variant, 0);
    assert.equal(two.report.variant, 1);
    assert.equal(two.report.next?.variant, 1);
  } finally {
    globalThis.fetch = original;
  }
});
