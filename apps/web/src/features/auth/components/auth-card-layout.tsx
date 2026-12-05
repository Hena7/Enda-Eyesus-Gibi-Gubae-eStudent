'use client';

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Card } from '@/components/ui/card';

export function AuthCardLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const targetLocale = t('nav.targetLocale');

  return (
    <div className="flex min-h-screen flex-col bg-[#F8F6F0] text-[#242424]">
      <header className="border-b border-[#E5DFD3] bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href={`/${locale}/`} className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#702C36] text-sm font-semibold text-white"
              aria-hidden="true"
            >
              eS
            </div>
            <div>
              <p className="text-xs text-[#59564F]">{t('app.institution')}</p>
              <p className="text-sm font-semibold text-[#702C36]">eStudent</p>
            </div>
          </Link>

          <Link
            href={`/${targetLocale}/login/`}
            className="inline-flex min-h-10 items-center rounded-lg border border-[#E5DFD3] px-3 py-1.5 text-sm font-medium hover:border-[#702C36] hover:text-[#702C36]"
          >
            {t('nav.switchLanguage')}
          </Link>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <Card className="w-full max-w-md space-y-6 border-t-4 border-t-[#702C36] p-6 sm:p-8">
          <div className="space-y-1.5 text-center">
            <h1 className="text-2xl font-bold text-[#242424]">{title}</h1>
            <p className="text-sm text-[#59564F]">{subtitle}</p>
          </div>
          {children}
        </Card>
      </main>
    </div>
  );
}
