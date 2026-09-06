import { mergePapers, normalizeDoi, safeUrl } from './research.ts';
import type { Paper } from './research.ts';
const tidy = (s: string) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 3000);
const pubYear = (s: string): number | null => {
  const n = Number(s.match(/\b(1\d{3}|2\d{3})\b/)?.[1]);
  return n >= 1000 && n <= new Date().getFullYear() + 1 ? n : null;
};
function record(fields: Record<string, string[]>, index: number): Paper {
  const get = (...keys: string[]) =>
    keys.map((k) => fields[k]?.[0]).find(Boolean) || '';
  const title = tidy(get('TI', 'T1', 'title'));
  const doi = normalizeDoi(tidy(get('DO', 'doi')));
  const url =
    safeUrl(get('UR', 'url')) || (doi ? safeUrl('https://doi.org/' + doi) : '');
  const rawAuthors =
    fields.AU || fields.A1 || fields.author?.[0]?.split(/\s+and\s+/i) || [];
  const authors = rawAuthors
    .map((a) => {
      const name = tidy(a),
        parts = name.split(',').map((s) => s.trim());
      return parts.length === 2 ? `${parts[1]} ${parts[0]}` : name;
    })
    .filter(Boolean);
  return {
    id: `imported:${index}:${doi || JSON.stringify([title, authors, pubYear(get('PY', 'Y1', 'DA', 'year', 'date')), tidy(get('JO', 'JF', 'T2', 'journal', 'booktitle'))])}`,
    title,
    authors,
    year: pubYear(get('PY', 'Y1', 'DA', 'year', 'date')),
    venue: tidy(get('JO', 'JF', 'T2', 'journal', 'booktitle')),
    doi,
    url,
    isOa: null,
    type: tidy(get('TY', 'entrytype')),
    sources: ['imported'],
    links: url ? [{ source: 'imported', url }] : [],
    rights: [
      'User-imported bibliographic metadata; original source terms apply.',
      ...[
        ...(fields.N1 || []),
        ...(fields.note || []),
        ...(fields.copyright || []),
        ...(fields.license || []),
        ...(fields.rights || []),
      ]
        .filter((s) =>
          /license|copyright|creative commons|CC BY|CC0|OpenAIRE|许可|版权|署名/i.test(
            s,
          ),
        )
        .slice(0, 20)
        .map(tidy),
    ],
  };
}
function parseRis(text: string): Paper[] {
  const papers: Paper[] = [];
  let fields: Record<string, string[]> = {};
  let tag = '';
  const flush = () => {
    if (Object.keys(fields).length) {
      const p = record(fields, papers.length);
      if (p.title) papers.push(p);
    }
    fields = {};
    tag = '';
  };
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9]{2})\s{2}-\s?(.*)$/);
    if (m) {
      if (m[1] === 'TY') flush();
      if (m[1] === 'ER') {
        flush();
        continue;
      }
      tag = m[1];
      (fields[tag] ??= []).push(m[2]);
    } else if (tag && line.trim()) {
      const a = fields[tag];
      a[a.length - 1] += ' ' + line.trim();
    }
  }
  flush();
  return papers;
}
// Bounded, non-evaluating parser for normal BibTeX/BibLaTeX exports. No TeX execution or string-macro expansion.
function parseBib(text: string): Paper[] {
  const papers: Paper[] = [];
  const head = /@(\w+)\s*([{(])/g;
  let m: RegExpExecArray | null;
  while ((m = head.exec(text))) {
    let i = head.lastIndex,
      depth = m[2] === '{' ? 1 : 0,
      quoted = false;
    const start = i;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === '\\') {
        i++;
        continue;
      }
      if (c === '"' && depth <= (m[2] === '{' ? 1 : 0)) quoted = !quoted;
      if (quoted) continue;
      if (c === '{') depth++;
      if (c === '}') depth--;
      if (
        (m[2] === '{' && depth === 0) ||
        (m[2] === '(' && c === ')' && depth === 0)
      )
        break;
    }
    if (i === text.length)
      throw new Error('BibTeX 括号未闭合，请使用数据库导出的完整文件。');
    head.lastIndex = i + 1;
    if (['comment', 'preamble', 'string'].includes(m[1].toLowerCase()))
      continue;
    const body = text.slice(start, i);
    let pos = body.indexOf(',') + 1;
    if (pos === 0) continue;
    const fields: Record<string, string[]> = { entrytype: [m[1]] };
    while (pos < body.length) {
      const match = body.slice(pos).match(/^\s*,?\s*([\w-]+)\s*=\s*/);
      if (!match) break;
      const key = match[1].toLowerCase();
      pos += match[0].length;
      let value = '';
      if (body[pos] === '{') {
        pos++;
        let level = 1;
        while (pos < body.length && level) {
          const c = body[pos++];
          if (c === '\\' && pos < body.length) {
            value += c + body[pos++];
            continue;
          }
          if (c === '{') level++;
          if (c === '}') level--;
          if (level) value += c;
        }
      } else if (body[pos] === '"') {
        pos++;
        while (pos < body.length) {
          const c = body[pos++];
          if (c === '\\' && pos < body.length) {
            value += c + body[pos++];
            continue;
          }
          if (c === '"') break;
          value += c;
        }
      } else {
        const end = body.indexOf(',', pos);
        value = body.slice(pos, end < 0 ? body.length : end).trim();
        pos = end < 0 ? body.length : end;
      }
      if (
        [
          'title',
          'author',
          'year',
          'date',
          'journal',
          'booktitle',
          'doi',
          'url',
          'note',
          'copyright',
          'license',
          'rights',
        ].includes(key)
      )
        fields[key] = [value];
    }
    const paper = record(fields, papers.length);
    if (paper.title) papers.push(paper);
  }
  return papers;
}
export function importBibliography(text: string): {
  records: Paper[];
  parsed: number;
  duplicates: number;
} {
  if (new TextEncoder().encode(text).length > 2_000_000)
    throw new Error('题录文件不能超过 2 MB。');
  const content = text.replace(/^\ufeff/, '');
  const papers = /^TY\s{2}-/m.test(content)
    ? parseRis(content)
    : parseBib(content);
  if (!papers.length)
    throw new Error(
      '未识别到带题名的 RIS 或 BibTeX 题录。请从原站导出引用文件。',
    );
  if (papers.length > 2000)
    throw new Error('一次最多导入 2,000 条题录，请拆分文件。');
  const records = mergePapers(papers);
  return {
    records,
    parsed: papers.length,
    duplicates: papers.length - records.length,
  };
}
export function exportRis(records: Paper[]): string {
  const line = (s: string) => s.replace(/[\r\n]/g, ' ');
  return records
    .map((p) =>
      [
        'TY  - GEN',
        `TI  - ${line(p.title)}`,
        ...p.authors.map((a) => `AU  - ${line(a)}`),
        p.year ? `PY  - ${p.year}` : '',
        p.venue ? `T2  - ${line(p.venue)}` : '',
        p.doi ? `DO  - ${line(p.doi)}` : '',
        p.url ? `UR  - ${line(p.url)}` : '',
        ...(p.rights || []).map((r) => `N1  - ${line(r)}`),
        'ER  -',
      ]
        .filter(Boolean)
        .join('\r\n'),
    )
    .join('\r\n\r\n');
}
