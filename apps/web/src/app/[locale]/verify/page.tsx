'use client';

import type { PublicCertificateVerificationDto } from '@estudent/contracts';
import { CheckCircle2, Search, ShieldCheck, XCircle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';

import { BrandLogo } from '@/components/shared/brand-logo';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function PublicVerifyCertificatePage() {
  const tv = useTranslations('verify');
  const t = useTranslations();
  const locale = useLocale();
  const isAm = locale === 'am';

  const [codeInput, setCodeInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<PublicCertificateVerificationDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!cleaned) return;
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await apiRequest<PublicCertificateVerificationDto>(
        `/public/certificates/verify/${encodeURIComponent(cleaned)}`,
        { skipAuth: true },
      );
      setResult(res);
    } catch {
      setErrorMsg(t('common.errorGeneric'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F6F0] px-4 py-10 text-[#242424]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" />
            <div>
              <p className="text-sm font-semibold text-[#702C36]">{t('app.brandName')}</p>
              <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
                <ShieldCheck className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
                {tv('title')}
              </h1>
            </div>
          </div>
          <Link
            href={`/${locale}/`}
            className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-xs font-medium hover:border-[#702C36]"
          >
            {t('nav.home')}
          </Link>
        </div>

        <Card className="space-y-4 border-t-4 border-t-[#702C36]">
          <p className="text-sm text-[#59564F]">{tv('subtitle')}</p>

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-wrap gap-3">
            <input
              type="text"
              required
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
              }}
              placeholder={tv('inputLabel')}
              className="min-w-60 flex-1 rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#702C36] focus:outline-none"
            />
            <Button type="submit" disabled={isLoading}>
              <Search className="h-4 w-4" aria-hidden="true" />
              {tv('verifyButton')}
            </Button>
          </form>

          {errorMsg ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
              {errorMsg}
            </div>
          ) : null}

          {result ? (
            !result.found ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{tv('notFound')}</span>
              </div>
            ) : (
              <div className="space-y-3 rounded-xl border border-[#E5DFD3] bg-[#FBF9F4] p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold">
                  {result.status === 'ISSUED' ? (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs text-emerald-900">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {tv('validStatus')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1 text-xs text-red-900">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      {tv('revokedStatus')}
                    </span>
                  )}
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <span className="text-xs text-[#59564F]">Certificate #</span>
                    <p className="font-mono font-semibold text-[#702C36]">
                      {result.certificateNumber}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[#59564F]">Holder</span>
                    <p className="font-semibold">
                      {isAm ? result.holderNameAm : result.holderNameEn}
                    </p>
                  </div>
                  <div>
                    <span className="text-xs text-[#59564F]">Award</span>
                    <p>{isAm ? result.awardTitleAm : result.awardTitleEn}</p>
                  </div>
                  <div>
                    <span className="text-xs text-[#59564F]">Issue Date</span>
                    <p className="font-mono">{result.issueDate}</p>
                  </div>
                </div>

                {result.revokedReason ? (
                  <p className="text-xs text-red-800">{result.revokedReason}</p>
                ) : null}
              </div>
            )
          ) : null}
        </Card>
      </div>
    </div>
  );
}
