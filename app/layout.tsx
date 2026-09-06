import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'LitTools · 文学文献检索',
  description:
    '结合文学作家、作品与选题跨来源检索，继续获取后续题录，并导入谷歌学术与专业数据库的引用文件。',
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
