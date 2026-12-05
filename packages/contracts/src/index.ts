/** Institutional roles enforced across API and Web layers. */
export const ROLE_CODES = ['SUPER_ADMIN', 'TEACHER', 'STUDENT'] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

/** Account lifecycle statuses. */
export const USER_STATUSES = ['PENDING_ACTIVATION', 'ACTIVE', 'INACTIVE', 'SUSPENDED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Supported UI and document locales. */
export const SUPPORTED_LOCALES = ['am', 'en'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

/** Student enrollment statuses on an individual course offering. */
export const ENROLLMENT_STATUSES = ['ENROLLED', 'DROPPED', 'COMPLETED', 'WITHDRAWN'] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

/** Standard pagination metadata returned by list endpoints. */
export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

/** Standard paginated API response envelope. */
export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Standard API error payload mapped by frontend i18n layers. */
export interface ApiErrorResponse {
  statusCode: number;
  errorCode: string;
  message: string;
  details?: string[];
  requestId?: string;
  timestamp: string;
  path: string;
}

/** Public health probe payload for /api/v1/health/*. */
export interface HealthStatusResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  database?: 'up' | 'down';
}
