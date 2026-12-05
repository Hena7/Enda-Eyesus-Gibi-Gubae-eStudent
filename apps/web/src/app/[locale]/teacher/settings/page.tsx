'use client';

import { useTranslations } from 'next-intl';

import { ChangePasswordForm } from '@/features/auth/components/change-password-form';

export default function TeacherSettingsPage() {
  const t = useTranslations('nav');

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#242424]">{t('settings')}</h1>
      <ChangePasswordForm />
    </div>
  );
}
