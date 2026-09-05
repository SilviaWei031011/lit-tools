export const SOURCE_NAMES = { openalex: 'OpenAlex', crossref: 'Crossref', semantic_scholar: 'Semantic Scholar' } as const;
export type Source = keyof typeof SOURCE_NAMES;
export type Paper = {
  id: string; title: string; authors: string[]; year: number | null; venue: string;
  doi: string; url: string; isOa: boolean | null; type: string;
  sources: Source[]; links: { source: Source; url: string }[];
};
export type SourceReport = { source: Source; status: 'ok' | 'error'; fetched: number; total: number | null; message: string; limit: number };
export type SearchResponse = { query: string; records: Paper[]; reports: SourceReport[]; retrievedAt: string; rawCount: number; duplicateCount: number };
export type SearchInput = { query: string; sources: Source[] };
export function validateSearch(value: unknown): SearchInput {
  if (!value || typeof value !== 'object') throw new Error('请输入检索词。');
  const input = value as Record<string, unknown>;
  if (typeof input.query !== 'string' || !input.query.trim() || input.query.trim().length > 200) throw new Error('检索词须为 1–200 个字符。');
  if (!Array.isArray(input.sources) || !input.sources.length || input.sources.length > 3 || input.sources.some(s => typeof s !== 'string' || !Object.hasOwn(SOURCE_NAMES, s))) throw new Error('请选择至少一个有效的文献来源。');
  return {query: input.query.trim().replace(/\s+/g, ' '), sources: [...new Set(input.sources)] as Source[]};
}
export function normalizeDoi(value: unknown): string {
  return (typeof value === 'string' ? value : '').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '').toLowerCase();
}
export function safeUrl(value: unknown): string {
  try { const url = new URL(typeof value === 'string' ? value : ''); return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : ''; } catch { return ''; }
}
const normalized = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
export function mergePapers(records: Paper[]): Paper[] {
  const output: Paper[] = [];
  for (const original of records) {
    const record = {...original, doi: normalizeDoi(original.doi), sources: [...original.sources], links: [...original.links]};
    const match = output.find(p => {
      if (p.doi && record.doi) return p.doi === record.doi;
      return record.year !== null && record.year === p.year && record.authors.length > 0 && p.authors.length > 0 && normalized(record.title).length > 0 && normalized(record.title) === normalized(p.title) && normalized(record.authors[0]) === normalized(p.authors[0]);
    });
    if (!match) { output.push(record); continue; }
    match.sources = [...new Set([...match.sources, ...record.sources])];
    for (const link of record.links) if (!match.links.some(l => l.source === link.source && l.url === link.url)) match.links.push(link);
    if (!match.doi) match.doi = record.doi;
    if (!match.venue) match.venue = record.venue;
    if (!match.url) match.url = record.url;
    if (match.year === null) match.year = record.year;
    if (match.isOa === null) match.isOa = record.isOa;
    if (!match.authors.length) match.authors = record.authors;
  }
  return output;
}
export function csvCell(value: unknown): string {
  let text = Array.isArray(value) ? value.join('; ') : (typeof value === 'string' ? value : value == null ? '' : JSON.stringify(value));
  if (/^[\t\r\n]/.test(text) || /^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCsv(records: Paper[]): string {
  const keys = ['title', 'authors', 'year', 'venue', 'doi', 'url', 'isOa', 'sources'] as const;
  return '\ufeff' + [keys.map(csvCell).join(','), ...records.map(r => keys.map(k => csvCell(r[k])).join(','))].join('\r\n');
}
export function sampleSummary(records: Paper[]) {
  const years: Record<string, number> = {};
  const venues: Record<string, number> = {};
  for (const r of records) {
    if (r.year !== null) years[r.year] = (years[r.year] || 0) + 1;
    if (r.venue) venues[r.venue] = (venues[r.venue] || 0) + 1;
  }
  return {years: Object.entries(years).sort((a,b) => Number(a[0])-Number(b[0])), venues: Object.entries(venues).sort((a,b) => b[1]-a[1]).slice(0, 5), knownOa: records.filter(r=>r.isOa === true).length};
}
