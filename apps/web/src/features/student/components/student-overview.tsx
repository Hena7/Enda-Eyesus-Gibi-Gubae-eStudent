'use client';

import type {
  AnnouncementDto,
  NotificationListResponseDto,
  StudentDashboardSummaryDto,
  StudentPublishedResultDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { Award, Bell, BookOpen, CalendarCheck, FileBadge, Megaphone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';

import { Card } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api-client';

export function StudentOverviewWorkspace() {
  const ts = useTranslations('student');
  const tn = useTranslations('nav');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const { user } = useAuth();

  const dashboardQuery = useQuery({
    queryKey: ['student', 'me', 'dashboard'],
    queryFn: () => apiRequest<StudentDashboardSummaryDto>('/me/dashboard'),
  });

  const resultsQuery = useQuery({
    queryKey: ['student', 'me', 'results'],
    queryFn: () => apiRequest<StudentPublishedResultDto[]>('/me/results'),
  });

  const announcementsQuery = useQuery({
    queryKey: ['student', 'announcements'],
    queryFn: () => apiRequest<AnnouncementDto[]>('/announcements'),
  });

  const notificationsQuery = useQuery({
    queryKey: ['student', 'notifications', 'preview'],
    queryFn: () => apiRequest<NotificationListResponseDto>('/notifications?limit=5'),
  });

  const profile = user?.studentProfile;
  const d = dashboardQuery.data;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-[#242424]">{ts('title')}</h1>
        <p className="text-sm text-[#59564F]">{ts('overviewSubtitle')}</p>
      </div>

      <Card className="border-t-4 border-t-[#702C36]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#702C36]">{ts('profileTitle')}</h2>
            {profile ? (
              <div>
                <p className="text-lg font-semibold text-[#242424]">
                  {isAm
                    ? `${profile.firstNameAm} ${profile.lastNameAm}`
                    : `${profile.firstNameEn} ${profile.lastNameEn}`}
                </p>
                <p className="text-xs text-[#59564F]">
                  {ts('studentIdLabel')}: <span className="font-mono">{profile.studentCode}</span>
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#59564F]">
                {user?.username ?? user?.phone ?? user?.email}
              </p>
            )}
          </div>

          {d ? (
            <div className="space-y-1 text-right text-xs text-[#59564F]">
              {d.currentProgramNameEn ? (
                <p className="font-medium text-[#242424]">
                  {isAm ? d.currentProgramNameAm : d.currentProgramNameEn}
                </p>
              ) : null}
              {d.currentLevelNameEn ? (
                <p>
                  {isAm ? d.currentLevelNameAm : d.currentLevelNameEn}
                  {d.currentClassGroupNameEn
                    ? ` · ${isAm ? d.currentClassGroupNameAm : d.currentClassGroupNameEn}`
                    : ''}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Link href={`/${locale}/student/courses/`} className="block">
          <Card className="h-full transition-colors hover:border-[#702C36]">
            <div className="flex items-center justify-between text-xs text-[#59564F]">
              <span>{ts('kpiCourses')}</span>
              <BookOpen className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#242424]">
              {d ? d.enrolledCoursesCount : '—'}
            </p>
          </Card>
        </Link>

        <Link href={`/${locale}/student/attendance/`} className="block">
          <Card className="h-full transition-colors hover:border-[#702C36]">
            <div className="flex items-center justify-between text-xs text-[#59564F]">
              <span>{ts('kpiAttendance')}</span>
              <CalendarCheck className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#242424]">
              {d?.overallAttendanceRatePercent !== null &&
              d?.overallAttendanceRatePercent !== undefined
                ? `${String(d.overallAttendanceRatePercent)}%`
                : '—'}
            </p>
          </Card>
        </Link>

        <Link href={`/${locale}/student/results/`} className="block">
          <Card className="h-full transition-colors hover:border-[#702C36]">
            <div className="flex items-center justify-between text-xs text-[#59564F]">
              <span>{ts('kpiResults')}</span>
              <Award className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#242424]">
              {d ? d.publishedResultsCount : '—'}
            </p>
          </Card>
        </Link>

        <Link href={`/${locale}/student/notifications/`} className="block">
          <Card className="h-full transition-colors hover:border-[#702C36]">
            <div className="flex items-center justify-between text-xs text-[#59564F]">
              <span>{ts('kpiNotifications')}</span>
              <Bell className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#702C36]">
              {d ? d.unreadNotificationsCount : '—'}
            </p>
          </Card>
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#242424]">
              <Award className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
              {tn('results')}
            </h2>
            <Link
              href={`/${locale}/student/transcript/`}
              className="text-xs font-medium text-[#702C36] hover:underline"
            >
              {tn('transcript')} →
            </Link>
          </div>
          {resultsQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : (resultsQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[#59564F]">{ts('resultsEmpty')}</p>
          ) : (
            <div className="divide-y divide-[#E5DFD3] text-sm">
              {(resultsQuery.data ?? []).slice(0, 4).map((r) => (
                <div key={r.courseResultId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-medium text-[#242424]">
                      {isAm ? r.courseTitleAm : r.courseTitleEn}
                    </p>
                    <p className="text-xs text-[#59564F]">
                      {r.courseCode} · {isAm ? r.semesterNameAm : r.semesterNameEn}
                    </p>
                  </div>
                  <div className="text-right font-mono">
                    <span className="font-bold text-[#702C36]">{r.letterGrade}</span>
                    <span className="ml-2 text-xs text-[#59564F]">{r.finalNumericScore}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#242424]">
              <Megaphone className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
              {tn('announcements')}
            </h2>
            <Link
              href={`/${locale}/student/certificates/`}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#702C36] hover:underline"
            >
              <FileBadge className="h-3.5 w-3.5" aria-hidden="true" />
              {tn('certificates')} ({d?.issuedCertificatesCount ?? 0})
            </Link>
          </div>
          {announcementsQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : (announcementsQuery.data ?? []).length === 0 ? (
            <p className="text-sm text-[#59564F]">{ts('announcementsEmpty')}</p>
          ) : (
            <div className="space-y-2.5 text-sm">
              {(announcementsQuery.data ?? []).slice(0, 3).map((ann) => (
                <div key={ann.id} className="rounded-lg border border-[#E5DFD3] bg-[#FBF9F4] p-3">
                  <div className="font-semibold text-[#242424]">
                    {isAm ? ann.titleAm : ann.titleEn}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-[#59564F]">
                    {isAm ? ann.bodyAm : ann.bodyEn}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {notificationsQuery.data && notificationsQuery.data.items.length > 0 ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#242424]">{tn('notifications')}</h2>
            <Link
              href={`/${locale}/student/notifications/`}
              className="text-xs font-medium text-[#702C36] hover:underline"
            >
              {tn('notifications')} →
            </Link>
          </div>
          <div className="divide-y divide-[#E5DFD3] text-sm">
            {notificationsQuery.data.items.slice(0, 3).map((n) => (
              <div key={n.id} className="flex items-start justify-between gap-3 py-2">
                <div>
                  <p className="font-medium text-[#242424]">{isAm ? n.titleAm : n.titleEn}</p>
                  <p className="text-xs text-[#59564F]">{isAm ? n.messageAm : n.messageEn}</p>
                </div>
                {!n.isRead ? (
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[#702C36]" />
                ) : null}
              </div>
            ))}
          </div>
        </Card>
      ) : null}
    </div>
  );
}
