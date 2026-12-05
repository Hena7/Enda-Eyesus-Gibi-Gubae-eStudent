import type {
  AuthStudentSummary,
  AuthTeacherSummary,
  RoleCode,
  SupportedLocale,
  UserStatus,
} from '@estudent/contracts';

/** Authenticated user context attached to request.user by JwtStrategy. */
export interface AuthenticatedUser {
  id: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  roleCode: RoleCode;
  status: UserStatus;
  preferredLocale: SupportedLocale;
  tokenVersion: number;
  permissions: string[];
  lastLoginAt: Date | null;
  studentProfile: AuthStudentSummary | null;
  teacherProfile: AuthTeacherSummary | null;
}

/** Signed JWT access token payload claims. */
export interface JwtAccessPayload {
  sub: string;
  role: RoleCode;
  tv: number;
  jti: string;
}
