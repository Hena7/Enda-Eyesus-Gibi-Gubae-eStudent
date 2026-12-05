'use client';

import {
  ATTENDANCE_STATUSES,
  type AttendanceSessionDto,
  type AttendanceSessionRecordsResponse,
  type AttendanceStatus,
  type BulkAttendanceSaveResultDto,
  type PaginatedResponse,
  type TeacherCourseOfferingDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  LockOpen,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useUnsavedWarning } from '@/features/teacher/use-unsaved-warning';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type DraftAttendanceRow = {
  status: AttendanceStatus | null;
  remarks: string;
};

type PendingNavigation =
  { kind: 'offering'; offeringId: string } | { kind: 'session'; sessionId: string };

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function AttendanceWorkspace() {
  const tt = useTranslations('teacher');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [selectedOfferingId, setSelectedOfferingId] = useState('');
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);

  // Create session form
  const [sessionDate, setSessionDate] = useState(todayIsoDate);
  const [sessionNumber, setSessionNumber] = useState('1');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [topicEn, setTopicEn] = useState('');
  const [topicAm, setTopicAm] = useState('');

  // Editable attendance grid + dirty tracking
  const [draftRows, setDraftRows] = useState<Record<string, DraftAttendanceRow>>({});
  const [isDirty, setIsDirty] = useState(false);
  const [pendingNav, setPendingNav] = useState<PendingNavigation | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  useUnsavedWarning(isDirty);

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

  const sessionsQuery = useQuery({
    queryKey: ['teacher', 'attendance-sessions', selectedOfferingId],
    enabled: Boolean(selectedOfferingId),
    queryFn: () =>
      apiRequest<PaginatedResponse<AttendanceSessionDto>>(
        `/course-offerings/${selectedOfferingId}/attendance-sessions?limit=50`,
      ),
  });

  const recordsQuery = useQuery({
    queryKey: ['teacher', 'attendance-records', selectedSessionId],
    enabled: Boolean(selectedSessionId),
    queryFn: () =>
      apiRequest<AttendanceSessionRecordsResponse>(
        `/attendance-sessions/${selectedSessionId ?? ''}/records`,
      ),
  });

  useEffect(() => {
    if (!recordsQuery.data) return;
    const nextDraft: Record<string, DraftAttendanceRow> = {};
    for (const row of recordsQuery.data.roster) {
      nextDraft[row.enrollmentId] = {
        status: row.status,
        remarks: row.remarks ?? '',
      };
    }
    setDraftRows(nextDraft);
    setIsDirty(false);
  }, [recordsQuery.data]);

  const applyPendingNav = (nav: PendingNavigation) => {
    if (nav.kind === 'offering') {
      setSelectedOfferingId(nav.offeringId);
      setSelectedSessionId(null);
      setDraftRows({});
      setIsDirty(false);
    } else {
      setSelectedSessionId(nav.sessionId);
      setIsDirty(false);
    }
    setPendingNav(null);
    setFeedbackMsg(null);
    setErrorMsg(null);
  };

  const requestNav = (nav: PendingNavigation) => {
    if (isDirty) {
      setPendingNav(nav);
    } else {
      applyPendingNav(nav);
    }
  };

  const createSessionMutation = useMutation({
    mutationFn: () =>
      apiRequest<AttendanceSessionDto>(
        `/course-offerings/${selectedOfferingId}/attendance-sessions`,
        {
          method: 'POST',
          body: {
            sessionDate,
            sessionNumber: Number(sessionNumber || '1'),
            ...(startTime.trim() ? { startTime: startTime.trim() } : {}),
            ...(endTime.trim() ? { endTime: endTime.trim() } : {}),
            ...(topicEn.trim() ? { topicEn: topicEn.trim() } : {}),
            ...(topicAm.trim() ? { topicAm: topicAm.trim() } : {}),
          },
        },
      ),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedbackMsg(
        `Attendance session created (${created.sessionDate} #${String(created.sessionNumber)}).`,
      );
      setTopicEn('');
      setTopicAm('');
      setStartTime('');
      setEndTime('');
      setSelectedSessionId(created.id);
      setIsDirty(false);
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'attendance-sessions', selectedOfferingId],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const toggleSessionStatusMutation = useMutation({
    mutationFn: ({ sessionId, status }: { sessionId: string; status: 'OPEN' | 'FINALIZED' }) =>
      apiRequest<AttendanceSessionDto>(`/attendance-sessions/${sessionId}`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedbackMsg(`Session marked as ${updated.status}.`);
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'attendance-sessions', selectedOfferingId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'attendance-records', updated.id],
      });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const bulkSaveMutation = useMutation({
    mutationFn: () => {
      if (!selectedSessionId || !recordsQuery.data) {
        throw new Error('Select a session first.');
      }
      const records = recordsQuery.data.roster
        .map((row) => {
          const entry = draftRows[row.enrollmentId];
          if (!entry?.status) return null;
          return {
            enrollmentId: row.enrollmentId,
            status: entry.status,
            ...(entry.remarks.trim() ? { remarks: entry.remarks.trim() } : {}),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (records.length === 0) {
        throw new Error('Select attendance status for at least one student.');
      }

      return apiRequest<BulkAttendanceSaveResultDto>(
        `/attendance-sessions/${selectedSessionId}/records/bulk`,
        {
          method: 'PUT',
          body: { records },
        },
      );
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setIsDirty(false);
      setFeedbackMsg(
        `Saved ${String(res.savedCount)} attendance records (Present: ${String(res.presentCount)}, Absent: ${String(res.absentCount)}, Late: ${String(res.lateCount)}, Excused: ${String(res.excusedCount)}).`,
      );
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'attendance-sessions', selectedOfferingId],
      });
      void queryClient.invalidateQueries({
        queryKey: ['teacher', 'attendance-records', selectedSessionId],
      });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof Error ? err.message : tc('errorGeneric'));
    },
  });

  const handleMarkAllPresent = () => {
    if (!recordsQuery.data) return;
    const nextDraft: Record<string, DraftAttendanceRow> = { ...draftRows };
    for (const row of recordsQuery.data.roster) {
      nextDraft[row.enrollmentId] = {
        status: 'PRESENT',
        remarks: nextDraft[row.enrollmentId]?.remarks ?? '',
      };
    }
    setDraftRows(nextDraft);
    setIsDirty(true);
  };

  const sessionIsFinalized = recordsQuery.data?.session.status === 'FINALIZED';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#242424]">{tt('attendanceTitle')}</h1>
          <p className="text-sm text-[#59564F]">{tt('subtitle')}</p>
        </div>
        {isDirty ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{tt('unsavedBadge')}</span>
          </span>
        ) : null}
      </div>

      {/* Course Offering Picker */}
      <Card className="space-y-2">
        <label htmlFor="attendance-offering-select" className="text-sm font-medium text-[#242424]">
          {tt('selectOffering')}
        </label>
        <select
          id="attendance-offering-select"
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
          {/* New Attendance Session Form */}
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold text-[#702C36]">
              <CalendarPlus className="h-4 w-4" aria-hidden="true" />
              <span>{tt('createSession')}</span>
            </h2>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                createSessionMutation.mutate();
              }}
              className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
            >
              <input
                type="date"
                required
                aria-label={tt('sessionDate')}
                value={sessionDate}
                onChange={(e) => {
                  setSessionDate(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="number"
                min={1}
                max={20}
                required
                aria-label={tt('sessionNumber')}
                value={sessionNumber}
                onChange={(e) => {
                  setSessionNumber(e.target.value);
                }}
                placeholder={tt('sessionNumber')}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={startTime}
                onChange={(e) => {
                  setStartTime(e.target.value);
                }}
                placeholder="Start (09:00)"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={endTime}
                onChange={(e) => {
                  setEndTime(e.target.value);
                }}
                placeholder="End (10:30)"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={topicEn}
                onChange={(e) => {
                  setTopicEn(e.target.value);
                }}
                placeholder={tt('topicEn')}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={topicAm}
                onChange={(e) => {
                  setTopicAm(e.target.value);
                }}
                placeholder={tt('topicAm')}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <div className="flex justify-end sm:col-span-2 lg:col-span-6">
                <Button type="submit" disabled={createSessionMutation.isPending}>
                  {tt('createSession')}
                </Button>
              </div>
            </form>
          </Card>

          {/* Sessions List */}
          <Card className="space-y-4">
            <h2 className="text-base font-semibold text-[#242424]">Attendance Sessions</h2>
            {sessionsQuery.isLoading ? (
              <p className="text-sm text-[#59564F]">{tc('loading')}</p>
            ) : !sessionsQuery.data?.data.length ? (
              <p className="text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                      <th className="px-3 py-2">{tt('sessionDate')}</th>
                      <th className="px-3 py-2">Topic</th>
                      <th className="px-3 py-2">Summary (P / A / L / E)</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {sessionsQuery.data.data.map((s) => (
                      <tr
                        key={s.id}
                        className={selectedSessionId === s.id ? 'bg-[#F8F6F0]' : undefined}
                      >
                        <td className="px-3 py-2.5 font-mono text-xs font-semibold">
                          {s.sessionDate} (#{s.sessionNumber})
                        </td>
                        <td className="px-3 py-2.5 text-xs">
                          {(isAm ? s.topicAm : s.topicEn) ?? s.topicEn ?? '—'}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-xs">
                          {s.presentCount} / {s.absentCount} / {s.lateCount} / {s.excusedCount}
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={cn(
                              'rounded-full border px-2 py-0.5 text-xs',
                              s.status === 'FINALIZED'
                                ? 'border-amber-300 bg-amber-50 text-amber-900'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-900',
                            )}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Button
                              variant={selectedSessionId === s.id ? 'primary' : 'outline'}
                              onClick={() => {
                                requestNav({ kind: 'session', sessionId: s.id });
                              }}
                              className="min-h-8 px-2.5 py-1 text-xs"
                            >
                              <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{tt('takeAttendance')}</span>
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => {
                                toggleSessionStatusMutation.mutate({
                                  sessionId: s.id,
                                  status: s.status === 'OPEN' ? 'FINALIZED' : 'OPEN',
                                });
                              }}
                              className="min-h-8 px-2.5 py-1 text-xs"
                            >
                              {s.status === 'OPEN' ? (
                                <>
                                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tt('finalizeSession')}</span>
                                </>
                              ) : (
                                <>
                                  <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{tt('reopenSession')}</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {/* Attendance Marking Roster */}
          {selectedSessionId ? (
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#242424]">
                    {tt('takeAttendance')} — {recordsQuery.data?.session.sessionDate} (#
                    {recordsQuery.data?.session.sessionNumber})
                  </h2>
                  {sessionIsFinalized ? (
                    <p className="text-xs font-medium text-amber-800">
                      This session is finalized. Reopen it to save edits.
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={sessionIsFinalized}
                    onClick={handleMarkAllPresent}
                  >
                    {tt('markAllPresent')}
                  </Button>
                  <Button
                    type="button"
                    disabled={sessionIsFinalized || bulkSaveMutation.isPending}
                    onClick={() => {
                      bulkSaveMutation.mutate();
                    }}
                  >
                    {tt('saveAttendance')}
                  </Button>
                </div>
              </div>

              {recordsQuery.isLoading ? (
                <p className="text-sm text-[#59564F]">{tc('loading')}</p>
              ) : !recordsQuery.data?.roster.length ? (
                <p className="text-sm text-[#59564F]">{tc('empty')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                        <th className="px-3 py-2">Student ID</th>
                        <th className="px-3 py-2">Student Name</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]">
                      {recordsQuery.data.roster.map((row) => {
                        const draft = draftRows[row.enrollmentId] ?? {
                          status: null,
                          remarks: '',
                        };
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
                              <div className="text-xs text-[#59564F]">
                                {isAm
                                  ? `${row.firstNameEn} ${row.lastNameEn}`
                                  : `${row.firstNameAm} ${row.lastNameAm}`}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                {ATTENDANCE_STATUSES.map((st) => {
                                  const selected = draft.status === st;
                                  return (
                                    <button
                                      key={st}
                                      type="button"
                                      disabled={sessionIsFinalized}
                                      onClick={() => {
                                        setDraftRows((prev) => ({
                                          ...prev,
                                          [row.enrollmentId]: {
                                            status: st,
                                            remarks: prev[row.enrollmentId]?.remarks ?? '',
                                          },
                                        }));
                                        setIsDirty(true);
                                      }}
                                      className={cn(
                                        'min-h-8 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                                        selected
                                          ? 'border-[#702C36] bg-[#702C36] text-white'
                                          : 'border-[#E5DFD3] bg-white text-[#242424] hover:border-[#702C36]',
                                      )}
                                    >
                                      {st}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                            <td className="px-3 py-2.5">
                              <input
                                type="text"
                                disabled={sessionIsFinalized}
                                value={draft.remarks}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftRows((prev) => ({
                                    ...prev,
                                    [row.enrollmentId]: {
                                      status: prev[row.enrollmentId]?.status ?? null,
                                      remarks: val,
                                    },
                                  }));
                                  setIsDirty(true);
                                }}
                                placeholder="Optional remarks..."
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
        open={Boolean(pendingNav)}
        title={tt('unsavedChangesTitle')}
        description={tt('unsavedChangesDesc')}
        confirmLabel={tt('discardAction')}
        onCancel={() => {
          setPendingNav(null);
        }}
        onConfirm={() => {
          if (pendingNav) applyPendingNav(pendingNav);
        }}
      />
    </div>
  );
}
