'use client';

import type { PaginatedResponse, StudentEnrolledCourseDto } from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { useLocale, useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import { useAuth } from '@/features/auth/auth-provider';
import { apiRequest } from '@/lib/api-client';

export default function StudentOverviewPage() {
  const t = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const { user } = useAuth();

  const coursesQuery = useQuery({
    queryKey: ['student', 'me', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<StudentEnrolledCourseDto>>('/me/courses?limit=50'),
  });

  const profile = user?.studentProfile;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#242424]">{t('title')}</h1>

      <Card className="space-y-2 border-t-4 border-t-[#702C36]">
        <h2 className="text-base font-semibold text-[#702C36]">{t('profileTitle')}</h2>
        {profile ? (
          <div className="text-sm">
            <p className="font-medium">
              {locale === 'am'
                ? `${profile.firstNameAm} ${profile.lastNameAm}`
                : `${profile.firstNameEn} ${profile.lastNameEn}`}
            </p>
            <p className="text-xs text-[#59564F]">
              {t('studentIdLabel')}: <span className="font-mono">{profile.studentCode}</span>
            </p>
          </div>
        ) : (
          <p className="text-sm text-[#59564F]">{user?.username ?? user?.phone ?? user?.email}</p>
        )}
      </Card>

      <Card className="space-y-4">
        <h2 className="text-lg font-semibold">{t('coursesTitle')}</h2>
        {coursesQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !coursesQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{t('emptyCourses')}</p>
        ) : (
          <ul className="divide-y divide-[#E5DFD3]">
            {coursesQuery.data.data.map((course) => (
              <li key={course.enrollmentId} className="flex items-center justify-between py-3">
                <div>
                  <p className="font-medium">
                    {locale === 'am' ? course.courseTitleAm : course.courseTitleEn}
                  </p>
                  <p className="text-xs text-[#59564F]">
                    {course.courseCode} •{' '}
                    {locale === 'am' ? course.semesterNameAm : course.semesterNameEn}
                  </p>
                </div>
                <span className="rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2.5 py-0.5 text-xs">
                  {course.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
