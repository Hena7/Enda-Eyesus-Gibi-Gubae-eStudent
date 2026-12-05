'use client';

import {
  MARK_STATUSES,
  SUBMISSION_STATUSES,
  type CourseResultDto,
  type MarkStatus,
  type PaginatedResponse,
  type ResultSubmissionDetailDto,
  type ResultSubmissionItemDto,
  type ResultSubmissionSummaryDto,
  type SubmissionStatus,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  History,
  Send,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useEffect, useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

function statusBadgeClass(status: string): string {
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

export function AdminResultsReviewWorkspace() {
  const ta = useTranslations('admin');
  const tt = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<'ALL' | SubmissionStatus>('ALL');
  const [search, setSearch] = useState('');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string>('');
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);

  const [confirmKind, setConfirmKind] = useState<'approve' | 'publish' | null>(null);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  // Revision drawer state for a specific CourseResult inside a PUBLISHED submission
  const [revisionTargetResultId, setRevisionTargetResultId] = useState<string | null>(null);
  const [revisionReason, setRevisionReason] = useState('');
  const [correctionAssessmentId, setCorrectionAssessmentId] = useState('');
  const [correctionStatus, setCorrectionStatus] = useState<MarkStatus>('GRADED');
  const [correctionRawScore, setCorrectionRawScore] = useState('');
  const [correctionRemarks, setCorrectionRemarks] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const queueQuery = useQuery({
    queryKey: ['admin', 'result-submissions', statusFilter, search],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '30' });
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      return apiRequest<PaginatedResponse<ResultSubmissionSummaryDto>>(
        `/result-submissions?${params.toString()}`,
      );
    },
  });

  const firstId = queueQuery.data?.data[0]?.id ?? '';
  useEffect(() => {
    if (!selectedSubmissionId && firstId) {
      setSelectedSubmissionId(firstId);
    }
  }, [firstId, selectedSubmissionId]);

  const detailQuery = useQuery({
    queryKey: ['admin', 'result-submission-detail', selectedSubmissionId],
    enabled: Boolean(selectedSubmissionId),
    queryFn: () =>
      apiRequest<ResultSubmissionDetailDto>(`/result-submissions/${selectedSubmissionId}`),
  });

  const refreshSubmission = () => {
    void queryClient.invalidateQueries({ queryKey: ['admin', 'result-submissions'] });
    if (selectedSubmissionId) {
      void queryClient.invalidateQueries({
        queryKey: ['admin', 'result-submission-detail', selectedSubmissionId],
      });
    }
  };

  const approveMutation = useMutation({
    mutationFn: () =>
      apiRequest<ResultSubmissionDetailDto>(`/result-submissions/${selectedSubmissionId}/approve`, {
        method: 'POST',
      }),
    onSuccess: (updated) => {
      setConfirmKind(null);
      setErrorMsg(null);
      setFeedbackMsg(
        `Submission #${String(updated.submission.submissionNumber)} verified and approved.`,
      );
      refreshSubmission();
    },
    onError: (err) => {
      setConfirmKind(null);
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      apiRequest<ResultSubmissionDetailDto>(`/result-submissions/${selectedSubmissionId}/reject`, {
        method: 'POST',
        body: { rejectionReason: rejectionReason.trim() },
      }),
    onSuccess: (updated) => {
      setShowRejectBox(false);
      setRejectionReason('');
      setErrorMsg(null);
      setFeedbackMsg(
        `Submission #${String(updated.submission.submissionNumber)} rejected; assessments unlocked for teacher revision.`,
      );
      refreshSubmission();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const publishMutation = useMutation({
    mutationFn: () =>
      apiRequest<ResultSubmissionDetailDto>(`/result-submissions/${selectedSubmissionId}/publish`, {
        method: 'POST',
      }),
    onSuccess: (updated) => {
      setConfirmKind(null);
      setErrorMsg(null);
      setFeedbackMsg(
        `Submission #${String(updated.submission.submissionNumber)} published to ${String(updated.items.length)} student(s) with notifications.`,
      );
      refreshSubmission();
    },
    onError: (err) => {
      setConfirmKind(null);
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const revisionMutation = useMutation({
    mutationFn: (courseResultId: string) =>
      apiRequest<CourseResultDto>(`/results/${courseResultId}/revisions`, {
        method: 'POST',
        body: {
          reason: revisionReason.trim(),
          ...(correctionAssessmentId
            ? {
                markCorrections: [
                  {
                    assessmentId: correctionAssessmentId,
                    status: correctionStatus,
                    rawScore:
                      correctionStatus === 'GRADED' && correctionRawScore.trim() !== ''
                        ? Number(correctionRawScore)
                        : null,
                    ...(correctionRemarks.trim() ? { remarks: correctionRemarks.trim() } : {}),
                  },
                ],
              }
            : {}),
        },
      }),
    onSuccess: (updated) => {
      setRevisionTargetResultId(null);
      setRevisionReason('');
      setCorrectionAssessmentId('');
      setCorrectionRawScore('');
      setCorrectionRemarks('');
      setErrorMsg(null);
      setFeedbackMsg(
        `Audited revision v${String(updated.revisionNumber)} applied (${updated.studentCode}: ${updated.finalNumericScore}% · ${updated.letterGrade}).`,
      );
      refreshSubmission();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const handleRejectSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (rejectionReason.trim().length < 3) {
      setErrorMsg(ta('rejectionReasonLabel'));
      return;
    }
    rejectMutation.mutate();
  };

  const handleRevisionSubmit = (e: FormEvent, item: ResultSubmissionItemDto) => {
    e.preventDefault();
    if (revisionReason.trim().length < 5) {
      setErrorMsg(ta('revisionReasonLabel'));
      return;
    }
    revisionMutation.mutate(item.courseResultId);
  };

  const detail = detailQuery.data;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-[#242424]">{ta('resultsTitle')}</h1>
          <p className="text-sm text-[#59564F]">{ta('resultsSubtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | SubmissionStatus);
            }}
            className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
          >
            <option value="ALL">{ta('filterAllStatuses')}</option>
            {SUBMISSION_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
            placeholder={tc('searchPlaceholder')}
            className="min-w-56 flex-1 rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
          />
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

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-[#242424]">{ta('submissionsQueue')}</h2>
        {queueQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (queueQuery.data?.data ?? []).length === 0 ? (
          <p className="py-4 text-sm text-[#59564F]">{ta('noSubmissions')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs text-[#59564F]">
                  <th className="py-2 pr-3">Course</th>
                  <th className="px-3 py-2">Teacher</th>
                  <th className="px-3 py-2">Policy</th>
                  <th className="px-3 py-2">Sub #</th>
                  <th className="px-3 py-2">Records</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="pl-3 py-2">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {(queueQuery.data?.data ?? []).map((sub) => (
                  <tr
                    key={sub.id}
                    className={cn(
                      'transition-colors hover:bg-[#FBF9F4]',
                      selectedSubmissionId === sub.id ? 'bg-[#F8F6F0]' : '',
                    )}
                  >
                    <td className="py-2.5 pr-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubmissionId(sub.id);
                          setExpandedItemId(null);
                          setShowRejectBox(false);
                          setRevisionTargetResultId(null);
                        }}
                        className="text-left focus:outline-none focus:underline"
                      >
                        <div className="font-mono text-xs font-semibold text-[#702C36]">
                          {sub.courseCode} ({sub.sectionCode})
                        </div>
                        <div className="text-xs text-[#242424]">
                          {isAm ? sub.courseTitleAm : sub.courseTitleEn} ·{' '}
                          {isAm ? sub.semesterNameAm : sub.semesterNameEn}
                        </div>
                      </button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#242424]">
                      {(isAm ? sub.submittedByTeacherNameAm : sub.submittedByTeacherNameEn) ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-[#59564F]">
                      {sub.policyCode} v{sub.policyVersionNumber}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">#{sub.submissionNumber}</td>
                    <td className="px-3 py-2.5 font-mono text-xs">{sub.itemsCount}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium',
                          statusBadgeClass(sub.status),
                        )}
                      >
                        {sub.status}
                      </span>
                    </td>
                    <td className="pl-3 py-2.5 font-mono text-xs text-[#59564F]">
                      {sub.submittedAt ? new Date(sub.submittedAt).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {detail ? (
        <Card className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#242424]">
                  {ta('submissionDetails')} · {detail.submission.courseCode} #
                  {detail.submission.submissionNumber}
                </h2>
                <span
                  className={cn(
                    'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                    statusBadgeClass(detail.submission.status),
                  )}
                >
                  {detail.submission.status}
                </span>
              </div>
              <div className="text-xs text-[#59564F]">
                <span className="font-medium">{ta('snapshotHashLabel')}:</span>{' '}
                <code className="rounded bg-[#F8F6F0] px-1.5 py-0.5 font-mono text-[11px] text-[#242424]">
                  {detail.submission.snapshotHash ?? '—'}
                </code>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {detail.submission.status === 'SUBMITTED' ? (
                <>
                  <Button
                    type="button"
                    disabled={approveMutation.isPending}
                    onClick={() => {
                      setConfirmKind('approve');
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    {ta('approveSubmission')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={rejectMutation.isPending}
                    onClick={() => {
                      setShowRejectBox((prev) => !prev);
                    }}
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    {ta('rejectSubmission')}
                  </Button>
                </>
              ) : null}

              {detail.submission.status === 'APPROVED' ? (
                <Button
                  type="button"
                  disabled={publishMutation.isPending}
                  onClick={() => {
                    setConfirmKind('publish');
                  }}
                >
                  <Send className="h-4 w-4" aria-hidden="true" />
                  {ta('publishSubmission')}
                </Button>
              ) : null}
            </div>
          </div>

          {showRejectBox && detail.submission.status === 'SUBMITTED' ? (
            <form
              onSubmit={handleRejectSubmit}
              className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-3"
            >
              <label className="block text-xs font-medium text-red-950">
                {ta('rejectionReasonLabel')}
              </label>
              <textarea
                rows={2}
                value={rejectionReason}
                onChange={(e) => {
                  setRejectionReason(e.target.value);
                }}
                className="w-full rounded border border-red-300 bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
                required
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowRejectBox(false);
                  }}
                >
                  {tc('cancel')}
                </Button>
                <Button type="submit" disabled={rejectMutation.isPending}>
                  {ta('rejectSubmission')}
                </Button>
              </div>
            </form>
          ) : null}

          {detail.submission.rejectionReason ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              {detail.submission.rejectionReason}
            </div>
          ) : null}

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs font-medium text-[#59564F]">
                  <th className="py-2 pr-3">Student</th>
                  <th className="px-3 py-2">{tt('attendancePct')}</th>
                  <th className="px-3 py-2">{tt('finalScore')}</th>
                  <th className="px-3 py-2">{tt('letterGrade')}</th>
                  <th className="px-3 py-2">{tt('passFail')}</th>
                  <th className="px-3 py-2">Revisions</th>
                  <th className="pl-3 py-2 text-right">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {detail.items.map((item) => {
                  const isExpanded = expandedItemId === item.id;
                  const isRevising = revisionTargetResultId === item.courseResultId;

                  return (
                    <Fragment key={item.id}>
                      <tr className="hover:bg-[#FBF9F4]">
                        <td className="py-2.5 pr-3">
                          <div className="font-mono text-xs text-[#59564F]">{item.studentCode}</div>
                          <div className="font-medium text-[#242424]">
                            {isAm ? item.studentNameAm : item.studentNameEn}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs">
                          {item.attendancePercentage ? `${item.attendancePercentage}%` : '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold">
                          {item.finalNumericScore}%
                        </td>
                        <td className="px-3 py-2.5 font-mono font-semibold text-[#702C36]">
                          {item.letterGrade}
                          {item.gradePoints ? ` (${item.gradePoints})` : ''}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-[11px] font-medium',
                              item.isPassed
                                ? 'bg-emerald-100 text-emerald-900'
                                : 'bg-red-100 text-red-900',
                            )}
                          >
                            {item.isPassed ? tt('passedLabel') : tt('failedLabel')}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs">{item.revisions.length}</td>
                        <td className="pl-3 py-2.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {detail.submission.status === 'PUBLISHED' ? (
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 rounded border border-[#E5DFD3] px-2 py-1 text-xs font-medium text-[#702C36] hover:border-[#702C36]"
                                onClick={() => {
                                  if (isRevising) {
                                    setRevisionTargetResultId(null);
                                  } else {
                                    setRevisionTargetResultId(item.courseResultId);
                                    setExpandedItemId(item.id);
                                    setCorrectionAssessmentId(
                                      item.frozenAssessmentMarks[0]?.assessmentId ?? '',
                                    );
                                    setCorrectionStatus(
                                      item.frozenAssessmentMarks[0]?.status ?? 'GRADED',
                                    );
                                    setCorrectionRawScore(
                                      item.frozenAssessmentMarks[0]?.rawScore ?? '',
                                    );
                                  }
                                }}
                              >
                                <History className="h-3.5 w-3.5" aria-hidden="true" />
                                {ta('createRevision')}
                              </button>
                            ) : null}

                            <button
                              type="button"
                              className="inline-flex items-center rounded border border-[#E5DFD3] px-2 py-1 text-xs text-[#59564F] hover:border-[#702C36]"
                              onClick={() => {
                                setExpandedItemId(isExpanded ? null : item.id);
                              }}
                            >
                              {isExpanded ? (
                                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded ? (
                        <tr className="bg-[#FBF9F4]">
                          <td colSpan={7} className="space-y-4 px-4 py-3 text-xs">
                            <div>
                              <div className="mb-1.5 font-semibold text-[#242424]">
                                {ta('frozenMarksHeader')}
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                {item.frozenAssessmentMarks.map((mark) => (
                                  <div
                                    key={mark.assessmentId}
                                    className="rounded border border-[#E5DFD3] bg-white p-2"
                                  >
                                    <div className="font-medium text-[#242424]">
                                      {isAm && mark.titleAm ? mark.titleAm : mark.titleEn} (
                                      {mark.categoryCode})
                                    </div>
                                    <div className="mt-1 font-mono text-[11px] text-[#59564F]">
                                      {mark.rawScore ?? '—'} / {mark.maxScore} · {mark.status}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>

                            {item.revisions.length > 0 ? (
                              <div>
                                <div className="mb-1.5 font-semibold text-[#242424]">
                                  {ta('revisionHistory')}
                                </div>
                                <div className="space-y-1.5">
                                  {item.revisions.map((rev) => (
                                    <div
                                      key={rev.id}
                                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#E5DFD3] bg-white px-2.5 py-2"
                                    >
                                      <div>
                                        <span className="font-mono font-semibold text-[#702C36]">
                                          v{rev.revisionNumber}
                                        </span>{' '}
                                        ·{' '}
                                        <span className="font-mono">
                                          {rev.previousScore ?? '—'} (
                                          {rev.previousLetterGrade ?? '—'}) → {rev.newScore}% (
                                          {rev.newLetterGrade})
                                        </span>
                                        <div className="text-[#59564F]">{rev.reason}</div>
                                      </div>
                                      <span className="font-mono text-[11px] text-[#59564F]">
                                        {new Date(rev.createdAt).toLocaleString()}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            {isRevising ? (
                              <form
                                onSubmit={(e) => {
                                  handleRevisionSubmit(e, item);
                                }}
                                className="space-y-3 rounded-lg border border-[#702C36]/30 bg-white p-3"
                              >
                                <div className="font-semibold text-[#702C36]">
                                  {ta('createRevision')} ({item.studentCode})
                                </div>

                                <div>
                                  <label className="mb-1 block font-medium text-[#242424]">
                                    {ta('revisionReasonLabel')}
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    value={revisionReason}
                                    onChange={(e) => {
                                      setRevisionReason(e.target.value);
                                    }}
                                    className="w-full rounded border border-[#E5DFD3] px-3 py-1.5 text-sm focus:border-[#702C36] focus:outline-none"
                                  />
                                </div>

                                {item.frozenAssessmentMarks.length > 0 ? (
                                  <div className="grid gap-2 sm:grid-cols-4">
                                    <div>
                                      <label className="mb-1 block text-[#59564F]">
                                        {ta('revisionMarkCorrection')}
                                      </label>
                                      <select
                                        value={correctionAssessmentId}
                                        onChange={(e) => {
                                          const nextId = e.target.value;
                                          setCorrectionAssessmentId(nextId);
                                          const found = item.frozenAssessmentMarks.find(
                                            (m) => m.assessmentId === nextId,
                                          );
                                          if (found) {
                                            setCorrectionStatus(found.status);
                                            setCorrectionRawScore(found.rawScore ?? '');
                                          }
                                        }}
                                        className="w-full rounded border border-[#E5DFD3] px-2 py-1.5 text-xs"
                                      >
                                        <option value="">— Recalculate only —</option>
                                        {item.frozenAssessmentMarks.map((m) => (
                                          <option key={m.assessmentId} value={m.assessmentId}>
                                            {m.titleEn} (max {m.maxScore})
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div>
                                      <label className="mb-1 block text-[#59564F]">
                                        Mark Status
                                      </label>
                                      <select
                                        value={correctionStatus}
                                        onChange={(e) => {
                                          setCorrectionStatus(e.target.value as MarkStatus);
                                        }}
                                        className="w-full rounded border border-[#E5DFD3] px-2 py-1.5 text-xs"
                                      >
                                        {MARK_STATUSES.map((st) => (
                                          <option key={st} value={st}>
                                            {st}
                                          </option>
                                        ))}
                                      </select>
                                    </div>

                                    <div>
                                      <label className="mb-1 block text-[#59564F]">Raw Score</label>
                                      <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        disabled={correctionStatus !== 'GRADED'}
                                        value={correctionRawScore}
                                        onChange={(e) => {
                                          setCorrectionRawScore(e.target.value);
                                        }}
                                        className="w-full rounded border border-[#E5DFD3] px-2 py-1.5 text-xs"
                                      />
                                    </div>

                                    <div>
                                      <label className="mb-1 block text-[#59564F]">Remarks</label>
                                      <input
                                        type="text"
                                        value={correctionRemarks}
                                        onChange={(e) => {
                                          setCorrectionRemarks(e.target.value);
                                        }}
                                        className="w-full rounded border border-[#E5DFD3] px-2 py-1.5 text-xs"
                                      />
                                    </div>
                                  </div>
                                ) : null}

                                <div className="flex justify-end gap-2">
                                  <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => {
                                      setRevisionTargetResultId(null);
                                    }}
                                  >
                                    {tc('cancel')}
                                  </Button>
                                  <Button type="submit" disabled={revisionMutation.isPending}>
                                    {ta('revisionApply')}
                                  </Button>
                                </div>
                              </form>
                            ) : null}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirmKind === 'approve'}
        title={ta('confirmApproveTitle')}
        description={ta('confirmApproveDesc')}
        confirmLabel={ta('approveSubmission')}
        isPending={approveMutation.isPending}
        onCancel={() => {
          setConfirmKind(null);
        }}
        onConfirm={() => {
          approveMutation.mutate();
        }}
      />

      <ConfirmDialog
        open={confirmKind === 'publish'}
        title={ta('confirmPublishTitle')}
        description={ta('confirmPublishDesc')}
        confirmLabel={ta('publishSubmission')}
        isPending={publishMutation.isPending}
        onCancel={() => {
          setConfirmKind(null);
        }}
        onConfirm={() => {
          publishMutation.mutate();
        }}
      />
    </div>
  );
}
