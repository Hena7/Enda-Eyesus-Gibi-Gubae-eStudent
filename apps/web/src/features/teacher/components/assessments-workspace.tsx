'use client';

import {
  MARK_STATUSES,
  type AssessmentCategoryDto,
  type AssessmentDto,
  type AssessmentMarksResponse,
  type BulkMarksSaveResultDto,
  type MarkStatus,
  type PaginatedResponse,
  type TeacherCourseOfferingDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardEdit,
  Lock,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useUnsavedWarning } from '@/features/teacher/use-unsaved-warning';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type DraftMarkRow = {
  status: MarkStatus;
  rawScore: string;
  remarks: string;
  expectedVersion: number;
};

type PendingNav =
  { kind: 'offering'; offeringId: string } | { kind: 'assessment'; assessmentId: string };

type ConfirmAction =
  | { kind: 'discardNav'; nav: PendingNav }
  | { kind: 'lockAssessment'; assessment: AssessmentDto }
  | { kind: 'deleteAssessment'; assessment: AssessmentDto };

export function AssessmentsWorkspace() {
  const tt = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string | null>(null);

  // Create/Edit Assessment form
  const [editingAssessmentId, setEditingAssessmentId] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [maxScore, setMaxScore] = useState('20');
  const [assessmentDate, setAssessmentDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [sequenceOrder, setSequenceOrder] = useState('1');
  const [isPublishedToStudents, setIsPublishedToStudents] = useState(false);

  // Marks grid state
  const [draftMarks, setDraftMarks] = useState<Record<string, DraftMarkRow>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useUnsavedWarning(isDirty);

  const offeringsQuery = useQuery({
    queryKey: ['teacher', 'courses', 'lookup'],
    queryFn: () =>
      apiRequest<PaginatedResponse<TeacherCourseOfferingDto>>('/teacher/courses?limit=50'),
  });

  const categoriesQuery = useQuery({
    queryKey: ['teacher', 'assessment-categories'],
    queryFn: () =>
      apiRequest<PaginatedResponse<AssessmentCategoryDto>>('/assessment-categories?limit=100'),
  });

  const firstOfferingId = offeringsQuery.data?.data[0]?.offeringId ?? '';
  useEffect(() => {
    if (!selectedOfferingId && firstOfferingId) {
      setSelectedOfferingId(firstOfferingId);
    }
  }, [firstOfferingId, selectedOfferingId]);

  const firstCategoryId = categoriesQuery.data?.data[0]?.id ?? '';
  useEffect(() => {
    if (!categoryId && firstCategoryId && !editingAssessmentId) {
      setCategoryId(firstCategoryId);
    }
  }, [firstCategoryId, categoryId, editingAssessmentId]);

  const assessmentsQuery = useQuery({
    queryKey: ['teacher', 'assessments', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<PaginatedResponse<AssessmentDto>>(
        `/course-offerings/${selectedOfferingId}/assessments?limit=100`,
      ),
  });

  const marksQuery = useQuery({
    queryKey: ['teacher', 'assessment-marks', selectedAssessmentId],
    enabled: Boolean(selectedAssessmentId),
    queryFn: () =>
      apiRequest<AssessmentMarksResponse>(`/assessments/${selectedAssessmentId ?? ''}/marks`),
  });

  useEffect(() => {
    if (!marksQuery.data) return;
    const nextDraft: Record<string, DraftMarkRow> = {};
    for (const row of marksQuery.data.roster) {
      nextDraft[row.enrollmentId] = {
        status: row.status ?? 'GRADED',
        rawScore: row.rawScore ?? '',
        remarks: row.remarks ?? '',
        expectedVersion: row.version,
      };
    }
    setDraftMarks(nextDraft);
    setIsDirty(false);
  }, [marksQuery.data]);

  const resetAssessmentForm = () => {
    setEditingAssessmentId(null);
    setTitleEn('');
    setTitleAm('');
    setMaxScore('20');
    setAssessmentDate('');
    setDueDate('');
    setSequenceOrder('1');
    setIsPublishedToStudents(false);
    if (firstCategoryId) setCategoryId(firstCategoryId);
  };

  const applyPendingNav = (nav: PendingNav) => {
    if (nav.kind === 'offering') {
      setSelectedOfferingId(nav.offeringId);
      setSelectedAssessmentId(null);
      setDraftMarks({});
      resetAssessmentForm();
      setIsDirty(false);
    } else {
      setSelectedAssessmentId(nav.assessmentId);
      setIsDirty(false);
    }
    setConfirmAction(null);
    setErrorMsg(null);
    setFeedbackMsg(null);
  };

  const requestNav = (nav: PendingNav) => {
    if (isDirty) {
      setConfirmAction({ kind: 'discardNav', nav });
    } else {
      applyPendingNav(nav);
    }
  };

  const saveAssessmentMutation = useMutation({
    mutationFn: () => {
      const payload = {
        categoryId,
        titleEn: titleEn.trim(),
        ...(titleAm.trim() ? { titleAm: titleAm.trim() } : {}),
        maxScore: Number(maxScore),
        ...(assessmentDate ? { assessmentDate } : {}),
        ...(dueDate ? { dueDate } : {}),
        sequenceOrder: Number(sequenceOrder || '1'),
        isPublishedToStudents,
      };

      if (editingAssessmentId) {
        return apiRequest<AssessmentDto>(`/assessments/${editingAssessmentId}`, {
          method: 'PATCH',
          body: payload,
        });
      }

      return apiRequest<AssessmentDto>(`/course-offerings/${selectedOfferingId}/assessments`, {
        method: 'POST',
        body: payload,
      });
    },
    onSuccess: (saved) => {
      setErrorMsg(null);
      setFeedbackMsg(
        editingAssessmentId ? 'Assessment updated.' : `Assessment created: ${saved.titleEn}`,
      );
      resetAssessmentForm();
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessments', selectedOfferingId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessment-marks', saved.id],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const lockAssessmentMutation = useMutation({
    mutationFn: (assessmentId: string) =>
      apiRequest<AssessmentDto>(`/assessments/${assessmentId}`, {
        method: 'PATCH',
        body: { isLocked: true },
      }),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedbackMsg(`Assessment locked: ${updated.titleEn}`);
      setConfirmAction(null);
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessments', selectedOfferingId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessment-marks', updated.id],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setConfirmAction(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const deleteAssessmentMutation = useMutation({
    mutationFn: (assessmentId: string) =>
      apiRequest<{ deleted: true }>(`/assessments/${assessmentId}`, {
        method: 'DELETE',
      }),
    onSuccess: (_res, deletedId) => {
      setErrorMsg(null);
      setFeedbackMsg('Assessment deleted.');
      setConfirmAction(null);
      if (selectedAssessmentId === deletedId) {
        setSelectedAssessmentId(null);
        setDraftMarks({});
        setIsDirty(false);
      }
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessments', selectedOfferingId],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setConfirmAction(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const activeAssessment = marksQuery.data?.assessment ?? null;
  const maxScoreLimit = activeAssessment ? Number(activeAssessment.maxScore) : 0;

  const isRowInvalid = (draft: DraftMarkRow | undefined): boolean => {
    if (!draft || draft.status !== 'GRADED') return false;
    if (!draft.rawScore.trim()) return true;
    const val = Number(draft.rawScore);
    return !Number.isFinite(val) || val < 0 || val > maxScoreLimit;
  };

  const hasInvalidScores = Boolean(
    marksQuery.data?.roster.some((row) => isRowInvalid(draftMarks[row.enrollmentId])),
  );

  const saveMarksMutation = useMutation({
    mutationFn: () => {
      if (!selectedAssessmentId || !marksQuery.data) {
        throw new Error('Select an assessment first.');
      }
      if (hasInvalidScores) {
        throw new Error(tt('maxScoreError'));
      }

      const marks = marksQuery.data.roster.map((row) => {
        const draft = draftMarks[row.enrollmentId] ?? {
          status: 'GRADED' as MarkStatus,
          rawScore: '',
          remarks: '',
          expectedVersion: row.version,
        };
        return {
          enrollmentId: row.enrollmentId,
          status: draft.status,
          rawScore: draft.status === 'GRADED' ? Number(draft.rawScore) : null,
          ...(draft.remarks.trim() ? { remarks: draft.remarks.trim() } : {}),
          expectedVersion: draft.expectedVersion,
        };
      });

      return apiRequest<BulkMarksSaveResultDto>(`/assessments/${selectedAssessmentId}/marks/bulk`, {
        method: 'PUT',
        body: { marks },
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setIsDirty(false);
      setFeedbackMsg(`Saved ${String(res.savedCount)} student mark entries cleanly.`);
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessments', selectedOfferingId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'assessment-marks', selectedAssessmentId],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : tc('errorGeneric'),
      );
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#242424]">{tt('assessmentsTitle')}</h1>
          <p className="text-sm text-[#59564F]">{tt('subtitle')}</p>
        </div>
        {isDirty ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tt('unsavedBadge')}</span>
          </span>
        ) : null}
      </div>

      {/* Offering Selector */}
      <Card className="space-y-2">
        <label htmlFor="assessments-offering-select" className="text-sm font-medium text-[#242424]">
          {tt('selectOffering')}
        </label>
        <select
          id="assessments-offering-select"
          value={selectedOfferingId}
          onChange={(e) => {
            requestNav({ kind: 'offering', offeringId: e.target.value });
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

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {errorMsg}
        </div>
      ) : null}

      {feedbackMsg ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedbackMsg}</span>
        </div>
      ) : null}

      {selectedOfferingId ? (
        <>
          {/* Create / Edit Assessment Form */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#702C36]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{editingAssessmentId ? tt('editAssessment') : tt('createAssessment')}</span>
              </h2>
              {editingAssessmentId ? (
                <Button
                  variant="outline"
                  onClick={resetAssessmentForm}
                  className="min-h-9 px-3 text-xs"
                >
                  {tc('cancel')}
                </Button>
              ) : null}
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                saveAssessmentMutation.mutate();
              }}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              <select
                required
                aria-label={tt('categoryLabel')}
                value={categoryId}
                onChange={(e) => {
                  setCategoryId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">{tt('categoryLabel')}...</option>
                {(categoriesQuery.data?.data ?? []).map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {isAm ? cat.nameAm : cat.nameEn} ({cat.code})
                  </option>
                ))}
              </select>

              <input
                type="text"
                required
                value={titleEn}
                onChange={(e) => {
                  setTitleEn(e.target.value);
                }}
                placeholder="Assessment Title (English) *"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <input
                type="text"
                value={titleAm}
                onChange={(e) => {
                  setTitleAm(e.target.value);
                }}
                placeholder="የምዘና ርዕስ (Amharic, opt.)"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <input
                type="number"
                required
                min={0.01}
                max={10000}
                step="0.01"
                aria-label={tt('maxScoreLabel')}
                value={maxScore}
                onChange={(e) => {
                  setMaxScore(e.target.value);
                }}
                placeholder={`${tt('maxScoreLabel')} *`}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <input
                type="date"
                aria-label="Assessment Date"
                value={assessmentDate}
                onChange={(e) => {
                  setAssessmentDate(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <input
                type="date"
                aria-label="Due Date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <input
                type="number"
                min={1}
                max={100}
                value={sequenceOrder}
                onChange={(e) => {
                  setSequenceOrder(e.target.value);
                }}
                placeholder="Order (1, 2, ...)"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <label className="flex min-h-11 items-center gap-2 rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] px-3 text-xs text-[#242424]">
                <input
                  type="checkbox"
                  checked={isPublishedToStudents}
                  onChange={(e) => {
                    setIsPublishedToStudents(e.target.checked);
                  }}
                />
                <span>Visible to enrolled students</span>
              </label>

              <div className="flex justify-end sm:col-span-2 lg:col-span-4">
                <Button type="submit" disabled={saveAssessmentMutation.isPending}>
                  {tc('save')}
                </Button>
              </div>
            </form>
          </Card>

          {/* Assessments List */}
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-[#242424]">Course Assessments</h2>
            {assessmentsQuery.isLoading ? (
              <p className="text-sm text-[#59564F]">{tc('loading')}</p>
            ) : !assessmentsQuery.data?.data.length ? (
              <p className="text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Category</th>
                      <th className="px-3 py-2">Title</th>
                      <th className="px-3 py-2">{tt('maxScoreLabel')}</th>
                      <th className="px-3 py-2">Graded</th>
                      <th className="px-3 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {assessmentsQuery.data.data.map((a) => (
                      <tr
                        key={a.id}
                        className={selectedAssessmentId === a.id ? 'bg-[#F8F6F0]' : undefined}
                      >
                        <td className="px-3 py-2.5 text-xs">{a.sequenceOrder}</td>
                        <td className="px-3 py-2.5 text-xs font-medium text-[#702C36]">
                          {isAm ? a.categoryNameAm : a.categoryNameEn}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-[#242424]">
                            {isAm && a.titleAm ? a.titleAm : a.titleEn}
                          </div>
                          {a.assessmentDate ? (
                            <div className="text-xs text-[#59564F]">{a.assessmentDate}</div>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold">
                          {a.maxScore}
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          <span>{a.gradedCount}</span>
                          {a.isLocked ? (
                            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                              {tt('lockedBadge')}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              variant={selectedAssessmentId === a.id ? 'primary' : 'outline'}
                              onClick={() => {
                                requestNav({ kind: 'assessment', assessmentId: a.id });
                              }}
                              className="min-h-8 px-2.5 py-1 text-xs"
                            >
                              <ClipboardEdit className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tt('enterMarks')}</span>
                            </Button>

                            {!a.isLocked ? (
                              <>
                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setEditingAssessmentId(a.id);
                                    setCategoryId(a.categoryId);
                                    setTitleEn(a.titleEn);
                                    setTitleAm(a.titleAm ?? '');
                                    setMaxScore(a.maxScore);
                                    setAssessmentDate(a.assessmentDate ?? '');
                                    setDueDate(a.dueDate ?? '');
                                    setSequenceOrder(String(a.sequenceOrder));
                                    setIsPublishedToStudents(a.isPublishedToStudents);
                                  }}
                                  className="min-h-8 px-2 py-1 text-xs"
                                >
                                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                </Button>

                                <Button
                                  variant="outline"
                                  onClick={() => {
                                    setConfirmAction({ kind: 'lockAssessment', assessment: a });
                                  }}
                                  className="min-h-8 px-2 py-1 text-xs"
                                >
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tt('lockAssessment')}</span>
                                </Button>

                                {a.gradedCount === 0 ? (
                                  <Button
                                    variant="subtle"
                                    onClick={() => {
                                      setConfirmAction({ kind: 'deleteAssessment', assessment: a });
                                    }}
                                    className="min-h-8 px-2 py-1 text-xs"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  </Button>
                                ) : null}
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Bulk Marks Entry Grid */}
          {selectedAssessmentId && activeAssessment ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#242424]">
                    {tt('enterMarks')} —{' '}
                    {isAm && activeAssessment.titleAm
                      ? activeAssessment.titleAm
                      : activeAssessment.titleEn}{' '}
                    ({tt('maxScoreLabel')}: {activeAssessment.maxScore})
                  </h2>
                  {activeAssessment.isLocked ? (
                    <p className="text-xs font-medium text-amber-800">
                      This assessment is locked and read-only.
                    </p>
                  ) : null}
                </div>

                <Button
                  type="button"
                  disabled={
                    activeAssessment.isLocked || hasInvalidScores || saveMarksMutation.isPending
                  }
                  onClick={() => {
                    saveMarksMutation.mutate();
                  }}
                >
                  {tt('saveMarks')}
                </Button>
              </div>

              {hasInvalidScores ? (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800"
                >
                  {tt('maxScoreError')} (0 – {activeAssessment.maxScore})
                </div>
              ) : null}

              {marksQuery.isLoading ? (
                <p className="text-sm text-[#59564F]">{tc('loading')}</p>
              ) : !marksQuery.data?.roster.length ? (
                <p className="text-sm text-[#59564F]">{tc('empty')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                        <th className="px-3 py-2">Student ID</th>
                        <th className="px-3 py-2">Student Name</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Score (/ {activeAssessment.maxScore})</th>
                        <th className="px-3 py-2">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]">
                      {marksQuery.data.roster.map((row) => {
                        const draft = draftMarks[row.enrollmentId] ?? {
                          status: 'GRADED' as MarkStatus,
                          rawScore: '',
                          remarks: '',
                          expectedVersion: row.version,
                        };
                        const invalid = isRowInvalid(draft);

                        return (
                          <tr key={row.enrollmentId}>
                            <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#702C36]">
                              {row.studentCode}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="font-medium text-[#242424]">
                                {isAm
                                  ? `${row.firstNameAm} ${row.lastNameAm}`
                                  : `${row.firstNameEn} ${row.lastNameEn}`}
                              </div>
                              <div className="text-[11px] text-[#59564F]">
                                v{draft.expectedVersion}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <select
                                aria-label={`Status for ${row.studentCode}`}
                                disabled={activeAssessment.isLocked}
                                value={draft.status}
                                onChange={(e) => {
                                  const nextStatus = e.target.value as MarkStatus;
                                  setDraftMarks((prev) => ({
                                    ...prev,
                                    [row.enrollmentId]: {
                                      status: nextStatus,
                                      rawScore:
                                        nextStatus === 'GRADED'
                                          ? (prev[row.enrollmentId]?.rawScore ?? '')
                                          : '',
                                      remarks: prev[row.enrollmentId]?.remarks ?? '',
                                      expectedVersion:
                                        prev[row.enrollmentId]?.expectedVersion ?? row.version,
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                              >
                                {MARK_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="number"
                                min={0}
                                max={maxScoreLimit}
                                step="0.01"
                                disabled={activeAssessment.isLocked || draft.status !== 'GRADED'}
                                aria-label={`Score for ${row.studentCode}`}
                                value={draft.rawScore}
                                onChange={(e) => {
                                  const rawVal = e.target.value;
                                  setDraftMarks((prev) => ({
                                    ...prev,
                                    [row.enrollmentId]: {
                                      status: prev[row.enrollmentId]?.status ?? 'GRADED',
                                      rawScore: rawVal,
                                      remarks: prev[row.enrollmentId]?.remarks ?? '',
                                      expectedVersion:
                                        prev[row.enrollmentId]?.expectedVersion ?? row.version,
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                placeholder={`0–${activeAssessment.maxScore}`}
                                className={cn(
                                  'min-h-9 w-28 rounded-lg border px-2.5 text-xs font-mono disabled:bg-gray-100',
                                  invalid
                                    ? 'border-red-500 bg-red-50 text-red-900'
                                    : 'border-[#E5DFD3] bg-white',
                                )}
                              />
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="text"
                                disabled={activeAssessment.isLocked}
                                value={draft.remarks}
                                onChange={(e) => {
                                  const remarksVal = e.target.value;
                                  setDraftMarks((prev) => ({
                                    ...prev,
                                    [row.enrollmentId]: {
                                      status: prev[row.enrollmentId]?.status ?? 'GRADED',
                                      rawScore: prev[row.enrollmentId]?.rawScore ?? '',
                                      remarks: remarksVal,
                                      expectedVersion:
                                        prev[row.enrollmentId]?.expectedVersion ?? row.version,
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                placeholder="Remarks (opt.)"
                                className="min-h-9 w-full min-w-40 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          ) : null}
        </>
      ) : null}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.kind === 'discardNav'
            ? tt('unsavedChangesTitle')
            : confirmAction?.kind === 'lockAssessment'
              ? 'Lock Assessment?'
              : 'Delete Assessment?'
        }
        description={
          confirmAction?.kind === 'discardNav'
            ? tt('unsavedChangesDesc')
            : confirmAction?.kind === 'lockAssessment'
              ? `Locking "${confirmAction.assessment.titleEn}" prevents further mark edits until unlocked by Super Admin.`
              : confirmAction?.kind === 'deleteAssessment'
                ? `Delete "${confirmAction.assessment.titleEn}" permanently?`
                : ''
        }
        confirmLabel={confirmAction?.kind === 'discardNav' ? tt('discardAction') : tc('save')}
        isPending={lockAssessmentMutation.isPending || deleteAssessmentMutation.isPending}
        onCancel={() => {
          setConfirmAction(null);
        }}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === 'discardNav') {
            applyPendingNav(confirmAction.nav);
          } else if (confirmAction.kind === 'lockAssessment') {
            lockAssessmentMutation.mutate(confirmAction.assessment.id);
          } else {
            deleteAssessmentMutation.mutate(confirmAction.assessment.id);
          }
        }}
      />
    </div>
  );
}
