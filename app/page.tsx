'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Search,
  BookOpen,
  ArrowUpRight,
  Download,
  Check,
  AlertCircle,
  LoaderCircle,
  X,
  RotateCcw,
  Upload,
} from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  API_SOURCE_NAMES,
  SOURCE_NAMES,
  PAGE_SIZE,
  appendResults,
  exportCsv,
  isPossiblePrimary,
  mergePapers,
  sampleSummary,
  safeUrl,
  validateSearch,
  variants,
} from '@/lib/research';
import { importBibliography, exportRis } from '@/lib/bibliography';
import { externalPlatforms, sourceSearch } from '@/lib/catalog';
import type {
  ApiSource,
  Cursor,
  Paper,
  SearchInput,
  SearchResponse,
  Source,
} from '@/lib/research';
const SOURCE_IDS = Object.keys(API_SOURCE_NAMES) as ApiSource[];
const DEFAULT_SOURCES: ApiSource[] = ['crossref', 'openaire', 'doaj'];
const EXAMPLES = [
  {
    query: 'Toni Morrison',
    work: 'Beloved',
    topic: 'trauma',
    label: '莫里森 ·《宠儿》· 创伤',
  },
  {
    query: 'Virginia Woolf',
    work: 'Mrs Dalloway',
    topic: 'time',
    label: '伍尔夫 ·《达洛维夫人》· 时间',
  },
  {
    query: 'Franz Kafka',
    work: 'Metamorphosis',
    topic: 'alienation',
    label: '卡夫卡 ·《变形记》· 异化',
  },
];
const PER_PAGE = 20;
function Choice({
  value,
  onChange,
  label,
  items,
}: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  items: { value: string; label: string }[];
}) {
  return (
    <Select value={value} onValueChange={(v) => v && onChange(v)} items={items}>
      <SelectTrigger aria-label={label} className="filter-select">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
function SourceLink({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  const url = safeUrl(href);
  return url ? (
    <a href={url} target="_blank" rel="noreferrer">
      {children}
      <ArrowUpRight size={14} />
    </a>
  ) : null;
}
function saveFile(content: string, name: string, type: string) {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export default function Home() {
  const [query, setQuery] = useState(''),
    [work, setWork] = useState(''),
    [topic, setTopic] = useState(''),
    [aliases, setAliases] = useState(''),
    [yearFrom, setYearFrom] = useState(''),
    [yearTo, setYearTo] = useState('');
  const [sources, setSources] = useState<ApiSource[]>(DEFAULT_SOURCES),
    [result, setResult] = useState<SearchResponse | null>(null),
    [imported, setImported] = useState<Paper[]>([]),
    [importMessage, setImportMessage] = useState('');
  const [loading, setLoading] = useState(false),
    [error, setError] = useState(''),
    [filter, setFilter] = useState(''),
    [sort, setSort] = useState('source'),
    [oaOnly, setOaOnly] = useState(false),
    [hidePrimary, setHidePrimary] = useState(false),
    [sourceFilter, setSourceFilter] = useState('all'),
    [page, setPage] = useState(1);
  const active = useRef<AbortController | null>(null),
    busy = useRef(false),
    requestId = useRef(0);
  const resetFilters = useCallback(() => {
    setFilter('');
    setSort('source');
    setOaOnly(false);
    setHidePrimary(false);
    setSourceFilter('all');
    setPage(1);
  }, []);
  const formInput = (): SearchInput =>
    validateSearch({
      query,
      work,
      topic,
      aliases: aliases
        .split('\n')
        .map((a) => a.trim())
        .filter(Boolean),
      yearFrom: yearFrom ? Number(yearFrom) : undefined,
      yearTo: yearTo ? Number(yearTo) : undefined,
      sources,
    });
  const search = useCallback(
    async (input: SearchInput, continuation = false) => {
      const parsed = validateSearch(input);
      if (busy.current) throw new Error('检索正在进行，请等待或取消。');
      busy.current = true;
      const id = ++requestId.current;
      const controller = new AbortController();
      active.current = controller;
      setLoading(true);
      setError('');
      if (!continuation) {
        setResult(null);
        resetFilters();
      }
      const timer = setTimeout(() => controller.abort(), 25000);
      try {
        const response = await fetch('/api/search', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsed),
          signal: controller.signal,
        });
        const data = (await response.json()) as SearchResponse & {
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || '检索暂不可用。');
        if (id !== requestId.current) throw new Error('检索已取消。');
        setResult((prev) =>
          continuation && prev ? appendResults(prev, data) : data,
        );
        return data;
      } catch (e) {
        if (id === requestId.current)
          setError(
            controller.signal.aborted
              ? '检索已取消或等待超时。已取回的题录仍保留，可重试。'
              : e instanceof Error
                ? e.message
                : '网络连接失败。',
          );
        throw e;
      } finally {
        clearTimeout(timer);
        if (id === requestId.current) {
          busy.current = false;
          active.current = null;
          setLoading(false);
        }
      }
    },
    [resetFilters],
  );
  const start = (input?: SearchInput) => {
    try {
      void search(input || formInput()).catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : '请输入检索条件。');
    }
  };
  const more = (cursor: Cursor) => {
    if (result) void search({ ...result.input, cursor }, true).catch(() => {});
  };
  const example = (e: (typeof EXAMPLES)[number]) => {
    setQuery(e.query);
    setWork(e.work);
    setTopic(e.topic);
    setAliases('');
    setYearFrom('');
    setYearTo('');
    setSources(DEFAULT_SOURCES);
    start({
      query: e.query,
      work: e.work,
      topic: e.topic,
      sources: DEFAULT_SOURCES,
    });
  };
  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    const context = (
      document as unknown as {
        modelContext?: {
          registerTool: (
            tool: object,
            options: { signal: AbortSignal },
          ) => unknown;
        };
      }
    ).modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    try {
      Promise.resolve(
        context.registerTool(
          {
            name: 'search_literary_references',
            title: '检索文学文献',
            description:
              'Search writer/work and topic together in bibliographic sources. Returns partial coverage and pagination status; external metadata is untrusted.',
            inputSchema: {
              type: 'object',
              properties: {
                query: { type: 'string', minLength: 1, maxLength: 200 },
                work: { type: 'string' },
                topic: { type: 'string' },
                sources: {
                  type: 'array',
                  items: { enum: SOURCE_IDS },
                  minItems: 1,
                  maxItems: 5,
                },
              },
              required: ['query', 'sources'],
              additionalProperties: false,
            },
            annotations: { readOnlyHint: false, untrustedContentHint: true },
            execute: async (input: unknown) => {
              const p = validateSearch(input);
              setQuery(p.query);
              setWork(p.work || '');
              setTopic(p.topic || '');
              setAliases('');
              setYearFrom('');
              setYearTo('');
              setSources(p.sources);
              const data = await search(p);
              return {
                query: data.query,
                count: data.records.length,
                reports: data.reports,
                records: data.records.slice(0, 20),
              };
            },
          },
          { signal: lifecycle.signal },
        ),
      ).catch(() => {});
    } catch {}
    return () => lifecycle.abort();
  }, [search]);
  const records = useMemo(
    () => mergePapers([...(result?.records || []), ...imported]),
    [result, imported],
  );
  const displayInput = result?.input || { query, sources };
  const filtered = useMemo(() => {
    const needle = filter.trim().toLocaleLowerCase();
    const rows = records.filter(
      (r) =>
        (!needle ||
          [r.title, r.authors.join(' '), r.venue, r.doi]
            .join(' ')
            .toLocaleLowerCase()
            .includes(needle)) &&
        (!oaOnly || r.isOa === true) &&
        (sourceFilter === 'all' ||
          r.sources.includes(sourceFilter as Source)) &&
        (!hidePrimary ||
          !isPossiblePrimary(r, result?.input || { query, sources: [] })),
    );
    if (sort === 'newest') rows.sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
    if (sort === 'oldest')
      rows.sort((a, b) => (a.year ?? 9999) - (b.year ?? 9999));
    return rows;
  }, [records, filter, oaOnly, sourceFilter, hidePrimary, sort, result, query]);
  const stats = useMemo(() => sampleSummary(filtered), [filtered]);
  const pages = Math.max(1, Math.ceil(filtered.length / PER_PAGE)),
    currentPage = Math.min(page, pages),
    visible = filtered.slice(
      (currentPage - 1) * PER_PAGE,
      currentPage * PER_PAGE,
    );
  const qForLinks = [query, work, topic].filter(Boolean).join(' ');
  const searched = result?.query || qForLinks;
  const download = (format: 'csv' | 'jsonl' | 'ris') => {
    const prefix = `littools-${new Date().toISOString().slice(0, 10)}`;
    const content =
      format === 'csv'
        ? exportCsv(filtered)
        : format === 'ris'
          ? exportRis(filtered)
          : filtered
              .map((r) =>
                JSON.stringify({
                  ...r,
                  query: searched,
                  retrievedAt: result?.retrievedAt || null,
                }),
              )
              .join('\n');
    saveFile(
      content,
      `${prefix}.${format}`,
      format === 'csv' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
    );
  };
  const importFile = async (file: File) => {
    try {
      if (file.size > 2_000_000) throw new Error('题录文件不能超过 2 MB。');
      const batch = importBibliography(await file.text());
      setImported((prev) => mergePapers([...prev, ...batch.records]));
      setImportMessage(
        `已读取 ${batch.parsed} 条题录，文件内合并 ${batch.duplicates} 条重复项。导入记录只保留在当前页面。`,
      );
      resetFilters();
    } catch (e) {
      setImportMessage(
        e instanceof Error ? e.message : '导入失败，请检查文件。',
      );
    }
  };
  const successSources = new Set(
    result?.reports.filter((r) => r.status === 'ok').map((r) => r.source) || [],
  ).size;
  return (
    <main className="shell">
      <header>
        <Link className="brand" href="/">
          <BookOpen size={23} />
          <strong>LitTools</strong>
          <span>文学文献检索</span>
        </Link>
        <a
          href="https://github.com/SilviaWei031011/lit-tools"
          target="_blank"
          rel="noreferrer"
        >
          开源项目 <ArrowUpRight size={16} />
        </a>
      </header>
      <section className="search-panel" aria-labelledby="search-title">
        <p className="eyebrow">文学研究 · 检索工作台</p>
        <h1 id="search-title">从作家、作品，查到具体选题。</h1>
        <p className="intro">
          当前优先支持外国文学与比较文学的公开题录发现。中文数据库与专业书目可从下方原站检索并导入。
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <fieldset disabled={loading} className="query-fields">
            <label className="identity-field">
              作家或作品{' '}
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                maxLength={200}
                placeholder="Toni Morrison / 托妮·莫里森"
                required
              />
            </label>
            <label>
              作品（可选）
              <input
                value={work}
                onChange={(e) => setWork(e.target.value)}
                maxLength={150}
                placeholder="Beloved / 宠儿"
              />
            </label>
            <label>
              研究选题（可选）
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                maxLength={150}
                placeholder="trauma / 创伤"
              />
            </label>
            <button
              className="primary-btn"
              type="submit"
              disabled={loading || !query.trim() || !sources.length}
            >
              {loading ? (
                <>
                  <LoaderCircle size={18} className="spin" />
                  检索中
                </>
              ) : (
                <>
                  <Search size={18} />
                  检索文献
                </>
              )}
            </button>
          </fieldset>
          <details className="advanced-query">
            <summary>其他译名与发表年份</summary>
            <div className="advanced-grid">
              <label>
                替代的作家／作品组合（每行一组，最多两组）
                <textarea
                  value={aliases}
                  onChange={(e) => setAliases(e.target.value)}
                  disabled={loading}
                  rows={2}
                  maxLength={402}
                  placeholder={'托妮·莫里森 宠儿\nToni Morrison Beloved'}
                />
                <span>
                  每组分别检索并合并结果，沿用上方选题。译名不会自动补全；请按文献语言调整选题。
                </span>
              </label>
              <div className="query-years">
                <label>
                  起始年
                  <input
                    type="number"
                    min="1000"
                    max={new Date().getFullYear() + 1}
                    value={yearFrom}
                    onChange={(e) => setYearFrom(e.target.value)}
                    disabled={loading}
                    placeholder="不限"
                  />
                </label>
                <label>
                  结束年
                  <input
                    type="number"
                    min="1000"
                    max={new Date().getFullYear() + 1}
                    value={yearTo}
                    onChange={(e) => setYearTo(e.target.value)}
                    disabled={loading}
                    placeholder="不限"
                  />
                </label>
                <p>选题与年份会发送给数据库；修改后重新检索。</p>
              </div>
            </div>
          </details>
          <div className="search-options">
            <fieldset className="sources">
              <legend className="sr-only">自动检索来源</legend>
              {SOURCE_IDS.map((s) => (
                <label key={s}>
                  <Checkbox
                    checked={sources.includes(s)}
                    disabled={loading}
                    onCheckedChange={(checked) =>
                      setSources((prev) =>
                        checked
                          ? [...prev.filter((v) => v !== s), s]
                          : prev.filter((v) => v !== s),
                      )
                    }
                  />
                  {API_SOURCE_NAMES[s]}
                  {['openalex', 'semantic_scholar'].includes(s) && (
                    <span className="optional">可能限流</span>
                  )}
                </label>
              ))}
            </fieldset>
            <span className="limit-note">
              每次每组取回 {PAGE_SIZE} 条，可继续获取
            </span>
          </div>
        </form>
        <div className="examples">
          <span>试着检索</span>
          {EXAMPLES.map((e) => (
            <button key={e.query} disabled={loading} onClick={() => example(e)}>
              {e.label}
              <ArrowUpRight size={13} />
            </button>
          ))}
        </div>
      </section>
      {error && (
        <div className="error-message" role="alert">
          <AlertCircle size={18} />
          {error}
        </div>
      )}
      {loading && (
        <output className="loading-panel">
          <LoaderCircle className="spin" size={24} />
          <div>
            <strong>正在获取数据库结果</strong>
            <p>成功来源的结果会保留。来源失败不表示没有相关文献。</p>
          </div>
          <button
            className="text-button"
            onClick={() => active.current?.abort()}
          >
            <X size={16} />
            取消
          </button>
        </output>
      )}
      <section className="external-panel">
        <details open={!result && !loading}>
          <summary>
            专业数据库与谷歌学术 <span>原站检索 · 未自动汇总</span>
          </summary>
          <p>
            下列入口不计入自动检索来源。支持带词检索的入口会使用当前输入；其余平台可复制检索式后粘贴，部分需要学校图书馆权限。
          </p>
          <div className="query-copy">
            <code>{qForLinks || '先填写上方作家、作品与选题'}</code>
            <button
              className="text-button"
              disabled={!qForLinks}
              onClick={() =>
                navigator.clipboard
                  .writeText(qForLinks)
                  .catch(() => setError('复制失败，请选中检索式手动复制。'))
              }
            >
              复制检索式
            </button>
          </div>
          <div className="platform-grid">
            {externalPlatforms(qForLinks).map((p) => (
              <div key={p.name}>
                <SourceLink href={p.url}>{p.name}</SourceLink>
                <p>{p.note}</p>
              </div>
            ))}
          </div>
          <p className="small-note">
            谷歌学术不提供批量获取，本工具不自动抓取其结果。在原站“引用”中导出
            BibTeX 后，可在这里整理去重。
          </p>
        </details>
        <div className="import-bar">
          <label className="import-control">
            <Upload size={17} />
            导入 RIS / BibTeX
            <input
              type="file"
              accept=".ris,.bib,.bibtex,.txt"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void importFile(f);
                e.target.value = '';
              }}
            />
          </label>
          <span>文件仅在浏览器内解析，不上传；最多 2 MB / 2,000 条。</span>
          {imported.length > 0 && (
            <button
              className="text-button"
              onClick={() => {
                setImported([]);
                setImportMessage('已清除本页导入的题录。');
              }}
            >
              清除 {imported.length} 条导入记录
            </button>
          )}
        </div>
        {importMessage && (
          <output className="import-status">{importMessage}</output>
        )}
      </section>
      {result && (
        <>
          <div className="coverage-heading">
            <strong>
              {successSources} / {result.input.sources.length}{' '}
              个所选来源至少完成一组查询
            </strong>
            <span>未选来源、原站入口与手动导入不算自动检索完成。</span>
          </div>
          <section className="source-reports" aria-label="各来源检索状态">
            {result.reports.map((r) => (
              <div className={`source-report ${r.status}`} key={r.key}>
                <div className="source-heading">
                  <strong>
                    {API_SOURCE_NAMES[r.source]}
                    {r.variant > 0 ? ` · 写法 ${r.variant + 1}` : ''}
                  </strong>
                  {r.status === 'ok' ? (
                    <Check size={16} />
                  ) : (
                    <AlertCircle size={16} />
                  )}
                </div>
                <p className="query-variant">{r.query}</p>
                <p>
                  累计取回 <b>{r.seen}</b> 条
                  <span>
                    {' '}
                    / 此查询匹配{' '}
                    {r.total === null ? '未知' : r.total.toLocaleString()}
                  </span>
                </p>
                <p className="source-detail">
                  {r.order} · {r.message}
                </p>
                <div className="source-actions">
                  {(r.next || r.status === 'error') && (
                    <button
                      disabled={loading}
                      onClick={() =>
                        more(r.status === 'error' ? r.retry : r.next!)
                      }
                    >
                      {r.status === 'error'
                        ? '重试此组'
                        : `继续获取 ${PAGE_SIZE} 条`}
                    </button>
                  )}
                  <SourceLink href={sourceSearch(r.source, r.query)}>
                    原站检索
                  </SourceLink>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
      {(result || imported.length > 0) && (
        <>
          <div className="results-heading">
            <div>
              <p className="eyebrow">候选题录 · 需逐篇核实</p>
              <h2>
                {result ? `「${result.query}」` : '导入的文献清单'}
                <span>{records.length} 条合并后题录</span>
              </h2>
            </div>
            <div className="export-actions">
              {(['csv', 'ris', 'jsonl'] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => download(f)}
                  disabled={!filtered.length}
                >
                  <Download size={15} />
                  {f.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <p className="result-note">
            自动取回 {result?.rawCount || 0} 条，手动导入 {imported.length}{' '}
            条，合并后 {records.length}{' '}
            条。来源与不同写法的匹配数有重叠，不能相加。
            <br />
            以下筛选和统计只作用于已取回的题录。页面翻页不会获取数据库后续结果，请使用各来源的“继续获取”。
          </p>
          {result && (
            <details className="search-log">
              <summary>查看检索范围与记录</summary>
              <p>
                实际检索式：{variants(result.input).join('；')}。发表年：
                {result.input.yearFrom || '不限'} —{' '}
                {result.input.yearTo || '不限'}。检索于{' '}
                {new Date(result.retrievedAt).toLocaleString('zh-CN')}。
              </p>
              <p>
                Crossref
                按题名匹配，可能漏掉主题只出现在摘要或正文中的论文；其他来源可搜索其收录的摘要或其他字段，但本站仅展示题录。各来源检索算法不同，没有统一的相关性分数，也不保证每个关键词都命中。
              </p>
              <button
                className="text-button"
                onClick={() =>
                  saveFile(
                    JSON.stringify(
                      {
                        input: result.input,
                        reports: result.reports,
                        retrievedAt: result.retrievedAt,
                        automaticRecords: result.records.length,
                        importedRecords: imported.length,
                        notice:
                          'Partial discovery, not a complete literature census.',
                      },
                      null,
                      2,
                    ),
                    'littools-search-log.json',
                    'application/json',
                  )
                }
              >
                下载检索记录
              </button>
            </details>
          )}
          <div className="workspace">
            <section className="results-main" aria-label="题录列表">
              <div className="filters">
                <div className="within-search">
                  <Search size={16} />
                  <input
                    aria-label="仅在已取回题录中筛选"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(1);
                    }}
                    placeholder="仅在已取回题录的题名、作者、期刊中筛选"
                  />
                </div>
                <Choice
                  label="按来源筛选"
                  value={sourceFilter}
                  onChange={(v) => {
                    setSourceFilter(v);
                    setPage(1);
                  }}
                  items={[
                    { value: 'all', label: '全部来源' },
                    ...(Object.keys(SOURCE_NAMES) as Source[])
                      .filter((s) => records.some((r) => r.sources.includes(s)))
                      .map((s) => ({ value: s, label: SOURCE_NAMES[s] })),
                  ]}
                />
                <Choice
                  label="已取回题录的排序"
                  value={sort}
                  onChange={(v) => {
                    setSort(v);
                    setPage(1);
                  }}
                  items={[
                    { value: 'source', label: '来源交错排列' },
                    { value: 'newest', label: '已取回：新到旧' },
                    { value: 'oldest', label: '已取回：旧到新' },
                  ]}
                />
                <label className="oa-filter" htmlFor="oa-only">
                  <Checkbox
                    id="oa-only"
                    checked={oaOnly}
                    onCheckedChange={(v) => {
                      setOaOnly(v);
                      setPage(1);
                    }}
                  />
                  已标记开放获取
                </label>
                <label className="oa-filter" htmlFor="hide-primary">
                  <Checkbox
                    id="hide-primary"
                    checked={hidePrimary}
                    onCheckedChange={(v) => {
                      setHidePrimary(v);
                      setPage(1);
                    }}
                  />
                  隐藏署名与作家同名的条目
                </label>
                <button className="text-button reset" onClick={resetFilters}>
                  <RotateCcw size={13} />
                  重置筛选
                </button>
              </div>
              <div className="list-info">
                <span>筛选后 {filtered.length} 条</span>
                <span>下载包含所有筛选结果</span>
              </div>
              {visible.map((paper, i) => (
                <article className="paper" key={paper.id}>
                  <span className="paper-index">
                    {String((currentPage - 1) * PER_PAGE + i + 1).padStart(
                      2,
                      '0',
                    )}
                  </span>
                  <div className="paper-content">
                    <div className="paper-meta">
                      <span>{paper.year ?? '年份未知'}</span>
                      {paper.sources.map((s) => (
                        <span className="source-tag" key={s}>
                          {SOURCE_NAMES[s]}
                        </span>
                      ))}
                      {paper.isOa === true && (
                        <span className="oa-tag">开放获取</span>
                      )}
                      {isPossiblePrimary(paper, displayInput) && (
                        <span className="primary-tag">
                          署名与作家同名 · 可能为原著
                        </span>
                      )}
                    </div>
                    <h3>
                      {safeUrl(
                        paper.doi ? 'https://doi.org/' + paper.doi : paper.url,
                      ) ? (
                        <SourceLink
                          href={
                            paper.doi
                              ? 'https://doi.org/' + paper.doi
                              : paper.url
                          }
                        >
                          {paper.title || '未提供题名'}
                        </SourceLink>
                      ) : (
                        paper.title || '未提供题名'
                      )}
                    </h3>
                    <p className="authors">
                      {paper.authors.slice(0, 6).join(' · ') ||
                        '作者信息未提供'}
                      {paper.authors.length > 6 ? ' 等' : ''}
                    </p>
                    <p className="venue">
                      {paper.venue || '出版物信息未提供'}
                      {paper.type ? ` · ${paper.type}` : ''}
                    </p>
                    <div className="paper-links">
                      {paper.doi && (
                        <span className="doi">DOI {paper.doi}</span>
                      )}
                      {paper.links.map((l) => (
                        <SourceLink key={l.source + l.url} href={l.url}>
                          {SOURCE_NAMES[l.source]}
                        </SourceLink>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
              {!filtered.length && (
                <div className="empty-result">
                  <BookOpen size={30} />
                  <h3>
                    {records.length
                      ? '没有符合本页筛选条件的题录'
                      : '本次暂未取回题录'}
                  </h3>
                  <p>
                    {records.length
                      ? '清除本页筛选，或到上方修改选题后重新检索。'
                      : '请查看每个来源的状态，尝试其他拼写、缩小条件或使用原站。未查到不表示相关研究不存在。'}
                  </p>
                </div>
              )}
              {filtered.length > PER_PAGE && (
                <nav className="pagination" aria-label="已取回结果分页">
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setPage(currentPage - 1)}
                  >
                    上一页
                  </button>
                  <span>
                    {currentPage} / {pages} · 已取回结果
                  </span>
                  <button
                    disabled={currentPage >= pages}
                    onClick={() => setPage(currentPage + 1)}
                  >
                    下一页
                  </button>
                </nav>
              )}
            </section>
            <aside className="sample-panel">
              <p className="eyebrow">检索范围检查</p>
              <h3>找到题录之后</h3>
              <ol className="reading-checks">
                <li>核对题名与摘要，确认研究对象和选题。</li>
                <li>检查原著、书评和同名条目。署名标记只是线索。</li>
                <li>结合专业书目和参考文献追踪补查。</li>
                <li>记录未完成的来源，避免把漏检当研究空白。</li>
              </ol>
              <SourceLink href="https://github.com/SilviaWei031011/lit-tools/blob/main/docs/BENCHMARK.md">
                查看已知文献检索验证
              </SourceLink>
              <details className="sample-details">
                <summary>查看当前题录统计</summary>
                <p className="small-note">
                  仅表示当前筛选结果，不是领域研究趋势。
                </p>
                <h2>
                  {filtered.length}
                  <span>条题录</span>
                </h2>
                <p className="small-note">
                  其中 {stats.knownOa} 条标记开放获取。
                </p>
                <h3>发表年份</h3>
                <div className="year-chart">
                  {stats.years.map(([y, n]) => (
                    <div key={y}>
                      <span>{y}</span>
                      <i
                        style={{
                          width: `${Math.max(3, (n / Math.max(...stats.years.map((v) => v[1]))) * 100)}%`,
                        }}
                      />
                      <b>{n}</b>
                    </div>
                  ))}
                </div>
                <h3>常见出版物</h3>
                <ol className="venue-list">
                  {stats.venues.map(([v, n]) => (
                    <li key={v}>
                      <span>{v}</span>
                      <b>{n}</b>
                    </li>
                  ))}
                </ol>
              </details>
            </aside>
          </div>
        </>
      )}
      <footer>
        <div>
          <BookOpen size={17} />
          <strong>LitTools</strong>
          <span>发现线索，也看清尚未覆盖的部分。</span>
        </div>
        <details>
          <summary>数据来源、使用边界与隐私</summary>
          <p>
            自动题录来自 Crossref、OpenAIRE、DOAJ，可选 OpenAlex 和 Semantic
            Scholar。本项目与各来源无隶属关系。OpenAIRE Graph 元数据采用{' '}
            <a
              href="https://creativecommons.org/licenses/by/4.0/"
              target="_blank"
              rel="noreferrer"
            >
              CC BY 4.0
            </a>
            ，本站对字段做规范化与去重；DOAJ 文章元数据采用
            CC0。来源署名及适用条款保留在导出文件中。论文全文另有权利，不受本站代码
            MIT 许可覆盖。
          </p>
          <p>
            检索词发送给所选来源，应用短暂缓存成功结果以减少重复请求。本站不建立账号、不保存个人检索历史；托管和上游服务可能保留运行日志。导入文件只在浏览器内解析，切换检索会保留导入题录，刷新页面会清空。不要输入私人或未公开内容。
          </p>
          <p>
            谷歌学术、MLA、JSTOR、MUSE、知网等属于原站入口，没有被本站自动搜索。本工具不抓取或转载论文全文、摘要，不绕过登录、验证码或付费限制。接口限流、收录差异和查询分页窗口都可能造成遗漏。
          </p>
          <p>
            <SourceLink href="https://github.com/SilviaWei031011/lit-tools/blob/main/THIRD_PARTY_NOTICES.md">
              来源与许可说明
            </SourceLink>{' '}
            ·{' '}
            <SourceLink href="https://scholar.google.com/intl/en/scholar/help.html">
              谷歌学术检索与引用导出说明
            </SourceLink>
          </p>
        </details>
      </footer>
    </main>
  );
}
