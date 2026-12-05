'use client';

import {
  TEACHER_EMPLOYMENT_STATUSES,
  type CreateTeacherWithActivationResponse,
  type DepartmentDto,
  type PaginatedResponse,
  type TeacherDetailDto,
  type TeacherEmploymentStatus,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, CheckCircle2, Pencil, UserPlus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function TeachersWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [filterDeptId, setFilterDeptId] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<{
    teacherCode: string;
    activationCode: string;
  } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<TeacherDetailDto | null>(null);
  const [teacherCode, setTeacherCode] = useState('');
  const [titleEn, setTitleEn] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [firstNameEn, setFirstNameEn] = useState('');
  const [middleNameEn, setMiddleNameEn] = useState('');
  const [lastNameEn, setLastNameEn] = useState('');
  const [firstNameAm, setFirstNameAm] = useState('');
  const [middleNameAm, setMiddleNameAm] = useState('');
  const [lastNameAm, setLastNameAm] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [specialization, setSpecialization] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState<TeacherEmploymentStatus>('ACTIVE');

  const [archiveTarget, setArchiveTarget] = useState<TeacherDetailDto | null>(null);

  const departmentsLookup = useQuery({
    queryKey: ['teachers', 'lookup', 'departments'],
    queryFn: () => apiRequest<PaginatedResponse<DepartmentDto>>('/departments?limit=100'),
  });

  const teachersQuery = useQuery({
    queryKey: ['teachers', 'list', page, search, filterDeptId, filterStatus, includeArchived],
    queryFn: () => {
      const params = new URLSearchParams({
        page: String(page),
        limit: '15',
        includeArchived: String(includeArchived),
      });
      if (search.trim()) params.set('search', search.trim());
      if (filterDeptId) params.set('departmentId', filterDeptId);
      if (filterStatus) params.set('employmentStatus', filterStatus);
      return apiRequest<PaginatedResponse<TeacherDetailDto>>(`/teachers?${params.toString()}`);
    },
  });

  const resetForm = () => {
    setEditingTeacher(null);
    setShowForm(false);
    setTeacherCode('');
    setTitleEn('');
    setTitleAm('');
    setFirstNameEn('');
    setMiddleNameEn('');
    setLastNameEn('');
    setFirstNameAm('');
    setMiddleNameAm('');
    setLastNameAm('');
    setDepartmentId('');
    setSpecialization('');
    setPhone('');
    setEmail('');
    setHireDate('');
    setEmploymentStatus('ACTIVE');
  };

  const openEditForm = (t: TeacherDetailDto) => {
    setEditingTeacher(t);
    setShowForm(true);
    setTeacherCode(t.teacherCode);
    setTitleEn(t.titleEn ?? '');
    setTitleAm(t.titleAm ?? '');
    setFirstNameEn(t.firstNameEn);
    setMiddleNameEn(t.middleNameEn ?? '');
    setLastNameEn(t.lastNameEn);
    setFirstNameAm(t.firstNameAm);
    setMiddleNameAm(t.middleNameAm ?? '');
    setLastNameAm(t.lastNameAm);
    setDepartmentId(t.departmentId ?? '');
    setSpecialization(t.specialization ?? '');
    setPhone(t.phone ?? '');
    setEmail(t.email ?? '');
    setHireDate(t.hireDate ? t.hireDate.slice(0, 10) : '');
    setEmploymentStatus(t.employmentStatus);
  };

  const saveTeacherMutation = useMutation({
    mutationFn: async () => {
      const baseBody = {
        ...(titleEn.trim() ? { titleEn: titleEn.trim() } : {}),
        ...(titleAm.trim() ? { titleAm: titleAm.trim() } : {}),
        firstNameEn: firstNameEn.trim(),
        ...(middleNameEn.trim() ? { middleNameEn: middleNameEn.trim() } : {}),
        lastNameEn: lastNameEn.trim(),
        firstNameAm: firstNameAm.trim(),
        ...(middleNameAm.trim() ? { middleNameAm: middleNameAm.trim() } : {}),
        lastNameAm: lastNameAm.trim(),
        ...(departmentId ? { departmentId } : {}),
        ...(specialization.trim() ? { specialization: specialization.trim() } : {}),
        ...(phone.trim() ? { phone: phone.trim() } : {}),
        ...(email.trim() ? { email: email.trim() } : {}),
        ...(hireDate ? { hireDate } : {}),
      };

      if (editingTeacher) {
        const updated = await apiRequest<TeacherDetailDto>(`/teachers/${editingTeacher.id}`, {
          method: 'PATCH',
          body: {
            ...baseBody,
            employmentStatus,
          },
        });
        return { mode: 'edit' as const, updated };
      }

      const created = await apiRequest<CreateTeacherWithActivationResponse>('/teachers', {
        method: 'POST',
        body: {
          ...baseBody,
          ...(teacherCode.trim() ? { teacherCode: teacherCode.trim() } : {}),
        },
      });
      return { mode: 'create' as const, created };
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      if (res.mode === 'create') {
        setIssuedSecret({
          teacherCode: res.created.teacher.teacherCode,
          activationCode: res.created.activationCode,
        });
        setFeedbackMsg(`Teacher registered: ${res.created.teacher.teacherCode}`);
      } else {
        setFeedbackMsg(`Teacher updated: ${res.updated.teacherCode}`);
      }
      resetForm();
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<TeacherDetailDto>(`/teachers/${id}/archive`, { method: 'POST' }),
    onSuccess: (t) => {
      setErrorMsg(null);
      setFeedbackMsg(`Teacher archived: ${t.teacherCode}`);
      setArchiveTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['teachers'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setArchiveTarget(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#242424]">{ta('teachersTitle')}</h1>
        <Button
          onClick={() => {
            if (showForm && !editingTeacher) {
              resetForm();
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{ta('registerTeacher')}</span>
        </Button>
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
                {ta('issuedCodeTitle')} — {issuedSecret.teacherCode}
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
              {editingTeacher
                ? `Edit Teacher (${editingTeacher.teacherCode})`
                : ta('registerTeacher')}
            </h2>
            <Button variant="outline" onClick={resetForm} className="min-h-9 px-3 text-xs">
              {tc('cancel')}
            </Button>
          </div>

          <form
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              saveTeacherMutation.mutate();
            }}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <input
              type="text"
              disabled={Boolean(editingTeacher)}
              value={teacherCode}
              onChange={(e) => {
                setTeacherCode(e.target.value);
              }}
              placeholder="Teacher ID (blank = auto-generate)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm disabled:bg-gray-100"
            />
            <input
              type="text"
              value={titleEn}
              onChange={(e) => {
                setTitleEn(e.target.value);
              }}
              placeholder="Title (En, e.g. Deacon)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="text"
              value={titleAm}
              onChange={(e) => {
                setTitleAm(e.target.value);
              }}
              placeholder="ማዕረግ (Am, e.g. ዲያቆን)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <select
              aria-label="Department"
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Department (opt.)...</option>
              {(departmentsLookup.data?.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {isAm ? d.nameAm : d.nameEn}
                </option>
              ))}
            </select>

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

            <input
              type="text"
              value={specialization}
              onChange={(e) => {
                setSpecialization(e.target.value);
              }}
              placeholder="Specialization (opt.)"
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
            <input
              type="date"
              aria-label="Hire Date"
              value={hireDate}
              onChange={(e) => {
                setHireDate(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />

            {editingTeacher ? (
              <select
                aria-label="Employment Status"
                value={employmentStatus}
                onChange={(e) => {
                  setEmploymentStatus(e.target.value as TeacherEmploymentStatus);
                }}
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              >
                {TEACHER_EMPLOYMENT_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            ) : null}

            <div className="flex justify-end lg:col-span-4">
              <Button type="submit" disabled={saveTeacherMutation.isPending}>
                {tc('save')}
              </Button>
            </div>
          </form>
        </Card>
      ) : null}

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
              aria-label="Filter Department"
              value={filterDeptId}
              onChange={(e) => {
                setFilterDeptId(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Departments</option>
              {(departmentsLookup.data?.data ?? []).map((d) => (
                <option key={d.id} value={d.id}>
                  {isAm ? d.nameAm : d.nameEn}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Employment Status"
              value={filterStatus}
              onChange={(e) => {
                setFilterStatus(e.target.value);
                setPage(1);
              }}
              className="min-h-10 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
            >
              <option value="">All Statuses</option>
              {TEACHER_EMPLOYMENT_STATUSES.map((st) => (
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

        {teachersQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !teachersQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">Teacher ID</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Department / Specialization</th>
                  <th className="px-3 py-2">{ta('status')}</th>
                  <th className="px-3 py-2">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {teachersQuery.data.data.map((t) => (
                  <tr key={t.id}>
                    <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#702C36]">
                      {t.teacherCode}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-medium text-[#242424]">
                        {isAm
                          ? `${t.titleAm ? `${t.titleAm} ` : ''}${t.firstNameAm} ${t.lastNameAm}`
                          : `${t.titleEn ? `${t.titleEn} ` : ''}${t.firstNameEn} ${t.lastNameEn}`}
                      </div>
                      <div className="text-xs text-[#59564F]">
                        {isAm
                          ? `${t.firstNameEn} ${t.lastNameEn}`
                          : `${t.firstNameAm} ${t.lastNameAm}`}
                        {t.phone ? ` • ${t.phone}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-[#59564F]">
                      <div>{(isAm ? t.departmentNameAm : t.departmentNameEn) ?? '—'}</div>
                      {t.specialization ? <div>{t.specialization}</div> : null}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded-full border px-2 py-0.5 text-xs',
                          t.isArchived
                            ? 'border-gray-300 bg-gray-100 text-gray-600'
                            : 'border-[#E5DFD3] bg-[#F8F6F0] text-[#242424]',
                        )}
                      >
                        {t.employmentStatus} / {t.userStatus}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant="outline"
                          onClick={() => {
                            openEditForm(t);
                          }}
                          className="min-h-8 px-2 py-1 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                        {!t.isArchived ? (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setArchiveTarget(t);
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

        {teachersQuery.data && teachersQuery.data.meta.totalPages > 1 ? (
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
              {page} / {teachersQuery.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={page >= teachersQuery.data.meta.totalPages}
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
