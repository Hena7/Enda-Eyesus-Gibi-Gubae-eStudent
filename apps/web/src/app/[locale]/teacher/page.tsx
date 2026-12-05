'use client';

import type {
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherDashboardSummaryDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, BookOpen, ClipboardCheck, ClipboardList, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function TeacherCoursesPage() {
  const t = useTranslations('teacher');
  const tc = useTranslations('common');
  const tn = useTranslations('nav');
  const locale = useLocale();
  const isAm = locale === 'am';
  const [selectedOfferingId, setSelectedOfferingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const dashboardQuery = useQuery({
    queryKey: ['teacher', 'dashboard'],
    queryFn: () => apiRequest<TeacherDashboardSummaryDto>('/teacher/dashboard'),
  });

  const rosterQuery = useQuery({
    queryKey: ['teacher', 'offering-students', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<PaginatedResponse<OfferingStudentSummaryDto>>(
        `/teacher/courses/${selectedOfferingId ?? ''}/students?limit=100`,
      ),
  });

  const offerings = (dashboardQuery.data?.offerings ?? []).filter((course) => {
    if (!search.trim()) return true;
    const term = search.trim().toLowerCase();
    return (
      course.courseCode.toLowerCase().includes(term) ||
      course.courseTitleEn.toLowerCase().includes(term) ||
      course.courseTitleAm.toLowerCase().includes(term)
    );
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#242424]">{t('title')}</h1>
        <p className="text-sm text-[#59564F]">{t('subtitle')}</p>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-t-4 border-t-[#702C36]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#59564F]">{t('kpiOfferings')}</span>
            <BookOpen className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#242424]">
            {dashboardQuery.data?.assignedOfferingsCount ?? '—'}
          </p>
        </Card>

        <Card className="border-t-4 border-t-[#B08D48]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#59564F]">{t('kpiStudents')}</span>
            <Users className="h-4 w-4 text-[#B08D48]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#242424]">
            {dashboardQuery.data?.totalEnrolledStudents ?? '—'}
          </p>
        </Card>

        <Card className="border-t-4 border-t-[#702C36]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#59564F]">{t('kpiSessions')}</span>
            <ClipboardCheck className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#242424]">
            {dashboardQuery.data?.attendanceSessionsCount ?? '—'}
          </p>
        </Card>

        <Card className="border-t-4 border-t-[#B08D48]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[#59564F]">{t('kpiAssessments')}</span>
            <ClipboardList className="h-4 w-4 text-[#B08D48]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#242424]">
            {dashboardQuery.data?.assessmentsCount ?? '—'}
          </p>
        </Card>
      </div>

      {/* Quick Action Bar + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
          }}
          placeholder={tc('searchPlaceholder')}
          className="min-h-10 w-full max-w-xs rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
        />

        <div className="flex flex-wrap gap-2">
          <Link
            href={`/${locale}/teacher/attendance/`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#242424] hover:border-[#702C36]"
          >
            <ClipboardCheck className="h-3.5 w-3.5 text-[#702C36]" aria-hidden="true" />
            <span>{tn('attendance')}</span>
          </Link>
          <Link
            href={`/${locale}/teacher/assessments/`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#242424] hover:border-[#702C36]"
          >
            <ClipboardList className="h-3.5 w-3.5 text-[#702C36]" aria-hidden="true" />
            <span>{tn('assessments')}</span>
          </Link>
          <Link
            href={`/${locale}/teacher/reports/`}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-white px-3 py-1.5 text-xs font-medium text-[#242424] hover:border-[#702C36]"
          >
            <BarChart3 className="h-3.5 w-3.5 text-[#702C36]" aria-hidden="true" />
            <span>{tn('reports')}</span>
          </Link>
        </div>
      </div>

      {dashboardQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : !offerings.length ? (
        <Card>
          <p className="text-sm text-[#59564F]">{t('emptyCourses')}</p>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {offerings.map((course) => (
            <Card key={course.offeringId} className="space-y-3 border-t-4 border-t-[#702C36]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs font-semibold text-[#702C36]">
                    {course.courseCode} • Sec {course.sectionCode}
                  </span>
                  <h2 className="text-lg font-semibold">
                    {isAm ? course.courseTitleAm : course.courseTitleEn}
                  </h2>
                  <p className="text-xs text-[#59564F]">
                    {isAm ? course.semesterNameAm : course.semesterNameEn} •{' '}
                    {isAm ? course.classGroupNameAm : course.classGroupNameEn}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2.5 py-0.5 text-xs">
                  <Users className="h-3.5 w-3.5" aria-hidden="true" />
                  {course.enrolledCount} {t('enrolledCount')}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedOfferingId(course.offeringId);
                  }}
                >
                  {t('viewStudents')}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {selectedOfferingId ? (
        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{t('studentsTitle')}</h2>
            <Button
              variant="subtle"
              onClick={() => {
                setSelectedOfferingId(null);
              }}
            >
              {tc('close')}
            </Button>
          </div>
          {rosterQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : !rosterQuery.data?.data.length ? (
            <p className="text-sm text-[#59564F]">{tc('empty')}</p>
          ) : (
            <ul className="divide-y divide-[#E5DFD3] text-sm">
              {rosterQuery.data.data.map((student) => (
                <li key={student.enrollmentId} className="flex items-center justify-between py-2">
                  <div>
                    <div className="font-medium">
                      {isAm
                        ? `${student.firstNameAm} ${student.lastNameAm}`
                        : `${student.firstNameEn} ${student.lastNameEn}`}
                    </div>
                    <div className="text-xs text-[#59564F]">
                      {isAm
                        ? `${student.firstNameEn} ${student.lastNameEn}`
                        : `${student.firstNameAm} ${student.lastNameAm}`}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#702C36]">
                    {student.studentCode}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
