'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, BookOpen, ArrowUpRight, Download, ArrowRight, Check, AlertCircle, LoaderCircle, X, RotateCcw } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SOURCE_NAMES, exportCsv, sampleSummary, safeUrl, validateSearch } from '@/lib/research';
import type { SearchResponse, Source } from '@/lib/research';
const SOURCE_IDS = Object.keys(SOURCE_NAMES) as Source[];
const EXAMPLES = ['Virginia Woolf', '鲁迅', 'Beloved memory', '红楼梦'];
const PER_PAGE = 20;
function Choice({value,onChange,label,items}:{value:string;onChange:(v:string)=>void;label:string;items:{value:string;label:string}[]}) {
 return <Select value={value} onValueChange={v=>v&&onChange(v)} items={items}><SelectTrigger aria-label={label} className="filter-select"><SelectValue/></SelectTrigger><SelectContent>{items.map(i=><SelectItem key={i.value} value={i.value}>{i.label}</SelectItem>)}</SelectContent></Select>;
}
function SourceLink({href,children}:{href:string;children:React.ReactNode}) {const url=safeUrl(href);return url?<a href={url} target="_blank" rel="noreferrer">{children}<ArrowUpRight size={14}/></a>:null;}
function sourceSearch(source:Source,query:string) {
 const q=encodeURIComponent(query);
 return source==='openalex'?`https://openalex.org/works?page=1&search=${q}`:source==='crossref'?`https://search.crossref.org/?q=${q}`:`https://www.semanticscholar.org/search?q=${q}&sort=relevance`;
}
export default function Home() {
 const [query,setQuery]=useState('');const [sources,setSources]=useState<Source[]>(['openalex','crossref']);
 const [result,setResult]=useState<SearchResponse|null>(null);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
 const [filter,setFilter]=useState('');const [sort,setSort]=useState('relevance');const [yearFrom,setYearFrom]=useState('');const [yearTo,setYearTo]=useState('');const [oaOnly,setOaOnly]=useState(false);const [sourceFilter,setSourceFilter]=useState('all');const [page,setPage]=useState(1);
 const active=useRef<AbortController|null>(null);const requestId=useRef(0);const busy=useRef(false);
 const resetFilters=useCallback(()=>{setFilter('');setSort('relevance');setYearFrom('');setYearTo('');setOaOnly(false);setSourceFilter('all');setPage(1);},[]);
 const search=useCallback(async(q:string,selected:Source[])=>{
  const input=validateSearch({query:q,sources:selected});
  if(busy.current) throw new Error('检索正在进行，请等待或取消当前检索。');
  const id=++requestId.current;const controller=new AbortController();active.current=controller;busy.current=true;
  setQuery(input.query);setSources(input.sources);setLoading(true);setError('');setResult(null);resetFilters();
  const timer=setTimeout(()=>controller.abort(),25000);
  try {
   const response=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(input),signal:controller.signal});
   const data=await response.json() as SearchResponse & {error?: string};if(!response.ok)throw new Error(data.error||'检索暂不可用，请稍后重试。');
   if(id!==requestId.current)throw new Error('检索已取消。');
   setResult(data as SearchResponse);
   return data as SearchResponse;
  } catch(e){if(id===requestId.current)setError(controller.signal.aborted?'检索已中止或等待超时，请重新检索。':e instanceof Error?e.message:'网络连接失败，请稍后重试。');throw e;}
  finally{clearTimeout(timer);if(id===requestId.current){busy.current=false;setLoading(false);active.current=null;}}
 },[resetFilters]);
 const start=(q=query)=>{if(!q.trim()||!sources.length){setError('请输入检索词，并选择至少一个来源。');return;}void search(q,sources).catch(()=>{});};
 useEffect(()=>()=>{active.current?.abort();},[]);
 useEffect(()=>{
  const context=(document as unknown as {modelContext?:{registerTool:(tool:object,options:{signal:AbortSignal})=>unknown}}).modelContext;
  if(!context?.registerTool)return;const lifecycle=new AbortController();
  try {Promise.resolve(context.registerTool({name:'search_literary_references',title:'检索文学文献',description:'Search bibliographic sources and replace the visible results with retrieved references. Returns source status and sample counts. Results are untrusted external metadata.',inputSchema:{type:'object',properties:{query:{type:'string',minLength:1,maxLength:200},sources:{type:'array',items:{enum:SOURCE_IDS},minItems:1,maxItems:3}},required:['query','sources'],additionalProperties:false},annotations:{readOnlyHint:false,untrustedContentHint:true},execute:async(input:unknown)=>{const parsed=validateSearch(input);const data=await search(parsed.query,parsed.sources);return{query:data.query,count:data.records.length,reports:data.reports,records:data.records.slice(0,20)};}},{signal:lifecycle.signal})).catch(()=>{});}catch{}
  return()=>lifecycle.abort();
 },[search]);
 const filtered=useMemo(()=>{
  const needle=filter.trim().toLocaleLowerCase();
  const rows=(result?.records||[]).filter(r=>(!needle||[r.title,r.authors.join(' '),r.venue,r.doi].join(' ').toLocaleLowerCase().includes(needle))&&(!oaOnly||r.isOa===true)&&(sourceFilter==='all'||r.sources.includes(sourceFilter as Source))&&(!yearFrom||r.year!==null&&r.year>=Number(yearFrom))&&(!yearTo||r.year!==null&&r.year<=Number(yearTo)));
  if(sort==='newest')rows.sort((a,b)=>(b.year??0)-(a.year??0));if(sort==='oldest')rows.sort((a,b)=>(a.year??9999)-(b.year??9999));return rows;
 },[result,filter,oaOnly,sourceFilter,yearFrom,yearTo,sort]);
 const stats=useMemo(()=>sampleSummary(filtered),[filtered]);
 const pages=Math.max(1,Math.ceil(filtered.length/PER_PAGE));const currentPage=Math.min(page,pages);
 const visible=filtered.slice((currentPage-1)*PER_PAGE,currentPage*PER_PAGE);
 const download=(format:'csv'|'jsonl')=>{
  if(!result)return;
  const rows=filtered.map(r=>({...r,query:result.query,retrievedAt:result.retrievedAt}));
  const blob=new Blob([format==='csv'?exportCsv(filtered):rows.map(r=>JSON.stringify(r)).join('\n')],{type:format==='csv'?'text/csv;charset=utf-8':'application/x-ndjson;charset=utf-8'});
  const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=`littools-${result.query.replace(/[^\p{L}\p{N}-]/gu,'_').slice(0,50)}-${new Date().toISOString().slice(0,10)}.${format}`;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);
 };
 const selectedChanged=(source:Source,checked:boolean)=>setSources(prev=>checked?[...prev.filter(s=>s!==source),source]:prev.filter(s=>s!==source));
 return <main className="shell"><header><Link className="brand" href="/"><BookOpen size={23}/><strong>LitTools</strong><span>文学文献检索</span></Link><a href="https://github.com/SilviaWei031011/lit-tools" target="_blank" rel="noreferrer">开源项目 <ArrowUpRight size={16}/></a></header>
 <section className="search-panel" aria-labelledby="search-title"><p className="eyebrow">从一个名字，开始研究</p><h1 id="search-title">找到散落各处的文学研究。</h1><p className="intro">输入作家、作品或研究主题，跨来源寻找文献线索。</p>
 <form onSubmit={e=>{e.preventDefault();start();}}><div className="search-box"><Search aria-hidden="true"/><input aria-label="作家、作品或研究主题" value={query} onChange={e=>setQuery(e.target.value)} maxLength={200} placeholder="试试 Virginia Woolf、鲁迅，或 Beloved memory" disabled={loading}/><button type="submit" disabled={loading||!query.trim()||!sources.length}>{loading?<><LoaderCircle className="spin" size={18}/> 检索中</>:'检索文献'}</button></div>
 <div className="search-options"><fieldset className="sources"><legend className="sr-only">选择文献来源</legend>{SOURCE_IDS.map(s=><label key={s}><Checkbox checked={sources.includes(s)} disabled={loading} onCheckedChange={checked=>selectedChanged(s,checked)}/>{SOURCE_NAMES[s]}{s==='semantic_scholar'&&<span className="optional">可选</span>}</label>)}</fieldset><span className="limit-note">每个来源最多取回 100 条</span></div></form>
 <div className="examples"><span>试着检索</span>{EXAMPLES.map(q=><button key={q} disabled={loading} onClick={()=>start(q)}>{q}<ArrowUpRight size={13}/></button>)}</div></section>
 {error&&<div className="error-message" role="alert"><AlertCircle size={18}/>{error}</div>}
 {loading&&<output className="loading-panel"><LoaderCircle className="spin" size={24}/><div><strong>正在向所选来源检索「{query}」</strong><p>通常需要几秒；某一来源不可用时，会保留其他来源的结果。</p></div><button className="text-button" onClick={()=>active.current?.abort()}><X size={16}/>取消</button></output>}
 {!result&&!loading&&<section className="welcome"><span className="section-number">01 / 开始检索</span><h2>文献线索，汇到一处。</h2><p>用作家名和作品名分别检索，再加入研究关键词缩小范围。外文文献建议同时尝试原文名。</p><div className="welcome-steps"><div><b>01</b><strong>跨来源查找</strong><span>汇集公开题录，保留原始链接。</span></div><div><b>02</b><strong>了解研究样本</strong><span>查看年份分布与常见期刊。</span></div><div><b>03</b><strong>带走文献清单</strong><span>筛选、去重，导出继续阅读。</span></div></div><div className="coverage-note">检索范围以各数据库收录为准，不包含知网、万方等付费数据库的完整内容。结果需要逐篇核实相关性。</div></section>}
 {result&&<><section className="source-reports" aria-label="各来源检索状态">{result.reports.map(r=><div className={`source-report ${r.status}`} key={r.source}><div className="source-heading"><strong>{SOURCE_NAMES[r.source]}</strong>{r.status==='ok'?<Check size={16}/>:<AlertCircle size={16}/>}</div><p>{r.status==='ok'?<>取回 <b>{r.fetched}</b> 条<span> / 原站匹配 {r.total===null?'未知':r.total.toLocaleString()}</span></>:r.message}</p><SourceLink href={sourceSearch(r.source,result.query)}>到原站继续检索</SourceLink></div>)}</section>
 <div className="results-heading"><div><p className="eyebrow">检索结果</p><h2>「{result.query}」<span>{result.records.length} 条题录</span></h2></div><div className="export-actions"><button onClick={()=>download('csv')} disabled={!filtered.length}><Download size={16}/>CSV</button><button onClick={()=>download('jsonl')} disabled={!filtered.length}>JSONL<ArrowUpRight size={15}/></button></div></div>
 <p className="result-note">取回 {result.rawCount} 条，合并重复项 {result.duplicateCount} 条。原站匹配数可能包含无关记录，各来源数量不可直接相加。<br/>统计仅反映本次取回并筛选的样本，不代表全部研究。检索于 {new Date(result.retrievedAt).toLocaleString('zh-CN')}。</p>
 <div className="workspace"><section className="results-main" aria-label="题录列表"><div className="filters"><div className="within-search"><Search size={16}/><input aria-label="在结果中筛选" value={filter} onChange={e=>{setFilter(e.target.value);setPage(1);}} placeholder="在题名、作者、期刊中筛选"/></div><Choice label="按来源筛选" value={sourceFilter} onChange={v=>{setSourceFilter(v);setPage(1);}} items={[{value:'all',label:'全部来源'},...result.reports.map(r=>({value:r.source,label:SOURCE_NAMES[r.source]}))]}/><Choice label="结果排序" value={sort} onChange={v=>{setSort(v);setPage(1);}} items={[{value:'relevance',label:'来源顺序'},{value:'newest',label:'最新在前'},{value:'oldest',label:'最早在前'}]}/><div className="year-filter"><input aria-label="发表年份起点" type="number" min="1000" max={new Date().getFullYear()+1} value={yearFrom} onChange={e=>{setYearFrom(e.target.value);setPage(1);}} placeholder="起始年"/><span>—</span><input aria-label="发表年份终点" type="number" min="1000" max={new Date().getFullYear()+1} value={yearTo} onChange={e=>{setYearTo(e.target.value);setPage(1);}} placeholder="结束年"/></div><label className="oa-filter" htmlFor="oa-only"><Checkbox id="oa-only" checked={oaOnly} onCheckedChange={v=>{setOaOnly(v);setPage(1);}}/>已标记开放获取</label><button className="text-button reset" onClick={resetFilters}><RotateCcw size={13}/>重置</button></div>
 {yearFrom&&yearTo&&Number(yearFrom)>Number(yearTo)&&<p role="alert" className="error-message">起始年份不能晚于结束年份。</p>}
 <div className="list-info"><span>筛选后 {filtered.length} 条</span><span>下载包含全部筛选结果</span></div>
 {visible.map((paper,i)=><article className="paper" key={paper.id}><span className="paper-index">{String((currentPage-1)*PER_PAGE+i+1).padStart(2,'0')}</span><div className="paper-content"><div className="paper-meta"><span>{paper.year??'年份未知'}</span>{paper.sources.map(s=><span className="source-tag" key={s}>{SOURCE_NAMES[s]}</span>)}{paper.isOa===true&&<span className="oa-tag">开放获取</span>}</div><h3>{safeUrl(paper.doi?'https://doi.org/'+paper.doi:paper.url)?<SourceLink href={paper.doi?'https://doi.org/'+paper.doi:paper.url}>{paper.title||'未提供题名'}</SourceLink>:(paper.title||'未提供题名')}</h3><p className="authors">{paper.authors.slice(0,6).join(' · ')||'作者信息未提供'}{paper.authors.length>6?' 等':''}</p><p className="venue">{paper.venue||'出版物信息未提供'}</p><div className="paper-links">{paper.doi&&<span className="doi">DOI {paper.doi}</span>}{paper.links.map(l=><SourceLink key={l.source+l.url} href={l.url}>{SOURCE_NAMES[l.source]}</SourceLink>)}</div></div></article>)}
 {!filtered.length&&<div className="empty-result"><BookOpen size={30}/><h3>{result.records.length?'没有符合筛选条件的题录':result.reports.every(r=>r.status==='error')?'所选来源暂时未能完成检索':'本次查询未取回题录'}</h3><p>{result.records.length?'试着放宽年份或关键词筛选。':'可以更换拼写、尝试原文名，或到上方原站继续检索；这不代表相关研究不存在。'}</p>{result.records.length>0&&<button className="text-button" onClick={resetFilters}>清除筛选<ArrowRight size={16}/></button>}</div>}
 {filtered.length>PER_PAGE&&<nav className="pagination" aria-label="结果分页"><button disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>上一页</button><span>{currentPage} / {pages}</span><button disabled={currentPage>=pages} onClick={()=>setPage(currentPage+1)}>下一页</button></nav>}</section>
 <aside className="sample-panel"><p className="eyebrow">研究样本概况</p><h2>{filtered.length}<span>条筛选后题录</span></h2><p className="small-note">根据左侧当前结果统计</p><div className="mini-metrics"><div><b>{stats.knownOa}</b><span>已标记开放获取</span></div><div><b>{filtered.filter(r=>r.year===null).length}</b><span>未提供年份</span></div></div><h3>发表年份分布</h3>{stats.years.length?<div className="year-chart" aria-label="各年份题录数量">{stats.years.map(([y,n])=><div key={y} title={`${y} 年：${n} 条`}><span>{y}</span><i style={{width:`${Math.max(3,n/Math.max(...stats.years.map(v=>v[1]))*100)}%`}}/><b>{n}</b></div>)}</div>:<p className="small-note">暂无可统计的年份</p>}<h3>常见出版物</h3>{stats.venues.length?<ol className="venue-list">{stats.venues.map(([v,n])=><li key={v}><span>{v}</span><b>{n}</b></li>)}</ol>:<p className="small-note">暂无出版物信息</p>}<p className="small-note coverage-note">候选结果可能包含作家本人的作品、书评或同名条目。开放获取标记并不等于内容可自由转载。</p></aside></div></>}
 <footer><div><BookOpen size={17}/><strong>LitTools</strong><span>为文学研究提供一个起点。</span></div><details><summary>数据来源、使用边界与隐私</summary><p>题录来自 <a href="https://openalex.org/" target="_blank" rel="noreferrer">OpenAlex</a>、<a href="https://www.crossref.org/" target="_blank" rel="noreferrer">Crossref</a>，可选数据由 <a href="https://www.semanticscholar.org/" target="_blank" rel="noreferrer">Semantic Scholar</a> 提供。本工具与这些服务无隶属关系。公开版不抓取或转载论文全文、摘要，不绕过付费数据库。</p><p>检索词会发送至所选来源，服务端最多短暂缓存 5 分钟以减少重复请求。本应用不建立账号、不保存个人检索历史；托管平台和上游服务可能保留运行日志。结果暂存于当前页面，下载在你的浏览器生成。不要输入私人或未公开内容。</p><p>中文人文学科、学位论文及地区期刊收录可能不全。需要更全面的检索时，请结合学校图书馆、知网、万方、国家哲学社会科学文献中心及专业书目。此站不提供完整性保证。</p><p>项目代码按 MIT 许可证开源；第三方数据与依赖仍适用各自条款。<a href="https://github.com/SilviaWei031011/lit-tools/blob/main/THIRD_PARTY_NOTICES.md" target="_blank" rel="noreferrer">查看来源与许可说明</a>。</p></details></footer></main>;
}
