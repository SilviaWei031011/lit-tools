import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'LitTools · 文学文献检索',
  description: '跨来源查找作家与作品的研究文献，整理题录，了解检索样本的年份与期刊分布。',
};
export default function RootLayout({children}: {children: React.ReactNode}) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
