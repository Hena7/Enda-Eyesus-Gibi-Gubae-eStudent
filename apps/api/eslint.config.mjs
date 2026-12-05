import { createNestConfig } from '@estudent/eslint-config/nestjs';

export default [
  {
    ignores: ['dist/**', 'coverage/**', 'prisma/migrations/**'],
  },
  ...createNestConfig(import.meta.dirname),
];
