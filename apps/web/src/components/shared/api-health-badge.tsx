'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { fetchApiLiveness } from '@/lib/api-client';

export function ApiHealthBadge() {
  const t = useTranslations('status');
  const { data, isLoading, isError } = useQuery({
    queryKey: ['health', 'live'],
    queryFn: fetchApiLiveness,
    retry: 3,
    retryDelay: 4000,
  });

  if (isLoading) {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#59564F]">
        <Activity className="h-4 w-4 animate-pulse text-[#B08D48]" aria-hidden="true" />
        <span>
          {t('apiLabel')}: {t('checking')}
        </span>
      </div>
    );
  }

  if (isError || data?.status !== 'ok') {
    return (
      <div className="inline-flex items-center gap-2 rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#59564F]">
        <AlertCircle className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
        <span>
          {t('apiLabel')}: {t('offline')}
        </span>
      </div>
    );
  }

  return (
    <div className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
      <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
      <span>
        {t('apiLabel')}: {t('online')}
      </span>
    </div>
  );
}
