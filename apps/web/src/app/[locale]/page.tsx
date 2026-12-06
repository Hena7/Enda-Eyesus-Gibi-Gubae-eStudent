import { BookOpen, GraduationCap, KeyRound, LogIn, ShieldCheck } from 'lucide-react';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import Link from 'next/link';

import { ApiHealthBadge } from '@/components/shared/api-health-badge';
import { BrandLogo } from '@/components/shared/brand-logo';
import { Card } from '@/components/ui/card';

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations();
  const targetLocale = t('nav.targetLocale');

  return (
    <div className="min-h-screen bg-[#F8F6F0] text-[#242424]">
      <header className="border-b border-[#E5DFD3] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <p className="text-xs font-medium tracking-wide text-[#59564F]">
                {t('app.institution')}
              </p>
              <h1 className="text-base font-semibold text-[#702C36] sm:text-lg">{t('app.name')}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/${targetLocale}/`}
              className="inline-flex min-h-11 items-center rounded-lg border border-[#E5DFD3] bg-white px-4 py-2 text-sm font-medium text-[#242424] transition-colors hover:border-[#702C36] hover:text-[#702C36]"
            >
              {t('nav.switchLanguage')}
            </Link>
            <Link
              href={`/${locale}/login/`}
              className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#702C36] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#5B222B]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>{t('nav.signIn')}</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        <section className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-4">
            <span className="inline-block rounded-full border border-[#B08D48]/40 bg-white px-3 py-1 text-xs font-medium text-[#702C36]">
              {t('app.phaseBadge')}
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-[#242424] sm:text-4xl">
              {t('app.institution')}
            </h2>
            <p className="max-w-2xl text-base text-[#59564F]">{t('app.tagline')}</p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                href={`/${locale}/login/`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#702C36] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#5B222B]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>{t('nav.signIn')}</span>
              </Link>
              <Link
                href={`/${locale}/activate/`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E5DFD3] bg-white px-5 py-2.5 text-sm font-medium text-[#242424] hover:border-[#702C36] hover:text-[#702C36]"
              >
                <KeyRound className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
                <span>{t('nav.activateAccount')}</span>
              </Link>
              <Link
                href={`/${locale}/verify/`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-[#E5DFD3] bg-white px-5 py-2.5 text-sm font-medium text-[#242424] hover:border-[#702C36] hover:text-[#702C36]"
              >
                <ShieldCheck className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
                <span>{t('nav.verifyCertificate')}</span>
              </Link>
              <ApiHealthBadge />
            </div>
          </div>
          <BrandLogo size="xl" className="hidden h-28 w-28 sm:block" />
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
