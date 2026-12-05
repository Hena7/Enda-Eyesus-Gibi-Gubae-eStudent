import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import amMessages from '@/messages/am.json';
import enMessages from '@/messages/en.json';

describe('Foundation localization & UI primitives', () => {
  it('provides consistent translation keys in Amharic and English', () => {
    expect(Object.keys(amMessages)).toEqual(Object.keys(enMessages));
    expect(Object.keys(amMessages.portals)).toEqual(Object.keys(enMessages.portals));
    expect(amMessages.app.institution).toContain('እንዳ ኢየሱስ');
    expect(enMessages.app.institution).toContain('Enda Eyesus');
  });

  it('renders UI Button and Card with NextIntl provider', () => {
    render(
      <NextIntlClientProvider locale="en" messages={enMessages}>
        <Card>
          <Button>{enMessages.portals.studentTitle}</Button>
        </Card>
      </NextIntlClientProvider>,
    );

    expect(screen.getByRole('button', { name: 'Student' })).toBeInTheDocument();
  });
});
