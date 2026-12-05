'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { AuthCardLayout } from '@/features/auth/components/auth-card-layout';
import { PasswordInput } from '@/features/auth/components/password-input';
import { ApiClientError, apiRequest } from '@/lib/api-client';

const activateSchema = z
  .object({
    identifier: z.string().trim().min(2),
    activationCode: z.string().trim().min(6).max(32),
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

type ActivateFormValues = z.infer<typeof activateSchema>;

export default function ActivateAccountPage() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ActivateFormValues>({
    resolver: zodResolver(activateSchema),
  });

  const onSubmit = async (values: ActivateFormValues) => {
    setServerError(null);
    try {
      await apiRequest('/auth/activate', {
        method: 'POST',
        skipAuth: true,
        body: {
          identifier: values.identifier,
          activationCode: values.activationCode,
          newPassword: values.newPassword,
        },
      });
      router.replace(`/${locale}/login/?activated=1`);
    } catch (error) {
      setServerError(error instanceof ApiClientError ? error.message : tc('errorGeneric'));
    }
  };

  return (
    <AuthCardLayout title={t('activateTitle')} subtitle={t('activateSubtitle')}>
      {serverError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <label htmlFor="identifier" className="block text-sm font-medium">
            {t('identifierLabel')}
          </label>
          <input
            id="identifier"
            type="text"
            className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm focus:border-[#702C36] focus:outline-none"
            {...register('identifier')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="activationCode" className="block text-sm font-medium">
            {t('activationCodeLabel')}
          </label>
          <input
            id="activationCode"
            type="text"
            autoComplete="one-time-code"
            className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 font-mono text-sm uppercase tracking-wider focus:border-[#702C36] focus:outline-none"
            {...register('activationCode')}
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
          <p className="text-xs text-[#59564F]">{t('passwordRule')}</p>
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

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('activating') : t('activateButton')}
        </Button>
      </form>

      <div className="border-t border-[#E5DFD3] pt-4 text-center text-sm">
        <Link href={`/${locale}/login/`} className="font-medium text-[#702C36] hover:underline">
          {t('backToLogin')}
        </Link>
      </div>
    </AuthCardLayout>
  );
}
