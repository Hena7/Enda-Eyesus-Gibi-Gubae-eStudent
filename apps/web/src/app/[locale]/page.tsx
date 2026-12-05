import { BookOpen, GraduationCap, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { getTranslations, setRequestLocale } from 'next-intl/server';

import { ApiHealthBadge } from '@/components/shared/api-health-badge';
import { Card } from '@/components/ui/card';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations();
  const targetLocale = t('nav.targetLocale');

  return (
    <div className="min-h-screen bg-[#F8F6F0] text-[#242424]">
      <header className="border-b border-[#E5DFD3] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#702C36] font-semibold text-white"
              aria-hidden="true"
            >
              eS
            </div>
            <div>
              <p className="text-xs font-medium tracking-wide text-[#59564F]">
                {t('app.institution')}
              </p>
              <h1 className="text-base font-semibold text-[#702C36] sm:text-lg">{t('app.name')}</h1>
            </div>
          </div>

          <Link
            href={`/${targetLocale}/`}
            className="inline-flex min-h-11 items-center rounded-lg border border-[#E5DFD3] bg-white px-4 py-2 text-sm font-medium text-[#242424] transition-colors hover:border-[#702C36] hover:text-[#702C36] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#702C36]"
          >
            {t('nav.switchLanguage')}
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <section className="space-y-4">
          <span className="inline-block rounded-full border border-[#B08D48]/40 bg-white px-3 py-1 text-xs font-medium text-[#702C36]">
            {t('app.phaseBadge')}
          </span>
          <h2 className="text-2xl font-bold tracking-tight text-[#242424] sm:text-4xl">
            {t('app.institution')}
          </h2>
          <p className="max-w-2xl text-base text-[#59564F]">{t('app.tagline')}</p>
          <div className="pt-2">
            <ApiHealthBadge />
          </div>
        </section>

        <section aria-labelledby="portals-heading" className="space-y-4">
          <div>
            <h3 id="portals-heading" className="text-xl font-semibold text-[#242424]">
              {t('portals.heading')}
            </h3>
            <p className="text-sm text-[#59564F]">{t('portals.subtitle')}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Card className="space-y-3 border-t-4 border-t-[#702C36]">
              <ShieldCheck className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
              <h4 className="text-lg font-semibold">{t('portals.adminTitle')}</h4>
              <p className="text-sm text-[#59564F]">{t('portals.adminDesc')}</p>
            </Card>

            <Card className="space-y-3 border-t-4 border-t-[#B08D48]">
              <BookOpen className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
              <h4 className="text-lg font-semibold">{t('portals.teacherTitle')}</h4>
              <p className="text-sm text-[#59564F]">{t('portals.teacherDesc')}</p>
            </Card>

            <Card className="space-y-3 border-t-4 border-t-[#702C36]">
              <GraduationCap className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
              <h4 className="text-lg font-semibold">{t('portals.studentTitle')}</h4>
              <p className="text-sm text-[#59564F]">{t('portals.studentDesc')}</p>
            </Card>
          </div>
        </section>
      </main>
    </div>
  );
}
