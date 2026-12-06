/**
 * Phase 11 Responsive & Bilingual Browser E2E Verification Spec (Playwright)
 *
 * Pre-requisites to run against local full-stack dev servers:
 *   1. Install @playwright/test + browser binary (e.g. `pnpm dlx playwright test` or CI job)
 *   2. Start API (`pnpm --filter @estudent/api start:dev`) & Web (`pnpm --filter @estudent/web start`)
 */

export interface BrowserViewportCheck {
  name: string;
  width: number;
  height: number;
}

export const PHASE11_VIEWPORTS: BrowserViewportCheck[] = [
  { name: 'mobile-375', width: 375, height: 812 },
  { name: 'tablet-768', width: 768, height: 1024 },
  { name: 'desktop-1280', width: 1280, height: 800 },
];

export const PHASE11_CRITICAL_ROUTES = [
  '/en/',
  '/am/',
  '/en/login/',
  '/am/login/',
  '/en/activate/',
  '/en/verify-certificate/',
  '/en/admin/',
  '/en/teacher/',
  '/en/student/',
  '/en/student/results/',
  '/en/student/transcript/',
  '/en/student/certificates/',
] as const;
