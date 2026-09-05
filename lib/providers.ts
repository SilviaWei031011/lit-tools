import { mergePapers, normalizeDoi, safeUrl } from './research.ts';
import type { Paper, Source, SourceReport, SearchResponse, SearchInput } from './research.ts';
type Json = Record<string, unknown>;
export type ApiConfig = { OPENALEX_API_KEY?: string; CROSSREF_MAILTO?: string; S2_API_KEY?: string };
const LIMIT = 100;
const plain = (s: unknown): string => (typeof s === 'string' || typeof s === 'number' ? String(s) : '').replace(/<[^>]*>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim().slice(0, 3000);
const year = (n: unknown): number | null => typeof n === 'number' && Number.isInteger(n) && n >= 1000 && n <= new Date().getFullYear() + 1 ? n : null;
const bool = (v: unknown): boolean | null => typeof v === 'boolean' ? v : null;
const array = (v: unknown): unknown[] => Array.isArray(v) ? v : [];
const obj = (v: unknown): Json => v !== null && typeof v === "object" && !Array.isArray(v) ? v as Json : {};
const dateYear = (v: unknown) => year(array(array(obj(v)["date-parts"])[0])[0]);
export function parsePaper(source: Source, item: Json, index: number): Paper {
  let title = '', authors: string[] = [], pubYear: number | null = null, venue = '', doi = '', url = '', isOa: boolean | null = null;
  if (source === 'crossref') {
    title = plain(array(item.title)[0]);
    authors = array(item.author).map(obj).map(a=>plain([a.given, a.family].filter(Boolean).join(' ') || a.name)).filter(Boolean);
    pubYear = dateYear(item.published) ?? dateYear(item['published-print']) ?? dateYear(item['published-online']);
    venue = plain(array(item['container-title'])[0]); doi = normalizeDoi(item.DOI);
    url = doi ? safeUrl('https://doi.org/'+doi) : safeUrl(item.URL);
  } else if (source === 'openalex') {
    title = plain(item.title || item.display_name); authors = array(item.authorships).map(obj).map(a=>plain(obj(a.author).display_name)).filter(Boolean);
    pubYear = year(item.publication_year); venue = plain(obj(obj(item.primary_location).source).display_name); doi = normalizeDoi(item.doi);
    url = safeUrl(item.id); isOa = bool(obj(item.open_access).is_oa);
  } else {
    title = plain(item.title); authors = array(item.authors).map(obj).map(a=>plain(a.name)).filter(Boolean); pubYear = year(item.year);
    venue = plain(item.venue); doi = normalizeDoi(obj(item.externalIds).DOI); url = safeUrl(item.url); isOa = bool(item.isOpenAccess);
  }
  return {id: `${source}:${plain(item.id || item.paperId || doi || index)}`, title, authors: authors.slice(0,100), year: pubYear, venue, doi, url, isOa, type: plain(item.type), sources: [source], links: url ? [{source, url}] : []};
}
export async function fetchSource(source: Source, query: string, config: ApiConfig, fetcher: typeof fetch): Promise<{records: Paper[]; report: SourceReport}> {
  const headers: Record<string, string> = {'Accept':'application/json', 'User-Agent':'LitTools/0.2 (https://github.com/SilviaWei031011/lit-tools)'};
  let endpoint: URL;
  if (source === 'openalex') {
    endpoint = new URL('https://api.openalex.org/works');
    endpoint.search = new URLSearchParams({search: query, per_page: String(LIMIT), select: 'id,title,authorships,publication_year,primary_location,doi,open_access,type'}).toString();
    if (config.OPENALEX_API_KEY) headers.Authorization = `Bearer ${config.OPENALEX_API_KEY}`;
  } else if (source === 'crossref') {
    endpoint = new URL('https://api.crossref.org/works');
    endpoint.search = new URLSearchParams({'query.bibliographic':query, rows:String(LIMIT), select:'DOI,title,author,published,published-print,published-online,container-title,type,URL'}).toString();
    if (config.CROSSREF_MAILTO) endpoint.searchParams.set('mailto', config.CROSSREF_MAILTO);
  } else {
    endpoint = new URL('https://api.semanticscholar.org/graph/v1/paper/search');
    endpoint.search = new URLSearchParams({query,limit:String(LIMIT),fields:'title,authors,year,venue,externalIds,isOpenAccess,url'}).toString();
    if (config.S2_API_KEY) headers['x-api-key'] = config.S2_API_KEY;
  }
  try {
    const response = await fetcher(endpoint, {headers, signal:AbortSignal.timeout(18000)});
    if (!response.ok) {
      const message = response.status === 429 ? '来源限流，请稍后重试或到原站检索。' : [401,403].includes(response.status) ? '来源暂不允许当前访问，请到原站检索。' : `来源暂不可用（HTTP ${response.status}）。`;
      return {records:[],report:{source,status:'error',fetched:0,total:null,message,limit:LIMIT}};
    }
    const data = await response.json() as Json;
    const items = source === 'crossref' ? obj(data.message).items : source === 'openalex' ? data.results : data.data;
    if (!Array.isArray(items)) throw new Error('Invalid upstream payload');
    const totalRaw = source === 'crossref' ? obj(data.message)['total-results'] : source === 'openalex' ? obj(data.meta).count : data.total;
    const total = typeof totalRaw === 'number' && totalRaw >= 0 ? totalRaw : null;
    const records = items.slice(0, LIMIT).filter(i=>i && typeof i === 'object').map((item,i)=>parsePaper(source,obj(item),i));
    return {records,report:{source,status:'ok',fetched:records.length,total,limit:LIMIT,message:records.length ? '已取回相关性排序的候选题录' : '本次查询未返回题录'}};
  } catch {
    return {records:[],report:{source,status:'error',fetched:0,total:null,message:'连接超时或来源返回异常，请稍后重试。',limit:LIMIT}};
  }
}
export async function searchProviders(input: SearchInput, config: ApiConfig = {}, fetcher: typeof fetch = fetch): Promise<SearchResponse> {
  const responses = await Promise.all(input.sources.map(s=>fetchSource(s,input.query,config,fetcher)));
  const all = responses.flatMap(r=>r.records), records=mergePapers(all);
  return {query:input.query,records,reports:responses.map(r=>r.report),retrievedAt:new Date().toISOString(),rawCount:all.length,duplicateCount:all.length-records.length};
}
