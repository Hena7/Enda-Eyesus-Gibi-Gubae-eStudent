'use client';

import type {
  AcademicLevelDto,
  AcademicYearDto,
  DepartmentDto,
  PaginatedResponse,
  ProgramDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Archive, CheckCircle2, Pencil, Plus } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type TabKey =
  | 'departments'
  | 'programs'
  | 'academic-years'
  | 'semesters'
  | 'academic-levels'
  | 'class-groups'
  | 'courses'
  | 'assessment-categories';

export function AcademicsWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<TabKey>('departments');
  const [search, setSearch] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [archiveTarget, setArchiveTarget] = useState<{ endpoint: string; id: string } | null>(null);

  // Shared lookup queries for select dropdowns
  const departmentsLookup = useQuery({
    queryKey: ['academics', 'departments', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<DepartmentDto>>('/departments?limit=100'),
  });
  const programsLookup = useQuery({
    queryKey: ['academics', 'programs', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<ProgramDto>>('/programs?limit=100'),
  });
  const yearsLookup = useQuery({
    queryKey: ['academics', 'years', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<AcademicYearDto>>('/academic-years?limit=100'),
  });
  const levelsLookup = useQuery({
    queryKey: ['academics', 'levels', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<AcademicLevelDto>>('/academic-levels?limit=100'),
  });

  // Active tab list query
  const querySuffix = `limit=50&includeArchived=${String(includeArchived)}&search=${encodeURIComponent(search.trim())}`;
  const listQuery = useQuery({
    queryKey: ['academics', activeTab, search, includeArchived],
    queryFn: () =>
      apiRequest<PaginatedResponse<Record<string, unknown>>>(`/${activeTab}?${querySuffix}`),
  });

  // Form state (clean unified object per active tab + edit mode)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAm, setNameAm] = useState('');
  const [parentId1, setParentId1] = useState('');
  const [parentId2, setParentId2] = useState('');
  const [parentId3, setParentId3] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [seqOrDur, setSeqOrDur] = useState('1');
  const [creditHours, setCreditHours] = useState('');

  const resetForm = () => {
    setEditingId(null);
    setCode('');
    setNameEn('');
    setNameAm('');
    setParentId1('');
    setParentId2('');
    setParentId3('');
    setStartDate('');
    setEndDate('');
    setSeqOrDur('1');
    setCreditHours('');
  };

  const invalidateAllAcademics = () => {
    void queryClient.invalidateQueries({ queryKey: ['academics'] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      let body: Record<string, unknown> = {};
      if (activeTab === 'departments' || activeTab === 'assessment-categories') {
        body = { code, nameEn, nameAm };
      } else if (activeTab === 'programs') {
        body = {
          departmentId: parentId1,
          code,
          nameEn,
          nameAm,
          ...(seqOrDur ? { durationYears: Number(seqOrDur) } : {}),
        };
      } else if (activeTab === 'academic-years') {
        body = { code, nameEn, nameAm, startDate, endDate };
      } else if (activeTab === 'semesters') {
        body = {
          academicYearId: parentId1,
          code,
          nameEn,
          nameAm,
          sequenceOrder: Number(seqOrDur || '1'),
          startDate,
          endDate,
        };
      } else if (activeTab === 'academic-levels') {
        body = {
          programId: parentId1,
          code,
          nameEn,
          nameAm,
          sequenceOrder: Number(seqOrDur || '1'),
        };
      } else if (activeTab === 'class-groups') {
        body = {
          academicYearId: parentId1,
          programId: parentId2,
          academicLevelId: parentId3,
          code,
          nameEn,
          nameAm,
          ...(seqOrDur ? { capacity: Number(seqOrDur) } : {}),
        };
      } else if (activeTab === 'courses') {
        body = {
          ...(parentId1 ? { departmentId: parentId1 } : {}),
          ...(parentId2 ? { programId: parentId2 } : {}),
          code,
          titleEn: nameEn,
          titleAm: nameAm,
          ...(creditHours.trim() ? { creditHours: creditHours.trim() } : {}),
        };
      }

      if (editingId) {
        return apiRequest(`/${activeTab}/${editingId}`, { method: 'PATCH', body });
      }
      return apiRequest(`/${activeTab}`, { method: 'POST', body });
    },
    onSuccess: () => {
      setErrorMsg(null);
      resetForm();
      invalidateAllAcademics();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const archiveMutation = useMutation({
    mutationFn: ({ endpoint, id }: { endpoint: string; id: string }) =>
      apiRequest(`/${endpoint}/${id}/archive`, { method: 'POST' }),
    onSuccess: () => {
      setErrorMsg(null);
      setArchiveTarget(null);
      invalidateAllAcademics();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
      setArchiveTarget(null);
    },
  });

  const setCurrentMutation = useMutation({
    mutationFn: ({ endpoint, id }: { endpoint: string; id: string }) =>
      apiRequest(`/${endpoint}/${id}/set-current`, { method: 'POST' }),
    onSuccess: () => {
      setErrorMsg(null);
      invalidateAllAcademics();
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    saveMutation.mutate();
  };

  const tabs: Array<{ key: TabKey; label: string }> = [
    { key: 'departments', label: ta('departments') },
    { key: 'programs', label: ta('programs') },
    { key: 'academic-years', label: ta('academicYears') },
    { key: 'semesters', label: ta('semesters') },
    { key: 'academic-levels', label: ta('academicLevels') },
    { key: 'class-groups', label: ta('classGroups') },
    { key: 'courses', label: ta('courses') },
    { key: 'assessment-categories', label: ta('assessmentCategories') },
  ];

  const startEditRow = (row: Record<string, unknown>) => {
    setEditingId(String(row.id));
    setCode(String(row.code ?? ''));
    setNameEn(String(row.nameEn ?? row.titleEn ?? ''));
    setNameAm(String(row.nameAm ?? row.titleAm ?? ''));
    if (activeTab === 'programs') {
      setParentId1(String(row.departmentId ?? ''));
      setSeqOrDur(row.durationYears ? String(row.durationYears) : '');
    } else if (activeTab === 'academic-years') {
      setStartDate(String(row.startDate ?? ''));
      setEndDate(String(row.endDate ?? ''));
    } else if (activeTab === 'semesters') {
      setParentId1(String(row.academicYearId ?? ''));
      setSeqOrDur(String(row.sequenceOrder ?? '1'));
      setStartDate(String(row.startDate ?? ''));
      setEndDate(String(row.endDate ?? ''));
    } else if (activeTab === 'academic-levels') {
      setParentId1(String(row.programId ?? ''));
      setSeqOrDur(String(row.sequenceOrder ?? '1'));
    } else if (activeTab === 'class-groups') {
      setParentId1(String(row.academicYearId ?? ''));
      setParentId2(String(row.programId ?? ''));
      setParentId3(String(row.academicLevelId ?? ''));
      setSeqOrDur(row.capacity ? String(row.capacity) : '');
    } else if (activeTab === 'courses') {
      setParentId1(String(row.departmentId ?? ''));
      setParentId2(String(row.programId ?? ''));
      setCreditHours(String(row.creditHours ?? ''));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#242424]">{ta('academicsTitle')}</h1>

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => {
              setActiveTab(tab.key);
              resetForm();
              setErrorMsg(null);
            }}
            className={cn(
              'min-h-10 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'border-[#702C36] bg-[#702C36] text-white'
                : 'border-[#E5DFD3] bg-white text-[#242424] hover:border-[#702C36]',
            )}
          >
            {tab.label}
          </button>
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

      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#702C36]">
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{editingId ? 'Edit Record' : `Create ${activeTab}`}</span>
        </h2>

        <form onSubmit={handleSubmit} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {activeTab === 'programs' || activeTab === 'courses' ? (
            <select
              aria-label="Department"
              value={parentId1}
              onChange={(e) => {
                setParentId1(e.target.value);
              }}
              required={activeTab === 'programs'}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">
                {activeTab === 'programs' ? 'Select Department *' : 'Department (Optional)'}
              </option>
              {departmentsLookup.data?.data.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {locale === 'am' ? d.nameAm : d.nameEn}
                </option>
              ))}
            </select>
          ) : null}

          {activeTab === 'semesters' || activeTab === 'class-groups' ? (
            <select
              aria-label="Academic Year"
              value={parentId1}
              onChange={(e) => {
                setParentId1(e.target.value);
              }}
              required
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Academic Year *</option>
              {yearsLookup.data?.data.map((y) => (
                <option key={y.id} value={y.id}>
                  {y.code} — {locale === 'am' ? y.nameAm : y.nameEn}
                </option>
              ))}
            </select>
          ) : null}

          {activeTab === 'academic-levels' ? (
            <select
              aria-label="Program"
              value={parentId1}
              onChange={(e) => {
                setParentId1(e.target.value);
              }}
              required
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Program *</option>
              {programsLookup.data?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {locale === 'am' ? p.nameAm : p.nameEn}
                </option>
              ))}
            </select>
          ) : null}

          {activeTab === 'class-groups' || activeTab === 'courses' ? (
            <select
              aria-label="Program"
              value={parentId2}
              onChange={(e) => {
                setParentId2(e.target.value);
              }}
              required={activeTab === 'class-groups'}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">
                {activeTab === 'class-groups' ? 'Select Program *' : 'Program (Optional)'}
              </option>
              {programsLookup.data?.data.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.code} — {locale === 'am' ? p.nameAm : p.nameEn}
                </option>
              ))}
            </select>
          ) : null}

          {activeTab === 'class-groups' ? (
            <select
              aria-label="Academic Level"
              value={parentId3}
              onChange={(e) => {
                setParentId3(e.target.value);
              }}
              required
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            >
              <option value="">Select Level *</option>
              {levelsLookup.data?.data
                .filter((l) => !parentId2 || l.programId === parentId2)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.code} — {locale === 'am' ? l.nameAm : l.nameEn}
                  </option>
                ))}
            </select>
          ) : null}

          <input
            type="text"
            placeholder="Code (e.g. DOCT-101) *"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
            required
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <input
            type="text"
            placeholder="English Name / Title *"
            value={nameEn}
            onChange={(e) => {
              setNameEn(e.target.value);
            }}
            required
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <input
            type="text"
            placeholder="Amharic Name / Title *"
            value={nameAm}
            onChange={(e) => {
              setNameAm(e.target.value);
            }}
            required
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />

          {activeTab === 'academic-years' || activeTab === 'semesters' ? (
            <>
              <input
                type="date"
                aria-label="Start Date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                }}
                required
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
              <input
                type="date"
                aria-label="End Date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                }}
                required
                className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
              />
            </>
          ) : null}

          {activeTab === 'programs' ||
          activeTab === 'semesters' ||
          activeTab === 'academic-levels' ||
          activeTab === 'class-groups' ? (
            <input
              type="number"
              min={1}
              placeholder={
                activeTab === 'programs'
                  ? 'Duration (Years)'
                  : activeTab === 'class-groups'
                    ? 'Capacity'
                    : 'Sequence Order *'
              }
              value={seqOrDur}
              onChange={(e) => {
                setSeqOrDur(e.target.value);
              }}
              required={activeTab === 'semesters' || activeTab === 'academic-levels'}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
          ) : null}

          {activeTab === 'courses' ? (
            <input
              type="text"
              placeholder="Credit Hours (e.g. 3.00)"
              value={creditHours}
              onChange={(e) => {
                setCreditHours(e.target.value);
              }}
              className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            />
          ) : null}

          <div className="flex items-center gap-2">
            <Button type="submit" disabled={saveMutation.isPending}>
              {tc('save')}
            </Button>
            {editingId ? (
              <Button variant="outline" onClick={resetForm}>
                {tc('cancel')}
              </Button>
            ) : null}
          </div>
        </form>
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
            }}
            placeholder={tc('searchPlaceholder')}
            className="min-h-11 w-full max-w-xs rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <label className="inline-flex items-center gap-2 text-sm text-[#59564F]">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => {
                setIncludeArchived(e.target.checked);
              }}
            />
            <span>Include archived</span>
          </label>
        </div>

        {listQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !listQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Name (EN / AM)</th>
                  <th className="px-3 py-2">Details</th>
                  <th className="px-3 py-2">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {listQuery.data.data.map((row) => {
                  const id = String(row.id);
                  const isArchived = Boolean(row.isArchived) || row.status === 'ARCHIVED';
                  const isCurrent = Boolean(row.isCurrent);
                  return (
                    <tr key={id}>
                      <td className="px-3 py-2 font-mono text-xs font-semibold">
                        {String(row.code)}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{String(row.nameEn ?? row.titleEn ?? '')}</div>
                        <div className="text-xs text-[#59564F]">
                          {String(row.nameAm ?? row.titleAm ?? '')}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-xs text-[#59564F]">
                        {isCurrent ? (
                          <span className="mr-2 rounded-full bg-emerald-100 px-2 py-0.5 font-medium text-emerald-900">
                            Current
                          </span>
                        ) : null}
                        {isArchived ? (
                          <span className="rounded-full bg-stone-200 px-2 py-0.5 font-medium text-stone-700">
                            Archived
                          </span>
                        ) : row.status ? (
                          <span>{String(row.status)}</span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            variant="outline"
                            onClick={() => {
                              startEditRow(row);
                            }}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </Button>

                          {(activeTab === 'academic-years' || activeTab === 'semesters') &&
                          !isCurrent &&
                          !isArchived ? (
                            <Button
                              variant="outline"
                              onClick={() => {
                                setCurrentMutation.mutate({ endpoint: activeTab, id });
                              }}
                              className="min-h-9 px-2.5 py-1 text-xs"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{ta('setCurrent')}</span>
                            </Button>
                          ) : null}

                          {!isArchived ? (
                            <Button
                              variant="subtle"
                              onClick={() => {
                                setArchiveTarget({ endpoint: activeTab, id });
                              }}
                              className="min-h-9 px-2.5 py-1 text-xs"
                            >
                              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{ta('archive')}</span>
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={ta('confirmArchiveTitle')}
        description={ta('confirmArchiveDesc')}
        isPending={archiveMutation.isPending}
        onCancel={() => {
          setArchiveTarget(null);
        }}
        onConfirm={() => {
          if (archiveTarget) archiveMutation.mutate(archiveTarget);
        }}
      />
    </div>
  );
}
