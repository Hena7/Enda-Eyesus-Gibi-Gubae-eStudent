'use client';

import type {
  PaginatedResponse,
  TeacherCourseOfferingDto,
  TeacherCourseReportDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatSafeCsvCell } from '@/features/teacher/use-unsaved-warning';
import { apiRequest } from '@/lib/api-client';

export function ReportsWorkspace() {
  const tt = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const [selectedOfferingId, setSelectedOfferingId] = useState('');

  const offeringsQuery = useQuery({
    queryKey: ['teacher', 'courses', 'lookup'],
    queryFn: () =>
      apiRequest<PaginatedResponse<TeacherCourseOfferingDto>>('/teacher/courses?limit=50'),
  });

  const firstOfferingId = offeringsQuery.data?.data[0]?.offeringId ?? '';
  useEffect(() => {
    if (!selectedOfferingId && firstOfferingId) {
      setSelectedOfferingId(firstOfferingId);
    }
  }, [firstOfferingId, selectedOfferingId]);

  const reportQuery = useQuery({
    queryKey: ['teacher', 'course-report', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<TeacherCourseReportDto>(`/course-offerings/${selectedOfferingId}/reports/teacher`),
  });

  const handleExportCsv = () => {
    const report = reportQuery.data;
    if (!report) return;

    const attendanceByEnrollment = new Map(
      report.attendanceSummary.map((r) => [r.enrollmentId, r]),
    );
    const headers = [
      'Student ID',
      'Full Name (EN)',
      'Full Name (AM)',
      'Total Sessions',
      'Present',
      'Absent',
      'Late',
      'Excused',
      'Attendance %',
      ...report.assessments.map((a) => `${a.titleEn} (/${a.maxScore})`),
    ];

    const lines = [
      headers.map(formatSafeCsvCell).join(','),
      ...report.gradebookRows.map((row) => {
        const att = attendanceByEnrollment.get(row.enrollmentId);
        const cells = [
          row.studentCode,
          `${row.firstNameEn} ${row.lastNameEn}`,
          `${row.firstNameAm} ${row.lastNameAm}`,
          String(att?.totalSessions ?? 0),
          String(att?.presentCount ?? 0),
          String(att?.absentCount ?? 0),
          String(att?.lateCount ?? 0),
          String(att?.excusedCount ?? 0),
          String(att?.attendanceRatePercent ?? 0),
          ...report.assessments.map((col) => {
            const entry = row.scores[col.assessmentId];
            if (!entry || !entry.status) return '';
            return entry.status === 'GRADED' ? (entry.rawScore ?? '') : entry.status;
          }),
        ];
        return cells.map(formatSafeCsvCell).join(',');
      }),
    ];

    const blob = new Blob([`\uFEFF${lines.join('\n')}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${report.offering.courseCode}-sec-${report.offering.sectionCode}-report.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#242424]">{tt('reportsTitle')}</h1>
          <p className="text-sm text-[#59564F]">{tt('subtitle')}</p>
        </div>
        {reportQuery.data ? (
          <div className="flex flex-wrap gap-2 print:hidden">
            <Button variant="outline" onClick={handleExportCsv}>
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{tt('exportCsv')}</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                window.print();
              }}
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>{tt('printReport')}</span>
            </Button>
          </div>
        ) : null}
      </div>

      <Card className="space-y-2 print:hidden">
        <label htmlFor="report-offering-select" className="text-sm font-medium text-[#242424]">
          {tt('selectOffering')}
        </label>
        <select
          id="report-offering-select"
          value={selectedOfferingId}
          onChange={(e) => {
            setSelectedOfferingId(e.target.value);
          }}
          className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
        >
          <option value="">Select assigned offering...</option>
          {(offeringsQuery.data?.data ?? []).map((o) => (
            <option key={o.offeringId} value={o.offeringId}>
              {o.courseCode} — {isAm ? o.courseTitleAm : o.courseTitleEn} (
              {isAm ? o.semesterNameAm : o.semesterNameEn} • Sec {o.sectionCode})
            </option>
          ))}
        </select>
      </Card>

      {reportQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : reportQuery.data ? (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#702C36]">{tt('attendanceSummary')}</h2>
              <span className="text-xs text-[#59564F]">
                {reportQuery.data.offering.courseCode} • Total Sessions:{' '}
                {reportQuery.data.totalSessions}
              </span>
            </div>

            {!reportQuery.data.attendanceSummary.length ? (
              <p className="text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                      <th className="px-3 py-2">Student ID</th>
                      <th className="px-3 py-2">Student Name</th>
                      <th className="px-3 py-2">Present</th>
                      <th className="px-3 py-2">Absent</th>
                      <th className="px-3 py-2">Late</th>
                      <th className="px-3 py-2">Excused</th>
                      <th className="px-3 py-2">Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {reportQuery.data.attendanceSummary.map((row) => (
                      <tr key={row.enrollmentId}>
                        <td className="px-3 py-2 font-mono text-xs font-semibold text-[#702C36]">
                          {row.studentCode}
                        </td>
                        <td className="px-3 py-2">
                          {isAm
                            ? `${row.firstNameAm} ${row.lastNameAm}`
                            : `${row.firstNameEn} ${row.lastNameEn}`}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{row.presentCount}</td>
                        <td className="px-3 py-2 font-mono text-xs">{row.absentCount}</td>
                        <td className="px-3 py-2 font-mono text-xs">{row.lateCount}</td>
                        <td className="px-3 py-2 font-mono text-xs">{row.excusedCount}</td>
                        <td className="px-3 py-2 font-mono text-xs font-semibold">
                          {row.attendanceRatePercent}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#702C36]">{tt('gradebookMatrix')}</h2>
              <span className="text-xs text-[#59564F]">
                Assessments: {reportQuery.data.totalAssessments}
              </span>
            </div>

            {!reportQuery.data.gradebookRows.length ? (
              <p className="text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                      <th className="px-3 py-2">Student ID</th>
                      <th className="px-3 py-2">Student Name</th>
                      {reportQuery.data.assessments.map((col) => (
                        <th key={col.assessmentId} className="px-3 py-2">
                          <div>{isAm && col.titleAm ? col.titleAm : col.titleEn}</div>
                          <div className="font-mono text-[11px] font-normal">/{col.maxScore}</div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {reportQuery.data.gradebookRows.map((row) => (
                      <tr key={row.enrollmentId}>
                        <td className="px-3 py-2 font-mono text-xs font-semibold text-[#702C36]">
                          {row.studentCode}
                        </td>
                        <td className="px-3 py-2">
                          {isAm
                            ? `${row.firstNameAm} ${row.lastNameAm}`
                            : `${row.firstNameEn} ${row.lastNameEn}`}
                        </td>
                        {reportQuery.data.assessments.map((col) => {
                          const score = row.scores[col.assessmentId];
                          return (
                            <td key={col.assessmentId} className="px-3 py-2 font-mono text-xs">
                              {!score || !score.status
                                ? '—'
                                : score.status === 'GRADED'
                                  ? (score.rawScore ?? '0')
                                  : score.status}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : null}
    </div>
  );
}
