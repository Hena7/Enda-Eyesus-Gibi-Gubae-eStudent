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

/** System setting categories configurable by Super Admin. */
export const SYSTEM_SETTING_CATEGORIES = [
  'INSTITUTION',
  'AUTH',
  'ACADEMIC',
  'GRADING',
  'BRANDING',
  'BACKUP',
] as const;
export type SystemSettingCategory = (typeof SYSTEM_SETTING_CATEGORIES)[number];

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

/** Linked student identity summary returned inside authenticated user context. */
export interface AuthStudentSummary {
  id: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  enrollmentStatus: string;
}

/** Linked teacher identity summary returned inside authenticated user context. */
export interface AuthTeacherSummary {
  id: string;
  teacherCode: string;
  titleEn: string | null;
  titleAm: string | null;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  employmentStatus: string;
}

/** Authenticated user payload returned by /auth/login, /auth/refresh, and /auth/me. */
export interface AuthUserDto {
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  roleCode: RoleCode;
  status: UserStatus;
  preferredLocale: SupportedLocale;
  permissions: string[];
  lastLoginAt: string | null;
  studentProfile: AuthStudentSummary | null;
  teacherProfile: AuthTeacherSummary | null;
}

/** Authentication token response returned on login and token rotation. */
export interface AuthSessionResponse {
  accessToken: string;
  expiresInSeconds: number;
  user: AuthUserDto;
}

/** User management item returned to Super Admin. */
export interface AdminUserDto {
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  roleCode: RoleCode;
  status: UserStatus;
  preferredLocale: SupportedLocale;
  lastLoginAt: string | null;
  activatedAt: string | null;
  deactivatedAt: string | null;
  createdAt: string;
  activeSessionCount: number;
}

/** One-time activation code issued when creating or re-issuing for an account. */
export interface IssuedActivationCodeResponse {
  user: AdminUserDto;
  activationCode: string;
  expiresAt: string;
}

/** One-time admin-assisted password reset token response. */
export interface IssuedResetTokenResponse {
  userId: string;
  resetToken: string;
  expiresAt: string;
}

/** Append-only audit log entry returned to Super Admin. */
export interface AuditLogEntryDto {
  id: string;
  actorUserId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  reason: string | null;
  createdAt: string;
}

/** Scoped course offering summary for Teacher portal. */
export interface TeacherCourseOfferingDto {
  offeringId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  classGroupNameEn: string;
  classGroupNameAm: string;
  sectionCode: string;
  assignmentRole: 'PRIMARY' | 'CO_TEACHER';
  enrolledCount: number;
}

/** Enrolled student summary scoped to an assigned offering. */
export interface OfferingStudentSummaryDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  enrollmentStatus: EnrollmentStatus;
}

/** Student self-service enrolled course summary. */
export interface StudentEnrolledCourseDto {
  enrollmentId: string;
  offeringId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  sectionCode: string;
  status: EnrollmentStatus;
}
