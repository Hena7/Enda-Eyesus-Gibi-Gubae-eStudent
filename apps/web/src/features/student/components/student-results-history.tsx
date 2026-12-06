'use client';

import type {
  StudentAcademicHistoryResponseDto,
  StudentPublishedResultDto,
  StudentTranscriptResponseDto,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  GraduationCap,
  History,
  Printer,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest, downloadAuthenticatedFile } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function StudentResultsView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const tt = useTranslations('teacher');
  const locale = useLocale();
  const isAm = locale === 'am';
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const resultsQuery = useQuery({
    queryKey: ['student', 'me', 'results'],
    queryFn: () => apiRequest<StudentPublishedResultDto[]>('/me/results'),
  });

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
          <Award className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
          {ts('resultsTitle')}
        </h1>
        <p className="text-xs text-[#59564F]">{ts('resultsNote')}</p>
      </div>

      <Card>
        {resultsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (resultsQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('resultsEmpty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs text-[#59564F]">
                  <th className="py-2 pr-3">Course</th>
                  <th className="px-3 py-2">Semester</th>
                  <th className="px-3 py-2">{tt('attendancePct')}</th>
                  <th className="px-3 py-2">{tt('finalScore')}</th>
                  <th className="px-3 py-2">{tt('letterGrade')}</th>
                  <th className="px-3 py-2">{tt('passFail')}</th>
                  <th className="pl-3 py-2 text-right">{ts('viewBreakdown')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {(resultsQuery.data ?? []).map((r) => {
                  const isOpen = expandedId === r.courseResultId;
                  return (
                    <Fragment key={r.courseResultId}>
                      <tr className="hover:bg-[#FBF9F4]">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono text-xs font-semibold text-[#702C36]">
                            {r.courseCode} ({r.sectionCode})
                          </div>
                          <div className="font-medium text-[#242424]">
                            {isAm ? r.courseTitleAm : r.courseTitleEn}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-xs text-[#59564F]">
                          {isAm ? r.semesterNameAm : r.semesterNameEn}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs">
                          {r.attendancePercentage ? `${r.attendancePercentage}%` : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold">
                          {r.finalNumericScore}%
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#702C36]">
                          {r.letterGrade}
                          {r.gradePoints ? ` (${r.gradePoints})` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-medium',
                              r.isPassed
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-red-100 text-red-900',
                            )}
                          >
                            {r.isPassed ? tt('passedLabel') : tt('failedLabel')}
                          </span>
                        </td>
                        <td className="pl-3 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setExpandedId(isOpen ? null : r.courseResultId);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] px-2 py-1 text-xs text-[#59564F] hover:border-[#702C36] hover:text-[#702C36]"
                          >
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                          </button>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr className="bg-[#FBF9F4]">
                          <td colSpan={7} className="px-4 py-3 text-xs">
                            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {r.calculationBreakdownJson.categories.map((cat) => (
                                <div
                                  key={cat.categoryId}
                                  className="rounded border border-[#E5DFD3] bg-white p-2"
                                >
                                  <div className="font-semibold text-[#242424]">
                                    {isAm ? cat.categoryNameAm : cat.categoryNameEn} (
                                    {cat.configuredWeightPercentage}%)
                                  </div>
                                  <div className="mt-1 font-mono text-[11px] text-[#59564F]">
                                    {cat.earnedPoints} / {cat.maxPoints} ({cat.normalizedPercentage}
                                    %) → +{cat.weightedContribution}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function StudentAcademicHistoryView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const historyQuery = useQuery({
    queryKey: ['student', 'me', 'academic-history'],
    queryFn: () => apiRequest<StudentAcademicHistoryResponseDto>('/me/academic-history'),
  });

  const data = historyQuery.data;

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
        <History className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
        {ts('academicHistoryTitle')}
      </h1>

      <Card className="space-y-4">
        {historyQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !data || data.history.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('historyEmpty')}</p>
        ) : (
          <div className="space-y-3">
            {data.history.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E5DFD3] bg-[#FBF9F4] p-4 text-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#702C36] px-2 py-0.5 text-xs font-semibold text-white">
                      {h.actionType}
                    </span>
                    <span className="font-semibold text-[#242424]">
                      {isAm ? h.programNameAm : h.programNameEn} —{' '}
                      {isAm ? h.academicLevelNameAm : h.academicLevelNameEn}
                    </span>
                  </div>
                  <p className="text-xs text-[#59564F]">
                    {isAm ? h.academicYearNameAm : h.academicYearNameEn}
                    {h.semesterNameEn ? ` · ${isAm ? h.semesterNameAm : h.semesterNameEn}` : ''}
                    {h.classGroupNameEn
                      ? ` · ${isAm ? h.classGroupNameAm : h.classGroupNameEn}`
                      : ''}
                  </p>
                  {h.remarks ? <p className="text-xs text-[#59564F]">{h.remarks}</p> : null}
                </div>
                <div className="text-right text-xs">
                  <span className="rounded-full border border-[#E5DFD3] bg-white px-2.5 py-0.5 font-medium">
                    {h.status}
                  </span>
                  <p className="mt-1 font-mono text-[#59564F]">
                    {new Date(h.effectiveDate).toLocaleDateString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function StudentTranscriptView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const transcriptQuery = useQuery({
    queryKey: ['student', 'me', 'transcript'],
    queryFn: () => apiRequest<StudentTranscriptResponseDto>('/me/transcript'),
  });

  const tr = transcriptQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
            <GraduationCap className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
            {ts('transcriptTitle')}
          </h1>
          <p className="text-xs text-[#59564F]">{ts('transcriptNote')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            disabled={!tr || downloadingPdf}
            onClick={() => {
              if (!tr) return;
              setDownloadingPdf(true);
              void downloadAuthenticatedFile(
                '/me/transcript/pdf',
                `transcript-${tr.student.studentCode}.pdf`,
              ).finally(() => {
                setDownloadingPdf(false);
              });
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {ts('downloadPdf')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={!tr || tr.terms.length === 0}
            onClick={() => {
              window.print();
            }}
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            {ts('printTranscript')}
          </Button>
        </div>
      </div>

      {transcriptQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : !tr ? (
        <Card>
          <p className="text-sm text-[#59564F]">{ts('transcriptEmpty')}</p>
        </Card>
      ) : (
        <Card className="space-y-6 border-t-4 border-t-[#702C36]">
          <div className="border-b border-[#E5DFD3] pb-4">
            <p className="text-lg font-bold text-[#702C36]">
              {isAm ? tr.institutionNameAm : tr.institutionNameEn}
            </p>
            <div className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <span className="text-xs text-[#59564F]">{ts('studentIdLabel')}: </span>
                <span className="font-mono font-semibold">{tr.student.studentCode}</span>
              </div>
              <div>
                <span className="text-xs text-[#59564F]">Name: </span>
                <span className="font-medium">
                  {isAm ? tr.student.fullNameAm : tr.student.fullNameEn}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#59564F]">{ts('programLabel')}: </span>
                <span>
                  {tr.student.programNameEn
                    ? isAm
                      ? tr.student.programNameAm
                      : tr.student.programNameEn
                    : '—'}
                </span>
              </div>
              <div>
                <span className="text-xs text-[#59564F]">{ts('levelLabel')}: </span>
                <span>
                  {tr.student.levelNameEn
                    ? isAm
                      ? tr.student.levelNameAm
                      : tr.student.levelNameEn
                    : '—'}
                </span>
              </div>
            </div>
          </div>

          {tr.terms.length === 0 ? (
            <p className="py-6 text-center text-sm text-[#59564F]">{ts('transcriptEmpty')}</p>
          ) : (
            <>
              <div className="space-y-6">
                {tr.terms.map((term) => (
                  <div key={`${term.academicYearCode}-${term.semesterCode}`} className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#F8F6F0] px-3 py-2 text-xs font-semibold text-[#242424]">
                      <span>
                        {isAm ? term.academicYearNameAm : term.academicYearNameEn} ·{' '}
                        {isAm ? term.semesterNameAm : term.semesterNameEn}
                      </span>
                      <span className="font-mono text-[#702C36]">
                        {ts('termAverage')}: {term.termAverageScore}%
                        {term.termGpa ? ` · GPA: ${term.termGpa}` : ''}
                      </span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-[#E5DFD3] text-xs text-[#59564F]">
                            <th className="py-1.5 pr-3">Code</th>
                            <th className="px-3 py-1.5">Course Title</th>
                            <th className="px-3 py-1.5">{ts('creditsLabel')}</th>
                            <th className="px-3 py-1.5">Score</th>
                            <th className="px-3 py-1.5">Grade</th>
                            <th className="pl-3 py-1.5">GPA</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5DFD3]">
                          {term.courses.map((c) => (
                            <tr key={c.courseResultId}>
                              <td className="py-2 pr-3 font-mono text-xs text-[#702C36]">
                                {c.courseCode}
                              </td>
                              <td className="px-3 py-2 font-medium">
                                {isAm ? c.courseTitleAm : c.courseTitleEn}
                              </td>
                              <td className="px-3 py-2 font-mono text-xs">
                                {c.creditHours ?? '—'}
                              </td>
                              <td className="px-3 py-2 font-mono">{c.finalNumericScore}%</td>
                              <td className="px-3 py-2 font-mono font-bold text-[#702C36]">
                                {c.letterGrade}
                              </td>
                              <td className="pl-3 py-2 font-mono text-xs">
                                {c.gradePoints ?? '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-6 border-t border-[#E5DFD3] pt-4 text-sm font-semibold">
                <span>
                  {ts('cumulativeAverage')}:{' '}
                  <span className="font-mono text-[#702C36]">{tr.cumulativeAverageScore}%</span>
                </span>
                {tr.cumulativeGpa ? (
                  <span>
                    {ts('cumulativeGpa')}:{' '}
                    <span className="font-mono text-[#702C36]">{tr.cumulativeGpa}</span>
                  </span>
                ) : null}
                <span>
                  Courses Passed: {tr.passedCoursesCount} / {tr.totalPublishedCourses}
                </span>
              </div>
            </>
          )}
        </Card>
      )}
    </div>
  );
}
