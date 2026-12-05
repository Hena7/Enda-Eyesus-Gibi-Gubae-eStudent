'use client';

import {
  GRADING_SCOPE_TYPES,
  MARK_STATUSES,
  MISSING_MARK_RULES,
  ROUNDING_MODES,
  type AssessmentCategoryDto,
  type CourseDto,
  type CourseOfferingDto,
  type GradingPolicyDto,
  type GradingPolicyVersionDto,
  type GradingScopeType,
  type MarkStatus,
  type MissingMarkRule,
  type PaginatedResponse,
  type PolicySimulationResponseDto,
  type ProgramDto,
  type RoundingMode,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FlaskConical,
  Lock,
  Plus,
  Scale,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type DraftWeightRow = {
  categoryId: string;
  weightPercentage: string;
  minAssessmentsCount: string;
  dropLowestCount: string;
};

type DraftScaleRow = {
  letterGrade: string;
  labelEn: string;
  labelAm: string;
  minPercentage: string;
  maxPercentage: string;
  gradePoints: string;
  isPassing: boolean;
  sequenceOrder: string;
};

type SyntheticScoreItem = {
  categoryId: string;
  rawScore: string;
  maxScore: string;
  status: MarkStatus;
};

export function GradingWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [selectedVersionId, setSelectedVersionId] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [confirmActivate, setConfirmActivate] = useState(false);

  // Create Policy form
  const [code, setCode] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [nameAm, setNameAm] = useState('');
  const [scopeType, setScopeType] = useState<GradingScopeType>('INSTITUTION');
  const [programId, setProgramId] = useState('');
  const [courseId, setCourseId] = useState('');
  const [initialPassThreshold, setInitialPassThreshold] = useState('50');

  // Version Rule Builder state
  const [requireSum100, setRequireSum100] = useState(true);
  const [roundingMode, setRoundingMode] = useState<RoundingMode>('HALF_UP');
  const [roundingPrecision, setRoundingPrecision] = useState('2');
  const [missingMarkRule, setMissingMarkRule] = useState<MissingMarkRule>('ZERO');
  const [passThreshold, setPassThreshold] = useState('50');
  const [attendanceEnabled, setAttendanceEnabled] = useState(false);
  const [attendanceWeight, setAttendanceWeight] = useState('0');
  const [attendanceMinRequired, setAttendanceMinRequired] = useState('');
  const [attendanceExcusedAsPresent, setAttendanceExcusedAsPresent] = useState(true);
  const [attendanceLateWeight, setAttendanceLateWeight] = useState('0.50');
  const [gpaEnabled, setGpaEnabled] = useState(false);
  const [gpaMax, setGpaMax] = useState('4.00');
  const [weights, setWeights] = useState<DraftWeightRow[]>([]);
  const [scales, setScales] = useState<DraftScaleRow[]>([]);

  // Simulation state
  const [simSource, setSimSource] = useState<'SYNTHETIC' | 'OFFERING'>('SYNTHETIC');
  const [simOfferingId, setSimOfferingId] = useState('');
  const [simStudentLabel, setSimStudentLabel] = useState('Sample Student 1');
  const [simPresent, setSimPresent] = useState('18');
  const [simAbsent, setSimAbsent] = useState('1');
  const [simLate, setSimLate] = useState('1');
  const [simExcused, setSimExcused] = useState('0');
  const [simScores, setSimScores] = useState<SyntheticScoreItem[]>([]);
  const [simResult, setSimResult] = useState<PolicySimulationResponseDto | null>(null);

  // Queries
  const policiesQuery = useQuery({
    queryKey: ['grading', 'policies'],
    queryFn: () => apiRequest<PaginatedResponse<GradingPolicyDto>>('/grading-policies?limit=100'),
  });
  const categoriesQuery = useQuery({
    queryKey: ['grading', 'categories'],
    queryFn: () =>
      apiRequest<PaginatedResponse<AssessmentCategoryDto>>('/assessment-categories?limit=100'),
  });
  const programsLookup = useQuery({
    queryKey: ['grading', 'programs'],
    queryFn: () => apiRequest<PaginatedResponse<ProgramDto>>('/programs?limit=100'),
  });
  const coursesLookup = useQuery({
    queryKey: ['grading', 'courses'],
    queryFn: () => apiRequest<PaginatedResponse<CourseDto>>('/courses?limit=100'),
  });
  const offeringsLookup = useQuery({
    queryKey: ['grading', 'offerings'],
    queryFn: () => apiRequest<PaginatedResponse<CourseOfferingDto>>('/course-offerings?limit=100'),
  });

  const versionQuery = useQuery({
    queryKey: ['grading', 'version', selectedVersionId],
    enabled: Boolean(selectedVersionId),
    queryFn: () =>
      apiRequest<GradingPolicyVersionDto>(`/grading-policies/versions/${selectedVersionId}`),
  });

  const firstVersionId = policiesQuery.data?.data[0]?.versions[0]?.id ?? '';
  useEffect(() => {
    if (!selectedVersionId && firstVersionId) {
      setSelectedVersionId(firstVersionId);
    }
  }, [firstVersionId, selectedVersionId]);

  useEffect(() => {
    const v = versionQuery.data;
    if (!v) return;
    setRequireSum100(v.requireWeightsSumTo100);
    setRoundingMode(v.roundingMode);
    setRoundingPrecision(String(v.roundingPrecision));
    setMissingMarkRule(v.missingMarkRule);
    setPassThreshold(v.passThresholdPercentage);
    setAttendanceEnabled(v.attendanceEnabled);
    setAttendanceWeight(v.attendanceWeightPercentage);
    setAttendanceMinRequired(v.attendanceMinRequiredPercentage ?? '');
    setAttendanceExcusedAsPresent(v.attendanceExcusedAsPresent);
    setAttendanceLateWeight(v.attendanceLateWeight);
    setGpaEnabled(v.gpaScaleEnabled);
    setGpaMax(v.gpaScaleMax ?? '4.00');
    setWeights(
      v.assessmentWeights.map((w) => ({
        categoryId: w.categoryId,
        weightPercentage: w.weightPercentage,
        minAssessmentsCount: String(w.minAssessmentsCount),
        dropLowestCount: String(w.dropLowestCount),
      })),
    );
    setScales(
      v.gradeScales.map((s) => ({
        letterGrade: s.letterGrade,
        labelEn: s.labelEn ?? '',
        labelAm: s.labelAm ?? '',
        minPercentage: s.minPercentage,
        maxPercentage: s.maxPercentage,
        gradePoints: s.gradePoints ?? '',
        isPassing: s.isPassing,
        sequenceOrder: String(s.sequenceOrder),
      })),
    );
    setSimScores(
      v.assessmentWeights.map((w) => ({
        categoryId: w.categoryId,
        rawScore: '85',
        maxScore: '100',
        status: 'GRADED',
      })),
    );
    setSimResult(null);
  }, [versionQuery.data]);

  const createPolicyMutation = useMutation({
    mutationFn: () =>
      apiRequest<GradingPolicyDto>('/grading-policies', {
        method: 'POST',
        body: {
          code: code.trim(),
          nameEn: nameEn.trim(),
          nameAm: nameAm.trim(),
          scopeType,
          ...(scopeType === 'PROGRAM' && programId ? { programId } : {}),
          ...(scopeType === 'COURSE' && courseId ? { courseId } : {}),
          passThresholdPercentage: Number(initialPassThreshold || '50'),
        },
      }),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedbackMsg(`Grading policy created: ${created.code}`);
      setCode('');
      setNameEn('');
      setNameAm('');
      if (created.versions[0]) {
        setSelectedVersionId(created.versions[0].id);
      }
      void queryClient.invalidateQueries({ queryKey: ['grading', 'policies'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const saveDraftMutation = useMutation({
    mutationFn: () => {
      if (!selectedVersionId) throw new Error('No version selected.');
      return apiRequest<GradingPolicyVersionDto>(
        `/grading-policies/versions/${selectedVersionId}`,
        {
          method: 'PATCH',
          body: {
            requireWeightsSumTo100: requireSum100,
            roundingMode,
            roundingPrecision: Number(roundingPrecision),
            missingMarkRule,
            passThresholdPercentage: Number(passThreshold || '0'),
            attendanceEnabled,
            attendanceWeightPercentage: Number(attendanceWeight || '0'),
            attendanceMinRequiredPercentage: attendanceMinRequired.trim()
              ? Number(attendanceMinRequired)
              : null,
            attendanceExcusedAsPresent,
            attendanceLateWeight: Number(attendanceLateWeight || '0.5'),
            gpaScaleEnabled: gpaEnabled,
            gpaScaleMax: gpaEnabled && gpaMax.trim() ? Number(gpaMax) : null,
            assessmentWeights: weights
              .filter((w) => w.categoryId)
              .map((w) => ({
                categoryId: w.categoryId,
                weightPercentage: Number(w.weightPercentage || '0'),
                minAssessmentsCount: Number(w.minAssessmentsCount || '0'),
                dropLowestCount: Number(w.dropLowestCount || '0'),
              })),
            gradeScales: scales
              .filter((s) => s.letterGrade.trim())
              .map((s, idx) => ({
                letterGrade: s.letterGrade.trim(),
                ...(s.labelEn.trim() ? { labelEn: s.labelEn.trim() } : {}),
                ...(s.labelAm.trim() ? { labelAm: s.labelAm.trim() } : {}),
                minPercentage: Number(s.minPercentage || '0'),
                maxPercentage: Number(s.maxPercentage || '0'),
                gradePoints: gpaEnabled && s.gradePoints.trim() ? Number(s.gradePoints) : null,
                isPassing: s.isPassing,
                sequenceOrder: Number(s.sequenceOrder || String(idx + 1)),
              })),
          },
        },
      );
    },
    onSuccess: (updated) => {
      setErrorMsg(null);
      setFeedbackMsg(`Draft v${String(updated.version)} saved.`);
      void queryClient.invalidateQueries({ queryKey: ['grading', 'version', updated.id] });
      void queryClient.invalidateQueries({ queryKey: ['grading', 'policies'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const cloneDraftMutation = useMutation({
    mutationFn: () =>
      apiRequest<GradingPolicyVersionDto>(
        `/grading-policies/versions/${selectedVersionId}/clone-draft`,
        { method: 'POST' },
      ),
    onSuccess: (cloned) => {
      setErrorMsg(null);
      setFeedbackMsg(`Cloned new draft version v${String(cloned.version)}.`);
      setSelectedVersionId(cloned.id);
      void queryClient.invalidateQueries({ queryKey: ['grading', 'policies'] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const activateMutation = useMutation({
    mutationFn: () =>
      apiRequest<GradingPolicyVersionDto>(
        `/grading-policies/versions/${selectedVersionId}/activate`,
        { method: 'POST' },
      ),
    onSuccess: (activated) => {
      setErrorMsg(null);
      setConfirmActivate(false);
      setFeedbackMsg(
        `Policy v${String(activated.version)} is now ACTIVE and permanently immutable.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['grading', 'version', activated.id] });
      void queryClient.invalidateQueries({ queryKey: ['grading', 'policies'] });
    },
    onError: (err) => {
      setConfirmActivate(false);
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const simulateMutation = useMutation({
    mutationFn: () => {
      if (!selectedVersionId) throw new Error('Select a version first.');
      if (simSource === 'OFFERING') {
        if (!simOfferingId) throw new Error('Select a course offering to simulate.');
        return apiRequest<PolicySimulationResponseDto>(
          `/grading-policies/versions/${selectedVersionId}/simulate`,
          {
            method: 'POST',
            body: { courseOfferingId: simOfferingId },
          },
        );
      }
      return apiRequest<PolicySimulationResponseDto>(
        `/grading-policies/versions/${selectedVersionId}/simulate`,
        {
          method: 'POST',
          body: {
            syntheticStudents: [
              {
                studentLabel: simStudentLabel.trim() || 'Sample Student 1',
                scores: simScores
                  .filter((s) => s.categoryId)
                  .map((s) => ({
                    categoryId: s.categoryId,
                    rawScore: s.status === 'GRADED' ? Number(s.rawScore || '0') : null,
                    maxScore: Number(s.maxScore || '100'),
                    status: s.status,
                  })),
                attendance: {
                  presentCount: Number(simPresent || '0'),
                  absentCount: Number(simAbsent || '0'),
                  lateCount: Number(simLate || '0'),
                  excusedCount: Number(simExcused || '0'),
                },
              },
            ],
          },
        },
      );
    },
    onSuccess: (res) => {
      setErrorMsg(null);
      setSimResult(res);
    },
    onError: (err) => {
      setSimResult(null);
      setErrorMsg(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : tc('errorGeneric'),
      );
    },
  });

  const loadIllustrativeTemplate = () => {
    const cats = categoriesQuery.data?.data ?? [];
    if (cats.length > 0) {
      const equalWeight = (100 / Math.min(cats.length, 4)).toFixed(2);
      const picked = cats.slice(0, 4);
      let running = 0;
      setWeights(
        picked.map((c, idx) => {
          const isLast = idx === picked.length - 1;
          const wt = isLast ? (100 - running).toFixed(2) : equalWeight;
          running += Number(equalWeight);
          return {
            categoryId: c.id,
            weightPercentage: wt,
            minAssessmentsCount: '1',
            dropLowestCount: '0',
          };
        }),
      );
    }
    setRequireSum100(true);
    setAttendanceEnabled(false);
    setAttendanceWeight('0');
    setPassThreshold('50');
    setRoundingMode('HALF_UP');
    setRoundingPrecision('2');
    setMissingMarkRule('ZERO');
    setScales([
      {
        letterGrade: 'A',
        labelEn: 'Excellent',
        labelAm: 'እጅግ በጣም ጥሩ',
        minPercentage: '90',
        maxPercentage: '100',
        gradePoints: '4.00',
        isPassing: true,
        sequenceOrder: '1',
      },
      {
        letterGrade: 'B',
        labelEn: 'Very Good',
        labelAm: 'በጣም ጥሩ',
        minPercentage: '75',
        maxPercentage: '89.99',
        gradePoints: '3.00',
        isPassing: true,
        sequenceOrder: '2',
      },
      {
        letterGrade: 'C',
        labelEn: 'Satisfactory',
        labelAm: 'ጥሩ',
        minPercentage: '50',
        maxPercentage: '74.99',
        gradePoints: '2.00',
        isPassing: true,
        sequenceOrder: '3',
      },
      {
        letterGrade: 'F',
        labelEn: 'Fail',
        labelAm: 'ያላለፈ',
        minPercentage: '0',
        maxPercentage: '49.99',
        gradePoints: '0.00',
        isPassing: false,
        sequenceOrder: '4',
      },
    ]);
    setFeedbackMsg(
      'Illustrative draft template loaded (NOT official institutional policy — review and edit before activation).',
    );
  };

  const version = versionQuery.data;
  const isDraft = version?.status === 'DRAFT' && !version.isImmutable;

  const weightTotal =
    weights.reduce((acc, w) => acc + Number(w.weightPercentage || '0'), 0) +
    (attendanceEnabled ? Number(attendanceWeight || '0') : 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#242424]">{ta('gradingTitle')}</h1>
          <p className="text-xs text-[#59564F]">
            All grading weights, rounding, missing-mark behavior, attendance credits, and scales are
            data-driven and versioned.
          </p>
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

      {/* Create Policy Card */}
      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-base font-semibold text-[#702C36]">
          <Scale className="h-4 w-4" aria-hidden="true" />
          <span>{ta('createPolicy')}</span>
        </h2>

        <form
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            createPolicyMutation.mutate();
          }}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <input
            type="text"
            required
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
            }}
            placeholder="Code (e.g. INST-REG) *"
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <input
            type="text"
            required
            value={nameEn}
            onChange={(e) => {
              setNameEn(e.target.value);
            }}
            placeholder="Policy Name (English) *"
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <input
            type="text"
            required
            value={nameAm}
            onChange={(e) => {
              setNameAm(e.target.value);
            }}
            placeholder="የፖሊሲ ስም (Amharic) *"
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
          <select
            aria-label="Scope Type"
            value={scopeType}
            onChange={(e) => {
              setScopeType(e.target.value as GradingScopeType);
            }}
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          >
            {GRADING_SCOPE_TYPES.map((st) => (
              <option key={st} value={st}>
                Scope: {st}
              </option>
            ))}
          </select>

          {scopeType === 'PROGRAM' ? (
            <select
              required
              aria-label="Program Scope"
              value={programId}
              onChange={(e) => {
                setProgramId(e.target.value);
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
          ) : null}

          {scopeType === 'COURSE' ? (
            <select
              required
              aria-label="Course Scope"
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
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
          ) : null}

          <input
            type="number"
            min={0}
            max={100}
            step="0.01"
            value={initialPassThreshold}
            onChange={(e) => {
              setInitialPassThreshold(e.target.value);
            }}
            placeholder="Initial Pass Threshold %"
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />

          <div className="flex justify-end lg:col-span-3">
            <Button type="submit" disabled={createPolicyMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{ta('createPolicy')}</span>
            </Button>
          </div>
        </form>
      </Card>

      {/* Policies & Versions Selector */}
      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-[#242424]">Policies & Versions</h2>
        {policiesQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !policiesQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {policiesQuery.data.data.map((pol) => (
              <div
                key={pol.id}
                className="space-y-2 rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] p-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-[#702C36]">
                      {pol.code} • {pol.scopeType}
                    </span>
                    <h3 className="font-semibold text-[#242424]">
                      {isAm ? pol.nameAm : pol.nameEn}
                    </h3>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {pol.versions.map((ver) => (
                    <button
                      key={ver.id}
                      type="button"
                      onClick={() => {
                        setSelectedVersionId(ver.id);
                      }}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                        selectedVersionId === ver.id
                          ? 'border-[#702C36] bg-[#702C36] text-white'
                          : 'border-[#E5DFD3] bg-white text-[#242424] hover:border-[#702C36]',
                      )}
                    >
                      {ver.isImmutable ? <Lock className="h-3 w-3" aria-hidden="true" /> : null}
                      <span>
                        v{ver.version} ({ver.status})
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Rule Builder & Validator */}
      {version ? (
        <Card className="space-y-5 border-t-4 border-t-[#702C36]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-[#242424]">
                {version.policyCode} — Version {version.version} ({version.status})
              </h2>
              <p className="text-xs text-[#59564F]">
                {version.isImmutable
                  ? 'This version is permanently immutable. Clone it into a new draft to adjust rules.'
                  : 'Mutable DRAFT — save changes, run simulations, and validate before activating.'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {isDraft ? (
                <Button type="button" variant="outline" onClick={loadIllustrativeTemplate}>
                  {ta('loadIllustrativeTemplate')}
                </Button>
              ) : null}

              <Button
                type="button"
                variant="outline"
                disabled={cloneDraftMutation.isPending}
                onClick={() => {
                  cloneDraftMutation.mutate();
                }}
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{ta('cloneDraft')}</span>
              </Button>

              {isDraft ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={saveDraftMutation.isPending}
                    onClick={() => {
                      saveDraftMutation.mutate();
                    }}
                  >
                    {tc('save')}
                  </Button>
                  <Button
                    type="button"
                    disabled={!version.validation.isValid || activateMutation.isPending}
                    onClick={() => {
                      setConfirmActivate(true);
                    }}
                  >
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{ta('activateVersion')}</span>
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          {/* Validation Summary */}
          {!version.validation.isValid ? (
            <div className="space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-900">
              <div className="font-semibold">Validation Checks Preventing Activation:</div>
              <ul className="list-disc pl-5">
                {version.validation.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-900">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Policy version passes all validation checks and is ready for activation.</span>
            </div>
          )}

          {version.validation.warnings.length > 0 ? (
            <div className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
              {version.validation.warnings.map((w) => (
                <div key={w} className="flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          ) : null}

          {/* Core Parameters */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#59564F]">Rounding Mode</span>
              <select
                disabled={!isDraft}
                value={roundingMode}
                onChange={(e) => {
                  setRoundingMode(e.target.value as RoundingMode);
                }}
                className="min-h-10 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-sm disabled:bg-gray-100"
              >
                {ROUNDING_MODES.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#59564F]">Decimal Precision</span>
              <select
                disabled={!isDraft}
                value={roundingPrecision}
                onChange={(e) => {
                  setRoundingPrecision(e.target.value);
                }}
                className="min-h-10 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-sm disabled:bg-gray-100"
              >
                <option value="0">0 decimals</option>
                <option value="1">1 decimal</option>
                <option value="2">2 decimals</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#59564F]">Missing Mark Rule</span>
              <select
                disabled={!isDraft}
                value={missingMarkRule}
                onChange={(e) => {
                  setMissingMarkRule(e.target.value as MissingMarkRule);
                }}
                className="min-h-10 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-sm disabled:bg-gray-100"
              >
                {MISSING_MARK_RULES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-[#59564F]">Pass Threshold (%)</span>
              <input
                type="number"
                disabled={!isDraft}
                min={0}
                max={100}
                step="0.01"
                value={passThreshold}
                onChange={(e) => {
                  setPassThreshold(e.target.value);
                }}
                className="min-h-10 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-sm disabled:bg-gray-100"
              />
            </label>
          </div>

          {/* Toggles: Sum to 100, Attendance, GPA */}
          <div className="grid gap-3 rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] p-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                disabled={!isDraft}
                checked={requireSum100}
                onChange={(e) => {
                  setRequireSum100(e.target.checked);
                }}
              />
              <span>Require weights sum to 100%</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                disabled={!isDraft}
                checked={attendanceEnabled}
                onChange={(e) => {
                  setAttendanceEnabled(e.target.checked);
                }}
              />
              <span>Include Attendance in Final Grade</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                disabled={!isDraft}
                checked={attendanceExcusedAsPresent}
                onChange={(e) => {
                  setAttendanceExcusedAsPresent(e.target.checked);
                }}
              />
              <span>Treat Excused Attendance as Present</span>
            </label>

            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                disabled={!isDraft}
                checked={gpaEnabled}
                onChange={(e) => {
                  setGpaEnabled(e.target.checked);
                }}
              />
              <span>Enable GPA Scale</span>
            </label>

            {attendanceEnabled ? (
              <label className="space-y-1 text-xs">
                <span className="text-[#59564F]">Attendance Weight (%)</span>
                <input
                  type="number"
                  disabled={!isDraft}
                  min={0}
                  max={100}
                  step="0.01"
                  value={attendanceWeight}
                  onChange={(e) => {
                    setAttendanceWeight(e.target.value);
                  }}
                  className="min-h-9 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                />
              </label>
            ) : null}

            <label className="space-y-1 text-xs">
              <span className="text-[#59564F]">Late Attendance Credit (0..1)</span>
              <input
                type="number"
                disabled={!isDraft}
                min={0}
                max={1}
                step="0.05"
                value={attendanceLateWeight}
                onChange={(e) => {
                  setAttendanceLateWeight(e.target.value);
                }}
                className="min-h-9 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="text-[#59564F]">Min Attendance Gate % (opt.)</span>
              <input
                type="number"
                disabled={!isDraft}
                min={0}
                max={100}
                step="0.01"
                value={attendanceMinRequired}
                onChange={(e) => {
                  setAttendanceMinRequired(e.target.value);
                }}
                placeholder="No minimum gate"
                className="min-h-9 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
              />
            </label>

            {gpaEnabled ? (
              <label className="space-y-1 text-xs">
                <span className="text-[#59564F]">GPA Scale Max (e.g. 4.00)</span>
                <input
                  type="number"
                  disabled={!isDraft}
                  min={1}
                  max={10}
                  step="0.1"
                  value={gpaMax}
                  onChange={(e) => {
                    setGpaMax(e.target.value);
                  }}
                  className="min-h-9 w-full rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                />
              </label>
            ) : null}
          </div>

          {/* Assessment Weights Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#242424]">
                Assessment Category Weights (Total:{' '}
                <span
                  className={cn(
                    'font-mono',
                    Math.abs(weightTotal - 100) < 0.001 ? 'text-emerald-700' : 'text-red-700',
                  )}
                >
                  {weightTotal.toFixed(2)}%
                </span>
                )
              </h3>
              {isDraft ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setWeights((prev) => [
                      ...prev,
                      {
                        categoryId: categoriesQuery.data?.data[0]?.id ?? '',
                        weightPercentage: '0',
                        minAssessmentsCount: '0',
                        dropLowestCount: '0',
                      },
                    ]);
                  }}
                  className="min-h-8 px-2.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Category Weight</span>
                </Button>
              ) : null}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD3] uppercase text-[#59564F]">
                    <th className="py-2 pr-2">Category</th>
                    <th className="py-2 pr-2">Weight %</th>
                    <th className="py-2 pr-2">Min Assessments</th>
                    <th className="py-2 pr-2">Drop Lowest</th>
                    {isDraft ? <th className="py-2">Remove</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {weights.map((row, idx) => (
                    <tr key={`${row.categoryId}-${String(idx)}`}>
                      <td className="py-2 pr-2">
                        <select
                          disabled={!isDraft}
                          value={row.categoryId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWeights((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, categoryId: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2 text-xs"
                        >
                          <option value="">Select category...</option>
                          {(categoriesQuery.data?.data ?? []).map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.code} — {isAm ? cat.nameAm : cat.nameEn}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={0}
                          max={100}
                          step="0.01"
                          value={row.weightPercentage}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWeights((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, weightPercentage: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-24 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={0}
                          max={100}
                          value={row.minAssessmentsCount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWeights((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, minAssessmentsCount: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-20 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={0}
                          max={20}
                          value={row.dropLowestCount}
                          onChange={(e) => {
                            const val = e.target.value;
                            setWeights((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, dropLowestCount: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-20 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      {isDraft ? (
                        <td className="py-2">
                          <Button
                            type="button"
                            variant="subtle"
                            onClick={() => {
                              setWeights((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="min-h-8 px-2 py-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Grade Scale Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#242424]">Grade Scale Boundaries</h3>
              {isDraft ? (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setScales((prev) => [
                      ...prev,
                      {
                        letterGrade: '',
                        labelEn: '',
                        labelAm: '',
                        minPercentage: '0',
                        maxPercentage: '0',
                        gradePoints: '',
                        isPassing: true,
                        sequenceOrder: String(prev.length + 1),
                      },
                    ]);
                  }}
                  className="min-h-8 px-2.5 py-1 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Grade Band</span>
                </Button>
              ) : null}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E5DFD3] uppercase text-[#59564F]">
                    <th className="py-2 pr-2">Letter</th>
                    <th className="py-2 pr-2">Min %</th>
                    <th className="py-2 pr-2">Max %</th>
                    {gpaEnabled ? <th className="py-2 pr-2">Points</th> : null}
                    <th className="py-2 pr-2">Passing</th>
                    <th className="py-2 pr-2">Order</th>
                    {isDraft ? <th className="py-2">Remove</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {scales.map((row, idx) => (
                    <tr key={`${row.letterGrade}-${String(idx)}`}>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          disabled={!isDraft}
                          value={row.letterGrade}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScales((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, letterGrade: val } : item,
                              ),
                            );
                          }}
                          placeholder="A+"
                          className="min-h-9 w-20 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={0}
                          max={100}
                          step="0.01"
                          value={row.minPercentage}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScales((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, minPercentage: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-24 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={0}
                          max={100}
                          step="0.01"
                          value={row.maxPercentage}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScales((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, maxPercentage: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-24 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      {gpaEnabled ? (
                        <td className="py-2 pr-2">
                          <input
                            type="number"
                            disabled={!isDraft}
                            min={0}
                            max={10}
                            step="0.01"
                            value={row.gradePoints}
                            onChange={(e) => {
                              const val = e.target.value;
                              setScales((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, gradePoints: val } : item,
                                ),
                              );
                            }}
                            className="min-h-9 w-20 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                          />
                        </td>
                      ) : null}
                      <td className="py-2 pr-2">
                        <input
                          type="checkbox"
                          disabled={!isDraft}
                          checked={row.isPassing}
                          onChange={(e) => {
                            const val = e.target.checked;
                            setScales((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, isPassing: val } : item,
                              ),
                            );
                          }}
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          disabled={!isDraft}
                          min={1}
                          max={50}
                          value={row.sequenceOrder}
                          onChange={(e) => {
                            const val = e.target.value;
                            setScales((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, sequenceOrder: val } : item,
                              ),
                            );
                          }}
                          className="min-h-9 w-16 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                        />
                      </td>
                      {isDraft ? (
                        <td className="py-2">
                          <Button
                            type="button"
                            variant="subtle"
                            onClick={() => {
                              setScales((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            className="min-h-8 px-2 py-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Dry-Run Simulation Panel */}
          <div className="space-y-4 border-t border-[#E5DFD3] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-[#702C36]">
                <FlaskConical className="h-4 w-4" aria-hidden="true" />
                <span>{ta('runSimulation')} (Dry-Run Preview Only)</span>
              </h3>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={simSource === 'SYNTHETIC' ? 'primary' : 'outline'}
                  onClick={() => {
                    setSimSource('SYNTHETIC');
                  }}
                  className="min-h-9 px-3 text-xs"
                >
                  Synthetic Marks
                </Button>
                <Button
                  type="button"
                  variant={simSource === 'OFFERING' ? 'primary' : 'outline'}
                  onClick={() => {
                    setSimSource('OFFERING');
                  }}
                  className="min-h-9 px-3 text-xs"
                >
                  Existing Course Offering
                </Button>
              </div>
            </div>

            {simSource === 'OFFERING' ? (
              <div className="flex flex-wrap items-center gap-3">
                <select
                  aria-label="Select Course Offering for Simulation"
                  value={simOfferingId}
                  onChange={(e) => {
                    setSimOfferingId(e.target.value);
                  }}
                  className="min-h-10 min-w-64 flex-1 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
                >
                  <option value="">Select Course Offering...</option>
                  {(offeringsLookup.data?.data ?? []).map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.courseCode} — {isAm ? o.courseTitleAm : o.courseTitleEn} (Sec{' '}
                      {o.sectionCode})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  disabled={!simOfferingId || simulateMutation.isPending}
                  onClick={() => {
                    simulateMutation.mutate();
                  }}
                >
                  {ta('runSimulation')}
                </Button>
              </div>
            ) : (
              <div className="space-y-3 rounded-lg border border-[#E5DFD3] bg-[#F8F6F0] p-3 text-xs">
                <div className="grid gap-2 sm:grid-cols-5">
                  <input
                    type="text"
                    value={simStudentLabel}
                    onChange={(e) => {
                      setSimStudentLabel(e.target.value);
                    }}
                    placeholder="Student Label"
                    className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={simPresent}
                    onChange={(e) => {
                      setSimPresent(e.target.value);
                    }}
                    placeholder="Present"
                    className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={simAbsent}
                    onChange={(e) => {
                      setSimAbsent(e.target.value);
                    }}
                    placeholder="Absent"
                    className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={simLate}
                    onChange={(e) => {
                      setSimLate(e.target.value);
                    }}
                    placeholder="Late"
                    className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={simExcused}
                    onChange={(e) => {
                      setSimExcused(e.target.value);
                    }}
                    placeholder="Excused"
                    className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2.5 text-xs"
                  />
                </div>

                {simScores.map((sc, idx) => (
                  <div key={`${sc.categoryId}-${String(idx)}`} className="flex flex-wrap gap-2">
                    <select
                      value={sc.categoryId}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSimScores((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, categoryId: val } : item)),
                        );
                      }}
                      className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2 text-xs"
                    >
                      {(categoriesQuery.data?.data ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code}
                        </option>
                      ))}
                    </select>
                    <select
                      value={sc.status}
                      onChange={(e) => {
                        const val = e.target.value as MarkStatus;
                        setSimScores((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, status: val } : item)),
                        );
                      }}
                      className="min-h-9 rounded-lg border border-[#E5DFD3] bg-white px-2 text-xs"
                    >
                      {MARK_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={sc.status !== 'GRADED'}
                      value={sc.rawScore}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSimScores((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, rawScore: val } : item)),
                        );
                      }}
                      placeholder="Raw Score"
                      className="min-h-9 w-24 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                    />
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={sc.maxScore}
                      onChange={(e) => {
                        const val = e.target.value;
                        setSimScores((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, maxScore: val } : item)),
                        );
                      }}
                      placeholder="Max Score"
                      className="min-h-9 w-24 rounded-lg border border-[#E5DFD3] bg-white px-2 font-mono text-xs"
                    />
                  </div>
                ))}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    disabled={simulateMutation.isPending}
                    onClick={() => {
                      simulateMutation.mutate();
                    }}
                  >
                    {ta('runSimulation')}
                  </Button>
                </div>
              </div>
            )}

            {simResult ? (
              <div className="space-y-3 rounded-lg border border-[#E5DFD3] bg-white p-3 text-xs">
                <div className="flex flex-wrap gap-4 font-semibold">
                  <span>Students: {simResult.totalStudents}</span>
                  <span>Passed: {simResult.passedCount}</span>
                  <span>Failed: {simResult.failedCount}</span>
                  <span>Pass Rate: {simResult.passRatePercent}%</span>
                  <span>Average: {simResult.averageScore}%</span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E5DFD3] text-[#59564F]">
                        <th className="py-1.5">Student</th>
                        <th className="py-1.5">Assessment Score</th>
                        <th className="py-1.5">Attendance Score</th>
                        <th className="py-1.5">Raw Total</th>
                        <th className="py-1.5">Final Rounded</th>
                        <th className="py-1.5">Letter / GPA</th>
                        <th className="py-1.5">Result</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E5DFD3]">
                      {simResult.results.map((r, idx) => (
                        <tr key={`${r.studentLabel}-${String(idx)}`}>
                          <td className="py-1.5 font-medium">{r.studentLabel}</td>
                          <td className="py-1.5 font-mono">
                            {r.breakdown.weightedAssessmentScore}
                          </td>
                          <td className="py-1.5 font-mono">
                            {r.breakdown.attendanceScore ?? '—'}
                            {r.breakdown.attendancePercentage
                              ? ` (${r.breakdown.attendancePercentage}%)`
                              : ''}
                          </td>
                          <td className="py-1.5 font-mono">{r.breakdown.rawUnroundedScore}</td>
                          <td className="py-1.5 font-mono font-bold">
                            {r.breakdown.finalNumericScore}%
                          </td>
                          <td className="py-1.5 font-mono font-semibold text-[#702C36]">
                            {r.breakdown.letterGrade}
                            {r.breakdown.gradePoints ? ` (${r.breakdown.gradePoints})` : ''}
                          </td>
                          <td className="py-1.5">
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[11px] font-medium',
                                r.breakdown.isPassed
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : 'bg-red-100 text-red-900',
                              )}
                            >
                              {r.breakdown.isPassed ? 'PASS' : 'FAIL'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      <ConfirmDialog
        open={confirmActivate}
        title="Activate & Freeze Policy Version?"
        description="Once activated, this grading policy version becomes permanently immutable and retires any prior active version of this policy. Future changes require cloning a new draft."
        confirmLabel={ta('activateVersion')}
        isPending={activateMutation.isPending}
        onCancel={() => {
          setConfirmActivate(false);
        }}
        onConfirm={() => {
          activateMutation.mutate();
        }}
      />
    </div>
  );
}
