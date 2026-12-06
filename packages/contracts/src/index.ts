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

export const GENDERS = ['MALE', 'FEMALE'] as const;
export type Gender = (typeof GENDERS)[number];

export const STUDENT_ENROLLMENT_STATUSES = [
  'ACTIVE',
  'ON_LEAVE',
  'GRADUATED',
  'WITHDRAWN',
  'SUSPENDED',
  'ARCHIVED',
] as const;
export type StudentEnrollmentStatus = (typeof STUDENT_ENROLLMENT_STATUSES)[number];

export const TEACHER_EMPLOYMENT_STATUSES = ['ACTIVE', 'ON_LEAVE', 'INACTIVE', 'ARCHIVED'] as const;
export type TeacherEmploymentStatus = (typeof TEACHER_EMPLOYMENT_STATUSES)[number];

export const ACADEMIC_YEAR_STATUSES = ['PLANNED', 'ACTIVE', 'CLOSED', 'ARCHIVED'] as const;
export type AcademicYearStatus = (typeof ACADEMIC_YEAR_STATUSES)[number];

export const SEMESTER_STATUSES = [
  'PLANNED',
  'ACTIVE',
  'GRADING_OPEN',
  'CLOSED',
  'ARCHIVED',
] as const;
export type SemesterStatus = (typeof SEMESTER_STATUSES)[number];

export const COURSE_OFFERING_STATUSES = ['PLANNED', 'ACTIVE', 'COMPLETED', 'ARCHIVED'] as const;
export type CourseOfferingStatus = (typeof COURSE_OFFERING_STATUSES)[number];

export const TEACHER_ASSIGNMENT_ROLES = ['PRIMARY', 'CO_TEACHER'] as const;
export type TeacherAssignmentRole = (typeof TEACHER_ASSIGNMENT_ROLES)[number];

export const ACADEMIC_HISTORY_ACTIONS = [
  'ADMITTED',
  'PROMOTED',
  'REPEATED',
  'TRANSFERRED',
  'GRADUATED',
  'WITHDRAWN',
] as const;
export type AcademicHistoryAction = (typeof ACADEMIC_HISTORY_ACTIONS)[number];

export const ACADEMIC_HISTORY_STATUSES = [
  'IN_PROGRESS',
  'COMPLETED',
  'PROMOTED',
  'RETAINED',
] as const;
export type AcademicHistoryStatus = (typeof ACADEMIC_HISTORY_STATUSES)[number];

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
  assignmentRole: TeacherAssignmentRole;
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
  creditHours?: string | null;
  academicYearNameEn?: string;
  academicYearNameAm?: string;
  semesterNameEn: string;
  semesterNameAm: string;
  classGroupNameEn?: string;
  classGroupNameAm?: string;
  sectionCode: string;
  teacherNamesEn?: string[];
  teacherNamesAm?: string[];
  status: EnrollmentStatus;
}

// ============================================================
// Phase 4 — Super Admin Academic Structure & People Contracts
// ============================================================

export interface DepartmentDto {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  createdAt: string;
}

export interface ProgramDto {
  id: string;
  departmentId: string;
  departmentNameEn: string;
  departmentNameAm: string;
  code: string;
  nameEn: string;
  nameAm: string;
  durationYears: number | null;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  createdAt: string;
}

export interface AcademicYearDto {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: AcademicYearStatus;
  createdAt: string;
}

export interface SemesterDto {
  id: string;
  academicYearId: string;
  academicYearNameEn: string;
  academicYearNameAm: string;
  code: string;
  nameEn: string;
  nameAm: string;
  sequenceOrder: number;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  status: SemesterStatus;
  createdAt: string;
}

