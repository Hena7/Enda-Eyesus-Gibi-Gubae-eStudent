import globals from 'globals';
import { baseConfig } from './base.mjs';

/** NestJS-specific ESLint flat configuration. */
export function createNestConfig(tsconfigRootDir) {
  return [
    ...baseConfig,
    {
      languageOptions: {
        globals: {
          ...globals.node,
          ...globals.jest,
        },
        parserOptions: {
          projectService: true,
          tsconfigRootDir,
        },
      },
      rules: {
        '@typescript-eslint/no-extraneous-class': 'off',
      },
    },
  ];
}
