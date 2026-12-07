'use client';

import type {
  AdminUserDto,
  IssuedActivationCodeResponse,
  IssuedResetTokenResponse,
  PaginatedResponse,
  RoleCode,
} from '@estudent/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, ShieldOff, UserCheck, UserPlus, UserX } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';

const createUserSchema = z
  .object({
    roleCode: z.enum(['SUPER_ADMIN', 'TEACHER', 'STUDENT']),
    username: z.string().trim().optional(),
    phone: z.string().trim().optional(),
    email: z.string().trim().email().optional().or(z.literal('')),
  })
  .refine((v) => Boolean(v.username || v.phone || v.email), {
    path: ['username'],
    message: 'Enter a username, phone, or email',
  });

type CreateUserValues = z.infer<typeof createUserSchema>;

export default function AdminUsersPage() {
  const t = useTranslations('admin');
  const tc = useTranslations('common');
  const locale = useLocale();
  const queryClient = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [issuedSecret, setIssuedSecret] = useState<{
    title: string;
    value: string;
    expiresAt: string;
  } | null>(null);
  const [confirmDeactivateUserId, setConfirmDeactivateUserId] = useState<string | null>(null);

  const usersQuery = useQuery({
    queryKey: ['admin', 'users', page, search],
    queryFn: () => {
      const params = new URLSearchParams({ page: String(page), limit: '15' });
      if (search.trim()) params.set('search', search.trim());
      return apiRequest<PaginatedResponse<AdminUserDto>>(`/users?${params.toString()}`);
    },
  });

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { isSubmitting },
  } = useForm<CreateUserValues>({
    resolver: zodResolver(createUserSchema),
    defaultValues: { roleCode: 'STUDENT' },
  });
  const selectedRoleCode = watch('roleCode');

  const createUserMutation = useMutation({
    mutationFn: (values: CreateUserValues) =>
      apiRequest<IssuedActivationCodeResponse>('/users', {
        method: 'POST',
        body: {
          roleCode: values.roleCode as RoleCode,
          ...(values.username ? { username: values.username } : {}),
          ...(values.phone ? { phone: values.phone } : {}),
          ...(values.email ? { email: values.email } : {}),
        },
      }),
    onSuccess: (res) => {
      setActionError(null);
      setIssuedSecret({
        title: t('issuedCodeTitle'),
        value: res.activationCode,
        expiresAt: res.expiresAt,
      });
      reset({ roleCode: 'STUDENT', username: '', phone: '', email: '' });
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'ACTIVE' | 'INACTIVE' }) =>
      apiRequest<AdminUserDto>(`/users/${id}/status`, {
        method: 'PATCH',
        body: { status },
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const reissueCodeMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<IssuedActivationCodeResponse>(`/users/${id}/activation-code`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setActionError(null);
      setIssuedSecret({
        title: t('issuedCodeTitle'),
        value: res.activationCode,
        expiresAt: res.expiresAt,
      });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const resetTokenMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<IssuedResetTokenResponse>(`/users/${id}/password-reset-token`, {
        method: 'POST',
      }),
    onSuccess: (res) => {
      setActionError(null);
      setIssuedSecret({
        title: t('issuedResetTitle'),
        value: res.resetToken,
        expiresAt: res.expiresAt,
      });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  const revokeSessionsMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ revokedCount: number }>(`/users/${id}/revoke-sessions`, {
        method: 'POST',
      }),
    onSuccess: () => {
      setActionError(null);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : tc('errorGeneric'));
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#242424]">{t('usersTitle')}</h1>
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {actionError}
        </div>
      ) : null}

      {issuedSecret ? (
        <Card className="space-y-3 border-2 border-[#B08D48] bg-amber-50/40">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#702C36]">{issuedSecret.title}</h2>
              <p className="text-xs text-[#59564F]">{t('issuedCodeHint')}</p>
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
              {issuedSecret.value}
            </code>
            <Button
              variant="subtle"
              onClick={() => {
                void navigator.clipboard.writeText(issuedSecret.value);
              }}
            >
              {tc('copy')}
            </Button>
          </div>
        </Card>
      ) : null}

      <Card className="space-y-4">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <UserPlus className="h-5 w-5 text-[#702C36]" aria-hidden="true" />
          <span>{t('createUserTitle')}</span>
        </h2>

        <form
          onSubmit={(e) => void handleSubmit((v) => createUserMutation.mutateAsync(v))(e)}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
        >
          <select
            aria-label={t('roleLabel')}
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            {...register('roleCode')}
          >
            <option value="STUDENT">STUDENT</option>
            <option value="TEACHER">TEACHER</option>
            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
          </select>

          <input
            type="text"
            placeholder={t('usernameLabel')}
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            {...register('username')}
          />
          <input
            type="text"
            placeholder={t('phoneLabel')}
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            {...register('phone')}
          />
          <input
            type="email"
            placeholder={t('emailLabel')}
            className="min-h-11 rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
            {...register('email')}
          />

          <Button type="submit" disabled={isSubmitting || createUserMutation.isPending}>
            {t('createUserButton')}
          </Button>
        </form>

        {selectedRoleCode === 'STUDENT' ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#B08D48]/40 bg-[#F8F6F0] px-3 py-2.5 text-xs text-[#242424]">
            <span>{t('studentRegisterHint')}</span>
            <Link
              href={`/${locale}/admin/students/`}
              className="inline-flex min-h-9 shrink-0 items-center rounded-lg bg-[#702C36] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#5B222B]"
            >
              {t('goToRegisterStudent')}
            </Link>
          </div>
        ) : null}
      </Card>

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
            className="min-h-11 w-full max-w-xs rounded-lg border border-[#E5DFD3] bg-white px-3 text-sm"
          />
        </div>

        {usersQuery.isLoading ? (
          <p className="text-sm text-[#59564F]">{tc('loading')}</p>
        ) : !usersQuery.data?.data.length ? (
          <p className="text-sm text-[#59564F]">{t('noUsers')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-xs uppercase text-[#59564F]">
                  <th className="px-3 py-2">{t('identifier')}</th>
                  <th className="px-3 py-2">{t('roleLabel')}</th>
                  <th className="px-3 py-2">{t('status')}</th>
                  <th className="px-3 py-2">{t('sessions')}</th>
                  <th className="px-3 py-2">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3]">
                {usersQuery.data.data.map((u) => (
                  <tr key={u.id}>
                    <td className="px-3 py-3 font-medium">
                      <div>{u.username ?? u.phone ?? u.email}</div>
                      <div className="text-xs text-[#59564F]">
                        {[u.phone, u.email].filter(Boolean).join(' • ')}
                      </div>
                    </td>
                    <td className="px-3 py-3">{u.roleCode}</td>
                    <td className="px-3 py-3">
                      <span className="rounded-full border border-[#E5DFD3] bg-[#F8F6F0] px-2.5 py-0.5 text-xs font-medium">
                        {u.status}
                      </span>
                    </td>
                    <td className="px-3 py-3">{u.activeSessionCount}</td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.status === 'PENDING_ACTIVATION' ? (
                          <Button
                            variant="outline"
                            onClick={() => reissueCodeMutation.mutate(u.id)}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('reissueCode')}</span>
                          </Button>
                        ) : null}

                        {u.status === 'ACTIVE' ? (
                          <Button
                            variant="outline"
                            onClick={() => {
                              setConfirmDeactivateUserId(u.id);
                            }}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('deactivate')}</span>
                          </Button>
                        ) : u.status === 'INACTIVE' || u.status === 'SUSPENDED' ? (
                          <Button
                            variant="outline"
                            onClick={() => statusMutation.mutate({ id: u.id, status: 'ACTIVE' })}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('activate')}</span>
                          </Button>
                        ) : null}

                        {u.status !== 'INACTIVE' && u.status !== 'SUSPENDED' ? (
                          <Button
                            variant="outline"
                            onClick={() => resetTokenMutation.mutate(u.id)}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <span>{t('resetTokenAction')}</span>
                          </Button>
                        ) : null}

                        {u.activeSessionCount > 0 ? (
                          <Button
                            variant="subtle"
                            onClick={() => revokeSessionsMutation.mutate(u.id)}
                            className="min-h-9 px-2.5 py-1 text-xs"
                          >
                            <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{t('revokeSessions')}</span>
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

        {usersQuery.data && usersQuery.data.meta.totalPages > 1 ? (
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
              {page} / {usersQuery.data.meta.totalPages}
            </span>
            <Button
              variant="outline"
              disabled={page >= usersQuery.data.meta.totalPages}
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
        open={Boolean(confirmDeactivateUserId)}
        title={t('confirmDeactivateTitle')}
        description={t('confirmDeactivateDesc')}
        confirmLabel={t('confirmAction')}
        isPending={statusMutation.isPending}
        onCancel={() => {
          setConfirmDeactivateUserId(null);
        }}
        onConfirm={() => {
          if (!confirmDeactivateUserId) return;
          statusMutation.mutate(
            { id: confirmDeactivateUserId, status: 'INACTIVE' },
            {
              onSettled: () => {
                setConfirmDeactivateUserId(null);
              },
            },
          );
        }}
      />
    </div>
  );
}
