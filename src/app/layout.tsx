import type { Metadata, Viewport } from 'next';
import './globals.css';
import { PosProvider } from '@/lib/store';

export const metadata: Metadata = {
  title: 'WarmPOS | 雲端餐飲 POS 與 LINE 會員系統',
  description: '支援九宮格圖形鎖、Firebase 即時同步 KDS 廚房看板與 LINE 生態系整合的現代化餐飲雲端 POS 系統',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="min-h-dvh bg-cream-100 text-espresso-900 font-sans antialiased selection:bg-amberwarm-100 selection:text-espresso-900">
        <PosProvider>{children}</PosProvider>
      </body>
    </html>
  );
}
