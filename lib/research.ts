export const API_SOURCE_NAMES = {
  crossref: 'Crossref',
  openaire: 'OpenAIRE',
  doaj: 'DOAJ',
  openalex: 'OpenAlex',
  semantic_scholar: 'Semantic Scholar',
} as const;
export const SOURCE_NAMES = {
  ...API_SOURCE_NAMES,
  imported: '手动导入',
} as const;
export type ApiSource = keyof typeof API_SOURCE_NAMES;
export type Source = keyof typeof SOURCE_NAMES;
export const PAGE_SIZE = 50;
export type Paper = {
  id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string;
  url: string;
  isOa: boolean | null;
  type: string;
  sources: Source[];
  links: { source: Source; url: string }[];
  rights?: string[];
};
export type Cursor = {
  source: ApiSource;
  variant: number;
  token: string;
  seen: number;
};
export type SourceReport = {
  key: string;
  source: ApiSource;
  variant: number;
  query: string;
  status: 'ok' | 'error';
  fetched: number;
  seen: number;
  total: number | null;
  message: string;
  limit: number;
  next: Cursor | null;
  retry: Cursor;
  capped: boolean;
  order: string;
};
export type SearchInput = {
  query: string;
  work?: string;
  topic?: string;
  aliases?: string[];
  yearFrom?: number;
  yearTo?: number;
  sources: ApiSource[];
  cursor?: Cursor;
};
export type SearchResponse = {
  query: string;
  input: SearchInput;
  records: Paper[];
  reports: SourceReport[];
  retrievedAt: string;
  rawCount: number;
  duplicateCount: number;
};
const clean = (s: string) => s.trim().replace(/\s+/g, ' ');
export function variants(input: SearchInput): string[] {
  return [
    [input.query, input.work, input.topic].filter(Boolean).join(' '),
    ...(input.aliases || []).map((q) =>
      [q, input.topic].filter(Boolean).join(' '),
    ),
  ];
}
export function validateSearch(value: unknown): SearchInput {
  if (!value || typeof value !== 'object') throw new Error('请输入检索词。');
  const v = value as Record<string, unknown>;
  if (
    typeof v.query !== 'string' ||
    !clean(v.query) ||
    clean(v.query).length > 200
  )
    throw new Error('作家或作品须为 1–200 个字符。');
  if (
    !Array.isArray(v.sources) ||
    !v.sources.length ||
    v.sources.length > 5 ||
    v.sources.some(
      (s) => typeof s !== 'string' || !Object.hasOwn(API_SOURCE_NAMES, s),
    )
  )
    throw new Error('请选择至少一个有效的自动检索来源。');
  const input: SearchInput = {
    query: clean(v.query),
    sources: [...new Set(v.sources)] as ApiSource[],
  };
  for (const field of ['work', 'topic'] as const) {
    if (v[field] !== undefined && v[field] !== '') {
      if (typeof v[field] !== 'string' || (v[field] as string).length > 150)
        throw new Error('作品或选题不能超过 150 字。');
      input[field] = clean(v[field] as string);
    }
  }
  if (v.aliases !== undefined) {
    if (
      !Array.isArray(v.aliases) ||
      v.aliases.length > 2 ||
      v.aliases.some(
        (a) => typeof a !== 'string' || !clean(a) || a.length > 200,
      )
    )
      throw new Error('最多添加两个有效的替代检索词。');
    input.aliases = [...new Set((v.aliases as string[]).map(clean))].filter(
      (a) => a !== input.query,
    );
  }
  for (const field of ['yearFrom', 'yearTo'] as const) {
    if (v[field] !== undefined) {
      if (
        typeof v[field] !== 'number' ||
        !Number.isInteger(v[field]) ||
        (v[field] as number) < 1000 ||
        (v[field] as number) > new Date().getFullYear() + 1
      )
        throw new Error('请输入有效的发表年份。');
      input[field] = v[field] as number;
    }
  }
  if (input.yearFrom && input.yearTo && input.yearFrom > input.yearTo)
    throw new Error('起始年份不能晚于结束年份。');
  if (v.cursor !== undefined) {
    const c = v.cursor as Cursor;
    if (
      !c ||
      !input.sources.includes(c.source) ||
      !Number.isInteger(c.variant) ||
      c.variant < 0 ||
      c.variant >= variants(input).length ||
      typeof c.token !== 'string' ||
      c.token.length > 12000 ||
      !Number.isInteger(c.seen) ||
      c.seen < 0 ||
      c.seen > 1000000
    )
      throw new Error('续查位置无效，请重新检索。');
    input.cursor = {
      source: c.source,
      variant: c.variant,
      token: c.token,
      seen: c.seen,
    };
  }
  return input;
}
export function normalizeDoi(value: unknown): string {
  return (typeof value === 'string' ? value : '')
    .trim()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '')
    .toLowerCase();
}
export function safeUrl(value: unknown): string {
  try {
    const url = new URL(typeof value === 'string' ? value : '');
    return ['http:', 'https:'].includes(url.protocol) &&
      !url.username &&
      !url.password
      ? url.href
      : '';
  } catch {
    return '';
  }
}
const normalized = (value: string) =>
  value
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '');
export function isPossiblePrimary(paper: Paper, input: SearchInput): boolean {
  const names = [input.query, ...(input.aliases || [])]
    .map(normalized)
    .filter((s) => s.length > 2);
  return paper.authors.some((a) => names.includes(normalized(a)));
}
export function mergePapers(records: Paper[]): Paper[] {
  const output: Paper[] = [];
  const doiIndex = new Map<string, Paper>();
  const titleIndex = new Map<string, Paper[]>();
  for (const original of records) {
    const record = {
      ...original,
      doi: normalizeDoi(original.doi),
      sources: [...original.sources],
      links: [...original.links],
      rights: [...(original.rights || [])],
    };
    const key =
      record.year !== null && record.authors.length && normalized(record.title)
        ? [
            normalized(record.title),
            record.year,
            normalized(record.authors[0]),
          ].join('|')
        : '';
    const match =
      (record.doi ? doiIndex.get(record.doi) : undefined) ||
      (key
        ? titleIndex
            .get(key)
            ?.find((p) => !p.doi || !record.doi || p.doi === record.doi)
        : undefined);
    if (!match) {
      output.push(record);
      if (record.doi) doiIndex.set(record.doi, record);
      if (key) titleIndex.set(key, [...(titleIndex.get(key) || []), record]);
      continue;
    }
    match.sources = [...new Set([...match.sources, ...record.sources])];
    match.rights = [...new Set([...(match.rights || []), ...record.rights])];
    for (const link of record.links)
      if (
        !match.links.some((l) => l.source === link.source && l.url === link.url)
      )
        match.links.push(link);
    for (const field of ['doi', 'venue', 'url', 'title', 'type'] as const)
      if (!match[field]) match[field] = record[field];
    if (match.year === null) match.year = record.year;
    if (match.isOa === null) match.isOa = record.isOa;
    if (!match.authors.length) match.authors = record.authors;
    if (match.doi) doiIndex.set(match.doi, match);
    const completedKey =
      match.year !== null && match.authors.length && normalized(match.title)
        ? [
            normalized(match.title),
            match.year,
            normalized(match.authors[0]),
          ].join('|')
        : '';
    if (completedKey && !titleIndex.get(completedKey)?.includes(match))
      titleIndex.set(completedKey, [
        ...(titleIndex.get(completedKey) || []),
        match,
      ]);
  }
  return output;
}
export function appendResults(
  previous: SearchResponse,
  next: SearchResponse,
): SearchResponse {
  const records = mergePapers([...previous.records, ...next.records]);
  const reports = [...previous.reports];
  for (const report of next.reports) {
    const i = reports.findIndex((r) => r.key === report.key);
    if (i >= 0)
      reports[i] =
        report.status === 'error'
          ? { ...report, total: reports[i].total }
          : report;
    else reports.push(report);
  }
  const rawCount = previous.rawCount + next.rawCount;
  return {
    ...previous,
    records,
    reports,
    retrievedAt: next.retrievedAt,
    rawCount,
    duplicateCount: rawCount - records.length,
  };
}
export function csvCell(value: unknown): string {
  let text = Array.isArray(value)
    ? value.join('; ')
    : typeof value === 'string'
      ? value
      : value == null
        ? ''
        : JSON.stringify(value);
  if (/^[\t\r\n]/.test(text) || /^[\s]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function exportCsv(records: Paper[]): string {
  const keys = [
    'title',
    'authors',
    'year',
    'venue',
    'doi',
    'url',
    'isOa',
    'sources',
    'rights',
  ] as const;
  return (
    '\ufeff' +
    [
      keys.map(csvCell).join(','),
      ...records.map((r) => keys.map((k) => csvCell(r[k])).join(',')),
    ].join('\r\n')
  );
}
export function sampleSummary(records: Paper[]) {
  const years: Record<string, number> = {},
    venues: Record<string, number> = {};
  for (const r of records) {
    if (r.year !== null) years[r.year] = (years[r.year] || 0) + 1;
    if (r.venue) venues[r.venue] = (venues[r.venue] || 0) + 1;
  }
  return {
    years: Object.entries(years).sort((a, b) => Number(a[0]) - Number(b[0])),
    venues: Object.entries(venues)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5),
    knownOa: records.filter((r) => r.isOa === true).length,
  };
}