export interface AcademicLevelDto {
  id: string;
  programId: string;
  programNameEn: string;
  programNameAm: string;
  code: string;
  nameEn: string;
  nameAm: string;
  sequenceOrder: number;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface ClassGroupDto {
  id: string;
  academicYearId: string;
  academicYearNameEn: string;
  academicYearNameAm: string;
  programId: string;
  programNameEn: string;
  programNameAm: string;
  academicLevelId: string;
  academicLevelNameEn: string;
  academicLevelNameAm: string;
  code: string;
  nameEn: string;
  nameAm: string;
  capacity: number | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface CourseDto {
  id: string;
  departmentId: string | null;
  departmentNameEn: string | null;
  departmentNameAm: string | null;
  programId: string | null;
  programNameEn: string | null;
  programNameAm: string | null;
  code: string;
  titleEn: string;
  titleAm: string;
  creditHours: string | null;
  descriptionEn: string | null;
  descriptionAm: string | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface CourseOfferingDto {
  id: string;
  courseId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterId: string;
  semesterNameEn: string;
  semesterNameAm: string;
  classGroupId: string;
  classGroupNameEn: string;
  classGroupNameAm: string;
  sectionCode: string;
  maxCapacity: number | null;
  status: CourseOfferingStatus;
  gradingPolicyVersionId: string | null;
  enrolledCount: number;
  assignedTeachersCount: number;
  createdAt: string;
}

export interface TeacherAssignmentDto {
  id: string;
  teacherId: string;
  teacherCode: string;
  teacherNameEn: string;
  teacherNameAm: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  sectionCode: string;
  assignmentRole: TeacherAssignmentRole;
  isActive: boolean;
  assignedAt: string;
  unassignedAt: string | null;
}

export interface EnrollmentDto {
  id: string;
  studentId: string;
  studentCode: string;
  studentNameEn: string;
  studentNameAm: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  sectionCode: string;
  status: EnrollmentStatus;
  enrolledAt: string;
  droppedAt: string | null;
}

export interface TeacherDetailDto {
  id: string;
  userId: string;
  userStatus: UserStatus;
  teacherCode: string;
  titleEn: string | null;
  titleAm: string | null;
  firstNameEn: string;
  middleNameEn: string | null;
  lastNameEn: string;
  firstNameAm: string;
  middleNameAm: string | null;
  lastNameAm: string;
  departmentId: string | null;
  departmentNameEn: string | null;
  departmentNameAm: string | null;
  specialization: string | null;
  phone: string | null;
  email: string | null;
  hireDate: string | null;
  employmentStatus: TeacherEmploymentStatus;
  isArchived: boolean;
  createdAt: string;
}

export interface CreateTeacherWithActivationResponse {
  teacher: TeacherDetailDto;
  activationCode: string;
  expiresAt: string;
}

export interface StudentDetailDto {
  id: string;
  userId: string;
  userStatus: UserStatus;
  studentCode: string;
  firstNameEn: string;
  middleNameEn: string | null;
  lastNameEn: string;
  firstNameAm: string;
  middleNameAm: string | null;
  lastNameAm: string;
  gender: Gender;
  dateOfBirth: string | null;
  phone: string | null;
  email: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  serviceDepartment: string | null;
  universityDepartment: string | null;
  studyYear: string | null;
  dormBlock: string | null;
  dormRoom: string | null;
  admissionDate: string;
  enrollmentStatus: StudentEnrollmentStatus;
  currentProgramId: string | null;
  currentProgramNameEn: string | null;
  currentProgramNameAm: string | null;
  currentAcademicLevelId: string | null;
  currentAcademicLevelNameEn: string | null;
  currentAcademicLevelNameAm: string | null;
  currentClassGroupId: string | null;
  currentClassGroupNameEn: string | null;
  currentClassGroupNameAm: string | null;
  isArchived: boolean;
  createdAt: string;
}

export interface CreateStudentWithActivationResponse {
  student: StudentDetailDto;
  activationCode: string;
  expiresAt: string;
}

export interface StudentAcademicHistoryDto {
  id: string;
  studentId: string;
  academicYearId: string;
  academicYearNameEn: string;
  academicYearNameAm: string;
  semesterId: string | null;
  semesterNameEn: string | null;
  semesterNameAm: string | null;
  programId: string;
  programNameEn: string;
  programNameAm: string;
  academicLevelId: string;
  academicLevelNameEn: string;
  academicLevelNameAm: string;
  classGroupId: string | null;
  classGroupNameEn: string | null;
  classGroupNameAm: string | null;
  actionType: AcademicHistoryAction;
  status: AcademicHistoryStatus;
  effectiveDate: string;
  remarks: string | null;
  createdAt: string;
}

export interface BulkImportRowErrorDto {
  rowNumber: number;
  identifier: string;
  message: string;
}

export interface BulkImportStudentCreatedDto {
  rowNumber: number;
  studentCode: string;
  fullNameEn: string;
  activationCode: string | null;
}

export interface BulkImportResultDto {
  dryRun: boolean;
  totalRows: number;
  validRows: number;
  createdCount: number;
  errors: BulkImportRowErrorDto[];
  createdStudents: BulkImportStudentCreatedDto[];
}

// ============================================================
// Phase 5 — Teacher Operations (Attendance, Assessments, Marks)
// ============================================================

export const ATTENDANCE_SESSION_STATUSES = ['OPEN', 'FINALIZED'] as const;
export type AttendanceSessionStatus = (typeof ATTENDANCE_SESSION_STATUSES)[number];

export const ATTENDANCE_STATUSES = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const MARK_STATUSES = ['GRADED', 'MISSING', 'EXCUSED'] as const;
export type MarkStatus = (typeof MARK_STATUSES)[number];

export interface AssessmentCategoryDto {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: string;
}

export interface TeacherDashboardSummaryDto {
  assignedOfferingsCount: number;
  totalEnrolledStudents: number;
  attendanceSessionsCount: number;
  assessmentsCount: number;
  offerings: TeacherCourseOfferingDto[];
}

export interface AttendanceSessionDto {
  id: string;
  courseOfferingId: string;
  sessionDate: string;
  sessionNumber: number;
  startTime: string | null;
  endTime: string | null;
  topicEn: string | null;
  topicAm: string | null;
  conductedByTeacherId: string;
  conductedByNameEn: string;
  conductedByNameAm: string;
  status: AttendanceSessionStatus;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  recordedCount: number;
  createdAt: string;
}

export interface AttendanceSessionRosterRowDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  recordId: string | null;
  status: AttendanceStatus | null;
  remarks: string | null;
  recordedAt: string | null;
  updatedAt: string | null;
}

export interface AttendanceSessionRecordsResponse {
  session: AttendanceSessionDto;
  roster: AttendanceSessionRosterRowDto[];
}

export interface BulkAttendanceSaveResultDto {
  sessionId: string;
  savedCount: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

export interface AssessmentDto {
  id: string;
  courseOfferingId: string;
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAm: string;
  titleEn: string;
  titleAm: string | null;
  maxScore: string;
  assessmentDate: string | null;
  dueDate: string | null;
  sequenceOrder: number;
  isPublishedToStudents: boolean;
  isLocked: boolean;
  gradedCount: number;
  createdByTeacherId: string;
  createdAt: string;
}

export interface AssessmentMarkRowDto {
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  markId: string | null;
  rawScore: string | null;
  status: MarkStatus | null;
  remarks: string | null;
  version: number;
  updatedAt: string | null;
}

export interface AssessmentMarksResponse {
  assessment: AssessmentDto;
  roster: AssessmentMarkRowDto[];
}

export interface BulkMarksSaveResultDto {
  assessmentId: string;
  savedCount: number;
}

export interface TeacherCourseAttendanceSummaryRowDto {
  enrollmentId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  totalSessions: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  attendanceRatePercent: number;
}

export interface TeacherCourseAssessmentColumnDto {
  assessmentId: string;
  titleEn: string;
  titleAm: string | null;
  categoryNameEn: string;
  categoryNameAm: string;
  maxScore: string;
  isLocked: boolean;
}

export interface TeacherCourseGradebookRowDto {
  enrollmentId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  scores: Record<string, { rawScore: string | null; status: MarkStatus | null }>;
}

export interface TeacherCourseReportDto {
  offering: TeacherCourseOfferingDto;
  totalSessions: number;
  totalAssessments: number;
  attendanceSummary: TeacherCourseAttendanceSummaryRowDto[];
  assessments: TeacherCourseAssessmentColumnDto[];
  gradebookRows: TeacherCourseGradebookRowDto[];
}

// ============================================================
// Phase 6 — Configurable Grading Engine Contracts
// ============================================================

export const GRADING_SCOPE_TYPES = ['INSTITUTION', 'PROGRAM', 'COURSE'] as const;
export type GradingScopeType = (typeof GRADING_SCOPE_TYPES)[number];

export const POLICY_VERSION_STATUSES = ['DRAFT', 'ACTIVE', 'RETIRED'] as const;
export type PolicyVersionStatus = (typeof POLICY_VERSION_STATUSES)[number];

export const ROUNDING_MODES = ['HALF_UP', 'HALF_EVEN', 'FLOOR', 'CEILING'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

export const MISSING_MARK_RULES = ['ZERO', 'PRORATE', 'INCOMPLETE_FAIL'] as const;
export type MissingMarkRule = (typeof MISSING_MARK_RULES)[number];

export interface AssessmentWeightDto {
  id: string;
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAm: string;
  weightPercentage: string;
  minAssessmentsCount: number;
  dropLowestCount: number;
}

export interface GradeScaleDto {
  id: string;
  letterGrade: string;
  labelEn: string | null;
  labelAm: string | null;
  minPercentage: string;
  maxPercentage: string;
  gradePoints: string | null;
  isPassing: boolean;
  sequenceOrder: number;
}

export interface PolicyValidationResultDto {
  isValid: boolean;
  errors: string[];
  warnings: string[];
}

export interface GradingPolicyVersionDto {
  id: string;
  policyId: string;
  policyCode: string;
  policyNameEn: string;
  policyNameAm: string;
  version: number;
  status: PolicyVersionStatus;
  requireWeightsSumTo100: boolean;
  roundingMode: RoundingMode;
  roundingPrecision: number;
  missingMarkRule: MissingMarkRule;
  passThresholdPercentage: string;
  attendanceEnabled: boolean;
  attendanceWeightPercentage: string;
  attendanceMinRequiredPercentage: string | null;
  attendanceExcusedAsPresent: boolean;
  attendanceLateWeight: string;
  gpaScaleEnabled: boolean;
  gpaScaleMax: string | null;
  isImmutable: boolean;
  activatedById: string | null;
  activatedAt: string | null;
  createdAt: string;
  assessmentWeights: AssessmentWeightDto[];
  gradeScales: GradeScaleDto[];
  validation: PolicyValidationResultDto;
}

export interface GradingPolicySummaryVersionDto {
  id: string;
  version: number;
  status: PolicyVersionStatus;
  isImmutable: boolean;
  activatedAt: string | null;
  createdAt: string;
}

export interface GradingPolicyDto {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  scopeType: GradingScopeType;
  programId: string | null;
  programNameEn: string | null;
  programNameAm: string | null;
  courseId: string | null;
  courseCode: string | null;
  courseTitleEn: string | null;
  courseTitleAm: string | null;
  isActive: boolean;
  createdAt: string;
  versions: GradingPolicySummaryVersionDto[];
}

export interface CategoryBreakdownDto {
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAm: string;
  configuredWeightPercentage: string;
  effectiveWeightPercentage: string;
  assessmentsCount: number;
  countedAssessmentsCount: number;
  droppedCount: number;
  excusedCount: number;
  missingCount: number;
  earnedPoints: string;
  maxPoints: string;
  normalizedPercentage: string;
  weightedContribution: string;
  wasMissingAssessments: boolean;
}

export interface CalculationBreakdownDto {
  policyVersionId: string;
  policyVersionNumber: number;
  roundingMode: RoundingMode;
  roundingPrecision: number;
  missingMarkRule: MissingMarkRule;
  isComplete: boolean;
  hasMissingIncomplete: boolean;
  attendanceEligibilityFailed: boolean;
  weightedAssessmentScore: string;
  attendancePercentage: string | null;
  attendanceScore: string | null;
  rawUnroundedScore: string;
  finalNumericScore: string;
  letterGrade: string;
  gradePoints: string | null;
  isPassed: boolean;
  warnings: string[];
  categories: CategoryBreakdownDto[];
}

export interface SimulationStudentResultDto {
  studentLabel: string;
  enrollmentId: string | null;
  breakdown: CalculationBreakdownDto;
}

export interface PolicySimulationResponseDto {
  policyVersionId: string;
  source: 'SYNTHETIC' | 'OFFERING';
  courseOfferingId: string | null;
  totalStudents: number;
  passedCount: number;
  failedCount: number;
  passRatePercent: number;
  averageScore: string;
  gradeDistribution: Record<string, number>;
  warnings: string[];
  results: SimulationStudentResultDto[];
}

// ============================================================
// Phase 7 — Result Calculation, Approval, Publication & Revisions
// ============================================================

export const SUBMISSION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'REJECTED',
  'APPROVED',
  'PUBLISHED',
  'SUPERSEDED',
] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const COURSE_RESULT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'REJECTED',
  'APPROVED',
  'PUBLISHED',
] as const;
export type CourseResultStatus = (typeof COURSE_RESULT_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'RESULT_PUBLISHED',
  'RESULT_SUBMITTED',
  'RESULT_REJECTED',
  'ANNOUNCEMENT',
  'ACCOUNT_SECURITY',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface FrozenMarkItemDto {
  assessmentId: string;
  titleEn: string;
  titleAm: string | null;
  categoryCode: string;
  maxScore: string;
  rawScore: string | null;
  status: MarkStatus;
  version: number;
}

export interface ResultRevisionDto {
  id: string;
  courseResultId: string;
  enrollmentId: string;
  revisionNumber: number;
  gradingPolicyVersionId: string;
  previousScore: string | null;
  newScore: string;
  previousLetterGrade: string | null;
  newLetterGrade: string;
  previousIsPassed: boolean | null;
  newIsPassed: boolean;
  reason: string;
  requestedById: string;
  approvedById: string | null;
  createdAt: string;
}

export interface CourseResultDto {
  id: string;
  enrollmentId: string;
  studentId: string;
  studentCode: string;
  studentNameEn: string;
  studentNameAm: string;
  courseOfferingId: string;
  gradingPolicyVersionId: string;
  latestSubmissionId: string | null;
  status: CourseResultStatus;
  attendancePercentage: string | null;
  attendanceScore: string | null;
  weightedAssessmentScore: string;
  finalNumericScore: string;
  letterGrade: string;
  gradePoints: string | null;
  isPassed: boolean;
  calculationBreakdownJson: CalculationBreakdownDto;
  isLocked: boolean;
  publishedAt: string | null;
  revisionNumber: number;
  version: number;
  updatedAt: string;
}

export interface ResultSubmissionSummaryDto {
  id: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  sectionCode: string;
  gradingPolicyVersionId: string;
  policyCode: string;
  policyVersionNumber: number;
  submissionNumber: number;
  status: SubmissionStatus;
  submittedByTeacherId: string | null;
  submittedByTeacherNameEn: string | null;
  submittedByTeacherNameAm: string | null;
  submittedAt: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: string | null;
  rejectionReason: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  snapshotHash: string | null;
  itemsCount: number;
  version: number;
  createdAt: string;
}

export interface ResultSubmissionItemDto {
  id: string;
  resultSubmissionId: string;
  enrollmentId: string;
  courseResultId: string;
  studentCode: string;
  studentNameEn: string;
  studentNameAm: string;
  frozenAssessmentMarks: FrozenMarkItemDto[];
  attendancePercentage: string | null;
  finalNumericScore: string;
  letterGrade: string;
  gradePoints: string | null;
  isPassed: boolean;
  calculationBreakdownJson: CalculationBreakdownDto;
  revisions: ResultRevisionDto[];
}

export interface ResultSubmissionDetailDto {
  submission: ResultSubmissionSummaryDto;
  items: ResultSubmissionItemDto[];
}

export interface OfferingResultsOverviewDto {
  offeringId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  resolvedPolicyVersionId: string | null;
  resolvedPolicyCode: string | null;
  resolvedPolicyVersionNumber: number | null;
  latestSubmission: ResultSubmissionSummaryDto | null;
  submissions: ResultSubmissionSummaryDto[];
  results: CourseResultDto[];
  revisions: ResultRevisionDto[];
}

export interface StudentPublishedResultDto {
  courseResultId: string;
  enrollmentId: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  semesterNameEn: string;
  semesterNameAm: string;
  sectionCode: string;
  finalNumericScore: string;
  letterGrade: string;
  gradePoints: string | null;
  isPassed: boolean;
  attendancePercentage: string | null;
  publishedAt: string | null;
  revisionNumber: number;
  calculationBreakdownJson: CalculationBreakdownDto;
}

// ============================================================
// Phase 8 — Student Portal & Communication Contracts
// ============================================================

export const ANNOUNCEMENT_AUDIENCES = [
  'ALL',
  'SUPER_ADMIN',
  'TEACHER',
  'STUDENT',
  'PROGRAM',
  'CLASS_GROUP',
  'COURSE_OFFERING',
] as const;
export type AnnouncementAudience = (typeof ANNOUNCEMENT_AUDIENCES)[number];

export const ANNOUNCEMENT_PRIORITIES = ['NORMAL', 'IMPORTANT', 'URGENT'] as const;
export type AnnouncementPriority = (typeof ANNOUNCEMENT_PRIORITIES)[number];

export const ANNOUNCEMENT_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type AnnouncementStatus = (typeof ANNOUNCEMENT_STATUSES)[number];

export const CERTIFICATE_TEMPLATE_TYPES = [
  'COURSE_COMPLETION',
  'LEVEL_COMPLETION',
  'PROGRAM_GRADUATION',
  'TRANSCRIPT',
] as const;
export type CertificateTemplateType = (typeof CERTIFICATE_TEMPLATE_TYPES)[number];

export const CERTIFICATE_STATUSES = ['ISSUED', 'REVOKED'] as const;
export type CertificateStatus = (typeof CERTIFICATE_STATUSES)[number];

export interface StudentDashboardSummaryDto {
  enrolledCoursesCount: number;
  overallAttendanceRatePercent: number | null;
  publishedAssessmentsCount: number;
  publishedResultsCount: number;
  unreadNotificationsCount: number;
  activeAnnouncementsCount: number;
  issuedCertificatesCount: number;
  currentProgramNameEn: string | null;
  currentProgramNameAm: string | null;
  currentLevelNameEn: string | null;
  currentLevelNameAm: string | null;
  currentClassGroupNameEn: string | null;
  currentClassGroupNameAm: string | null;
}

export interface StudentProfileDetailDto {
  id: string;
  studentCode: string;
  firstNameEn: string;
  middleNameEn: string | null;
  lastNameEn: string;
  firstNameAm: string;
  middleNameAm: string | null;
  lastNameAm: string;
  gender: Gender;
  dateOfBirth: string | null;
  phone: string | null;
  email: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  serviceDepartment: string | null;
  universityDepartment: string | null;
  studyYear: string | null;
  dormBlock: string | null;
  dormRoom: string | null;
  admissionDate: string;
  enrollmentStatus: StudentEnrollmentStatus;
  currentProgram: { id: string; code: string; nameEn: string; nameAm: string } | null;
  currentAcademicLevel: { id: string; code: string; nameEn: string; nameAm: string } | null;
  currentClassGroup: { id: string; code: string; nameEn: string; nameAm: string } | null;
}

export interface UpdateMyStudentProfileRequest {
  serviceDepartment?: string | null;
  universityDepartment?: string | null;
  studyYear?: string | null;
  dormBlock?: string | null;
  dormRoom?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
}

export interface BilingualChoiceOption {
  value: string;
  labelAm: string;
  labelEn: string;
}

export const STUDENT_SERVICE_DEPARTMENT_OPTIONS: readonly BilingualChoiceOption[] = [
  { value: 'ትምህርት ክፍል', labelAm: 'ትምህርት ክፍል', labelEn: 'Education Division (ትምህርት ክፍል)' },
  { value: 'መዝሙር ክፍል', labelAm: 'መዝሙር ክፍል', labelEn: 'Hymn & Choir Division (መዝሙር ክፍል)' },
  {
    value: 'ልማትና ረድኤት ክፍል',
    labelAm: 'ልማትና ረድኤት ክፍል',
    labelEn: 'Development & Charity Division (ልማትና ረድኤት ክፍል)',
  },
  {
    value: 'አባላት ጉዳይ ክፍል',
    labelAm: 'አባላት ጉዳይ ክፍል',
    labelEn: 'Member Affairs Division (አባላት ጉዳይ ክፍል)',
  },
  {
    value: 'ግንኙነትና ሚዲያ ክፍል',
    labelAm: 'ግንኙነትና ሚዲያ ክፍል',
    labelEn: 'Media & Public Relations (ግንኙነትና ሚዲያ ክፍል)',
  },
  {
    value: 'ንብረትና ሂሳብ ክፍል',
    labelAm: 'ንብረትና ሂሳብ ክፍል',
    labelEn: 'Finance & Property Division (ንብረትና ሂሳብ ክፍል)',
  },
  {
    value: 'ኪነ ጥበብ ክፍል',
    labelAm: 'ኪነ ጥበብ ክፍል',
    labelEn: 'Literature & Arts Division (ኪነ ጥበብ ክፍል)',
  },
  {
    value: 'ምክርና አመራር ክፍል',
    labelAm: 'ምክርና አመራር ክፍል',
    labelEn: 'Counseling & Guidance (ምክርና አመራር ክፍል)',
  },
] as const;

export const STUDENT_UNIVERSITY_DEPARTMENT_OPTIONS: readonly string[] = [
  'Accounting and Finance',
  'Agricultural Economics',
  'Animal Science',
  'Architecture',
  'Biology',
  'Biomedical Engineering',
  'Chemical Engineering',
  'Chemistry',
  'Civil Engineering',
  'Computer Science',
  'Construction Technology and Management',
  'Economics',
  'Electrical and Computer Engineering',
  'English Language and Literature',
  'Environmental Science',
  'Geology',
  'Information Systems',
  'Information Technology',
  'Law',
  'Management',
  'Mathematics',
  'Mechanical Engineering',
  'Medicine',
  'Midwifery',
  'Natural Resource Management',
  'Nursing',
  'Pharmacy',
  'Physics',
  'Plant Science',
  'Psychology',
  'Public Health',
  'Sociology',
  'Software Engineering',
  'Statistics',
  'Veterinary Medicine',
] as const;

export const STUDENT_STUDY_YEAR_OPTIONS: readonly BilingualChoiceOption[] = [
  { value: '1ኛ ዓመት', labelAm: '1ኛ ዓመት', labelEn: '1st Year (1ኛ ዓመት)' },
  { value: '2ኛ ዓመት', labelAm: '2ኛ ዓመት', labelEn: '2nd Year (2ኛ ዓመት)' },
  { value: '3ኛ ዓመት', labelAm: '3ኛ ዓመት', labelEn: '3rd Year (3ኛ ዓመት)' },
  { value: '4ኛ ዓመት', labelAm: '4ኛ ዓመት', labelEn: '4th Year (4ኛ ዓመት)' },
  { value: '5ኛ ዓመት', labelAm: '5ኛ ዓመት', labelEn: '5th Year (5ኛ ዓመት)' },
  { value: '6ኛ ዓመት', labelAm: '6ኛ ዓመት', labelEn: '6th Year (6ኛ ዓመት)' },
  { value: '7ኛ ዓመት', labelAm: '7ኛ ዓመት', labelEn: '7th Year (7ኛ ዓመት)' },
  { value: 'ድህረ ምረቃ', labelAm: 'ድህረ ምረቃ', labelEn: 'Postgraduate (ድህረ ምረቃ)' },
] as const;

export interface StudentCourseAttendanceSummaryDto {
  enrollmentId: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  sectionCode: string;
  totalSessions: number;
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
  attendanceRatePercent: number;
}

export interface StudentAttendanceRecordDto {
  id: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  sessionDate: string;
  sessionNumber: number;
  topicEn: string | null;
  topicAm: string | null;
  status: AttendanceStatus;
  remarks: string | null;
}

export interface StudentAttendanceOverviewDto {
  overallRatePercent: number | null;
  courseSummaries: StudentCourseAttendanceSummaryDto[];
  records: StudentAttendanceRecordDto[];
}

export interface StudentAssessmentItemDto {
  assessmentId: string;
  courseOfferingId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAm: string;
  titleEn: string;
  titleAm: string | null;
  maxScore: string;
  assessmentDate: string | null;
  dueDate: string | null;
  markStatus: MarkStatus | null;
  rawScore: string | null;
  remarks: string | null;
}

export interface StudentAcademicHistoryEntryDto {
  id: string;
  academicYearCode: string;
  academicYearNameEn: string;
  academicYearNameAm: string;
  semesterNameEn: string | null;
  semesterNameAm: string | null;
  programNameEn: string;
  programNameAm: string;
  academicLevelNameEn: string;
  academicLevelNameAm: string;
  classGroupNameEn: string | null;
  classGroupNameAm: string | null;
  actionType: AcademicHistoryAction;
  status: AcademicHistoryStatus;
  effectiveDate: string;
  remarks: string | null;
}

export interface StudentAcademicHistoryResponseDto {
  history: StudentAcademicHistoryEntryDto[];
  publishedResults: StudentPublishedResultDto[];
}

export interface StudentTranscriptCourseDto {
  courseResultId: string;
  courseCode: string;
  courseTitleEn: string;
  courseTitleAm: string;
  creditHours: string | null;
  sectionCode: string;
  finalNumericScore: string;
  letterGrade: string;
  gradePoints: string | null;
  isPassed: boolean;
  publishedAt: string | null;
  revisionNumber: number;
}

export interface StudentTranscriptTermDto {
  academicYearCode: string;
  academicYearNameEn: string;
  academicYearNameAm: string;
  semesterCode: string;
  semesterNameEn: string;
  semesterNameAm: string;
  courses: StudentTranscriptCourseDto[];
  termAverageScore: string;
  termGpa: string | null;
}

export interface StudentTranscriptResponseDto {
  institutionNameEn: string;
  institutionNameAm: string;
  generatedAt: string;
  student: {
    studentCode: string;
    fullNameEn: string;
    fullNameAm: string;
    programNameEn: string | null;
    programNameAm: string | null;
    levelNameEn: string | null;
    levelNameAm: string | null;
    admissionDate: string;
    enrollmentStatus: StudentEnrollmentStatus;
  };
  terms: StudentTranscriptTermDto[];
  totalPublishedCourses: number;
  passedCoursesCount: number;
  cumulativeAverageScore: string | null;
  cumulativeGpa: string | null;
}

export interface StudentCertificateDto {
  id: string;
  certificateNumber: string;
  verificationToken: string;
  templateCode: string;
  templateNameEn: string;
  templateNameAm: string;
  templateType: CertificateTemplateType;
  headerTextEn: string;
  headerTextAm: string;
  bodyTextEn: string;
  bodyTextAm: string;
  signatoryTitleEn: string;
  signatoryTitleAm: string;
  programNameEn: string | null;
  programNameAm: string | null;
  levelNameEn: string | null;
  levelNameAm: string | null;
  courseTitleEn: string | null;
  courseTitleAm: string | null;
  issueDate: string;
  status: CertificateStatus;
  revokedAt: string | null;
  revokedReason: string | null;
}

export interface AnnouncementDto {
  id: string;
  titleEn: string;
  titleAm: string;
  bodyEn: string;
  bodyAm: string;
  audienceType: AnnouncementAudience;
  targetId: string | null;
  priority: AnnouncementPriority;
  status: AnnouncementStatus;
  publishedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  type: NotificationType;
  titleEn: string;
  titleAm: string;
  messageEn: string;
  messageAm: string;
  referenceType: string | null;
  referenceId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListResponseDto {
  unreadCount: number;
  items: NotificationDto[];
  meta: PaginationMeta;
}

// ============================================================
// Phase 9 — Reports, Certificates & Public Verification
// ============================================================

export const REPORT_TYPES = [
  'students',
  'teachers',
  'enrollments',
  'attendance',
  'course-grades',
  'performance',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];

export const REPORT_FORMATS = ['json', 'csv', 'xlsx', 'pdf'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export interface ReportColumnDto {
  key: string;
  labelEn: string;
  labelAm: string;
}

export interface ReportResponseDto {
  type: ReportType;
  titleEn: string;
  titleAm: string;
  generatedAt: string;
  columns: ReportColumnDto[];
  rows: Array<Record<string, string | number | boolean | null>>;
  total: number;
}

export interface CertificateTemplateDto {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  templateType: CertificateTemplateType;
  layoutConfigJson: Record<string, unknown>;
  headerTextAm: string;
  headerTextEn: string;
  bodyTemplateAm: string;
  bodyTemplateEn: string;
  signatoryTitleAm: string;
  signatoryTitleEn: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IssuedCertificateAdminDto extends StudentCertificateDto {
  studentId: string;
  studentCode: string;
  studentNameEn: string;
  studentNameAm: string;
  createdAt: string;
}

export interface PublicCertificateVerificationDto {
  found: boolean;
  status?: CertificateStatus;
  certificateNumber?: string;
  holderNameEn?: string;
  holderNameAm?: string;
  awardTitleEn?: string;
  awardTitleAm?: string;
  institutionNameEn: string;
  institutionNameAm: string;
  issueDate?: string;
  revokedReason?: string | null;
}
