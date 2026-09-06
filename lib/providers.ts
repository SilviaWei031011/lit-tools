import {
  mergePapers,
  normalizeDoi,
  safeUrl,
  variants,
  PAGE_SIZE,
} from './research.ts';
import type {
  Paper,
  ApiSource,
  SourceReport,
  SearchResponse,
  SearchInput,
} from './research.ts';
type Json = Record<string, unknown>;
export type ApiConfig = {
  OPENALEX_API_KEY?: string;
  CROSSREF_MAILTO?: string;
  S2_API_KEY?: string;
};
const plain = (s: unknown): string =>
  (typeof s === 'string' || typeof s === 'number' ? String(s) : '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim()
    .slice(0, 3000);
const year = (n: unknown): number | null =>
  typeof n === 'number' &&
  Number.isInteger(n) &&
  n >= 1000 &&
  n <= new Date().getFullYear() + 1
    ? n
    : null;
const bool = (v: unknown): boolean | null =>
  typeof v === 'boolean' ? v : null;
const array = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Json =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {};
const dateYear = (v: unknown) => year(array(array(obj(v)['date-parts'])[0])[0]);
export function parsePaper(
  source: ApiSource,
  item: Json,
  index: number,
): Paper {
  let title = '',
    authors: string[] = [],
    pubYear: number | null = null,
    venue = '',
    doi = '',
    url = '',
    isOa: boolean | null = null,
    type = '',
    rights: string[] = [];
  if (source === 'crossref') {
    title = plain(array(item.title)[0]);
    authors = array(item.author)
      .map(obj)
      .map((a) =>
        plain([a.given, a.family].filter(Boolean).join(' ') || a.name),
      )
      .filter(Boolean);
    pubYear =
      dateYear(item.published) ??
      dateYear(item['published-print']) ??
      dateYear(item['published-online']);
    venue = plain(array(item['container-title'])[0]);
    doi = normalizeDoi(item.DOI);
    url = doi ? safeUrl('https://doi.org/' + doi) : safeUrl(item.URL);
    type = plain(item.type);
  } else if (source === 'openalex') {
    title = plain(item.title || item.display_name);
    authors = array(item.authorships)
      .map(obj)
      .map((a) => plain(obj(a.author).display_name))
      .filter(Boolean);
    pubYear = year(item.publication_year);
    venue = plain(obj(obj(item.primary_location).source).display_name);
    doi = normalizeDoi(item.doi);
    url = safeUrl(item.id);
    isOa = bool(obj(item.open_access).is_oa);
    type = plain(item.type);
  } else if (source === 'openaire') {
    title = plain(item.mainTitle);
    authors = array(item.authors)
      .map(obj)
      .map((a) => plain(a.fullName))
      .filter(Boolean);
    pubYear = year(Number(plain(item.publicationDate).slice(0, 4)));
    venue = plain(obj(item.container).name);
    doi = normalizeDoi(
      array(item.pids)
        .map(obj)
        .find((p) => String(p.scheme).toLowerCase() === 'doi')?.value,
    );
    url =
      array(item.instances)
        .map(obj)
        .flatMap((i) => array(i.urls))
        .map(safeUrl)
        .find(Boolean) || '';
    if (!url && doi) url = safeUrl('https://doi.org/' + doi);
    const access = plain(obj(item.bestAccessRight).label).toUpperCase();
    isOa =
      access === 'OPEN'
        ? true
        : ['CLOSED', 'RESTRICTED', 'EMBARGO'].includes(access)
          ? false
          : null;
    type = plain(item.type) || 'publication';
    rights = [
      'OpenAIRE Graph, CC BY 4.0 — metadata normalized by LitTools; https://creativecommons.org/licenses/by/4.0/; https://graph.openaire.eu/faq',
    ];
  } else if (source === 'doaj') {
    const b = obj(item.bibjson);
    title = plain(b.title);
    authors = array(b.author)
      .map(obj)
      .map((a) => plain(a.name))
      .filter(Boolean);
    pubYear = year(Number(b.year));
    venue = plain(obj(b.journal).title);
    doi = normalizeDoi(
      array(b.identifier)
        .map(obj)
        .find((i) => i.type === 'doi')?.id,
    );
    url =
      array(b.link)
        .map(obj)
        .map((l) => safeUrl(l.url))
        .find(Boolean) || '';
    if (!url && doi) url = safeUrl('https://doi.org/' + doi);
    isOa = true;
    type = 'journal-article';
    rights = [
      'DOAJ article metadata: CC0; article full text retains its own license — https://doaj.org/terms/',
    ];
  } else {
    title = plain(item.title);
    authors = array(item.authors)
      .map(obj)
      .map((a) => plain(a.name))
      .filter(Boolean);
    pubYear = year(item.year);
    venue = plain(item.venue);
    doi = normalizeDoi(obj(item.externalIds).DOI);
    url = safeUrl(item.url);
    isOa = bool(item.isOpenAccess);
    type = plain(item.type);
  }
  return {
    id: `${source}:${plain(item.id || item.paperId || doi || index)}`,
    title,
    authors: authors.slice(0, 100),
    year: pubYear,
    venue,
    doi,
    url,
    isOa,
    type,
    sources: [source],
    links: url ? [{ source, url }] : [],
    rights,
  };
}
// Escape user text instead of allowing source-specific query operators to change its meaning.
const phrase = (s: string) => '"' + s.replace(/["\\]/g, ' ') + '"';
const terms = (input: SearchInput, variant: number) =>
  [
    ...(variant === 0
      ? [input.query, input.work]
      : input.aliases?.[variant - 1]?.split(/\s+/) || []),
    ...(input.topic?.split(/\s+/) || []),
  ].filter((s): s is string => Boolean(s));
export function sourceEndpoint(
  source: ApiSource,
  input: SearchInput,
  variant: number,
  token: string,
  config: ApiConfig,
): URL {
  const q = variants(input)[variant];
  let endpoint: URL;
  const from = input.yearFrom,
    to = input.yearTo;
  if (source === 'crossref') {
    endpoint = new URL('https://api.crossref.org/works');
    endpoint.search = new URLSearchParams({
      'query.title': q,
      sort: 'score',
      order: 'desc',
      rows: String(PAGE_SIZE),
      cursor: token || '*',
      select:
        'DOI,title,author,published,published-print,published-online,container-title,type,URL',
    }).toString();
    const filters = [
      from ? `from-pub-date:${from}-01-01` : '',
      to ? `until-pub-date:${to}-12-31` : '',
    ].filter(Boolean);
    if (filters.length) endpoint.searchParams.set('filter', filters.join(','));
    if (config.CROSSREF_MAILTO)
      endpoint.searchParams.set('mailto', config.CROSSREF_MAILTO);
  } else if (source === 'openalex') {
    endpoint = new URL('https://api.openalex.org/works');
    endpoint.search = new URLSearchParams({
      search: terms(input, variant).map(phrase).join(' AND '),
      per_page: String(PAGE_SIZE),
      cursor: token || '*',
      select:
        'id,title,authorships,publication_year,primary_location,doi,open_access,type',
    }).toString();
    if (from || to)
      endpoint.searchParams.set(
        'filter',
        `publication_year:${from || 1000}-${to || new Date().getFullYear() + 1}`,
      );
  } else if (source === 'openaire') {
    endpoint = new URL('https://api.openaire.eu/graph/v3/research-products');
    endpoint.search = new URLSearchParams({
      search: terms(input, variant).map(phrase).join(' AND '),
      type: 'publication',
      page: token || '1',
      pageSize: String(PAGE_SIZE),
      sortBy: 'relevance DESC',
    }).toString();
    if (from) endpoint.searchParams.set('fromPublicationDate', `${from}-01-01`);
    if (to) endpoint.searchParams.set('toPublicationDate', `${to}-12-31`);
  } else if (source === 'doaj') {
    let search = terms(input, variant).map(phrase).join(' AND ');
    if (from || to)
      search += ` AND bibjson.year:[${from || '*'} TO ${to || '*'}]`;
    endpoint = new URL(
      'https://doaj.org/api/v4/search/articles/' + encodeURIComponent(search),
    );
    endpoint.search = new URLSearchParams({
      page: token || '1',
      pageSize: String(PAGE_SIZE),
    }).toString();
  } else {
    endpoint = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
    endpoint.search = new URLSearchParams({
      query: q,
      limit: String(PAGE_SIZE),
      offset: token || '0',
      fields: 'title,authors,year,venue,externalIds,isOpenAccess,url',
    }).toString();
    if (from || to)
      endpoint.searchParams.set(
        'year',
        `${from || ''}:${to || ''}`.replace(':', '-'),
      );
  }
  return endpoint;
}
async function fetchUncachedSource(
  source: ApiSource,
  input: SearchInput,
  variant: number,
  config: ApiConfig,
  fetcher: typeof fetch,
): Promise<{ records: Paper[]; report: SourceReport }> {
  const cursor = input.cursor;
  const token = cursor?.token || '';
  const seen = cursor?.seen || 0;
  const query = variants(input)[variant];
  const report: SourceReport = {
    key: `${source}:${variant}`,
    source,
    variant,
    query,
    status: 'error',
    fetched: 0,
    seen,
    total: null,
    message: '',
    limit: PAGE_SIZE,
    next: null,
    retry: { source, variant, token, seen },
    capped: false,
    order:
      source === 'crossref'
        ? '题名匹配相关性'
        : source === 'openalex'
          ? '来源相关性（含引用量因素）'
          : source === 'doaj'
            ? '来源默认匹配顺序'
            : '来源相关性',
  };
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'LitTools/0.3 (https://github.com/SilviaWei031011/lit-tools)',
  };
  if (source === 'openalex' && config.OPENALEX_API_KEY)
    headers.Authorization = `Bearer ${config.OPENALEX_API_KEY}`;
  if (source === 'semantic_scholar' && config.S2_API_KEY)
    headers['x-api-key'] = config.S2_API_KEY;
  try {
    if (
      ['doaj', 'openaire', 'semantic_scholar'].includes(source) &&
      token &&
      !/^\d{1,7}$/.test(token)
    )
      throw new Error('Invalid cursor');
    const response = await fetcher(
      sourceEndpoint(source, input, variant, token, config),
      { headers, signal: AbortSignal.timeout(18000) },
    );
    if (!response.ok) {
      report.message =
        response.status === 429
          ? '来源限流，未完成检索；请稍后重试或使用原站。'
          : [401, 403].includes(response.status)
            ? '来源拒绝当前访问，未完成检索；请使用原站。'
            : `来源暂不可用（HTTP ${response.status}），未完成检索。`;
      return { records: [], report };
    }
    const data = obj(await response.json());
    const items =
      source === 'crossref'
        ? obj(data.message).items
        : source === 'openalex' || source === 'openaire' || source === 'doaj'
          ? data.results
          : data.data;
    if (
      !Array.isArray(items) ||
      items.some((i) => !i || typeof i !== 'object' || Array.isArray(i))
    )
      throw new Error('Invalid upstream payload');
    const totalRaw =
      source === 'crossref'
        ? obj(data.message)['total-results']
        : source === 'openalex'
          ? obj(data.meta).count
          : source === 'openaire'
            ? obj(data.header).numFound
            : data.total;
    const total =
      typeof totalRaw === 'number' && totalRaw >= 0 ? totalRaw : null;
    const records = items
      .slice(0, PAGE_SIZE)
      .map((item, i) => parsePaper(source, obj(item), seen + i));
    const nextSeen = seen + items.length;
    let nextToken: string | null = null;
    if (items.length && (total === null || nextSeen < total)) {
      if (source === 'crossref')
        nextToken =
          typeof obj(data.message)['next-cursor'] === 'string'
            ? String(obj(data.message)['next-cursor'])
            : null;
      else if (source === 'openalex')
        nextToken =
          typeof obj(data.meta).next_cursor === 'string'
            ? String(obj(data.meta).next_cursor)
            : null;
      else if (source === 'semantic_scholar')
        nextToken = typeof data.next === 'number' ? String(data.next) : null;
      else if (source === 'doaj')
        nextToken =
          typeof data.next === 'string'
            ? String(Number(token || '1') + 1)
            : null;
      else nextToken = String(Number(token || '1') + 1);
    }
    // S2 relevance search is limited to 1,000 results. DOAJ caps its discovery window at 1,000; this client uses OpenAIRE numbered pages up to 10,000.
    const maximum = ['semantic_scholar', 'doaj'].includes(source)
      ? 1000
      : source === 'openaire'
        ? 10000
        : Infinity;
    const capped = nextSeen >= maximum && (total === null || nextSeen < total);
    if (capped) nextToken = null;
    const incomplete = !nextToken && total !== null && nextSeen < total;
    return {
      records,
      report: {
        ...report,
        status: 'ok',
        fetched: records.length,
        seen: nextSeen,
        total,
        next: nextToken
          ? { source, variant, token: nextToken, seen: nextSeen }
          : null,
        capped: capped || incomplete,
        message: capped
          ? '达到来源分页窗口，请缩小年份或选题继续检索。'
          : nextToken
            ? '仍有后续结果，可继续获取。'
            : incomplete
              ? '来源未提供后续页，检索尚不完整。'
              : '已到本次查询的末页；不代表全部相关研究。',
      },
    };
  } catch {
    return {
      records: [],
      report: {
        ...report,
        message: '连接超时或来源响应异常，未完成检索；请稍后重试。',
      },
    };
  }
}
// Shared per-isolate source cache and conservative admission control. These do not create a global quota.
const sourceCache = new Map<
  string,
  { expires: number; value: { records: Paper[]; report: SourceReport } }
>();
const sourcePending = new Map<
  string,
  Promise<{ records: Paper[]; report: SourceReport }>
>();
let doajNextAt = 0;
let openaireWindow = 0,
  openaireCount = 0;
export async function fetchSource(
  source: ApiSource,
  input: SearchInput,
  variant: number,
  config: ApiConfig,
  fetcher: typeof fetch,
) {
  if (fetcher !== fetch)
    return fetchUncachedSource(source, input, variant, config, fetcher);
  const key = JSON.stringify([
    source,
    sourceEndpoint(source, input, variant, input.cursor?.token || '', config)
      .href,
    variant,
    input.cursor?.seen || 0,
  ]);
  const now = Date.now();
  for (const [k, v] of sourceCache) if (v.expires < now) sourceCache.delete(k);
  const cached = sourceCache.get(key);
  if (cached) return cached.value;
  const existing = sourcePending.get(key);
  if (existing) return existing;
  const task = (async () => {
    if (source === 'doaj') {
      const wait = Math.max(0, doajNextAt - Date.now());
      doajNextAt = Date.now() + wait + 550;
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
    let run = fetcher;
    if (source === 'openaire') {
      if (now - openaireWindow >= 3600000) {
        openaireWindow = now;
        openaireCount = 0;
      }
      if (openaireCount >= 55)
        run = async () => new Response('', { status: 429 });
      else openaireCount++;
    }
    const value = await fetchUncachedSource(
      source,
      input,
      variant,
      config,
      run,
    );
    while (
      sourceCache.size &&
      ([...sourceCache.values()].reduce(
        (n, c) => n + c.value.records.length,
        0,
      ) +
        value.records.length >
        1500 ||
        sourceCache.size >= 60)
    )
      sourceCache.delete(sourceCache.keys().next().value!);
    sourceCache.set(key, {
      expires: Date.now() + (value.report.status === 'ok' ? 300000 : 15000),
      value,
    });
    return value;
  })();
  sourcePending.set(key, task);
  try {
    return await task;
  } finally {
    sourcePending.delete(key);
  }
}
export async function searchProviders(
  input: SearchInput,
  config: ApiConfig = {},
  fetcher: typeof fetch = fetch,
): Promise<SearchResponse> {
  const tasks = input.cursor
    ? [{ source: input.cursor.source, variant: input.cursor.variant }]
    : input.sources.flatMap((source) =>
        variants(input).map((_, variant) => ({ source, variant })),
      );
  const responses = await Promise.all(
    tasks.map((t) => fetchSource(t.source, input, t.variant, config, fetcher)),
  );
  // Interleave sources so one provider does not occupy the entire first visible page; no invented global score.
  const all: Paper[] = [];
  for (let i = 0; i < PAGE_SIZE; i++)
    for (const response of responses)
      if (response.records[i]) all.push(response.records[i]);
  const records = mergePapers(all);
  return {
    query: variants(input)[0],
    input: { ...input, cursor: undefined },
    records,
    reports: responses.map((r) => r.report),
    retrievedAt: new Date().toISOString(),
    rawCount: all.length,
    duplicateCount: all.length - records.length,
  };
}
