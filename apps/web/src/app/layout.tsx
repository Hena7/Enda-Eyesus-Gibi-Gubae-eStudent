import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import '@/styles/globals.css';

export const metadata: Metadata = {
  title: 'eStudent — Enda Eyesus Gibi Gubae',
  description: 'Academic course management system for Enda Eyesus Gibi Gubae',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
