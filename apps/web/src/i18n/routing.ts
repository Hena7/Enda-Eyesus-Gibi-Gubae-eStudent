import { SUPPORTED_LOCALES } from '@estudent/contracts';
import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: [...SUPPORTED_LOCALES],
  defaultLocale: 'am',
});
