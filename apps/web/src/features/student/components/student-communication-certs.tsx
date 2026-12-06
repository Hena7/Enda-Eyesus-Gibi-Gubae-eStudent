'use client';

import type {
  AnnouncementDto,
  NotificationListResponseDto,
  StudentCertificateDto,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCheck, Download, FileBadge, Megaphone } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { apiRequest, downloadAuthenticatedFile } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function StudentCertificatesView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const certQuery = useQuery({
    queryKey: ['student', 'me', 'certificates'],
    queryFn: () => apiRequest<StudentCertificateDto[]>('/me/certificates'),
  });

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
        <FileBadge className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
        {ts('certificatesTitle')}
      </h1>

      <Card>
        {certQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (certQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('certificatesEmpty')}</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {(certQuery.data ?? []).map((cert) => (
              <div
                key={cert.id}
                className="space-y-2 rounded-xl border border-[#B08D48]/50 bg-[#FBF9F4] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-[#702C36]">
                      {isAm ? cert.templateNameAm : cert.templateNameEn}
                    </p>
                    <h2 className="text-base font-bold text-[#242424]">
                      {isAm ? cert.headerTextAm : cert.headerTextEn}
                    </h2>
                  </div>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      cert.status === 'ISSUED'
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-red-100 text-red-900',
                    )}
                  >
                    {cert.status}
                  </span>
                </div>

                <p className="text-xs text-[#59564F]">{isAm ? cert.bodyTextAm : cert.bodyTextEn}</p>

                <div className="space-y-1 border-t border-[#E5DFD3] pt-2 text-xs text-[#59564F]">
                  <p>
                    {ts('certificateNumberLabel')}:{' '}
                    <span className="font-mono font-semibold text-[#242424]">
                      {cert.certificateNumber}
                    </span>
                  </p>
                  <p>
                    {ts('verificationTokenLabel')}:{' '}
                    <span className="font-mono">{cert.verificationToken}</span>
                  </p>
                  <p>Issue Date: {new Date(cert.issueDate).toLocaleDateString()}</p>
                  {cert.revokedReason ? <p className="text-red-800">{cert.revokedReason}</p> : null}
                </div>

                <div className="pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      void downloadAuthenticatedFile(
                        `/me/certificates/${cert.id}/pdf`,
                        `${cert.certificateNumber}.pdf`,
                      );
                    }}
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {ts('downloadPdf')}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function StudentAnnouncementsView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';

  const announcementsQuery = useQuery({
    queryKey: ['student', 'announcements'],
    queryFn: () => apiRequest<AnnouncementDto[]>('/announcements'),
  });

  return (
    <div className="space-y-6">
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
        <Megaphone className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
        {ts('announcementsTitle')}
      </h1>

      <Card>
        {announcementsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (announcementsQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('announcementsEmpty')}</p>
        ) : (
          <div className="space-y-4">
            {(announcementsQuery.data ?? []).map((ann) => (
              <article
                key={ann.id}
                className="space-y-2 rounded-xl border border-[#E5DFD3] bg-[#FBF9F4] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-semibold text-[#242424]">
                    {isAm ? ann.titleAm : ann.titleEn}
                  </h2>
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      ann.priority === 'URGENT'
                        ? 'bg-red-100 text-red-900'
                        : ann.priority === 'IMPORTANT'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-white text-[#59564F]',
                    )}
                  >
                    {ann.priority}
                  </span>
                </div>
                <p className="whitespace-pre-line text-sm text-[#242424]">
                  {isAm ? ann.bodyAm : ann.bodyEn}
                </p>
                <p className="font-mono text-[11px] text-[#59564F]">
                  {ann.publishedAt ? new Date(ann.publishedAt).toLocaleString() : ''}
                </p>
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function StudentNotificationsView() {
  const ts = useTranslations('student');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const notificationsQuery = useQuery({
    queryKey: ['student', 'notifications', unreadOnly],
    queryFn: () =>
      apiRequest<NotificationListResponseDto>(
        `/notifications?limit=50${unreadOnly ? '&unreadOnly=true' : ''}`,
      ),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student', 'notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'me', 'dashboard'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => apiRequest('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['student', 'notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['student', 'me', 'dashboard'] });
    },
  });

  const data = notificationsQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 text-2xl font-bold text-[#242424]">
          <Bell className="h-6 w-6 text-[#702C36]" aria-hidden="true" />
          {ts('notificationsTitle')}
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex items-center gap-2 text-sm text-[#242424]">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => {
                setUnreadOnly(e.target.checked);
              }}
              className="h-4 w-4 rounded border-[#E5DFD3] accent-[#702C36]"
            />
            {ts('unreadOnly')}
          </label>

          <Button
            type="button"
            variant="outline"
            disabled={!data || data.unreadCount === 0 || markAllMutation.isPending}
            onClick={() => {
              markAllMutation.mutate();
            }}
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            {ts('markAllRead')}
          </Button>
        </div>
      </div>

      <Card>
        {notificationsQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !data || data.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{ts('notificationsEmpty')}</p>
        ) : (
          <div className="divide-y divide-[#E5DFD3]">
            {data.items.map((n) => (
              <div
                key={n.id}
                className={cn(
                  'flex flex-wrap items-start justify-between gap-3 py-3',
                  n.isRead ? 'opacity-75' : 'font-medium',
                )}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {!n.isRead ? <span className="h-2.5 w-2.5 rounded-full bg-[#702C36]" /> : null}
                    <p className="text-sm font-semibold text-[#242424]">
                      {isAm ? n.titleAm : n.titleEn}
                    </p>
                  </div>
                  <p className="text-xs text-[#59564F]">{isAm ? n.messageAm : n.messageEn}</p>
                  <p className="font-mono text-[11px] text-[#59564F]">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>

                {!n.isRead ? (
                  <Button
                    type="button"
                    variant="subtle"
                    disabled={markReadMutation.isPending}
                    onClick={() => {
                      markReadMutation.mutate(n.id);
                    }}
                  >
                    {ts('markRead')}
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
