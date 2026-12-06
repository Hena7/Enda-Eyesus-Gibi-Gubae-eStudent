'use client';

import type {
  PaginatedResponse,
  StudentAssessmentItemDto,
  StudentAttendanceOverviewDto,
  StudentEnrolledCourseDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { CalendarCheck, ClipboardList } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

function attendanceStatusClass(status: string): string {
  switch (status) {
    case 'PRESENT':
      return 'bg-emerald-100 text-emerald-900';
    case 'LATE':
      return 'bg-amber-100 text-amber-900';
    case 'EXCUSED':
      return 'bg-sky-100 text-sky-900';
    default:
      return 'bg-red-100 text-red-900';
  }
}

export function StudentAttendanceView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const [offeringFilter, setOfferingFilter] = useState('');

  const coursesQuery = useQuery({
    queryKey: ['student', 'me', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<StudentEnrolledCourseDto>>('/me/courses?limit=50'),
  });

  const attendanceQuery = useQuery({
    queryKey: ['student', 'me', 'attendance', offeringFilter],
    queryFn: () => {
      const suffix = offeringFilter ? `?courseOfferingId=${offeringFilter}` : '';
      return apiRequest<StudentAttendanceOverviewDto>(`/me/attendance${suffix}`);
    },
  });

  const data = attendanceQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
          <CalendarCheck className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
          {ts('attendanceTitle')}
        </h1>

        <select
          value={offeringFilter}
          onChange={(e) => {
            setOfferingFilter(e.target.value);
          }}
          className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
        >
          <option value="">{ts('allCoursesFilter')}</option>
          {(coursesQuery.data?.data ?? []).map((c) => (
            <option key={c.offeringId} value={c.offeringId}>
              {c.courseCode} — {isAm ? c.courseTitleAm : c.courseTitleEn}
            </option>
          ))}
        </select>
      </div>

      {attendanceQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : !data || (data.courseSummaries.length === 0 && data.records.length === 0) ? (
        <Card>
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('attendanceEmpty')}</p>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.courseSummaries.map((sum) => (
              <Card key={sum.enrollmentId} className="space-y-2 border-t-4 border-t-[#B08D48]">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-[#702C36]">
                    {sum.courseCode} ({sum.sectionCode})
                  </span>
                  <span className="font-mono text-lg font-bold text-[#242424]">
                    {sum.attendanceRatePercent}%
                  </span>
                </div>
                <p className="text-sm font-medium text-[#242424]">
                  {isAm ? sum.courseTitleAm : sum.courseTitleEn}
                </p>
                <div className="flex flex-wrap gap-2 text-xs text-[#59564F]">
                  <span>P: {sum.presentCount}</span>
                  <span>L: {sum.lateCount}</span>
                  <span>E: {sum.excusedCount}</span>
                  <span>A: {sum.absentCount}</span>
                  <span>/ {sum.totalSessions}</span>
                </div>
              </Card>
            ))}
          </div>

          <Card className="space-y-3">
            {data.records.length === 0 ? (
              <p className="py-4 text-center text-sm text-[#59564F]">{ts('attendanceEmpty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs text-[#59564F]">
                      <th className="py-2 pr-3">Date</th>
                      <th className="px-3 py-2">Course</th>
                      <th className="px-3 py-2">Topic</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="pl-3 py-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {data.records.map((rec) => (
                      <tr key={rec.id}>
                        <td className="py-2.5 pr-3 font-mono text-xs text-[#59564F]">
                          {new Date(rec.sessionDate).toLocaleDateString()} (#{rec.sessionNumber})
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-xs font-semibold text-[#702C36]">
                            {rec.courseCode}
                          </span>{' '}
                          <span className="text-xs text-[#242424]">
                            {isAm ? rec.courseTitleAm : rec.courseTitleEn}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#59564F]">
                          {(isAm ? rec.topicAm : rec.topicEn) ?? rec.topicEn ?? '—'}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                              attendanceStatusClass(rec.status),
                            )}
                          >
                            {rec.status}
                          </span>
                        </td>
                        <td className="pl-3 py-2.5 text-xs text-[#59564F]">{rec.remarks ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export function StudentAssessmentsView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const [offeringFilter, setOfferingFilter] = useState('');

  const coursesQuery = useQuery({
    queryKey: ['student', 'me', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<StudentEnrolledCourseDto>>('/me/courses?limit=50'),
  });

  const assessmentsQuery = useQuery({
    queryKey: ['student', 'me', 'assessments', offeringFilter],
    queryFn: () => {
      const suffix = offeringFilter ? `?courseOfferingId=${offeringFilter}` : '';
      return apiRequest<StudentAssessmentItemDto[]>(`/me/assessments${suffix}`);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
            <ClipboardList className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
            {ts('assessmentsTitle')}
          </h1>
          <p className="text-xs text-[#59564F]">{ts('assessmentsNote')}</p>
        </div>

        <select
          value={offeringFilter}
          onChange={(e) => {
            setOfferingFilter(e.target.value);
          }}
          className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
        >
          <option value="">{ts('allCoursesFilter')}</option>
          {(coursesQuery.data?.data ?? []).map((c) => (
            <option key={c.offeringId} value={c.offeringId}>
              {c.courseCode} — {isAm ? c.courseTitleAm : c.courseTitleEn}
            </option>
          ))}
        </select>
      </div>

      <Card>
        {assessmentsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (assessmentsQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('assessmentsEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs text-[#59564F]">
                  <th className="py-2 pr-3">Course</th>
                  <th className="px-3 py-2">Assessment</th>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2">Date</th>
                  <th className="px-3 py-2">Score</th>
                  <th className="pl-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {(assessmentsQuery.data ?? []).map((a) => (
                  <tr key={a.assessmentId}>
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-xs font-semibold text-[#702C36]">
                        {a.courseCode}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-medium text-[#242424]">
                      {isAm && a.titleAm ? a.titleAm : a.titleEn}
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#59564F]">
                      {isAm ? a.categoryNameAm : a.categoryNameEn}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-[#59564F]">
                      {a.assessmentDate
                        ? new Date(a.assessmentDate).toLocaleDateString()
                        : a.dueDate
                          ? new Date(a.dueDate).toLocaleDateString()
                          : '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono font-semibold text-[#242424]">
                      {a.rawScore !== null ? a.rawScore : '—'} / {a.maxScore}
                    </td>
                    <td className="pl-3 py-2.5 text-xs">{a.markStatus ?? 'PENDING'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
