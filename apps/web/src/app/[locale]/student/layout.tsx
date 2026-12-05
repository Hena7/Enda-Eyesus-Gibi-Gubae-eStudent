'use client';

import { Home, Settings } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PortalShell } from '@/components/layout/portal-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function StudentLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <RoleGuard allowedRoles={['STUDENT']}>
      <PortalShell
        portalTitle={t('portals.studentTitle')}
        navItems={[
          {
            href: `/${locale}/student/`,
            label: t('nav.home'),
            icon: <Home className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/student/settings/`,
            label: t('nav.settings'),
            icon: <Settings className="h-4 w-4" aria-hidden="true" />,
          },
        ]}
      >
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
