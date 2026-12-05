import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { AuthCardLayout } from '@/features/auth/components/auth-card-layout';
import { PasswordInput } from '@/features/auth/components/password-input';
import { formatSafeCsvCell } from '@/features/teacher/use-unsaved-warning';
import amMessages from '@/messages/am.json';
import enMessages from '@/messages/en.json';

describe('Foundation localization & auth UI primitives', () => {
  it('provides consistent translation keys across all sections in Amharic and English', () => {
    expect(Object.keys(amMessages).sort()).toEqual(Object.keys(enMessages).sort());
    for (const section of Object.keys(enMessages) as Array<keyof typeof enMessages>) {
      expect(Object.keys(amMessages[section]).sort()).toEqual(
        Object.keys(enMessages[section]).sort(),
      );
    }
    expect(amMessages.app.institution).toContain('እንዳ ኢየሱስ');
    expect(enMessages.app.institution).toContain('Enda Eyesus');
    expect(amMessages.app.brandName).toBe('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent');
    expect(enMessages.app.brandName).toBe('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent');
    expect(amMessages.app.name).toContain('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent');
    expect(enMessages.app.name).toContain('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent');
  });

  it('renders official institutional branding and accessible ConfirmDialog actions', () => {
    const onConfirm = jest.fn();
    const onCancel = jest.fn();

    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <AuthCardLayout title={enMessages.auth.loginTitle} subtitle={enMessages.auth.loginSubtitle}>
          <ConfirmDialog
            open
            title={enMessages.admin.confirmArchiveTitle}
            description={enMessages.admin.confirmArchiveDesc}
            onConfirm={onConfirm}
            onCancel={onCancel}
          />
        </AuthCardLayout>
      </NextIntlClientProvider>,
    );

    expect(screen.getByText('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent')).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: enMessages.common.cancel }));
    expect(onCancel).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: enMessages.admin.confirmAction }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('renders UI Button, Card, and accessible PasswordInput visibility toggle', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <Card>
          <Button>{enMessages.portals.studentTitle}</Button>
          <PasswordInput aria-label="Password" />
        </Card>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('button', { name: 'Student' })).toBeInTheDocument();

    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: enMessages.auth.showPassword }));
    expect(input).toHaveAttribute('type', 'text');
  });

  it('neutralizes spreadsheet formula triggers in CSV export cells', () => {
    expect(formatSafeCsvCell('=SUM(A1:A2)')).toBe('"\'=SUM(A1:A2)"');
    expect(formatSafeCsvCell('+1234')).toBe('"\'+1234"');
    expect(formatSafeCsvCell('-45')).toBe('"\'-45"');
    expect(formatSafeCsvCell('@cmd')).toBe('"\'@cmd"');
    expect(formatSafeCsvCell('Selam "Bekele"')).toBe('"Selam ""Bekele"""');
  });
});
