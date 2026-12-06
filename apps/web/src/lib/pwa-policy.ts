export const PUBLIC_CACHE_VERSION = 'estudent-public-v1';

const PRIVATE_PATH_SEGMENTS = [
  '/api/',
  '/auth/',
  '/me/',
  '/admin',
  '/teacher',
  '/student',
  '/users',
  '/audit-logs',
  '/result',
  '/reports',
  '/certificates',
  '/notifications',
  '/announcements',
  '/grading-policies',
] as const;

const PUBLIC_STATIC_PREFIXES = [
  '/_next/static/',
  '/icons/',
  '/images/',
  '/manifest.webmanifest',
] as const;

const PUBLIC_EXACT_PAGES = new Set([
  '/',
  '/am',
  '/am/',
  '/en',
  '/en/',
  '/am/verify',
  '/am/verify/',
  '/en/verify',
  '/en/verify/',
]);

/**
 * Security policy for the PWA service worker:
 * Only unauthenticated GET requests to public static bundles or public landing/verify
 * routes may ever touch CacheStorage. Private API responses and role portals stay NetworkOnly.
 */
export function isCacheablePublicAssetRequest(
  pathname: string,
  method: string,
  hasAuthHeader: boolean,
): boolean {
  if (method.toUpperCase() !== 'GET') return false;
  if (hasAuthHeader) return false;

  const lowerPath = pathname.toLowerCase();
  for (const segment of PRIVATE_PATH_SEGMENTS) {
    if (lowerPath.includes(segment)) {
      return false;
    }
  }

  for (const prefix of PUBLIC_STATIC_PREFIXES) {
    if (lowerPath.startsWith(prefix)) {
      return true;
    }
  }

  return PUBLIC_EXACT_PAGES.has(lowerPath);
}
