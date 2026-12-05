'use client';

import { Award, BarChart3, BookOpen, ClipboardCheck, ClipboardList, Settings } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PortalShell } from '@/components/layout/portal-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function TeacherLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();

  return (
    <RoleGuard allowedRoles={['TEACHER']}>
      <PortalShell
        portalTitle={t('portals.teacherTitle')}
        navItems={[
          {
            href: `/${locale}/teacher/`,
            label: t('nav.courses'),
            icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/teacher/attendance/`,
            label: t('nav.attendance'),
            icon: <ClipboardCheck className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/teacher/assessments/`,
            label: t('nav.assessments'),
            icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/teacher/reports/`,
            label: t('nav.reports'),
            icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/teacher/results/`,
            label: t('nav.results'),
            icon: <Award className="h-4 w-4" aria-hidden="true" />,
          },
          {
            href: `/${locale}/teacher/settings/`,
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
