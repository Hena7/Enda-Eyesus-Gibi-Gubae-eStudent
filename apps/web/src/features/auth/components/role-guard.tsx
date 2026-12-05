'use client';

import type { RoleCode } from '@estudent/contracts';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { getRoleHomePath, useAuth } from '../auth-provider';

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: RoleCode[];
  children: ReactNode;
}) {
  const { user, isBootstrapping } = useAuth();
  const locale = useLocale();
  const router = useRouter();
  const t = useTranslations('common');

  useEffect(() => {
    if (isBootstrapping) return;
    if (!user) {
      router.replace(`/${locale}/login/`);
      return;
    }
    if (!allowedRoles.includes(user.roleCode)) {
      router.replace(getRoleHomePath(locale, user.roleCode));
    }
  }, [allowedRoles, isBootstrapping, locale, router, user]);

  if (isBootstrapping || !user || !allowedRoles.includes(user.roleCode)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F6F0] px-4 text-sm text-[#59564F]">
        <div className="rounded-xl border border-[#E5DFD3] bg-white px-6 py-4 shadow-xs">
          {t('loading')}
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
