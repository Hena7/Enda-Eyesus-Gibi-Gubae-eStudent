'use client';

import { FileClock, Settings, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PortalShell } from '@/components/layout/portal-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function AdminLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <RoleGuard allowedRoles={['SUPER_ADMIN']}>
      <PortalShell
        portalTitle={t('portals.adminTitle')}
        navItems={[
          {
            href: `/${locale}/admin/`,
            label: t('nav.users'),
            icon: <Users className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/audit/`,
            label: t('nav.auditLogs'),
            icon: <FileClock className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/settings/`,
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
