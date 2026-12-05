'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useAuth } from '../auth-provider';
import { PasswordInput } from './password-input';

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1),
    newPassword: z
      .string()
      .min(8)
      .max(128)
      .regex(/^(?=.*[A-Za-z])(?=.*\d).+$/),
    confirmPassword: z.string().min(8),
  })
  .refine((vals) => vals.newPassword === vals.confirmPassword, {
    path: ['confirmPassword'],
  });

type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

export function ChangePasswordForm() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const { logout } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
  });

  const onSubmit = async (values: ChangePasswordValues) => {
    setServerError(null);
    setSuccessMsg(null);
    try {
      await apiRequest('/auth/password/change', {
        method: 'POST',
        body: {
          currentPassword: values.currentPassword,
          newPassword: values.newPassword,
        },
      });
      setSuccessMsg(t('changePasswordSuccess'));
      await logout();
      router.replace(`/${locale}/login/`);
    } catch (error) {
      setServerError(error instanceof ApiClientError ? error.message : tc('errorGeneric'));
    }
  };

  return (
    <Card className="max-w-lg space-y-4">
      <h2 className="text-lg font-semibold text-[#242424]">{t('changePasswordTitle')}</h2>
      <p className="text-xs text-[#59564F]">{t('passwordRule')}</p>

      {serverError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}
      {successMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          {successMsg}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="currentPassword" className="block text-sm font-medium">
            {t('currentPasswordLabel')}
          </label>
          <PasswordInput
            id="currentPassword"
            hasError={Boolean(errors.currentPassword)}
            {...register('currentPassword')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="newPassword" className="block text-sm font-medium">
            {t('newPasswordLabel')}
          </label>
          <PasswordInput
            id="newPassword"
            hasError={Boolean(errors.newPassword)}
            {...register('newPassword')}
          />
          {errors.newPassword ? <p className="text-xs text-red-700">{t('passwordRule')}</p> : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="confirmPassword" className="block text-sm font-medium">
            {t('confirmPasswordLabel')}
          </label>
          <PasswordInput
            id="confirmPassword"
            hasError={Boolean(errors.confirmPassword)}
            {...register('confirmPassword')}
          />
          {errors.confirmPassword ? (
            <p className="text-xs text-red-700">{t('passwordMismatch')}</p>
          ) : null}
        </div>

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? tc('loading') : tc('save')}
        </Button>
      </form>
    </Card>
  );
}
