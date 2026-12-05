'use client';

import {
  COURSE_OFFERING_STATUSES,
  ENROLLMENT_STATUSES,
  TEACHER_ASSIGNMENT_ROLES,
  type ClassGroupDto,
  type CourseDto,
  type CourseOfferingDto,
  type CourseOfferingStatus,
  type EnrollmentDto,
  type EnrollmentStatus,
  type GradingPolicyDto,
  type PaginatedResponse,
  type SemesterDto,
  type StudentDetailDto,
  type TeacherAssignmentDto,
  type TeacherAssignmentRole,
  type TeacherDetailDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, BookOpen, CheckCircle2, Pencil, Plus, UserMinus, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type DeliveryTab = 'offerings' | 'assignments' | 'enrollments';

type PendingConfirmAction =
  | { type: 'archiveOffering'; id: string; label: string }
  | { type: 'unassignTeacher'; id: string; label: string }
  | { type: 'updateEnrollment'; id: string; status: 'DROPPED' | 'WITHDRAWN'; label: string };

export function DeliveryWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<DeliveryTab>('offerings');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [filterSemesterId, setFilterSemesterId] = useState('');
  const [filterOfferingId, setFilterOfferingId] = useState('');
  const [filterOfferingStatus, setFilterOfferingStatus] = useState('');
  const [filterEnrollmentStatus, setFilterEnrollmentStatus] = useState('');
  const [showAllAssignments, setShowAllAssignments] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(null);

  // Offerings form state
  const [editingOfferingId, setEditingOfferingId] = useState<string | null>(null);
  const [offeringCourseId, setOfferingCourseId] = useState('');
  const [offeringSemesterId, setOfferingSemesterId] = useState('');
  const [offeringClassGroupId, setOfferingClassGroupId] = useState('');
  const [offeringSectionCode, setOfferingSectionCode] = useState('A');
  const [offeringMaxCapacity, setOfferingMaxCapacity] = useState('');
  const [offeringPolicyVersionId, setOfferingPolicyVersionId] = useState('');
  const [offeringStatus, setOfferingStatus] = useState<CourseOfferingStatus>('ACTIVE');

  // Teacher Assignment form state
  const [assignOfferingId, setAssignOfferingId] = useState('');
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [assignRole, setAssignRole] = useState<TeacherAssignmentRole>('PRIMARY');

  // Enrollment single & bulk form state
  const [enrollOfferingId, setEnrollOfferingId] = useState('');
  const [enrollStudentId, setEnrollStudentId] = useState('');
  const [bulkOfferingId, setBulkOfferingId] = useState('');
  const [bulkClassGroupId, setBulkClassGroupId] = useState('');

  // Shared lookup queries
  const coursesLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<CourseDto>>('/courses?limit=100'),
  });
  const semestersLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'semesters'],
    queryFn: () => apiRequest<PaginatedResponse<SemesterDto>>('/semesters?limit=100'),
  });
  const classGroupsLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'class-groups'],
    queryFn: () => apiRequest<PaginatedResponse<ClassGroupDto>>('/class-groups?limit=100'),
  });
  const offeringsLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'offerings'],
    queryFn: () => apiRequest<PaginatedResponse<CourseOfferingDto>>('/course-offerings?limit=100'),
  });
  const teachersLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'teachers'],
    queryFn: () => apiRequest<PaginatedResponse<TeacherDetailDto>>('/teachers?limit=100'),
  });
  const studentsLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'students'],
    queryFn: () => apiRequest<PaginatedResponse<StudentDetailDto>>('/students?limit=100'),
  });
  const policiesLookup = useQuery({
    queryKey: ['delivery', 'lookup', 'grading-policies'],
    queryFn: () => apiRequest<PaginatedResponse<GradingPolicyDto>>('/grading-policies?limit=100'),
  });

  // Tab queries
  const offeringsQuery = useQuery({
    queryKey: ['delivery', 'offerings', page, search, filterSemesterId, filterOfferingStatus],
    enabled: activeTab === 'offerings',
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (filterSemesterId) params.set('semesterId', filterSemesterId);
      if (filterOfferingStatus) params.set('status', filterOfferingStatus);
      return apiRequest<PaginatedResponse<CourseOfferingDto>>(
        `/course-offerings?${params.toString()}`,
      );
    },
  });

  const assignmentsQuery = useQuery({
    queryKey: ['delivery', 'assignments', page, search, filterOfferingId, showAllAssignments],
    enabled: activeTab === 'assignments',
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (filterOfferingId) params.set('courseOfferingId', filterOfferingId);
      if (!showAllAssignments) params.set('isActive', 'true');
      return apiRequest<PaginatedResponse<TeacherAssignmentDto>>(
        `/teacher-assignments?${params.toString()}`,
      );
    },
  });

  const enrollmentsQuery = useQuery({
    queryKey: ['delivery', 'enrollments', page, search, filterOfferingId, filterEnrollmentStatus],
    enabled: activeTab === 'enrollments',
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      if (filterOfferingId) params.set('courseOfferingId', filterOfferingId);
      if (filterEnrollmentStatus) params.set('status', filterEnrollmentStatus);
      return apiRequest<PaginatedResponse<EnrollmentDto>>(`/enrollments?${params.toString()}`);
    },
  });

  const invalidateDelivery = () => {
    void queryClient.invalidateQueries({ queryKey: ['delivery'] });
  };

  const resetOfferingForm = () => {
    setEditingOfferingId(null);
    setOfferingCourseId('');
    setOfferingSemesterId('');
    setOfferingClassGroupId('');
    setOfferingSectionCode('A');
    setOfferingMaxCapacity('');
    setOfferingPolicyVersionId('');
    setOfferingStatus('ACTIVE');
  };

  const saveOfferingMutation = useMutation({
    mutationFn: () => {
      const payload = {
        courseId: offeringCourseId,
        semesterId: offeringSemesterId,
        classGroupId: offeringClassGroupId,
        sectionCode: offeringSectionCode.trim() || 'A',
        gradingPolicyVersionId: offeringPolicyVersionId || null,
        ...(offeringMaxCapacity.trim() ? { maxCapacity: Number(offeringMaxCapacity) } : {}),
        status: offeringStatus,
      };
      if (editingOfferingId) {
        return apiRequest<CourseOfferingDto>(`/course-offerings/${editingOfferingId}`, {
          method: 'PATCH',
          body: payload,
        });
      }
      return apiRequest<CourseOfferingDto>('/course-offerings', {
        method: 'POST',
        body: payload,
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg(editingOfferingId ? 'Course offering updated.' : 'Course offering created.');
      resetOfferingForm();
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const assignTeacherMutation = useMutation({
    mutationFn: () =>
      apiRequest<TeacherAssignmentDto>('/teacher-assignments', {
        method: 'POST',
        body: {
          courseOfferingId: assignOfferingId,
          teacherId: assignTeacherId,
          assignmentRole: assignRole,
        },
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Teacher assigned to course offering.');
      setAssignTeacherId('');
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const singleEnrollMutation = useMutation({
    mutationFn: () =>
      apiRequest<EnrollmentDto>('/enrollments', {
        method: 'POST',
        body: {
          courseOfferingId: enrollOfferingId,
          studentId: enrollStudentId,
        },
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Student enrolled in course offering.');
      setEnrollStudentId('');
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const bulkEnrollMutation = useMutation({
    mutationFn: () =>
      apiRequest<{ enrolledCount: number; skippedDuplicates: number }>('/enrollments/bulk', {
        method: 'POST',
        body: {
          courseOfferingId: bulkOfferingId,
          classGroupId: bulkClassGroupId,
        },
      }),
    onSuccess: (res) => {
      setErrorMsg(null);
      setFeedbackMsg(
        `Bulk enrollment complete: ${String(res.enrolledCount)} enrolled, ${String(res.skippedDuplicates)} duplicates skipped.`,
      );
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const enrollmentStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: EnrollmentStatus }) =>
      apiRequest<EnrollmentDto>(`/enrollments/${id}/status`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Enrollment status updated.');
      setConfirmAction(null);
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setConfirmAction(null);
    },
  });

  const archiveOfferingMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<CourseOfferingDto>(`/course-offerings/${id}/archive`, { method: 'POST' }),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Course offering archived.');
      setConfirmAction(null);
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setConfirmAction(null);
    },
  });

  const unassignTeacherMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<TeacherAssignmentDto>(`/teacher-assignments/${id}/unassign`, { method: 'POST' }),
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg('Teacher unassigned from offering.');
      setConfirmAction(null);
      invalidateDelivery();
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setConfirmAction(null);
    },
  });

  const handleConfirm = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'archiveOffering') {
      archiveOfferingMutation.mutate(confirmAction.id);
    } else if (confirmAction.type === 'unassignTeacher') {
      unassignTeacherMutation.mutate(confirmAction.id);
    } else {
      enrollmentStatusMutation.mutate({ id: confirmAction.id, status: confirmAction.status });
    }
  };

  const confirmBusy =
    archiveOfferingMutation.isPending ||
    unassignTeacherMutation.isPending ||
    enrollmentStatusMutation.isPending;

  const formatOfferingLabel = (o: CourseOfferingDto) =>
    `${o.courseCode} — ${isAm ? o.courseTitleAm : o.courseTitleEn} (${isAm ? o.semesterNameAm : o.semesterNameEn} • Sec ${o.sectionCode})`;

  const activeMeta =
    activeTab === 'offerings'
      ? offeringsQuery.data?.meta
      : activeTab === 'assignments'
        ? assignmentsQuery.data?.meta
        : enrollmentsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#242424]">{ta('deliveryTitle')}</h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: 'offerings', label: ta('offerings') },
            { key: 'assignments', label: ta('assignments') },
            { key: 'enrollments', label: ta('enrollments') },
          ] as const
        ).map((tab) => (
          <Button
            key={tab.key}
            type="button"
            variant={activeTab === tab.key ? 'primary' : 'outline'}
            onClick={() => {
              setActiveTab(tab.key);
              setPage(1);
              setSearch('');
              setErrorMsg(null);
              setFeedbackMsg(null);
            }}
            className="min-h-10 px-3 text-xs sm:text-sm"
          >
            {tab.label}
          </Button>
        ))}
      </div>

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

      {/* Form Panel */}
      {activeTab === 'offerings' ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <BookOpen className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
              <span>{editingOfferingId ? 'Edit Course Offering' : 'Create Course Offering'}</span>
            </h2>
            {editingOfferingId ? (
              <Button
                variant="outline"
                onClick={resetOfferingForm}
                className="min-h-9 px-3 text-xs"
              >
                {tc('cancel')}
              </Button>
            ) : null}
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveOfferingMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6"
          >
            <select
              required
              aria-label="Course"
              value={offeringCourseId}
              onChange={(e) => {
                setOfferingCourseId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Course...</option>
              {(coursesLookup.data?.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {isAm ? c.titleAm : c.titleEn}
                </option>
              ))}
            </select>

            <select
              required
              aria-label="Semester"
              value={offeringSemesterId}
              onChange={(e) => {
                setOfferingSemesterId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Semester...</option>
              {(semestersLookup.data?.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {isAm ? s.nameAm : s.nameEn} ({isAm ? s.academicYearNameAm : s.academicYearNameEn}
                  )
                </option>
              ))}
            </select>

            <select
              required
              aria-label="Class Group"
              value={offeringClassGroupId}
              onChange={(e) => {
                setOfferingClassGroupId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Class Group...</option>
              {(classGroupsLookup.data?.data ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {isAm ? g.nameAm : g.nameEn}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={offeringSectionCode}
              onChange={(e) => {
                setOfferingSectionCode(e.target.value);
              }}
              placeholder="Section (e.g. A)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            <input
              type="number"
              min={1}
              max={1000}
              value={offeringMaxCapacity}
              onChange={(e) => {
                setOfferingMaxCapacity(e.target.value);
              }}
              placeholder="Max Capacity (opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            <select
              aria-label="Active Grading Policy Version"
              value={offeringPolicyVersionId}
              onChange={(e) => {
                setOfferingPolicyVersionId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Grading Policy Version (opt.)...</option>
              {(policiesLookup.data?.data ?? []).flatMap((pol) =>
                pol.versions
                  .filter((v) => v.status === 'ACTIVE')
                  .map((v) => (
                    <option key={v.id} value={v.id}>
                      {pol.code} — v{String(v.version)} ({isAm ? pol.nameAm : pol.nameEn})
                    </option>
                  )),
              )}
            </select>

            {editingOfferingId ? (
              <select
                aria-label="Offering Status"
                value={offeringStatus}
                onChange={(e) => {
                  setOfferingStatus(e.target.value as CourseOfferingStatus);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                {COURSE_OFFERING_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            ) : null}

            <div className="sm:col-span-2 lg:col-span-6 flex justify-end">
              <Button type="submit" disabled={saveOfferingMutation.isPending}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{tc('save')}</span>
              </Button>
            </div>
          </form>
        </Card>
      ) : activeTab === 'assignments' ? (
        <Card className="space-y-4">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Users className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
            <span>Assign Teacher to Course Offering</span>
          </h2>
          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              assignTeacherMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <select
              required
              aria-label="Course Offering"
              value={assignOfferingId}
              onChange={(e) => {
                setAssignOfferingId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Course Offering...</option>
              {(offeringsLookup.data?.data ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {formatOfferingLabel(o)}
                </option>
              ))}
            </select>

            <select
              required
              aria-label="Teacher"
              value={assignTeacherId}
              onChange={(e) => {
                setAssignTeacherId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Teacher...</option>
              {(teachersLookup.data?.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.teacherCode} —{' '}
                  {isAm ? `${t.firstNameAm} ${t.lastNameAm}` : `${t.firstNameEn} ${t.lastNameEn}`}
                </option>
              ))}
            </select>

            <select
              aria-label="Assignment Role"
              value={assignRole}
              onChange={(e) => {
                setAssignRole(e.target.value as TeacherAssignmentRole);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              {TEACHER_ASSIGNMENT_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>

            <Button type="submit" disabled={assignTeacherMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Assign Teacher</span>
            </Button>
          </form>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Plus className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
              <span>Enroll Individual Student</span>
            </h2>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                singleEnrollMutation.mutate();
              }}
              className="space-y-3"
            >
              <select
                required
                aria-label="Offering for Student"
                value={enrollOfferingId}
                onChange={(e) => {
                  setEnrollOfferingId(e.target.value);
                }}
                className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Course Offering...</option>
                {(offeringsLookup.data?.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {formatOfferingLabel(o)}
                  </option>
                ))}
              </select>

              <select
                required
                aria-label="Student"
                value={enrollStudentId}
                onChange={(e) => {
                  setEnrollStudentId(e.target.value);
                }}
                className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Student...</option>
                {(studentsLookup.data?.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.studentCode} —{' '}
                    {isAm ? `${s.firstNameAm} ${s.lastNameAm}` : `${s.firstNameEn} ${s.lastNameEn}`}
                  </option>
                ))}
              </select>

              <Button type="submit" disabled={singleEnrollMutation.isPending}>
                Enroll Student
              </Button>
            </form>
          </Card>

          <Card className="space-y-4">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Users className="h-4 w-4 text-[#702C36]" aria-hidden="true" />
              <span>Bulk Enroll Entire Class Group</span>
            </h2>
            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                bulkEnrollMutation.mutate();
              }}
              className="space-y-3"
            >
              <select
                required
                aria-label="Offering for Bulk Enrollment"
                value={bulkOfferingId}
                onChange={(e) => {
                  setBulkOfferingId(e.target.value);
                }}
                className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Course Offering...</option>
                {(offeringsLookup.data?.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {formatOfferingLabel(o)}
                  </option>
                ))}
              </select>

              <select
                required
                aria-label="Class Group for Bulk Enrollment"
                value={bulkClassGroupId}
                onChange={(e) => {
                  setBulkClassGroupId(e.target.value);
                }}
                className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Class Group...</option>
                {(classGroupsLookup.data?.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} — {isAm ? g.nameAm : g.nameEn}
                  </option>
                ))}
              </select>

              <Button type="submit" disabled={bulkEnrollMutation.isPending}>
                Bulk Enroll Class Group
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* List & Filter Panel */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder={tc('searchPlaceholder')}
            className="min-h-10 w-full max-w-xs rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'offerings' ? (
              <>
                <select
                  aria-label="Filter by semester"
                  value={filterSemesterId}
                  onChange={(e) => {
                    setFilterSemesterId(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-3 text-xs sm:text-sm"
                >
                  <option value="">All Semesters</option>
                  {(semestersLookup.data?.data ?? []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {isAm ? s.nameAm : s.nameEn}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter by offering status"
                  value={filterOfferingStatus}
                  onChange={(e) => {
                    setFilterOfferingStatus(e.target.value);
                    setPage(1);
                  }}
                  className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-3 text-xs sm:text-sm"
                >
                  <option value="">Active (excl. Archived)</option>
                  {COURSE_OFFERING_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </>
            ) : (
              <select
                aria-label="Filter by offering"
                value={filterOfferingId}
                onChange={(e) => {
                  setFilterOfferingId(e.target.value);
                  setPage(1);
                }}
                className="min-h-10 max-w-xs rounded-lg border border-[#E5DFD3] bg-white px-3 text-xs sm:text-sm"
              >
                <option value="">All Offerings</option>
                {(offeringsLookup.data?.data ?? []).map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.courseCode} (Sec {o.sectionCode})
                  </option>
                ))}
              </select>
            )}

            {activeTab === 'assignments' ? (
              <label className="flex items-center gap-2 text-xs text-[#59564F]">
                <input
                  type="checkbox"
                  checked={showAllAssignments}
                  onChange={(e) => {
                    setShowAllAssignments(e.target.checked);
                    setPage(1);
                  }}
                />
                <span>Include Unassigned</span>
              </label>
            ) : null}

            {activeTab === 'enrollments' ? (
              <select
                aria-label="Filter by enrollment status"
                value={filterEnrollmentStatus}
                onChange={(e) => {
                  setFilterEnrollmentStatus(e.target.value);
                  setPage(1);
                }}
                className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-3 text-xs sm:text-sm"
              >
                <option value="">All Statuses</option>
                {ENROLLMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
        </div>

        {/* Tables */}
        {activeTab === 'offerings' ? (
          offeringsQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : !offeringsQuery.data?.data.length ? (
            <p className="text-sm text-[#59564F]">{tc('empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                    <th className="px-3 py-2">Course</th>
                    <th className="px-3 py-2">Semester</th>
                    <th className="px-3 py-2">Class Group / Sec</th>
                    <th className="px-3 py-2">Enrolled / Teachers</th>
                    <th className="px-3 py-2">{ta('status')}</th>
                    <th className="px-3 py-2">{ta('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {offeringsQuery.data.data.map((o) => (
                    <tr key={o.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-xs font-semibold text-[#702C36]">
                          {o.courseCode}
                        </div>
                        <div className="font-medium text-[#242424]">
                          {isAm ? o.courseTitleAm : o.courseTitleEn}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {isAm ? o.semesterNameAm : o.semesterNameEn}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {isAm ? o.classGroupNameAm : o.classGroupNameEn} • Sec {o.sectionCode}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        {o.enrolledCount}
                        {o.maxCapacity ? ` / ${String(o.maxCapacity)}` : ''} students •{' '}
                        {o.assignedTeachersCount} teachers
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-xs',
                            o.status === 'ARCHIVED'
                              ? 'border-gray-300 bg-gray-100 text-gray-600'
                              : 'border-[#E5DFD3] bg-[#F8F6F0] text-[#242424]',
                          )}
                        >
                          {o.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            variant="outline"
                            onClick={() => {
                              setEditingOfferingId(o.id);
                              setOfferingCourseId(o.courseId);
                              setOfferingSemesterId(o.semesterId);
                              setOfferingClassGroupId(o.classGroupId);
                              setOfferingSectionCode(o.sectionCode);
                              setOfferingMaxCapacity(o.maxCapacity ? String(o.maxCapacity) : '');
                              setOfferingPolicyVersionId(o.gradingPolicyVersionId ?? '');
                              setOfferingStatus(o.status);
                            }}
                            className="min-h-8 px-2 py-1 text-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          {o.status !== 'ARCHIVED' ? (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setConfirmAction({
                                  type: 'archiveOffering',
                                  id: o.id,
                                  label: `${o.courseCode} (${o.sectionCode})`,
                                });
                              }}
                              className="min-h-8 px-2 py-1 text-xs"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{ta('archive')}</span>
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeTab === 'assignments' ? (
          assignmentsQuery.isLoading ? (
            <p className="text-sm text-[#59564F]">{tc('loading')}</p>
          ) : !assignmentsQuery.data?.data.length ? (
            <p className="text-sm text-[#59564F]">{tc('empty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                    <th className="px-3 py-2">Teacher</th>
                    <th className="px-3 py-2">Offering</th>
                    <th className="px-3 py-2">Role</th>
                    <th className="px-3 py-2">{ta('status')}</th>
                    <th className="px-3 py-2">{ta('actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {assignmentsQuery.data.data.map((a) => (
                    <tr key={a.id}>
                      <td className="px-3 py-2.5">
                        <div className="font-mono text-xs text-[#702C36]">{a.teacherCode}</div>
                        <div className="font-medium">
                          {isAm ? a.teacherNameAm : a.teacherNameEn}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <div className="font-semibold">
                          {a.courseCode} — {isAm ? a.courseTitleAm : a.courseTitleEn}
                        </div>
                        <div className="text-[#59564F]">
                          {isAm ? a.semesterNameAm : a.semesterNameEn} • Sec {a.sectionCode}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">{a.assignmentRole}</td>
                      <td className="px-3 py-2.5">
                        <span className="rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2 py-0.5 text-xs">
                          {a.isActive ? 'ACTIVE' : 'UNASSIGNED'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        {a.isActive ? (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setConfirmAction({
                                type: 'unassignTeacher',
                                id: a.id,
                                label: `${a.teacherNameEn} from ${a.courseCode}`,
                              });
                            }}
                            className="min-h-8 px-2.5 py-1 text-xs"
                          >
                            <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Unassign</span>
                          </Button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : enrollmentsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !enrollmentsQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Offering</th>
                  <th className="px-3 py-2">{ta('status')}</th>
                  <th className="px-3 py-2">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {enrollmentsQuery.data.data.map((e) => (
                  <tr key={e.id}>
                    <td className="px-3 py-2.5">
                      <div className="font-mono text-xs text-[#702C36]">{e.studentCode}</div>
                      <div className="font-medium">{isAm ? e.studentNameAm : e.studentNameEn}</div>
                    </td>
                    <td className="px-3 py-2.5 text-xs">
                      <div className="font-semibold">
                        {e.courseCode} — {isAm ? e.courseTitleAm : e.courseTitleEn}
                      </div>
                      <div className="text-[#59564F]">
                        {isAm ? e.semesterNameAm : e.semesterNameEn} • Sec {e.sectionCode}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2 py-0.5 text-xs">
                        {e.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        {e.status === 'ENROLLED' ? (
                          <>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setConfirmAction({
                                  type: 'updateEnrollment',
                                  id: e.id,
                                  status: 'DROPPED',
                                  label: `${e.studentCode} (${e.courseCode})`,
                                });
                              }}
                              className="min-h-8 px-2.5 py-1 text-xs"
                            >
                              Drop
                            </Button>
                            <Button
                              variant="outline"
                              onClick={() => {
                                setConfirmAction({
                                  type: 'updateEnrollment',
                                  id: e.id,
                                  status: 'WITHDRAWN',
                                  label: `${e.studentCode} (${e.courseCode})`,
                                });
                              }}
                              className="min-h-8 px-2.5 py-1 text-xs"
                            >
                              Withdraw
                            </Button>
                          </>
                        ) : (
                          <Button
                            variant="outline"
                            onClick={() => {
                              enrollmentStatusMutation.mutate({ id: e.id, status: 'ENROLLED' });
                            }}
                            className="min-h-8 px-2.5 py-1 text-xs"
                          >
                            Re-enroll
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeMeta && activeMeta.totalPages > 1 ? (
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              disabled={page <= 1}
              onClick={() => {
                setPage((p) => Math.max(1, p - 1));
              }}
            >
              {tc('prev')}
            </Button>
            <span className="text-xs text-[#59564F]">
              {page} / {activeMeta.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={page >= activeMeta.totalPages}
              onClick={() => {
                setPage((p) => p + 1);
              }}
            >
              {tc('next')}
            </Button>
          </div>
        ) : null}
      </Card>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'archiveOffering'
            ? ta('confirmArchiveTitle')
            : confirmAction?.type === 'unassignTeacher'
              ? 'Unassign Teacher?'
              : 'Update Enrollment Status?'
        }
        description={
          confirmAction?.type === 'archiveOffering'
            ? ta('confirmArchiveDesc')
            : confirmAction
              ? `Proceed with action on ${confirmAction.label}?`
              : ''
        }
        confirmLabel={ta('confirmAction')}
        isPending={confirmBusy}
        onCancel={() => {
          setConfirmAction(null);
        }}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
