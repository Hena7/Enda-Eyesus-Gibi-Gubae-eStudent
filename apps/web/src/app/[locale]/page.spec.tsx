import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PasswordInput } from '@/features/auth/components/password-input';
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
});
