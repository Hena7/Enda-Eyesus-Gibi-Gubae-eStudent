import { readFileSync } from 'node:fs';
import path from 'node:path';

import manifest from '@/app/manifest';
import { isCacheablePublicAssetRequest, PUBLIC_CACHE_VERSION } from './pwa-policy';

describe('Phase 10 PWA & Public-Only Service Worker Policy', () => {
  it('never caches private API endpoints, authenticated headers, non-GET requests, or role portals', () => {
    expect(isCacheablePublicAssetRequest('/api/v1/me/results', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/api/v1/me/transcript/pdf', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/api/v1/auth/login', 'POST', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/api/v1/students', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/api/v1/reports/students', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/api/v1/certificates/abc/pdf', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/am/student/', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/en/admin/results/', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/am/teacher/', 'GET', false)).toBe(false);
    expect(isCacheablePublicAssetRequest('/_next/static/chunks/main.js', 'GET', true)).toBe(false);
    expect(isCacheablePublicAssetRequest('/am/verify/', 'POST', false)).toBe(false);
  });

  it('permits caching strictly for public static assets and public landing/verify routes', () => {
    expect(isCacheablePublicAssetRequest('/_next/static/chunks/app.js', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/icons/icon-192.png', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/images/logo.jpg', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/manifest.webmanifest', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/am/', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/en/', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/am/verify/', 'GET', false)).toBe(true);
    expect(isCacheablePublicAssetRequest('/en/verify/', 'GET', false)).toBe(true);
  });

  it('ships valid installable Web App Manifest and consistent public-only service worker', () => {
    const m = manifest();
    expect(m.name).toBe('እንዳ ኢየሱስ ግቢ ጉባኤ eStudent');
    expect(m.theme_color).toBe('#702C36');
    expect(m.background_color).toBe('#F8F6F0');
    expect(m.display).toBe('standalone');
    expect(m.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192' }),
        expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512' }),
      ]),
    );

    const swSource = readFileSync(path.resolve(process.cwd(), 'public/sw.js'), 'utf8');
    expect(swSource).toContain(PUBLIC_CACHE_VERSION);
    expect(swSource).toContain('CLEAR_PRIVATE_STATE');
    expect(swSource).toContain("'/api/'");
    expect(swSource).toContain("'/me/'");
  });
});
