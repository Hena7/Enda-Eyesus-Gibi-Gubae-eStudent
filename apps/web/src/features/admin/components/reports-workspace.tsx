'use client';

import {
  REPORT_TYPES,
  type CourseOfferingDto,
  type PaginatedResponse,
  type ReportResponseDto,
  type ReportType,
} from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, FileSpreadsheet, FileText } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest, downloadAuthenticatedFile } from '@/lib/api-client';

export function AdminReportsWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const [reportType, setReportType] = useState<ReportType>('students');
  const [offeringId, setOfferingId] = useState('');
  const [search, setSearch] = useState('');
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const offeringsQuery = useQuery({
    queryKey: ['admin', 'reports', 'offerings'],
    queryFn: () => apiRequest<PaginatedResponse<CourseOfferingDto>>('/course-offerings?limit=100'),
  });

  const buildParams = (format: string) => {
    const params = new URLSearchParams({ format, locale: isAm ? 'am' : 'en', limit: '250' });
    if (offeringId) params.set('courseOfferingId', offeringId);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  };

  const reportQuery = useQuery({
    queryKey: ['admin', 'reports', reportType, offeringId, search],
    queryFn: () => apiRequest<ReportResponseDto>(`/reports/${reportType}?${buildParams('json')}`),
  });

  const handleExport = (format: 'csv' | 'xlsx' | 'pdf') => {
    setDownloadError(null);
    void downloadAuthenticatedFile(
      `/reports/${reportType}?${buildParams(format)}`,
      `${reportType}-report.${format}`,
    ).catch((err: unknown) => {
      setDownloadError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    });
  };

  const report = reportQuery.data;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[#242424]">
            <BarChart3 className="h-5 w-5 text-[#702C36]" aria-hidden="true" />
            {ta('reportsTitle')}
          </h1>
          <p className="text-sm text-[#59564F]">{ta('reportsSubtitle')}</p>
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <select
            value={reportType}
            onChange={(e) => {
              setReportType(e.target.value as ReportType);
            }}
            className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#702C36] focus:outline-none"
          >
            {REPORT_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={offeringId}
            onChange={(e) => {
              setOfferingId(e.target.value);
            }}
            className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#702C36] focus:outline-none"
          >
            <option value="">All Offerings</option>
            {(offeringsQuery.data?.data ?? []).map((off) => (
              <option key={off.id} value={off.id}>
                {off.courseCode} — {isAm ? off.courseTitleAm : off.courseTitleEn} ({off.sectionCode}
                )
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
            className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#702C36] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handleExport('csv');
            }}
          >
            <FileText className="h-4 w-4" aria-hidden="true" />
            CSV Export
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              handleExport('xlsx');
            }}
          >
            <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            Excel (.xlsx)
          </Button>
          <Button
            type="button"
            onClick={() => {
              handleExport('pdf');
            }}
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            PDF Export
          </Button>
        </div>

        {downloadError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
            {downloadError}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-3">
        {reportQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !report ? null : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <h2 className="font-semibold text-[#242424]">
                {isAm ? report.titleAm : report.titleEn}
              </h2>
              <span className="font-mono text-xs text-[#59564F]">Rows: {report.total}</span>
            </div>

            {report.rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#59564F]">{tc('empty')}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5DFD3] text-[#59564F]">
                      {report.columns.map((col) => (
                        <th key={col.key} className="px-2 py-2 font-semibold">
                          {isAm ? col.labelAm : col.labelEn}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {report.rows.map((row, idx) => (
                      <tr key={String(idx)} className="hover:bg-[#FBF9F4]">
                        {report.columns.map((col) => {
                          const v = row[col.key];
                          return (
                            <td key={col.key} className="px-2 py-2 text-[#242424]">
                              {v === null || v === undefined ? '—' : String(v)}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
