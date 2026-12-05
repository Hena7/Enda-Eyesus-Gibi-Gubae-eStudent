'use client';

import type { AuthSessionResponse } from '@estudent/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { Button } from '@/components/ui/button';
import { getRoleHomePath, useAuth } from '@/features/auth/auth-provider';
import { AuthCardLayout } from '@/features/auth/components/auth-card-layout';
import { PasswordInput } from '@/features/auth/components/password-input';
import { ApiClientError, apiRequest } from '@/lib/api-client';

const loginSchema = z.object({
  identifier: z.string().trim().min(2),
  password: z.string().min(1),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginFormContent() {
  const t = useTranslations('auth');
  const tc = useTranslations('common');
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, setSession } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const activatedFlag = searchParams.get('activated') === '1';
  const resetFlag = searchParams.get('reset') === '1';

  useEffect(() => {
    if (user) {
      router.replace(getRoleHomePath(locale, user.roleCode));
    }
  }, [locale, router, user]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const session = await apiRequest<AuthSessionResponse>('/auth/login', {
        method: 'POST',
        body: values,
        skipAuth: true,
      });
      setSession(session);
      router.replace(
        getRoleHomePath(session.user.preferredLocale || locale, session.user.roleCode),
      );
    } catch (error) {
      if (error instanceof ApiClientError && error.statusCode === 401) {
        setServerError(t('invalidCredentials'));
      } else {
        setServerError(error instanceof ApiClientError ? error.message : tc('errorGeneric'));
      }
    }
  };

  return (
    <AuthCardLayout title={t('loginTitle')} subtitle={t('loginSubtitle')}>
      {activatedFlag ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {t('activatedSuccess')}
        </div>
      ) : null}

      {resetFlag ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          {t('resetSuccess')}
        </div>
      ) : null}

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
          <label htmlFor="identifier" className="block text-sm font-medium text-[#242424]">
            {t('identifierLabel')}
          </label>
          <input
            id="identifier"
            type="text"
            autoComplete="username"
            className="min-h-11 w-full rounded-lg border border-[#E5DFD3] bg-white px-3 py-2 text-sm text-[#242424] focus:border-[#702C36] focus:outline-none"
            aria-invalid={Boolean(errors.identifier)}
            {...register('identifier')}
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="password" className="block text-sm font-medium text-[#242424]">
            {t('passwordLabel')}
          </label>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            hasError={Boolean(errors.password)}
            {...register('password')}
          />
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('signingIn') : t('signInButton')}
        </Button>
      </form>

      <div className="space-y-2 border-t border-[#E5DFD3] pt-4 text-center text-sm">
        <div>
          <Link
            href={`/${locale}/activate/`}
            className="font-medium text-[#702C36] hover:underline"
          >
            {t('haveCodeLink')}
          </Link>
        </div>
        <div>
          <Link
            href={`/${locale}/reset-password/`}
            className="text-[#59564F] hover:text-[#702C36] hover:underline"
          >
            {t('forgotPasswordLink')}
          </Link>
        </div>
      </div>
    </AuthCardLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8F6F0]" />}>
      <LoginFormContent />
    </Suspense>
  );
}
