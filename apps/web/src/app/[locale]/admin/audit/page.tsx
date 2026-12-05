'use client';

import type { AuditLogEntryDto, PaginatedResponse } from '@estudent/contracts';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest } from '@/lib/api-client';

export default function AdminAuditLogsPage() {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const [page, setPage] = useState(1);

  const logsQuery = useQuery({
    queryKey: ['admin', 'audit-logs', page],
    queryFn: () =>
      apiRequest<PaginatedResponse<AuditLogEntryDto>>(`/audit-logs?page=${String(page)}&limit=20`),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#242424]">{t('auditTitle')}</h1>

      <Card className="space-y-4">
        {logsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !logsQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{t('noAuditLogs')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Actor Role</th>
                  <th className="px-3 py-2">Reason</th>
                  <th className="px-3 py-2">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {logsQuery.data.data.map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-3 py-2 font-mono text-xs font-medium">{entry.action}</td>
                    <td className="px-3 py-2 text-xs">{entry.entityType}</td>
                    <td className="px-3 py-2 text-xs">{entry.actorRole ?? '-'}</td>
                    <td className="px-3 py-2 text-xs text-[#59564F]">{entry.reason ?? '-'}</td>
                    <td className="px-3 py-2 text-xs text-[#59564F]">
                      {new Date(entry.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {logsQuery.data && logsQuery.data.meta.totalPages > 1 ? (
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
            <Button
              variant="outline"
              disabled={page >= logsQuery.data.meta.totalPages}
              onClick={() => {
                setPage((p) => p + 1);
              }}
            >
              {tc('next')}
            </Button>
          </div>
        ) : null}
      </Card>
    </div>
  );
}
