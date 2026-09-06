import type { ApiSource } from './research.ts';
export function sourceSearch(source: ApiSource, query: string): string {
  const q = encodeURIComponent(query);
  switch (source) {
    case 'openalex':
      return `https://openalex.org/works?page=1&search=${q}`;
    case 'crossref':
      return `https://search.crossref.org/?q=${q}`;
    case 'semantic_scholar':
      return `https://www.semanticscholar.org/search?q=${q}&sort=relevance`;
    case 'openaire':
      return `https://explore.openaire.eu/search/find?keyword=${q}`;
    case 'doaj':
      return `https://doaj.org/search/articles?ref=homepage-box&source=${encodeURIComponent(JSON.stringify({ query: { query_string: { query } } }))}`;
  }
}
export const externalPlatforms = (query: string) => [
  {
    name: 'Google Scholar · 谷歌学术',
    url: `https://scholar.google.com/scholar?hl=zh-CN&q=${encodeURIComponent(query)}`,
    note: '跨学科补充、被引追踪；可导出 BibTeX。',
  },
  {
    name: 'MLA International Bibliography',
    url: 'https://www.mla.org/Publications/MLA-International-Bibliography',
    note: '文学专业索引；通常通过学校图书馆进入，复制检索式使用。',
  },
  {
    name: 'JSTOR',
    url: `https://www.jstor.org/action/doBasicSearch?Query=${encodeURIComponent(query)}`,
    note: '人文期刊与书籍章节；部分正文需机构权限。',
  },
  {
    name: 'Project MUSE',
    url: 'https://muse.jhu.edu/search',
    note: '人文社科期刊、专著；复制检索式到原站使用。',
  },
  {
    name: '知网 CNKI',
    url: 'https://kns.cnki.net/',
    note: '中文期刊与学位论文；复制检索式使用。',
  },
  {
    name: '万方',
    url: 'https://s.wanfangdata.com.cn/paper',
    note: '中文期刊与学位论文；复制检索式使用。',
  },
  {
    name: '维普',
    url: 'https://qikan.cqvip.com/',
    note: '中文期刊补充；复制检索式使用。',
  },
  {
    name: '国家哲学社会科学文献中心',
    url: 'https://ncpssd.cn/',
    note: '中文人文社科文献；复制检索式使用。',
  },
  {
    name: 'ProQuest Dissertations & Theses',
    url: 'https://www.proquest.com/pqdtglobal',
    note: '学位论文；通常需要学校图书馆权限。',
  },
];
