'use client';

import {
  ACADEMIC_HISTORY_ACTIONS,
  ACADEMIC_HISTORY_STATUSES,
  GENDERS,
  STUDENT_ENROLLMENT_STATUSES,
  STUDENT_SERVICE_DEPARTMENT_OPTIONS,
  STUDENT_STUDY_YEAR_OPTIONS,
  STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS,
  type AcademicHistoryAction,
  type AcademicHistoryStatus,
  type AcademicLevelDto,
  type AcademicYearDto,
  type BulkImportResultDto,
  type ClassGroupDto,
  type CreateStudentWithActivationResponse,
  type Gender,
  type PaginatedResponse,
  type ProgramDto,
  type SemesterDto,
  type StudentAcademicHistoryDto,
  type StudentDetailDto,
  type StudentEnrollmentStatus,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Archive,
  ArrowUpRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  History,
  Pencil,
  UserPlus,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest, getAccessToken, refreshSessionOnce } from '@/lib/api-client';
import { cn } from '@/lib/utils';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

function todayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function StudentsWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  // Filter & Pagination
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterProgramId, setFilterProgramId] = useState('');
  const [filterLevelId, setFilterLevelId] = useState('');
  const [filterClassGroupId, setFilterClassGroupId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<{
    studentCode: string;
    activationCode: string;
  } | null>(null);

  // Register / Edit Form visibility & fields
  const [showForm, setShowForm] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentDetailDto | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [firstNameEn, setFirstNameEn] = useState('');
  const [middleNameEn, setMiddleNameEn] = useState('');
  const [lastNameEn, setLastNameEn] = useState('');
  const [firstNameAm, setFirstNameAm] = useState('');
  const [middleNameAm, setMiddleNameAm] = useState('');
  const [lastNameAm, setLastNameAm] = useState('');
  const [gender, setGender] = useState<Gender>('MALE');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [admissionDate, setAdmissionDate] = useState(todayIsoDate);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState('');
  const [serviceDepartment, setServiceDepartment] = useState('');
  const [universityDepartment, setUniversityDepartment] = useState('');
  const [studyYear, setStudyYear] = useState('');
  const [dormBlock, setDormBlock] = useState('');
  const [dormRoom, setDormRoom] = useState('');
  const [programId, setProgramId] = useState('');
  const [academicLevelId, setAcademicLevelId] = useState('');
  const [classGroupId, setClassGroupId] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [enrollmentStatus, setEnrollmentStatus] = useState<StudentEnrollmentStatus>('ACTIVE');

  // Modals: Promote, History, Bulk Import, Archive
  const [promoteTarget, setPromoteTarget] = useState<StudentDetailDto | null>(null);
  const [promoYearId, setPromoYearId] = useState('');
  const [promoSemesterId, setPromoSemesterId] = useState('');
  const [promoProgramId, setPromoProgramId] = useState('');
  const [promoLevelId, setPromoLevelId] = useState('');
  const [promoClassGroupId, setPromoClassGroupId] = useState('');
  const [promoActionType, setPromoActionType] = useState<AcademicHistoryAction>('PROMOTED');
  const [promoStatus, setPromoStatus] = useState<AcademicHistoryStatus>('IN_PROGRESS');
  const [promoEnrollmentStatus, setPromoEnrollmentStatus] = useState<StudentEnrollmentStatus | ''>(
    '',
  );
  const [promoEffectiveDate, setPromoEffectiveDate] = useState(todayIsoDate);
  const [promoRemarks, setPromoRemarks] = useState('');

  const [historyTarget, setHistoryTarget] = useState<StudentDetailDto | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<StudentDetailDto | null>(null);

  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<BulkImportResultDto | null>(null);

  // Lookups
  const programsLookup = useQuery({
    queryKey: ['students', 'lookup', 'programs'],
    queryFn: () => apiRequest<PaginatedResponse<ProgramDto>>('/programs?limit=100'),
  });
  const levelsLookup = useQuery({
    queryKey: ['students', 'lookup', 'levels'],
    queryFn: () => apiRequest<PaginatedResponse<AcademicLevelDto>>('/academic-levels?limit=100'),
  });
  const classGroupsLookup = useQuery({
    queryKey: ['students', 'lookup', 'class-groups'],
    queryFn: () => apiRequest<PaginatedResponse<ClassGroupDto>>('/class-groups?limit=100'),
  });
  const yearsLookup = useQuery({
    queryKey: ['students', 'lookup', 'years'],
    queryFn: () => apiRequest<PaginatedResponse<AcademicYearDto>>('/academic-years?limit=100'),
  });
  const semestersLookup = useQuery({
    queryKey: ['students', 'lookup', 'semesters'],
    queryFn: () => apiRequest<PaginatedResponse<SemesterDto>>('/semesters?limit=100'),
  });

  // Main list
  const studentsQuery = useQuery({
    queryKey: [
      'students',
      'list',
      page,
      search,
      filterProgramId,
      filterLevelId,
      filterClassGroupId,
      filterStatus,
      includeArchived,
    ],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        includeArchived: String(includeArchived),
      });
      if (search.trim()) params.set('search', search.trim());
      if (filterProgramId) params.set('programId', filterProgramId);
      if (filterLevelId) params.set('academicLevelId', filterLevelId);
      if (filterClassGroupId) params.set('classGroupId', filterClassGroupId);
      if (filterStatus) params.set('enrollmentStatus', filterStatus);
      return apiRequest<PaginatedResponse<StudentDetailDto>>(`/students?${params.toString()}`);
    },
  });

  // History query
  const historyQuery = useQuery({
    queryKey: ['students', 'history', historyTarget?.id],
    enabled: Boolean(historyTarget),
    queryFn: () =>
      apiRequest<StudentAcademicHistoryDto[]>(`/students/${historyTarget?.id ?? ''}/history`),
  });

  const resetForm = () => {
    setEditingStudent(null);
    setShowForm(false);
    setStudentCode('');
    setFirstNameEn('');
    setMiddleNameEn('');
    setLastNameEn('');
    setFirstNameAm('');
    setMiddleNameAm('');
    setLastNameAm('');
    setGender('MALE');
    setDateOfBirth('');
    setAdmissionDate(todayIsoDate());
    setPhone('');
    setEmail('');
    setEmergencyContactName('');
    setEmergencyContactPhone('');
    setServiceDepartment('');
    setUniversityDepartment('');
    setStudyYear('');
    setDormBlock('');
    setDormRoom('');
    setProgramId('');
    setAcademicLevelId('');
    setClassGroupId('');
    setAcademicYearId('');
    setEnrollmentStatus('ACTIVE');
  };

  const openEditForm = (s: StudentDetailDto) => {
    setEditingStudent(s);
    setShowForm(true);
    setStudentCode(s.studentCode);
    setFirstNameEn(s.firstNameEn);
    setMiddleNameEn(s.middleNameEn ?? '');
    setLastNameEn(s.lastNameEn);
    setFirstNameAm(s.firstNameAm);
    setMiddleNameAm(s.middleNameAm ?? '');
    setLastNameAm(s.lastNameAm);
    setGender(s.gender);
    setDateOfBirth(s.dateOfBirth ? s.dateOfBirth.slice(0, 10) : '');
    setAdmissionDate(s.admissionDate.slice(0, 10));
    setPhone(s.phone ?? '');
    setEmail(s.email ?? '');
    setEmergencyContactName(s.emergencyContactName ?? '');
    setEmergencyContactPhone(s.emergencyContactPhone ?? '');
    setServiceDepartment(s.serviceDepartment ?? '');
    setUniversityDepartment(s.universityDepartment ?? '');
    setStudyYear(s.studyYear ?? '');
    setDormBlock(s.dormBlock ?? '');
    setDormRoom(s.dormRoom ?? '');
    setProgramId(s.currentProgramId ?? '');
    setAcademicLevelId(s.currentAcademicLevelId ?? '');
    setClassGroupId(s.currentClassGroupId ?? '');
    setAcademicYearId('');
    setEnrollmentStatus(s.enrollmentStatus);
  };

  const saveStudentMutation = useMutation({
    mutationFn: async () => {
      const baseBody = {
        firstNameEn: firstNameEn.trim(),
        ...(middleNameEn.trim() ? { middleNameEn: middleNameEn.trim() } : {}),
        lastNameEn: lastNameEn.trim(),
        firstNameAm: firstNameAm.trim(),
        ...(middleNameAm.trim() ? { middleNameAm: middleNameAm.trim() } : {}),
        lastNameAm: lastNameAm.trim(),
        gender,
        ...(dateOfBirth ? { dateOfBirth } : {}),
        admissionDate,
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(emergencyContactName.trim()
          ? { emergencyContactName: emergencyContactName.trim() }
          : {}),
        ...(emergencyContactPhone.trim()
          ? { emergencyContactPhone: emergencyContactPhone.trim() }
          : {}),
        ...(serviceDepartment.trim() ? { serviceDepartment: serviceDepartment.trim() } : {}),
        ...(universityDepartment.trim()
          ? { universityDepartment: universityDepartment.trim() }
          : {}),
        ...(studyYear.trim() ? { studyYear: studyYear.trim() } : {}),
        ...(dormBlock.trim() ? { dormBlock: dormBlock.trim() } : {}),
        ...(dormRoom.trim() ? { dormRoom: dormRoom.trim() } : {}),
        ...(programId ? { programId } : {}),
        ...(academicLevelId ? { academicLevelId } : {}),
        ...(classGroupId ? { classGroupId } : {}),
      };

      if (editingStudent) {
        const updated = await apiRequest<StudentDetailDto>(`/students/${editingStudent.id}`, {
          method: 'PATCH',
          body: {
            ...baseBody,
            enrollmentStatus,
          },
        });
        return { mode: 'edit' as const, updated };
      }

      const created = await apiRequest<CreateStudentWithActivationResponse>('/students', {
        method: 'POST',
        body: {
          ...baseBody,
          ...(studentCode.trim() ? { studentCode: studentCode.trim() } : {}),
          ...(academicYearId ? { academicYearId } : {}),
        },
      });
      return { mode: 'create' as const, created };
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      if (res.mode === 'create') {
        setIssuedSecret({
          studentCode: res.created.student.studentCode,
          activationCode: res.created.activationCode,
        });
        setFeedbackMsg(`Student registered: ${res.created.student.studentCode}`);
      } else {
        setFeedbackMsg(`Student updated: ${res.updated.studentCode}`);
      }
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const promoteMutation = useMutation({
    mutationFn: () => {
      if (!promoteTarget) throw new Error('No target student');
      return apiRequest<StudentAcademicHistoryDto>(`/students/${promoteTarget.id}/promote`, {
        method: 'POST',
        body: {
          academicYearId: promoYearId,
          ...(promoSemesterId ? { semesterId: promoSemesterId } : {}),
          programId: promoProgramId,
          academicLevelId: promoLevelId,
          ...(promoClassGroupId ? { classGroupId: promoClassGroupId } : {}),
          actionType: promoActionType,
          status: promoStatus,
          ...(promoEnrollmentStatus ? { enrollmentStatus: promoEnrollmentStatus } : {}),
          effectiveDate: promoEffectiveDate,
          ...(promoRemarks.trim() ? { remarks: promoRemarks.trim() } : {}),
        },
      });
    },
    onSuccess: () => {
      setErrorMsg(null);
      setFeedbackMsg(`Placement updated for ${promoteTarget?.studentCode ?? 'student'}.`);
      setPromoteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<StudentDetailDto>(`/students/${id}/archive`, { method: 'POST' }),
    onSuccess: (s) => {
      setErrorMsg(null);
      setFeedbackMsg(`Student archived: ${s.studentCode}`);
      setArchiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['students'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setArchiveTarget(null);
    },
  });

  const importMutation = useMutation({
    mutationFn: async (dryRun: boolean) => {
      if (!importFile) throw new Error('Select a CSV or XLSX file first');
      const formData = new FormData();
      formData.append('file', importFile);
      return apiRequest<BulkImportResultDto>(`/students/import?dryRun=${String(dryRun)}`, {
        method: 'POST',
        body: formData,
      });
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setImportResult(res);
      if (!res.dryRun && res.createdCount > 0) {
        void queryClient.invalidateQueries({ queryKey: ['students'] });
      }
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const handleDownloadTemplate = async () => {
    try {
      let token = getAccessToken();
      let res = await fetch(`${API_BASE_URL}/students/import/template`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.status === 401) {
        const refreshed = await refreshSessionOnce();
        token = refreshed?.accessToken ?? null;
        res = await fetch(`${API_BASE_URL}/students/import/template`, {
          credentials: 'include',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
      }
      if (!res.ok) {
        throw new Error(`Template download failed (${String(res.status)})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'estudent-import-template.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : tc('errorGeneric'));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#242424]">{ta('studentsTitle')}</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setImportResult(null);
              setImportFile(null);
              setShowImportModal(true);
            }}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            <span>{ta('bulkImport')}</span>
          </Button>
          <Button
            onClick={() => {
              if (showForm && !editingStudent) {
                resetForm();
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            <span>{ta('registerStudent')}</span>
          </Button>
        </div>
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

      {issuedSecret ? (
        <Card className="space-y-3 border-2 border-[#B08D48] bg-amber-50/40">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#702C36]">
                {ta('issuedCodeTitle')} — {issuedSecret.studentCode}
              </h2>
              <p className="text-xs text-[#59564F]">{ta('issuedCodeHint')}</p>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                setIssuedSecret(null);
              }}
            >
              {tc('close')}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <code className="rounded-lg border border-[#E5DFD3] bg-white px-4 py-2 font-mono text-base font-bold tracking-wider text-[#242424]">
              {issuedSecret.activationCode}
            </code>
            <Button
              variant="subtle"
              onClick={() => {
                void navigator.clipboard.writeText(issuedSecret.activationCode);
              }}
            >
              {tc('copy')}
            </Button>
          </div>
        </Card>
      ) : null}

      {showForm ? (
        <Card className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-[#242424]">
              {editingStudent
                ? `Edit Student (${editingStudent.studentCode})`
                : ta('registerStudent')}
            </h2>
            <Button variant="outline" onClick={resetForm} className="min-h-9 px-3 text-xs">
              {tc('cancel')}
            </Button>
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveStudentMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <input
              type="text"
              disabled={Boolean(editingStudent)}
              value={studentCode}
              onChange={(e) => {
                setStudentCode(e.target.value);
              }}
              placeholder="Student ID (blank = auto-generate)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm disabled:bg-gray-100"
            />
            <select
              aria-label="Gender"
              value={gender}
              onChange={(e) => {
                setGender(e.target.value as Gender);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              {GENDERS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              aria-label="Admission Date"
              value={admissionDate}
              onChange={(e) => {
                setAdmissionDate(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="date"
              aria-label="Date of Birth"
              value={dateOfBirth}
              onChange={(e) => {
                setDateOfBirth(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            <input
              type="text"
              required
              value={firstNameEn}
              onChange={(e) => {
                setFirstNameEn(e.target.value);
              }}
              placeholder="First Name (English)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={middleNameEn}
              onChange={(e) => {
                setMiddleNameEn(e.target.value);
              }}
              placeholder="Middle Name (English, opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              required
              value={lastNameEn}
              onChange={(e) => {
                setLastNameEn(e.target.value);
              }}
              placeholder="Last Name (English)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value);
              }}
              placeholder="Phone (+251...)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            <input
              type="text"
              required
              value={firstNameAm}
              onChange={(e) => {
                setFirstNameAm(e.target.value);
              }}
              placeholder="ስም (Amharic)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={middleNameAm}
              onChange={(e) => {
                setMiddleNameAm(e.target.value);
              }}
              placeholder="የአባት ስም (Amharic, opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              required
              value={lastNameAm}
              onChange={(e) => {
                setLastNameAm(e.target.value);
              }}
              placeholder="የአያት ስም (Amharic)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
              }}
              placeholder="Email (opt. if phone set)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            <select
              aria-label="Program"
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Program (opt.)...</option>
              {(programsLookup.data?.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {isAm ? p.nameAm : p.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Academic Level"
              value={academicLevelId}
              onChange={(e) => {
                setAcademicLevelId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Academic Level (opt.)...</option>
              {(levelsLookup.data?.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {l.code} — {isAm ? l.nameAm : l.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Class Group"
              value={classGroupId}
              onChange={(e) => {
                setClassGroupId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Class Group (opt.)...</option>
              {(classGroupsLookup.data?.data ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code} — {isAm ? g.nameAm : g.nameEn}
                </option>
              ))}
            </select>

            {!editingStudent ? (
              <select
                aria-label="Admission Academic Year"
                value={academicYearId}
                onChange={(e) => {
                  setAcademicYearId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Academic Year for History (opt.)...</option>
                {(yearsLookup.data?.data ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} — {isAm ? y.nameAm : y.nameEn}
                  </option>
                ))}
              </select>
            ) : (
              <select
                aria-label="Enrollment Status"
                value={enrollmentStatus}
                onChange={(e) => {
                  setEnrollmentStatus(e.target.value as StudentEnrollmentStatus);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                {STUDENT_ENROLLMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            )}

            <input
              type="text"
              value={emergencyContactName}
              onChange={(e) => {
                setEmergencyContactName(e.target.value);
              }}
              placeholder="Emergency Contact Name (opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={emergencyContactPhone}
              onChange={(e) => {
                setEmergencyContactPhone(e.target.value);
              }}
              placeholder="Emergency Contact Phone (opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <select
              aria-label="Service Division"
              value={serviceDepartment}
              onChange={(e) => {
                setServiceDepartment(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">የአገልግሎት ክፍል / Service Division (opt.)...</option>
              {STUDENT_SERVICE_DEPARTMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {isAm ? opt.labelAm : opt.labelEn}
                </option>
              ))}
            </select>
            <select
              aria-label="Academic Department"
              value={universityDepartment}
              onChange={(e) => {
                setUniversityDepartment(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">የትምህርት ክፍል / Department (opt.)...</option>
              {STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            <select
              aria-label="Year of Study"
              value={studyYear}
              onChange={(e) => {
                setStudyYear(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">የትምህርት ዓመት / Study Year (opt.)...</option>
              {STUDENT_STUDY_YEAR_OPTIONS.map((yr) => (
                <option key={yr.value} value={yr.value}>
                  {isAm ? yr.labelAm : yr.labelEn}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={dormBlock}
                onChange={(e) => {
                  setDormBlock(e.target.value);
                }}
                placeholder="ዶርም ብሎክ / Dorm Block"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="text"
                value={dormRoom}
                onChange={(e) => {
                  setDormRoom(e.target.value);
                }}
                placeholder="የክፍል ቁጥር / Room #"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" disabled={saveStudentMutation.isPending}>
                {tc('save')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

      {/* Directory Card */}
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
            <select
              aria-label="Filter Program"
              value={filterProgramId}
              onChange={(e) => {
                setFilterProgramId(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Programs</option>
              {(programsLookup.data?.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {isAm ? p.nameAm : p.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Level"
              value={filterLevelId}
              onChange={(e) => {
                setFilterLevelId(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Levels</option>
              {(levelsLookup.data?.data ?? []).map((l) => (
                <option key={l.id} value={l.id}>
                  {isAm ? l.nameAm : l.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Class Group"
              value={filterClassGroupId}
              onChange={(e) => {
                setFilterClassGroupId(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Class Groups</option>
              {(classGroupsLookup.data?.data ?? []).map((g) => (
                <option key={g.id} value={g.id}>
                  {g.code}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Status"
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Statuses</option>
              {STUDENT_ENROLLMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            <label className="flex items-center gap-1.5 text-xs text-[#59564F]">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(1);
                }}
              />
              <span>Archived</span>
            </label>
          </div>
        </div>

        {studentsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !studentsQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">Student ID</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Placement</th>
                  <th className="px-3 py-2">{ta('status')}</th>
                  <th className="px-3 py-2">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {studentsQuery.data.data.map((s) => (
                  <tr key={s.id}>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#702C36]">
                      {s.studentCode}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#242424]">
                        {isAm
                          ? `${s.firstNameAm} ${s.lastNameAm}`
                          : `${s.firstNameEn} ${s.lastNameEn}`}
                      </div>
                      <div className="text-xs text-[#59564F]">
                        {isAm
                          ? `${s.firstNameEn} ${s.lastNameEn}`
                          : `${s.firstNameAm} ${s.lastNameAm}`}
                        {s.phone ? ` • ${s.phone}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#59564F]">
                      <div>{(isAm ? s.currentProgramNameAm : s.currentProgramNameEn) ?? '—'}</div>
                      <div>
                        {[
                          isAm ? s.currentAcademicLevelNameAm : s.currentAcademicLevelNameEn,
                          isAm ? s.currentClassGroupNameAm : s.currentClassGroupNameEn,
                        ]
                          .filter(Boolean)
                          .join(' • ') || '—'}
                      </div>
                      {s.serviceDepartment || s.universityDepartment || s.dormBlock ? (
                        <div className="mt-0.5 text-[11px] text-[#702C36]">
                          {[
                            s.serviceDepartment,
                            s.universityDepartment,
                            s.studyYear,
                            s.dormBlock || s.dormRoom
                              ? `Dorm ${s.dormBlock ?? ''}${s.dormRoom ? `-${s.dormRoom}` : ''}`
                              : null,
                          ]
                            .filter(Boolean)
                            .join(' • ')}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-xs',
                          s.isArchived
                            ? 'border-gray-300 bg-gray-100 text-gray-600'
                            : 'border-[#E5DFD3] bg-[#F8F6F0] text-[#242424]',
                        )}
                      >
                        {s.enrollmentStatus} / {s.userStatus}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant="outline"
                          onClick={() => {
                            openEditForm(s);
                          }}
                          className="min-h-8 px-2 py-1 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setPromoteTarget(s);
                            setPromoProgramId(s.currentProgramId ?? '');
                            setPromoLevelId(s.currentAcademicLevelId ?? '');
                            setPromoClassGroupId(s.currentClassGroupId ?? '');
                            setPromoYearId('');
                            setPromoSemesterId('');
                            setPromoActionType('PROMOTED');
                            setPromoStatus('IN_PROGRESS');
                            setPromoEnrollmentStatus('');
                            setPromoEffectiveDate(todayIsoDate());
                            setPromoRemarks('');
                          }}
                          className="min-h-8 px-2.5 py-1 text-xs"
                        >
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{ta('promote')}</span>
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => {
                            setHistoryTarget(s);
                          }}
                          className="min-h-8 px-2.5 py-1 text-xs"
                        >
                          <History className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{ta('history')}</span>
                        </Button>
                        {!s.isArchived ? (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setArchiveTarget(s);
                            }}
                            className="min-h-8 px-2.5 py-1 text-xs"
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
        )}

        {studentsQuery.data && studentsQuery.data.meta.totalPages > 1 ? (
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
              {page} / {studentsQuery.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={page >= studentsQuery.data.meta.totalPages}
              onClick={() => {
                setPage((p) => p + 1);
              }}
            >
              {tc('next')}
            </Button>
          </div>
        ) : null}
      </Card>

      {/* Promote Student Modal */}
      {promoteTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="promote-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <Card className="w-full max-w-lg space-y-4 bg-white">
            <div className="flex items-center justify-between">
              <h2 id="promote-modal-title" className="text-lg font-semibold text-[#242424]">
                {ta('promote')} — {promoteTarget.studentCode}
              </h2>
              <Button
                variant="outline"
                onClick={() => {
                  setPromoteTarget(null);
                }}
                className="min-h-9 px-3 text-xs"
              >
                {tc('close')}
              </Button>
            </div>

            <form
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                promoteMutation.mutate();
              }}
              className="grid gap-3 sm:grid-cols-2"
            >
              <select
                required
                aria-label="Academic Year"
                value={promoYearId}
                onChange={(e) => {
                  setPromoYearId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Academic Year...</option>
                {(yearsLookup.data?.data ?? []).map((y) => (
                  <option key={y.id} value={y.id}>
                    {y.code} — {isAm ? y.nameAm : y.nameEn}
                  </option>
                ))}
              </select>

              <select
                aria-label="Semester"
                value={promoSemesterId}
                onChange={(e) => {
                  setPromoSemesterId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Semester (opt.)...</option>
                {(semestersLookup.data?.data ?? []).map((s) => (
                  <option key={s.id} value={s.id}>
                    {isAm ? s.nameAm : s.nameEn}
                  </option>
                ))}
              </select>

              <select
                required
                aria-label="Target Program"
                value={promoProgramId}
                onChange={(e) => {
                  setPromoProgramId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Program...</option>
                {(programsLookup.data?.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} — {isAm ? p.nameAm : p.nameEn}
                  </option>
                ))}
              </select>

              <select
                required
                aria-label="Target Academic Level"
                value={promoLevelId}
                onChange={(e) => {
                  setPromoLevelId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Select Academic Level...</option>
                {(levelsLookup.data?.data ?? []).map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {isAm ? l.nameAm : l.nameEn}
                  </option>
                ))}
              </select>

              <select
                aria-label="Target Class Group"
                value={promoClassGroupId}
                onChange={(e) => {
                  setPromoClassGroupId(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                <option value="">Class Group (opt.)...</option>
                {(classGroupsLookup.data?.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.code} — {isAm ? g.nameAm : g.nameEn}
                  </option>
                ))}
              </select>

              <input
                type="date"
                required
                aria-label="Effective Date"
                value={promoEffectiveDate}
                onChange={(e) => {
                  setPromoEffectiveDate(e.target.value);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />

              <select
                aria-label="History Action"
                value={promoActionType}
                onChange={(e) => {
                  setPromoActionType(e.target.value as AcademicHistoryAction);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                {ACADEMIC_HISTORY_ACTIONS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select
                aria-label="History Status"
                value={promoStatus}
                onChange={(e) => {
                  setPromoStatus(e.target.value as AcademicHistoryStatus);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                {ACADEMIC_HISTORY_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <select
                aria-label="Updated Enrollment Status"
                value={promoEnrollmentStatus}
                onChange={(e) => {
                  setPromoEnrollmentStatus(e.target.value as StudentEnrollmentStatus | '');
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm sm:col-span-2"
              >
                <option value="">Keep current enrollment status</option>
                {STUDENT_ENROLLMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={promoRemarks}
                onChange={(e) => {
                  setPromoRemarks(e.target.value);
                }}
                placeholder="Remarks (opt.)"
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm sm:col-span-2"
              />

              <div className="flex justify-end gap-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPromoteTarget(null);
                  }}
                >
                  {tc('cancel')}
                </Button>
                <Button type="submit" disabled={promoteMutation.isPending}>
                  {tc('save')}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      {/* Academic History Modal */}
      {historyTarget ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="history-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <Card className="max-h-[85vh] w-full max-w-2xl space-y-4 overflow-y-auto bg-white">
            <div className="flex items-center justify-between">
              <h2 id="history-modal-title" className="text-lg font-semibold text-[#242424]">
                {ta('history')} — {historyTarget.studentCode}
              </h2>
              <Button
                variant="outline"
                onClick={() => {
                  setHistoryTarget(null);
                }}
                className="min-h-9 px-3 text-xs"
              >
                {tc('close')}
              </Button>
            </div>

            {historyQuery.isLoading ? (
              <p className="text-sm text-[#59564F]">{tc('loading')}</p>
            ) : !historyQuery.data?.length ? (
              <p className="text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="space-y-2">
                {historyQuery.data.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#702C36]">
                        {h.actionType} • {h.status}
                      </span>
                      <span className="text-xs text-[#59564F]">{h.effectiveDate.slice(0, 10)}</span>
                    </div>
                    <div className="mt-1 text-xs text-[#242424]">
                      {isAm ? h.academicYearNameAm : h.academicYearNameEn}
                      {h.semesterNameEn
                        ? ` • ${isAm ? (h.semesterNameAm ?? h.semesterNameEn) : h.semesterNameEn}`
                        : ''}
                      {' • '}
                      {isAm ? h.programNameAm : h.programNameEn} (
                      {isAm ? h.academicLevelNameAm : h.academicLevelNameEn})
                      {h.classGroupNameEn
                        ? ` • ${isAm ? (h.classGroupNameAm ?? h.classGroupNameEn) : h.classGroupNameEn}`
                        : ''}
                    </div>
                    {h.remarks ? (
                      <div className="mt-1 text-xs italic text-[#59564F]">{h.remarks}</div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : null}

      {/* Bulk CSV / Excel Import Modal */}
      {showImportModal ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <Card className="max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto bg-white">
            <div className="flex items-center justify-between">
              <h2 id="import-modal-title" className="text-lg font-semibold text-[#242424]">
                {ta('bulkImport')}
              </h2>
              <Button
                variant="outline"
                onClick={() => {
                  setShowImportModal(false);
                }}
                className="min-h-9 px-3 text-xs"
              >
                {tc('close')}
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] p-3">
              <span className="text-xs text-[#59564F]">
                Upload UTF-8 `.csv` or Excel `.xlsx` matching the official template columns.
              </span>
              <Button
                variant="outline"
                onClick={() => {
                  void handleDownloadTemplate();
                }}
                className="min-h-9 px-3 text-xs"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download CSV Template</span>
              </Button>
            </div>

            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportResult(null);
              }}
              className="block w-full text-sm text-[#59564F] file:mr-4 file:rounded-lg file:border file:border-[#E5DFD3] file:bg-[#F8F6F0] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-[#242424]"
            />

            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                disabled={!importFile || importMutation.isPending}
                onClick={() => {
                  importMutation.mutate(true);
                }}
              >
                Dry-Run Validate
              </Button>
              <Button
                disabled={!importFile || importMutation.isPending}
                onClick={() => {
                  importMutation.mutate(false);
                }}
              >
                Import Students
              </Button>
            </div>

            {importResult ? (
              <div className="space-y-3 rounded-lg border border-[#E5DFD3] p-3 text-xs">
                <div className="flex flex-wrap gap-4 font-medium">
                  <span>Mode: {importResult.dryRun ? 'Dry-Run' : 'Committed'}</span>
                  <span>Total Rows: {importResult.totalRows}</span>
                  <span>Valid Rows: {importResult.validRows}</span>
                  <span>Created: {importResult.createdCount}</span>
                </div>

                {importResult.errors.length > 0 ? (
                  <div className="space-y-1">
                    <div className="font-semibold text-red-700">
                      Errors ({importResult.errors.length})
                    </div>
                    <ul className="max-h-40 space-y-1 overflow-y-auto text-red-700">
                      {importResult.errors.map((err, idx) => (
                        <li key={`${String(err.rowNumber)}-${String(idx)}`}>
                          Row {err.rowNumber} ({err.identifier}): {err.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {importResult.createdStudents.length > 0 ? (
                  <div className="space-y-1">
                    <div className="font-semibold text-emerald-800">
                      Created Accounts & Activation Codes
                    </div>
                    <div className="max-h-48 overflow-y-auto">
                      <table className="w-full border-collapse text-left">
                        <thead>
                          <tr className="border-b border-[#E5DFD3] text-[#59564F]">
                            <th className="py-1">Student ID</th>
                            <th className="py-1">Name</th>
                            <th className="py-1">Activation Code</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E5DFD3]">
                          {importResult.createdStudents.map((cs) => (
                            <tr key={cs.studentCode}>
                              <td className="py-1 font-mono font-semibold">{cs.studentCode}</td>
                              <td className="py-1">{cs.fullNameEn}</td>
                              <td className="py-1 font-mono">{cs.activationCode ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={ta('confirmArchiveTitle')}
        description={ta('confirmArchiveDesc')}
        confirmLabel={ta('confirmAction')}
        isPending={archiveMutation.isPending}
        onCancel={() => {
          setArchiveTarget(null);
        }}
        onConfirm={() => {
          if (!archiveTarget) return;
          archiveMutation.mutate(archiveTarget.id);
        }}
      />
    </div>
  );
}
