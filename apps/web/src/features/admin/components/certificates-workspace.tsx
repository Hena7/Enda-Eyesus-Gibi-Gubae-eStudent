'use client';

import {
  CERTIFICATE_TEMPLATE_TYPES,
  type CertificateTemplateDto,
  type CertificateTemplateType,
  type CourseOfferingDto,
  type IssuedCertificateAdminDto,
  type PaginatedResponse,
  type StudentDetailDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Download, FileBadge, Plus, XCircle } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest, downloadAuthenticatedFile } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function AdminCertificatesWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Template form
  const [tplCode, setTplCode] = useState('');
  const [tplNameEn, setTplNameEn] = useState('');
  const [tplNameAm, setTplNameAm] = useState('');
  const [tplType, setTplType] = useState<CertificateTemplateType>('COURSE_COMPLETION');
  const [headerTextEn, setHeaderTextEn] = useState('Certificate of Completion');
  const [headerTextAm, setHeaderTextAm] = useState('የትምህርት ማጠናቀቂያ ምስክር ወረቀት');
  const [bodyTemplateEn, setBodyTemplateEn] = useState(
    'This certifies that {{studentNameEn}} ({{studentCode}}) has successfully completed {{courseTitleEn}} on {{issueDate}}.',
  );
  const [bodyTemplateAm, setBodyTemplateAm] = useState(
    '{{studentNameAm}} ({{studentCode}}) {{courseTitleAm}} ትምህርትን በ{{issueDate}} በስኬት ማጠናቀቃቸውን ያረጋግጣል።',
  );
  const [signatoryEn, setSignatoryEn] = useState('Academic Coordinator');
  const [signatoryAm, setSignatoryAm] = useState('የትምህርት ክፍል ኃላፊ');

  // Issuance form
  const [studentId, setStudentId] = useState('');
  const [templateId, setTemplateId] = useState('');
  const [courseOfferingId, setCourseOfferingId] = useState('');

  // Revocation inline state
  const [revokeTargetId, setRevokeTargetId] = useState<string | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const templatesQuery = useQuery({
    queryKey: ['admin', 'certificate-templates'],
    queryFn: () => apiRequest<CertificateTemplateDto[]>('/certificate-templates'),
  });

  const certificatesQuery = useQuery({
    queryKey: ['admin', 'certificates'],
    queryFn: () =>
      apiRequest<PaginatedResponse<IssuedCertificateAdminDto>>('/certificates?limit=50'),
  });

  const studentsQuery = useQuery({
    queryKey: ['admin', 'students', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<StudentDetailDto>>('/students?limit=100'),
  });

  const offeringsQuery = useQuery({
    queryKey: ['admin', 'offerings', 'lookup'],
    queryFn: () => apiRequest<PaginatedResponse<CourseOfferingDto>>('/course-offerings?limit=100'),
  });

  const firstTplId = templatesQuery.data?.[0]?.id ?? '';
  useEffect(() => {
    if (!templateId && firstTplId) setTemplateId(firstTplId);
  }, [firstTplId, templateId]);

  const firstStudentId = studentsQuery.data?.data[0]?.id ?? '';
  useEffect(() => {
    if (!studentId && firstStudentId) setStudentId(firstStudentId);
  }, [firstStudentId, studentId]);

  const createTemplateMutation = useMutation({
    mutationFn: () =>
      apiRequest<CertificateTemplateDto>('/certificate-templates', {
        method: 'POST',
        body: {
          code: tplCode.trim(),
          nameEn: tplNameEn.trim(),
          nameAm: tplNameAm.trim(),
          templateType: tplType,
          headerTextEn: headerTextEn.trim(),
          headerTextAm: headerTextAm.trim(),
          bodyTemplateEn: bodyTemplateEn.trim(),
          bodyTemplateAm: bodyTemplateAm.trim(),
          signatoryTitleEn: signatoryEn.trim(),
          signatoryTitleAm: signatoryAm.trim(),
        },
      }),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedbackMsg(`Template created: ${created.code}`);
      setTplCode('');
      setTplNameEn('');
      setTplNameAm('');
      setTemplateId(created.id);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'certificate-templates'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const issueMutation = useMutation({
    mutationFn: () =>
      apiRequest<IssuedCertificateAdminDto>('/certificates', {
        method: 'POST',
        body: {
          studentId,
          templateId,
          ...(courseOfferingId ? { courseOfferingId } : {}),
        },
      }),
    onSuccess: (issued) => {
      setErrorMsg(null);
      setFeedbackMsg(
        `Certificate issued: ${issued.certificateNumber} (Token: ${issued.verificationToken})`,
      );
      void queryClient.invalidateQueries({ queryKey: ['admin', 'certificates'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<IssuedCertificateAdminDto>(`/certificates/${id}/revoke`, {
        method: 'POST',
        body: { revokedReason: revokeReason.trim() },
      }),
    onSuccess: (revoked) => {
      setRevokeTargetId(null);
      setRevokeReason('');
      setErrorMsg(null);
      setFeedbackMsg(`Certificate ${revoked.certificateNumber} revoked.`);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'certificates'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const handleCreateTemplate = (e: FormEvent) => {
    e.preventDefault();
    createTemplateMutation.mutate();
  };

  const handleIssue = (e: FormEvent) => {
    e.preventDefault();
    if (!studentId || !templateId) return;
    issueMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-[#242424]">
          <FileBadge className="h-5 w-5 text-[#702C36]" aria-hidden="true" />
          {ta('certificatesTitle')}
        </h1>
        <p className="text-sm text-[#59564F]">{ta('certificatesSubtitle')}</p>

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

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[#242424]">{ta('createTemplate')}</h2>
          <form onSubmit={handleCreateTemplate} className="space-y-3 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Code (e.g. COURSE-2026)"
                value={tplCode}
                onChange={(e) => {
                  setTplCode(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
              <select
                value={tplType}
                onChange={(e) => {
                  setTplType(e.target.value as CertificateTemplateType);
                }}
                className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
              >
                {CERTIFICATE_TEMPLATE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                required
                placeholder="Template Name (EN)"
                value={tplNameEn}
                onChange={(e) => {
                  setTplNameEn(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
              <input
                required
                placeholder="Template Name (AM)"
                value={tplNameAm}
                onChange={(e) => {
                  setTplNameAm(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
              <input
                required
                placeholder="Header (EN)"
                value={headerTextEn}
                onChange={(e) => {
                  setHeaderTextEn(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
              <input
                required
                placeholder="Header (AM)"
                value={headerTextAm}
                onChange={(e) => {
                  setHeaderTextAm(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
            </div>
            <textarea
              required
              rows={2}
              value={bodyTemplateEn}
              onChange={(e) => {
                setBodyTemplateEn(e.target.value);
              }}
              className="w-full rounded-lg border border-[#E5DFD3] px-3 py-2 text-xs"
            />
            <textarea
              required
              rows={2}
              value={bodyTemplateAm}
              onChange={(e) => {
                setBodyTemplateAm(e.target.value);
              }}
              className="w-full rounded-lg border border-[#E5DFD3] px-3 py-2 text-xs"
            />
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Signatory Title (EN)"
                value={signatoryEn}
                onChange={(e) => {
                  setSignatoryEn(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
              <input
                required
                placeholder="Signatory Title (AM)"
                value={signatoryAm}
                onChange={(e) => {
                  setSignatoryAm(e.target.value);
                }}
                className="rounded-lg border border-[#E5DFD3] px-3 py-2"
              />
            </div>
            <Button type="submit" disabled={createTemplateMutation.isPending}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {ta('createTemplate')}
            </Button>
          </form>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-base font-semibold text-[#242424]">{ta('issueCertificate')}</h2>
          <form onSubmit={handleIssue} className="space-y-3 text-sm">
            <div>
              <label className="mb-1 block text-xs text-[#59564F]">Student</label>
              <select
                value={studentId}
                onChange={(e) => {
                  setStudentId(e.target.value);
                }}
                className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
              >
                {(studentsQuery.data?.data ?? []).map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.studentCode} —{' '}
                    {isAm
                      ? `${st.firstNameAm} ${st.lastNameAm}`
                      : `${st.firstNameEn} ${st.lastNameEn}`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#59564F]">Certificate Template</label>
              <select
                value={templateId}
                onChange={(e) => {
                  setTemplateId(e.target.value);
                }}
                className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
              >
                {(templatesQuery.data ?? []).map((tpl) => (
                  <option key={tpl.id} value={tpl.id}>
                    {tpl.code} — {isAm ? tpl.nameAm : tpl.nameEn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[#59564F]">
                Course Offering (Optional — requires PUBLISHED passing result)
              </label>
              <select
                value={courseOfferingId}
                onChange={(e) => {
                  setCourseOfferingId(e.target.value);
                }}
                className="w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
              >
                <option value="">— General / Program Award —</option>
                {(offeringsQuery.data?.data ?? []).map((off) => (
                  <option key={off.id} value={off.id}>
                    {off.courseCode} — {isAm ? off.courseTitleAm : off.courseTitleEn} (
                    {off.sectionCode})
                  </option>
                ))}
              </select>
            </div>

            <Button type="submit" disabled={!studentId || !templateId || issueMutation.isPending}>
              <FileBadge className="h-4 w-4" aria-hidden="true" />
              {ta('issueCertificate')}
            </Button>
          </form>
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-[#242424]">Issued Certificates</h2>
        {certificatesQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (certificatesQuery.data?.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-[#59564F]">
                  <th className="py-2 pr-3">Certificate #</th>
                  <th className="px-3 py-2">Student</th>
                  <th className="px-3 py-2">Template</th>
                  <th className="px-3 py-2">Verify Token</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="pl-3 py-2 text-right">{ta('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {(certificatesQuery.data?.data ?? []).map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#702C36]">
                      {c.certificateNumber}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="font-mono text-[#59564F]">{c.studentCode}</span> ·{' '}
                      {isAm ? c.studentNameAm : c.studentNameEn}
                    </td>
                    <td className="px-3 py-2.5">{isAm ? c.templateNameAm : c.templateNameEn}</td>
                    <td className="px-3 py-2.5 font-mono text-[#59564F]">{c.verificationToken}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px] font-medium',
                          c.status === 'ISSUED'
                            ? 'bg-emerald-100 text-emerald-900'
                            : 'bg-red-100 text-red-900',
                        )}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="pl-3 py-2.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => {
                            void downloadAuthenticatedFile(
                              `/certificates/${c.id}/pdf`,
                              `${c.certificateNumber}.pdf`,
                            );
                          }}
                        >
                          <Download className="h-3.5 w-3.5" aria-hidden="true" />
                          PDF
                        </Button>
                        {c.status === 'ISSUED' ? (
                          <Button
                            type="button"
                            variant="subtle"
                            onClick={() => {
                              setRevokeTargetId(revokeTargetId === c.id ? null : c.id);
                            }}
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            {ta('revokeCertificate')}
                          </Button>
                        ) : null}
                      </div>
                      {revokeTargetId === c.id ? (
                        <div className="mt-2 flex items-center justify-end gap-2">
                          <input
                            type="text"
                            placeholder={ta('revokeReasonLabel')}
                            value={revokeReason}
                            onChange={(e) => {
                              setRevokeReason(e.target.value);
                            }}
                            className="rounded border border-[#E5DFD3] px-2 py-1 text-xs"
                          />
                          <Button
                            type="button"
                            disabled={revokeReason.trim().length < 3 || revokeMutation.isPending}
                            onClick={() => {
                              revokeMutation.mutate(c.id);
                            }}
                          >
                            {ta('confirmAction')}
                          </Button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
