'use client';

import {
  Award,
  Bell,
  BookOpen,
  CalendarCheck,
  ClipboardList,
  FileBadge,
  GraduationCap,
  History,
  Home,
  Megaphone,
  Settings,
  User,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { PortalShell } from '@/components/layout/portal-shell';
import { RoleGuard } from '@/features/auth/components/role-guard';

export default function StudentLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const locale = useLocale();

  const navItems = [
    {
      href: `/${locale}/student/`,
      label: t('nav.home'),
      icon: <Home className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/profile/`,
      label: t('nav.profile'),
      icon: <User className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/courses/`,
      label: t('nav.courses'),
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/attendance/`,
      label: t('nav.attendance'),
      icon: <CalendarCheck className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/assessments/`,
      label: t('nav.assessments'),
      icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/results/`,
      label: t('nav.results'),
      icon: <Award className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/academic-history/`,
      label: t('nav.academicHistory'),
      icon: <History className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/transcript/`,
      label: t('nav.transcript'),
      icon: <GraduationCap className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/certificates/`,
      label: t('nav.certificates'),
      icon: <FileBadge className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/announcements/`,
      label: t('nav.announcements'),
      icon: <Megaphone className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/notifications/`,
      label: t('nav.notifications'),
      icon: <Bell className="h-4 w-4" aria-hidden="true" />,
    },
    {
      href: `/${locale}/student/settings/`,
      label: t('nav.settings'),
      icon: <Settings className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const mobileBottomNavItems = [
    navItems[0],
    navItems[2],
    navItems[3],
    navItems[5],
    navItems[10],
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <RoleGuard allowedRoles={['STUDENT']}>
      <PortalShell
        portalTitle={t('portals.studentTitle')}
        navItems={navItems}
        mobileBottomNavItems={mobileBottomNavItems}
      >
        {children}
      </PortalShell>
    </RoleGuard>
  );
}
