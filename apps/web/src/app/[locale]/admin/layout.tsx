'use client';

import {
  Award,
  BarChart3,
  BookCopy,
  FileBadge,
  FileClock,
  GraduationCap,
  Layers,
  Megaphone,
  Scale,
  Settings,
  UserCheck,
  Users,
} from 'lucide-react';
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
            href: `/${locale}/admin/students/`,
            label: t('nav.students'),
            icon: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/teachers/`,
            label: t('nav.teachers'),
            icon: <UserCheck className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/academics/`,
            label: t('nav.academics'),
            icon: <Layers className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/delivery/`,
            label: t('nav.delivery'),
            icon: <BookCopy className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/grading/`,
            label: t('nav.grading'),
            icon: <Scale className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/results/`,
            label: t('nav.results'),
            icon: <Award className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/reports/`,
            label: t('nav.reports'),
            icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/certificates/`,
            label: t('nav.certificates'),
            icon: <FileBadge className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/admin/announcements/`,
            label: t('nav.announcements'),
            icon: <Megaphone className="h-4 w-4" aria-hidden="true" />,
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
