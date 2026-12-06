import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';

import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
  description: 'Bilingual course management portal for Enda Eyesus Gibi Gubae',
  appleWebApp: {
    capable: true,
    title: 'እንዳ ኢየሱስ eStudent',
    statusBarStyle: 'default',
  },
  icons: {
    icon: '/icons/icon-192.png',
    apple: '/icons/icon-192.png',
  },
};

export const viewport: Viewport = {
  themeColor: '#702C36',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
