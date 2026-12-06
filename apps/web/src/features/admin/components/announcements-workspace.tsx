'use client';

import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_PRIORITIES,
  ANNOUNCEMENT_STATUSES,
  type AnnouncementAudience,
  type AnnouncementDto,
  type AnnouncementPriority,
  type AnnouncementStatus,
} from '@estudent/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Megaphone, Send } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { cn } from '@/lib/utils';

export function AdminAnnouncementsWorkspace() {
  const ta = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const isAm = locale === 'am';
  const queryClient = useQueryClient();

  const [titleEn, setTitleEn] = useState('');
  const [titleAm, setTitleAm] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyAm, setBodyAm] = useState('');
  const [audienceType, setAudienceType] = useState<AnnouncementAudience>('ALL');
  const [priority, setPriority] = useState<AnnouncementPriority>('NORMAL');
  const [status, setStatus] = useState<AnnouncementStatus>('PUBLISHED');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const listQuery = useQuery({
    queryKey: ['admin', 'announcements'],
    queryFn: () => apiRequest<AnnouncementDto[]>('/admin/announcements'),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiRequest<AnnouncementDto>('/announcements', {
        method: 'POST',
        body: {
          titleEn: titleEn.trim(),
          titleAm: titleAm.trim(),
          bodyEn: bodyEn.trim(),
          bodyAm: bodyAm.trim(),
          audienceType,
          priority,
          status,
        },
      }),
    onSuccess: (created) => {
      setErrorMsg(null);
      setFeedbackMsg(`Announcement saved (${created.status}).`);
      setTitleEn('');
      setTitleAm('');
      setBodyEn('');
      setBodyAm('');
      void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
    },
    onError: (err) => {
      setFeedbackMsg(null);
      setErrorMsg(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: AnnouncementStatus }) =>
      apiRequest<AnnouncementDto>(`/announcements/${id}`, {
        method: 'PATCH',
        body: { status: nextStatus },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['admin', 'announcements'] });
    },
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate();
  };

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-[#242424]">
            <Megaphone className="h-5 w-5 text-[#702C36]" aria-hidden="true" />
            {ta('announcementsTitle')}
          </h1>
          <p className="text-sm text-[#59564F]">{ta('announcementsSubtitle')}</p>
        </div>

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

        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Title (English)"
              value={titleEn}
              onChange={(e) => {
                setTitleEn(e.target.value);
              }}
              className="rounded-lg border border-[#E5DFD3] px-3 py-2"
            />
            <input
              required
              placeholder="ርዕስ (አማርኛ)"
              value={titleAm}
              onChange={(e) => {
                setTitleAm(e.target.value);
              }}
              className="rounded-lg border border-[#E5DFD3] px-3 py-2"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <textarea
              required
              rows={3}
              placeholder="Message Body (English)"
              value={bodyEn}
              onChange={(e) => {
                setBodyEn(e.target.value);
              }}
              className="rounded-lg border border-[#E5DFD3] px-3 py-2"
            />
            <textarea
              required
              rows={3}
              placeholder="መልዕክት (አማርኛ)"
              value={bodyAm}
              onChange={(e) => {
                setBodyAm(e.target.value);
              }}
              className="rounded-lg border border-[#E5DFD3] px-3 py-2"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={audienceType}
              onChange={(e) => {
                setAudienceType(e.target.value as AnnouncementAudience);
              }}
              className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
            >
              {ANNOUNCEMENT_AUDIENCES.map((aud) => (
                <option key={aud} value={aud}>
                  Audience: {aud}
                </option>
              ))}
            </select>

            <select
              value={priority}
              onChange={(e) => {
                setPriority(e.target.value as AnnouncementPriority);
              }}
              className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
            >
              {ANNOUNCEMENT_PRIORITIES.map((pri) => (
                <option key={pri} value={pri}>
                  Priority: {pri}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as AnnouncementStatus);
              }}
              className="rounded-lg border border-[#E5DFD3] bg-white px-3 py-2"
            >
              {ANNOUNCEMENT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  Status: {st}
                </option>
              ))}
            </select>
          </div>

          <Button type="submit" disabled={createMutation.isPending}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {ta('createAnnouncement')}
          </Button>
        </form>
      </Card>

      <Card className="space-y-3">
        {listQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : (listQuery.data ?? []).length === 0 ? (
          <p className="py-6 text-center text-sm text-[#59564F]">{tc('empty')}</p>
        ) : (
          <div className="space-y-3">
            {(listQuery.data ?? []).map((ann) => (
              <div
                key={ann.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#E5DFD3] bg-[#FBF9F4] p-4 text-sm"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#242424]">
                      {isAm ? ann.titleAm : ann.titleEn}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-[11px] font-medium',
                        ann.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-zinc-200 text-zinc-800',
                      )}
                    >
                      {ann.status}
                    </span>
                    <span className="text-xs text-[#59564F]">
                      {ann.audienceType} · {ann.priority}
                    </span>
                  </div>
                  <p className="text-xs text-[#59564F]">{isAm ? ann.bodyAm : ann.bodyEn}</p>
                </div>

                {ann.status !== 'ARCHIVED' ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={updateStatusMutation.isPending}
                    onClick={() => {
                      updateStatusMutation.mutate({ id: ann.id, nextStatus: 'ARCHIVED' });
                    }}
                  >
                    {ta('archive')}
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
