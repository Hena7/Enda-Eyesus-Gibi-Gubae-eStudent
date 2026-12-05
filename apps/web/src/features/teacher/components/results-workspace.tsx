'use client';

import {
  type CourseResultDto,
  type OfferingResultsOverviewDto,
  type PaginatedResponse,
  type ResultSubmissionDetailDto,
  type SubmissionStatus,
  type TeacherCourseOfferingDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  Send,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useEffect, useState } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

function statusPillClass(status: string): string {
  switch (status) {
    case 'PUBLISHED':
      return 'bg-emerald-100 text-emerald-900';
    case 'APPROVED':
      return 'bg-sky-100 text-sky-900';
    case 'SUBMITTED':
      return 'bg-amber-100 text-amber-900';
    case 'REJECTED':
      return 'bg-red-100 text-red-900';
    case 'SUPERSEDED':
      return 'bg-zinc-200 text-zinc-700';
    default:
      return 'bg-[#F8F6F0] text-[#59564F]';
  }
}

export function TeacherResultsWorkspace() {
  const tt = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [expandedEnrollmentId, setExpandedEnrollmentId] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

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

  const overviewQuery = useQuery({
    queryKey: ['teacher', 'offering-results', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<OfferingResultsOverviewDto>(`/course-offerings/${selectedOfferingId}/results`),
  });

  const previewMutation = useMutation({
    mutationFn: () =>
      apiRequest<OfferingResultsOverviewDto>(
        `/course-offerings/${selectedOfferingId}/results/calculate-preview`,
        { method: 'POST' },
      ),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedbackMsg(
        `Draft preview calculated for ${String(updated.results.length)} enrolled student(s).`,
      );
      queryClient.setQueryData(['teacher', 'offering-results', selectedOfferingId], updated);
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const submitMutation = useMutation({
    mutationFn: () =>
      apiRequest<ResultSubmissionDetailDto>(
        `/course-offerings/${selectedOfferingId}/results/submit`,
        { method: 'POST' },
      ),
    onSuccess: (detail) => {
      setConfirmSubmit(false);
      setErrorMsg(null);
      setFeedbackMsg(
        `Submission #${String(detail.submission.submissionNumber)} submitted (${String(detail.items.length)} student records locked).`,
      );
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'offering-results', selectedOfferingId],
      });
    },
    onError: (err) => {
      setConfirmSubmit(false);
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const overview = overviewQuery.data;
  const latestStatus: SubmissionStatus | null = overview?.latestSubmission?.status ?? null;
  const isLocked =
    latestStatus === 'SUBMITTED' || latestStatus === 'APPROVED' || latestStatus === 'PUBLISHED';

  const renderStudentRow = (row: CourseResultDto) => {
    const isExpanded = expandedEnrollmentId === row.enrollmentId;
    const warnings = row.calculationBreakdownJson.warnings;

    return (
      <Fragment key={row.id}>
        <tr className="hover:bg-[#FBF9F4]">
          <td className="py-2.5 pr-3">
            <div className="font-mono text-xs text-[#59564F]">{row.studentCode}</div>
            <div className="font-medium text-[#242424]">
              {isAm ? row.studentNameAm : row.studentNameEn}
            </div>
          </td>
          <td className="px-3 py-2.5 font-mono text-xs text-[#59564F]">
            {row.attendancePercentage ? `${row.attendancePercentage}%` : '—'}
          </td>
          <td className="px-3 py-2.5 font-mono text-xs text-[#242424]">
            {row.weightedAssessmentScore}
          </td>
          <td className="px-3 py-2.5 font-mono font-semibold text-[#242424]">
            {row.finalNumericScore}%
          </td>
          <td className="px-3 py-2.5 font-mono font-semibold text-[#702C36]">
            {row.letterGrade}
            {row.gradePoints ? ` (${row.gradePoints})` : ''}
          </td>
          <td className="px-3 py-2.5">
            <span
              className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                row.isPassed ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900',
              )}
            >
              {row.isPassed ? tt('passedLabel') : tt('failedLabel')}
            </span>
          </td>
          <td className="px-3 py-2.5">
            <span
              className={cn(
                'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                statusPillClass(row.status),
              )}
            >
              {row.status}
            </span>
          </td>
          <td className="px-3 py-2.5 font-mono text-xs">
            v{row.revisionNumber}
            {warnings.length > 0 ? (
              <span
                className="ml-1.5 inline-flex items-center text-amber-700"
                title={warnings.join('; ')}
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            ) : null}
          </td>
          <td className="pl-3 py-2.5 text-right">
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] px-2 py-1 text-xs text-[#59564F] hover:border-[#702C36] hover:text-[#702C36]"
              onClick={() => {
                setExpandedEnrollmentId(isExpanded ? null : row.enrollmentId);
              }}
            >
              {isExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </td>
        </tr>
        {isExpanded ? (
          <tr key={`${row.id}-breakdown`} className="bg-[#FBF9F4]">
            <td colSpan={9} className="px-4 py-3 text-xs">
              <div className="space-y-2">
                {warnings.length > 0 ? (
                  <div className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-900">
                    {warnings.join(' · ')}
                  </div>
                ) : null}
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {row.calculationBreakdownJson.categories.map((cat) => (
                    <div
                      key={cat.categoryId}
                      className="rounded border border-[#E5DFD3] bg-white p-2"
                    >
                      <div className="font-semibold text-[#242424]">
                        {isAm ? cat.categoryNameAm : cat.categoryNameEn} (
                        {cat.configuredWeightPercentage}%)
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#59564F]">
                        {cat.earnedPoints} / {cat.maxPoints} ({cat.normalizedPercentage}%) → +
                        {cat.weightedContribution}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </td>
          </tr>
        ) : null}
      </Fragment>
    );
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold text-[#242424]">{tt('resultsTitle')}</h1>
            <p className="text-sm text-[#59564F]">{tt('resultsSubtitle')}</p>
          </div>
          <div className="w-full sm:w-80">
            <label className="mb-1 block text-xs font-medium text-[#59564F]">
              {tt('selectOffering')}
            </label>
            <select
              value={selectedOfferingId}
              onChange={(e) => {
                setSelectedOfferingId(e.target.value);
                setExpandedEnrollmentId(null);
                setErrorMsg(null);
                setFeedbackMsg(null);
              }}
              className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
            >
              {(offeringsQuery.data?.data ?? []).map((off) => (
                <option key={off.offeringId} value={off.offeringId}>
                  {off.courseCode} — {isAm ? off.courseTitleAm : off.courseTitleEn} (
                  {off.sectionCode} · {isAm ? off.semesterNameAm : off.semesterNameEn})
                </option>
              ))}
            </select>
          </div>
        </div>

        {errorMsg ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {errorMsg}
          </div>
        ) : null}
        {feedbackMsg ? (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{feedbackMsg}</span>
          </div>
        ) : null}
      </Card>

      {overviewQuery.isLoading ? (
        <Card>
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        </Card>
      ) : null}

      {overview ? (
        <>
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4 text-sm">
                <div>
                  <span className="text-xs text-[#59564F]">{tt('activePolicyLabel')}: </span>
                  {overview.resolvedPolicyCode ? (
                    <span className="font-mono font-semibold text-[#702C36]">
                      {overview.resolvedPolicyCode} v{overview.resolvedPolicyVersionNumber}
                    </span>
                  ) : (
                    <span className="text-amber-800">{tt('noActivePolicy')}</span>
                  )}
                </div>

                {overview.latestSubmission ? (
                  <div>
                    <span className="text-xs text-[#59564F]">{tt('latestSubmissionStatus')}: </span>
                    <span
                      className={cn(
                        'inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold',
                        statusPillClass(overview.latestSubmission.status),
                      )}
                    >
                      #{overview.latestSubmission.submissionNumber} ·{' '}
                      {overview.latestSubmission.status}
                    </span>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    !overview.resolvedPolicyVersionId || isLocked || previewMutation.isPending
                  }
                  onClick={() => {
                    previewMutation.mutate();
                  }}
                >
                  <Calculator className="h-4 w-4" aria-hidden="true" />
                  {tt('calculatePreview')}
                </Button>

                <Button
                  type="button"
                  disabled={
                    !overview.resolvedPolicyVersionId ||
                    isLocked ||
                    overview.results.length === 0 ||
                    submitMutation.isPending
                  }
                  onClick={() => {
                    setConfirmSubmit(true);
                  }}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {tt('submitResults')}
                </Button>
              </div>
            </div>

            {isLocked ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{tt('submissionLockedNotice')}</span>
              </div>
            ) : null}

            {overview.latestSubmission?.status === 'REJECTED' &&
            overview.latestSubmission.rejectionReason ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
                <div className="font-semibold">{tt('rejectionFeedback')}</div>
                <p className="mt-1">{overview.latestSubmission.rejectionReason}</p>
              </div>
            ) : null}

            {overview.results.length === 0 ? (
              <p className="rounded-lg border border-dashed border-[#E5DFD3] p-6 text-center text-sm text-[#59564F]">
                {tt('noDraftResults')}
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs font-medium text-[#59564F]">
                      <th className="py-2 pr-3">Student</th>
                      <th className="px-3 py-2">{tt('attendancePct')}</th>
                      <th className="px-3 py-2">{tt('weightedAssessment')}</th>
                      <th className="px-3 py-2">{tt('finalScore')}</th>
                      <th className="px-3 py-2">{tt('letterGrade')}</th>
                      <th className="px-3 py-2">{tt('passFail')}</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">{tt('revisionCount')}</th>
                      <th className="pl-3 py-2 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {overview.results.map(renderStudentRow)}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {overview.submissions.length > 0 ? (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[#242424]">{tt('submissionHistory')}</h2>
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-[#59564F]">
                      <th className="py-2 pr-3">#</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Policy</th>
                      <th className="px-3 py-2">Records</th>
                      <th className="px-3 py-2">Submitted At</th>
                      <th className="px-3 py-2">Snapshot SHA-256</th>
                      <th className="pl-3 py-2">Feedback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {overview.submissions.map((sub) => (
                      <tr key={sub.id}>
                        <td className="py-2 pr-3 font-mono font-semibold">
                          #{sub.submissionNumber}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-medium',
                              statusPillClass(sub.status),
                            )}
                          >
                            {sub.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {sub.policyCode} v{sub.policyVersionNumber}
                        </td>
                        <td className="px-3 py-2 font-mono">{sub.itemsCount}</td>
                        <td className="px-3 py-2 font-mono text-[#59564F]">
                          {sub.submittedAt ? new Date(sub.submittedAt).toLocaleString() : '—'}
                        </td>
                        <td className="px-3 py-2 font-mono text-[#59564F]">
                          {sub.snapshotHash ? `${sub.snapshotHash.slice(0, 12)}…` : '—'}
                        </td>
                        <td className="pl-3 py-2 text-red-800">{sub.rejectionReason ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : null}

          {overview.revisions.length > 0 ? (
            <Card className="space-y-3">
              <h2 className="text-base font-semibold text-[#242424]">Audit Revisions</h2>
              <div className="space-y-2 text-xs">
                {overview.revisions.map((rev) => (
                  <div
                    key={rev.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E5DFD3] bg-[#FBF9F4] p-2.5"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#702C36]">
                        v{rev.revisionNumber}
                      </span>{' '}
                      ·{' '}
                      <span className="font-mono">
                        {rev.previousScore ?? '—'} ({rev.previousLetterGrade ?? '—'}) →{' '}
                        {rev.newScore}% ({rev.newLetterGrade})
                      </span>
                      <div className="mt-0.5 text-[#59564F]">{rev.reason}</div>
                    </div>
                    <div className="font-mono text-[11px] text-[#59564F]">
                      {new Date(rev.createdAt).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        open={confirmSubmit}
        title={tt('confirmSubmitTitle')}
        description={tt('confirmSubmitDesc')}
        confirmLabel={tt('submitResults')}
        isPending={submitMutation.isPending}
        onCancel={() => {
          setConfirmSubmit(false);
        }}
        onConfirm={() => {
          submitMutation.mutate();
        }}
      />
    </div>
  );
}
