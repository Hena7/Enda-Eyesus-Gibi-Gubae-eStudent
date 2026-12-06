import type {
  AcademicLevelDto,
  AcademicYearDto,
  CertificateTemplateDto,
  ClassGroupDto,
  CourseDto,
  CourseOfferingDto,
  CreateStudentWithActivationResponse,
  CreateTeacherWithActivationResponse,
  DepartmentDto,
  IssuedCertificateAdminDto,
  OfferingResultsOverviewDto,
  ProgramDto,
  PublicCertificateVerificationDto,
  ResultSubmissionDetailDto,
  SemesterDto,
  StudentPublishedResultDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  AttendanceSessionStatus,
  type AttendanceStatus,
  type CertificateStatus,
  type CertificateTemplateType,
  type CourseResultStatus,
  EnrollmentStatus,
  type Gender,
  GradingScopeType,
  type MarkStatus,
  MissingMarkRule,
  type NotificationType,
  PolicyVersionStatus,
  Prisma,
  RoundingMode,
  StudentEnrollmentStatus,
  SubmissionStatus,
  TeacherEmploymentStatus,
  UserStatus,
  type RoleCode,
} from '@prisma/client';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { hashPassword } from '../src/common/utils/crypto.util';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

interface MemUser {
  id: string;
  roleId: string;
  phone: string | null;
  email: string | null;
  username: string | null;
  passwordHash: string | null;
  status: UserStatus;
  preferredLocale: 'am' | 'en';
  tokenVersion: number;
  lastLoginAt: Date | null;
  activatedAt: Date | null;
  deactivatedAt: Date | null;
  createdAt: Date;
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing Phase 11 E2E fixture: ${label}`);
  return value;
}

function makeUniqueError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint violation', {
    code: 'P2002',
    clientVersion: '6.19.3',
  });
}

function applyOrderAndSlice<T>(rows: T[], skip?: number, take?: number): T[] {
  const start = skip ?? 0;
  return take !== undefined ? rows.slice(start, start + take) : rows.slice(start);
}

function createPhase11PrismaMock() {
  const roles: Array<{ id: string; code: RoleCode; permissions: string[] }> = [
    {
      id: randomUUID(),
      code: 'SUPER_ADMIN',
      permissions: [
        'users:manage',
        'settings:manage',
        'academics:manage',
        'people:manage',
        'delivery:manage',
        'results:approve',
        'results:publish',
        'certificates:manage',
      ],
    },
    {
      id: randomUUID(),
      code: 'TEACHER',
      permissions: ['attendance:write', 'assessments:manage', 'marks:write', 'reports:course'],
    },
    { id: randomUUID(), code: 'STUDENT', permissions: ['student_portal:read_self'] },
  ];

  const users: MemUser[] = [];
  const activationCodes: Array<{
    id: string;
    userId: string;
    codeHash: string;
    expiresAt: Date;
    usedAt: Date | null;
    attempts: number;
    maxAttempts: number;
    createdById: string;
    createdAt: Date;
  }> = [];
  const passwordResetTokens: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    expiresAt: Date;
    usedAt: Date | null;
    issuedByAdminId: string | null;
    createdAt: Date;
  }> = [];
  const loginAttempts: Array<{
    id: string;
    identifierNormalized: string;
    ipAddress: string;
    succeeded: boolean;
    attemptedAt: Date;
  }> = [];
  const refreshSessions: Array<{
    id: string;
    userId: string;
    tokenFamilyId: string;
    tokenHash: string;
    userAgent: string | null;
    ipHash: string | null;
    expiresAt: Date;
    revokedAt: Date | null;
    revokedReason: string | null;
    replacedBySessionId: string | null;
    createdAt: Date;
  }> = [];

  const departments: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    description: string | null;
    isActive: boolean;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const programs: Array<{
    id: string;
    departmentId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    durationYears: number | null;
    description: string | null;
    isActive: boolean;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const academicYears: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    startDate: Date;
    endDate: Date;
    isCurrent: boolean;
    status: string;
    createdAt: Date;
  }> = [];
  const semesters: Array<{
    id: string;
    academicYearId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    sequenceOrder: number;
    startDate: Date;
    endDate: Date;
    status: string;
    createdAt: Date;
  }> = [];
  const academicLevels: Array<{
    id: string;
    programId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    sequenceOrder: number;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const classGroups: Array<{
    id: string;
    academicYearId: string;
    programId: string;
    academicLevelId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    capacity: number | null;
    isActive: boolean;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const courses: Array<{
    id: string;
    departmentId: string;
    programId: string;
    code: string;
    titleEn: string;
    titleAm: string;
    description: string | null;
    creditHours: Prisma.Decimal | null;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];

  const teachers: Array<{
    id: string;
    userId: string;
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
    phone: string | null;
    email: string | null;
    hireDate: Date | null;
    employmentStatus: TeacherEmploymentStatus;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const students: Array<{
    id: string;
    userId: string;
    studentCode: string;
    firstNameEn: string;
    middleNameEn: string | null;
    lastNameEn: string;
    firstNameAm: string;
    middleNameAm: string | null;
    lastNameAm: string;
    gender: Gender;
    dateOfBirth: Date | null;
    phone: string | null;
    email: string | null;
    emergencyContactName: string | null;
    emergencyContactPhone: string | null;
    admissionDate: Date;
    currentProgramId: string | null;
    currentAcademicLevelId: string | null;
    currentClassGroupId: string | null;
    enrollmentStatus: StudentEnrollmentStatus;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const studentHistories: Array<{
    id: string;
    studentId: string;
    academicYearId: string;
    semesterId: string | null;
    programId: string;
    academicLevelId: string;
    classGroupId: string | null;
    actionType: string;
    status: string;
    effectiveDate: Date;
    remarks: string | null;
    recordedById: string;
    createdAt: Date;
  }> = [];

  const offerings: Array<{
    id: string;
    courseId: string;
    semesterId: string;
    classGroupId: string;
    sectionCode: string;
    gradingPolicyVersionId: string | null;
    maxCapacity: number | null;
    status: string;
    createdAt: Date;
  }> = [];
  const teacherAssignments: Array<{
    id: string;
    teacherId: string;
    courseOfferingId: string;
    assignmentRole: string;
    isActive: boolean;
    assignedAt: Date;
    assignedById: string;
  }> = [];
  const enrollments: Array<{
    id: string;
    studentId: string;
    courseOfferingId: string;
    status: EnrollmentStatus;
    enrolledAt: Date;
    enrolledById: string;
  }> = [];

  const attendanceSessions: Array<{
    id: string;
    courseOfferingId: string;
    sessionDate: Date;
    sessionNumber: number;
    startTime: string | null;
    endTime: string | null;
    topicEn: string | null;
    topicAm: string | null;
    conductedByTeacherId: string;
    status: AttendanceSessionStatus;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const attendanceRecords: Array<{
    id: string;
    courseOfferingId: string;
    attendanceSessionId: string;
    enrollmentId: string;
    status: AttendanceStatus;
    remarks: string | null;
    recordedById: string;
    updatedById: string | null;
    recordedAt: Date;
    updatedAt: Date;
  }> = [];

  const categories: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    defaultWeightPercentage: Prisma.Decimal;
    isActive: boolean;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }> = [];
  const assessments: Array<{
    id: string;
    courseOfferingId: string;
    categoryId: string;
    titleEn: string;
    titleAm: string | null;
    maxScore: Prisma.Decimal;
    assessmentDate: Date | null;
    dueDate: Date | null;
    sequenceOrder: number;
    isPublishedToStudents: boolean;
    isLocked: boolean;
    createdByTeacherId: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const marks: Array<{
    id: string;
    courseOfferingId: string;
    assessmentId: string;
    enrollmentId: string;
    rawScore: Prisma.Decimal | null;
    status: MarkStatus;
    remarks: string | null;
    version: number;
    enteredById: string;
    updatedById: string | null;
    enteredAt: Date;
    updatedAt: Date;
  }> = [];

  const gradingPolicies: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    description: string | null;
    scopeType: GradingScopeType;
    scopeId: string | null;
    isActive: boolean;
    createdById: string;
    createdAt: Date;
  }> = [];
  const policyVersions: Array<{
    id: string;
    gradingPolicyId: string;
    versionNumber: number;
    status: PolicyVersionStatus;
    requireWeightsSumTo100: boolean;
    roundingMode: RoundingMode;
    roundingPrecision: number;
    missingMarkRule: MissingMarkRule;
    passThresholdPercentage: Prisma.Decimal;
    attendanceEnabled: boolean;
    attendanceWeightPercentage: Prisma.Decimal;
    attendanceMinRequiredPercentage: Prisma.Decimal | null;
    attendanceExcusedAsPresent: boolean;
    attendanceLateWeight: Prisma.Decimal;
    gpaScaleEnabled: boolean;
    gpaScaleMax: Prisma.Decimal | null;
    createdById: string;
    activatedById: string | null;
    activatedAt: Date | null;
    createdAt: Date;
  }> = [];
  const assessmentWeights: Array<{
    id: string;
    gradingPolicyVersionId: string;
    categoryId: string;
    weightPercentage: Prisma.Decimal;
    minAssessmentsCount: number;
    dropLowestCount: number;
  }> = [];
  const gradeScales: Array<{
    id: string;
    gradingPolicyVersionId: string;
    letterGrade: string;
    labelEn: string | null;
    labelAm: string | null;
    minPercentage: Prisma.Decimal;
    maxPercentage: Prisma.Decimal;
    gradePoints: Prisma.Decimal | null;
    isPassing: boolean;
    sequenceOrder: number;
  }> = [];

  const courseResults: Array<{
    id: string;
    enrollmentId: string;
    courseOfferingId: string;
    gradingPolicyVersionId: string;
    latestSubmissionId: string | null;
    weightedAssessmentScore: Prisma.Decimal;
    attendancePercentage: Prisma.Decimal | null;
    attendanceScore: Prisma.Decimal | null;
    finalNumericScore: Prisma.Decimal;
    letterGrade: string;
    gradePoints: Prisma.Decimal | null;
    isPassed: boolean;
    status: CourseResultStatus;
    calculationBreakdownJson: Prisma.InputJsonValue;
    calculatedById: string;
    publishedById: string | null;
    publishedAt: Date | null;
    revisionNumber: number;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const resultSubmissions: Array<{
    id: string;
    courseOfferingId: string;
    gradingPolicyVersionId: string;
    submissionNumber: number;
    status: SubmissionStatus;
    submittedByTeacherId: string | null;
    submittedAt: Date | null;
    reviewedByAdminId: string | null;
    reviewedAt: Date | null;
    rejectionReason: string | null;
    approvedAt: Date | null;
    publishedByAdminId: string | null;
    publishedAt: Date | null;
    snapshotHash: string | null;
    version: number;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const submissionItems: Array<{
    id: string;
    resultSubmissionId: string;
    enrollmentId: string;
    courseResultId: string;
    frozenAssessmentMarksJson: Prisma.InputJsonValue;
    attendancePercentage: Prisma.Decimal | null;
    finalNumericScore: Prisma.Decimal;
    letterGrade: string;
    gradePoints: Prisma.Decimal | null;
    isPassed: boolean;
    calculationBreakdownJson: Prisma.InputJsonValue;
    createdAt: Date;
  }> = [];
  const resultRevisions: Array<{
    id: string;
    courseResultId: string;
    revisionNumber: number;
    previousScore: Prisma.Decimal;
    newScore: Prisma.Decimal;
    previousLetterGrade: string;
    newLetterGrade: string;
    reason: string;
    changedByAdminId: string;
    createdAt: Date;
  }> = [];

  const templates: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    templateType: CertificateTemplateType;
    layoutConfigJson: Prisma.InputJsonValue;
    headerTextAm: string;
    headerTextEn: string;
    bodyTemplateAm: string;
    bodyTemplateEn: string;
    signatoryTitleAm: string;
    signatoryTitleEn: string;
    isActive: boolean;
    createdById: string;
    createdAt: Date;
    updatedAt: Date;
  }> = [];
  const certificates: Array<{
    id: string;
    certificateNumber: string;
    verificationToken: string;
    studentId: string;
    templateId: string;
    programId: string | null;
    academicLevelId: string | null;
    courseOfferingId: string | null;
    issueDate: Date;
    status: CertificateStatus;
    revokedAt: Date | null;
    revokedReason: string | null;
    issuedById: string;
    snapshotPayloadJson: Prisma.InputJsonValue;
    pdfObjectKey: string | null;
    createdAt: Date;
  }> = [];
  const notifications: Array<{
    id: string;
    userId: string;
    type: NotificationType;
    titleEn: string;
    titleAm: string;
    messageEn: string;
    messageAm: string;
    referenceType: string | null;
    referenceId: string | null;
    isRead: boolean;
    createdAt: Date;
  }> = [];
  const auditLogs: Array<{
    id: string;
    actorUserId: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    reason: string | null;
    createdAt: Date;
  }> = [];

  let teacherSeq = 0;
  let studentSeq = 0;
  let certSeq = 0;
  const sequenceCounters = new Map<string, number>();

  const hydrateUser = (u: MemUser) => {
    const role = must(
      roles.find((r) => r.id === u.roleId),
      `role ${u.roleId}`,
    );
    return {
      ...u,
      role: {
        id: role.id,
        code: role.code,
        rolePermissions: role.permissions.map((code) => ({ permission: { code } })),
      },
      studentProfile: students.find((s) => s.userId === u.id) ?? null,
      teacherProfile: teachers.find((t) => t.userId === u.id) ?? null,
    };
  };

  const attachOffering = (o: (typeof offerings)[number]) => {
    const course = must(
      courses.find((c) => c.id === o.courseId),
      `course ${o.courseId}`,
    );
    const semester = must(
      semesters.find((s) => s.id === o.semesterId),
      `semester ${o.semesterId}`,
    );
    const year = must(
      academicYears.find((y) => y.id === semester.academicYearId),
      `year ${semester.academicYearId}`,
    );
    const group = must(
      classGroups.find((g) => g.id === o.classGroupId),
      `group ${o.classGroupId}`,
    );
    const enrolledCount = enrollments.filter(
      (e) => e.courseOfferingId === o.id && e.status === EnrollmentStatus.ENROLLED,
    ).length;
    return {
      ...o,
      course,
      semester: { ...semester, academicYear: year },
      classGroup: group,
      _count: { enrollments: enrolledCount },
    };
  };

  const attachPolicyVersion = (pv: (typeof policyVersions)[number]) => {
    const gp = must(
      gradingPolicies.find((p) => p.id === pv.gradingPolicyId),
      `policy ${pv.gradingPolicyId}`,
    );
    const weights = assessmentWeights
      .filter((w) => w.gradingPolicyVersionId === pv.id)
      .map((w) => ({
        ...w,
        category: must(
          categories.find((c) => c.id === w.categoryId),
          `cat ${w.categoryId}`,
        ),
      }));
    const scales = gradeScales
      .filter((s) => s.gradingPolicyVersionId === pv.id)
      .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
    return {
      ...pv,
      version: pv.versionNumber,
      policy: gp,
      gradingPolicy: gp,
      assessmentWeights: weights,
      gradeScales: scales,
    };
  };

  const attachSubmission = (s: (typeof resultSubmissions)[number]) => {
    const off = must(
      offerings.find((o) => o.id === s.courseOfferingId),
      `offering ${s.courseOfferingId}`,
    );
    const pv = must(
      policyVersions.find((v) => v.id === s.gradingPolicyVersionId),
      `policyVersion ${s.gradingPolicyVersionId}`,
    );
    const teacher = s.submittedByTeacherId
      ? (teachers.find((t) => t.id === s.submittedByTeacherId) ?? null)
      : null;
    const items = submissionItems
      .filter((i) => i.resultSubmissionId === s.id)
      .map((i) => {
        const enr = must(
          enrollments.find((e) => e.id === i.enrollmentId),
          `enr ${i.enrollmentId}`,
        );
        const st = must(
          students.find((stRow) => stRow.id === enr.studentId),
          `student ${enr.studentId}`,
        );
        const cr = courseResults.find((c) => c.id === i.courseResultId);
        return {
          ...i,
          enrollment: { ...enr, student: st },
          courseResult: {
            revisions: resultRevisions
              .filter((r) => r.courseResultId === (cr?.id ?? i.courseResultId))
              .sort((a, b) => b.revisionNumber - a.revisionNumber),
          },
        };
      });
    return {
      ...s,
      courseOffering: attachOffering(off),
      gradingPolicyVersion: attachPolicyVersion(pv),
      submittedByTeacher: teacher,
      _count: { items: items.length },
      items,
    };
  };

  const attachCertificate = (c: (typeof certificates)[number]) => {
    const st = must(
      students.find((s) => s.id === c.studentId),
      `student ${c.studentId}`,
    );
    const tpl = must(
      templates.find((t) => t.id === c.templateId),
      `template ${c.templateId}`,
    );
    const off = c.courseOfferingId ? offerings.find((o) => o.id === c.courseOfferingId) : null;
    const prog = st.currentProgramId
      ? (programs.find((p) => p.id === st.currentProgramId) ?? null)
      : null;
    const lvl = st.currentAcademicLevelId
      ? (academicLevels.find((l) => l.id === st.currentAcademicLevelId) ?? null)
      : null;
    return {
      ...c,
      student: st,
      template: tpl,
      program: prog,
      academicLevel: lvl,
      courseOffering: off ? attachOffering(off) : null,
    };
  };

  const attachCourseResult = (cr: (typeof courseResults)[number]) => {
    const enr = must(
      enrollments.find((e) => e.id === cr.enrollmentId),
      `enr ${cr.enrollmentId}`,
    );
    const st = must(
      students.find((s) => s.id === enr.studentId),
      `student ${enr.studentId}`,
    );
    const off = must(
      offerings.find((o) => o.id === cr.courseOfferingId),
      `offering ${cr.courseOfferingId}`,
    );
    return {
      ...cr,
      enrollment: { ...enr, student: st },
      courseOffering: attachOffering(off),
    };
  };

  const db = {
    roles,
    users,
    activationCodes,
    passwordResetTokens,
    teachers,
    students,
    offerings,
    assessments,
    courseResults,
    certificates,
    notifications,
    auditLogs,

    isHealthy: () => Promise.resolve(true),
    $queryRaw: (strings?: TemplateStringsArray, ...values: unknown[]) => {
      const sql = strings ? strings.join(' ') : '';
      if (sql.includes('sequence_counters')) {
        const scope = typeof values[1] === 'string' ? values[1] : 'DEFAULT';
        const nextVal = (sequenceCounters.get(scope) ?? 0) + 1;
        sequenceCounters.set(scope, nextVal);
        return Promise.resolve([{ current_value: nextVal }]);
      }
      return Promise.resolve([{ '?column?': 1 }]);
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),

    systemSetting: {
      findUnique: () => Promise.resolve(null),
    },

    role: {
      findUnique: ({ where }: { where: { code?: RoleCode; id?: string } }) => {
        const found = roles.find(
          (r) =>
            (where.code !== undefined && r.code === where.code) ||
            (where.id !== undefined && r.id === where.id),
        );
        return Promise.resolve(found ?? null);
      },
    },

    user: {
      findFirst: ({
        where,
      }: {
        where: {
          OR?: Array<Record<string, unknown>>;
          phone?: string;
          email?: string | { equals: string };
          username?: string | { equals: string };
        };
      }) => {
        const matchValue = (actual: string | null, expected: unknown): boolean => {
          if (typeof expected === 'string') return actual === expected;
          if (expected && typeof expected === 'object' && 'equals' in expected) {
            return actual?.toLowerCase() === (expected as { equals: string }).equals.toLowerCase();
          }
          return false;
        };
        const match = users.find((u) => {
          if (where.OR) {
            return where.OR.some(
              (cond) =>
                (cond.phone !== undefined && matchValue(u.phone, cond.phone)) ||
                (cond.email !== undefined && matchValue(u.email, cond.email)) ||
                (cond.username !== undefined && matchValue(u.username, cond.username)),
            );
          }
          if (where.phone !== undefined && !matchValue(u.phone, where.phone)) return false;
          if (where.email !== undefined && !matchValue(u.email, where.email)) return false;
          if (where.username !== undefined && !matchValue(u.username, where.username)) return false;
          return true;
        });
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      findUnique: ({ where }: { where: { id?: string; username?: string } }) => {
        const match = users.find(
          (u) =>
            (where.id !== undefined && u.id === where.id) ||
            (where.username !== undefined && u.username === where.username),
        );
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      create: ({ data }: { data: Partial<MemUser> & { roleId: string; status: UserStatus } }) => {
        const created: MemUser = {
          id: randomUUID(),
          roleId: data.roleId,
          phone: data.phone ?? null,
          email: data.email ?? null,
          username: data.username ?? null,
          passwordHash: data.passwordHash ?? null,
          status: data.status,
          preferredLocale: data.preferredLocale ?? 'en',
          tokenVersion: data.tokenVersion ?? 1,
          lastLoginAt: null,
          activatedAt: null,
          deactivatedAt: null,
          createdAt: new Date(),
        };
        users.push(created);
        return Promise.resolve(hydrateUser(created));
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Omit<Partial<MemUser>, 'tokenVersion'> & {
          tokenVersion?: number | { increment: number };
        };
      }) => {
        const u = must(
          users.find((x) => x.id === where.id),
          `user ${where.id}`,
        );
        const { tokenVersion, ...rest } = data;
        if (typeof tokenVersion === 'number') {
          Object.assign(u, { ...rest, tokenVersion });
        } else if (tokenVersion !== undefined) {
          u.tokenVersion += tokenVersion.increment;
          Object.assign(u, rest);
        } else {
          Object.assign(u, rest);
        }
        return Promise.resolve(hydrateUser(u));
      },
    },

    activationCode: {
      updateMany: ({
        where,
        data,
      }: {
        where: { userId?: string; usedAt?: null };
        data: { usedAt: Date };
      }) => {
        let count = 0;
        for (const ac of activationCodes) {
          if (where.userId && ac.userId !== where.userId) continue;
          if (where.usedAt === null && ac.usedAt !== null) continue;
          ac.usedAt = data.usedAt;
          count++;
        }
        return Promise.resolve({ count });
      },
      create: ({
        data,
      }: {
        data: { userId: string; codeHash: string; expiresAt: Date; createdById: string };
      }) => {
        const created = {
          id: randomUUID(),
          userId: data.userId,
          codeHash: data.codeHash,
          expiresAt: data.expiresAt,
          usedAt: null,
          attempts: 0,
          maxAttempts: 5,
          createdById: data.createdById,
          createdAt: new Date(),
        };
        activationCodes.push(created);
        return Promise.resolve(created);
      },
      findFirst: ({ where }: { where: { userId: string } }) => {
        const matches = activationCodes
          .filter((a) => a.userId === where.userId && a.usedAt === null && a.expiresAt > new Date())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return Promise.resolve(matches[0] ?? null);
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const found = must(
          activationCodes.find((a) => a.id === where.id),
          `activationCode ${where.id}`,
        );
        if (data.attempts && typeof data.attempts === 'object' && 'increment' in data.attempts) {
          found.attempts += (data.attempts as { increment: number }).increment;
        }
        if ('usedAt' in data) {
          found.usedAt = data.usedAt as Date | null;
        }
        return Promise.resolve(found);
      },
    },

    passwordResetToken: {
      updateMany: ({
        where,
        data,
      }: {
        where: { userId?: string; usedAt?: null };
        data: { usedAt: Date };
      }) => {
        let count = 0;
        for (const t of passwordResetTokens) {
          if (where.userId && t.userId !== where.userId) continue;
          if (where.usedAt === null && t.usedAt !== null) continue;
          t.usedAt = data.usedAt;
          count++;
        }
        return Promise.resolve({ count });
      },
      create: ({
        data,
      }: {
        data: {
          userId: string;
          tokenHash: string;
          expiresAt: Date;
          issuedByAdminId: string | null;
        };
      }) => {
        const created = {
          id: randomUUID(),
          ...data,
          usedAt: null,
          createdAt: new Date(),
        };
        passwordResetTokens.push(created);
        return Promise.resolve(created);
      },
      findUnique: ({ where }: { where: { tokenHash: string } }) =>
        Promise.resolve(passwordResetTokens.find((t) => t.tokenHash === where.tokenHash) ?? null),
      findFirst: ({ where }: { where: { userId: string; usedAt?: null } }) => {
        const found = passwordResetTokens.find(
          (t) => t.userId === where.userId && (where.usedAt === undefined || t.usedAt === null),
        );
        return Promise.resolve(found ?? null);
      },
      update: ({ where, data }: { where: { id: string }; data: { usedAt?: Date } }) => {
        const found = must(
          passwordResetTokens.find((t) => t.id === where.id),
          `resetToken ${where.id}`,
        );
        Object.assign(found, data);
        return Promise.resolve(found);
      },
    },

    loginAttempt: {
      count: () => Promise.resolve(0),
      create: ({
        data,
      }: {
        data: { identifierNormalized: string; ipAddress: string; succeeded: boolean };
      }) => {
        const row = { id: randomUUID(), ...data, attemptedAt: new Date() };
        loginAttempts.push(row);
        return Promise.resolve(row);
      },
    },

    refreshSession: {
      findUnique: ({ where }: { where: { tokenHash: string } }) => {
        const found = refreshSessions.find((s) => s.tokenHash === where.tokenHash);
        if (!found) return Promise.resolve(null);
        const u = must(
          users.find((x) => x.id === found.userId),
          `user ${found.userId}`,
        );
        return Promise.resolve({ ...found, user: hydrateUser(u) });
      },
      create: ({
        data,
      }: {
        data: {
          userId: string;
          tokenFamilyId: string;
          tokenHash: string;
          userAgent: string | null;
          ipHash: string | null;
          expiresAt: Date;
        };
      }) => {
        const row = {
          id: randomUUID(),
          ...data,
          revokedAt: null,
          revokedReason: null,
          replacedBySessionId: null,
          createdAt: new Date(),
        };
        refreshSessions.push(row);
        return Promise.resolve(row);
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const found = must(
          refreshSessions.find((s) => s.id === where.id),
          `refreshSession ${where.id}`,
        );
        Object.assign(found, data);
        return Promise.resolve(found);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId?: string; tokenFamilyId?: string; revokedAt?: null };
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const s of refreshSessions) {
          if (where.userId && s.userId !== where.userId) continue;
          if (where.tokenFamilyId && s.tokenFamilyId !== where.tokenFamilyId) continue;
          if (where.revokedAt === null && s.revokedAt !== null) continue;
          Object.assign(s, data);
          count++;
        }
        return Promise.resolve({ count });
      },
    },

    department: {
      findMany: () => Promise.resolve(departments),
      count: () => Promise.resolve(departments.length),
      findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          departments.find(
            (d) => (where.id && d.id === where.id) || (where.code && d.code === where.code),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: { code: string; nameEn: string; nameAm: string; description?: string | null };
      }) => {
        const row = {
          id: randomUUID(),
          code: data.code,
          nameEn: data.nameEn,
          nameAm: data.nameAm,
          description: data.description ?? null,
          isActive: true,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        departments.push(row);
        return Promise.resolve(row);
      },
    },

    program: {
      findMany: () =>
        Promise.resolve(
          programs.map((p) => ({
            ...p,
            department: must(
              departments.find((d) => d.id === p.departmentId),
              `dept ${p.departmentId}`,
            ),
          })),
        ),
      count: () => Promise.resolve(programs.length),
      findUnique: ({ where }: { where: { id?: string; code?: string } }) => {
        const p = programs.find(
          (x) => (where.id && x.id === where.id) || (where.code && x.code === where.code),
        );
        return Promise.resolve(
          p
            ? {
                ...p,
                department: must(
                  departments.find((d) => d.id === p.departmentId),
                  `dept ${p.departmentId}`,
                ),
              }
            : null,
        );
      },
      create: ({
        data,
      }: {
        data: {
          departmentId: string;
          code: string;
          nameEn: string;
          nameAm: string;
          durationYears?: number | null;
          description?: string | null;
        };
      }) => {
        const row = {
          id: randomUUID(),
          departmentId: data.departmentId,
          code: data.code,
          nameEn: data.nameEn,
          nameAm: data.nameAm,
          durationYears: data.durationYears ?? null,
          description: data.description ?? null,
          isActive: true,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        programs.push(row);
        return Promise.resolve({
          ...row,
          department: must(
            departments.find((d) => d.id === row.departmentId),
            `dept ${row.departmentId}`,
          ),
        });
      },
    },

    academicYear: {
      findMany: () => Promise.resolve(academicYears),
      count: () => Promise.resolve(academicYears.length),
      findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          academicYears.find(
            (y) => (where.id && y.id === where.id) || (where.code && y.code === where.code),
          ) ?? null,
        ),
      findFirst: ({ where }: { where?: { isCurrent?: boolean } }) =>
        Promise.resolve(
          academicYears.find((y) =>
            where?.isCurrent !== undefined ? y.isCurrent === where.isCurrent : true,
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: { code: string; nameEn: string; nameAm: string; startDate: Date; endDate: Date };
      }) => {
        const row = {
          id: randomUUID(),
          ...data,
          isCurrent: false,
          status: 'ACTIVE',
          createdAt: new Date(),
        };
        academicYears.push(row);
        return Promise.resolve(row);
      },
      updateMany: ({ data }: { data: { isCurrent?: boolean } }) => {
        for (const y of academicYears) Object.assign(y, data);
        return Promise.resolve({ count: academicYears.length });
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof academicYears)[number]>;
      }) => {
        const row = must(
          academicYears.find((y) => y.id === where.id),
          `year ${where.id}`,
        );
        Object.assign(row, data);
        return Promise.resolve(row);
      },
    },

    semester: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const s = semesters.find((x) => x.id === where.id);
        return Promise.resolve(
          s
            ? {
                ...s,
                academicYear: must(
                  academicYears.find((y) => y.id === s.academicYearId),
                  `year ${s.academicYearId}`,
                ),
              }
            : null,
        );
      },
      findFirst: () => Promise.resolve(semesters[0] ?? null),
      create: ({
        data,
      }: {
        data: {
          academicYearId: string;
          code: string;
          nameEn: string;
          nameAm: string;
          sequenceOrder: number;
          startDate: Date;
          endDate: Date;
        };
      }) => {
        const row = { id: randomUUID(), ...data, status: 'ACTIVE', createdAt: new Date() };
        semesters.push(row);
        return Promise.resolve({
          ...row,
          academicYear: must(
            academicYears.find((y) => y.id === row.academicYearId),
            `year ${row.academicYearId}`,
          ),
        });
      },
    },

    academicLevel: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(academicLevels.find((l) => l.id === where.id) ?? null),
      findFirst: () => Promise.resolve(academicLevels[0] ?? null),
      create: ({
        data,
      }: {
        data: {
          programId: string;
          code: string;
          nameEn: string;
          nameAm: string;
          sequenceOrder: number;
        };
      }) => {
        const row = {
          id: randomUUID(),
          ...data,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        academicLevels.push(row);
        return Promise.resolve({
          ...row,
          program: must(
            programs.find((p) => p.id === row.programId),
            `program ${row.programId}`,
          ),
        });
      },
    },

    classGroup: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const g = classGroups.find((x) => x.id === where.id);
        return Promise.resolve(
          g
            ? {
                ...g,
                academicYear: academicYears.find((y) => y.id === g.academicYearId) ?? null,
                program: programs.find((p) => p.id === g.programId) ?? null,
                academicLevel: academicLevels.find((l) => l.id === g.academicLevelId) ?? null,
              }
            : null,
        );
      },
      create: ({
        data,
      }: {
        data: {
          academicYearId: string;
          programId: string;
          academicLevelId: string;
          code: string;
          nameEn: string;
          nameAm: string;
          capacity?: number | null;
        };
      }) => {
        const row = {
          id: randomUUID(),
          academicYearId: data.academicYearId,
          programId: data.programId,
          academicLevelId: data.academicLevelId,
          code: data.code,
          nameEn: data.nameEn,
          nameAm: data.nameAm,
          capacity: data.capacity ?? null,
          isActive: true,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        classGroups.push(row);
        return Promise.resolve({
          ...row,
          academicYear: academicYears.find((y) => y.id === row.academicYearId) ?? null,
          program: programs.find((p) => p.id === row.programId) ?? null,
          academicLevel: academicLevels.find((l) => l.id === row.academicLevelId) ?? null,
        });
      },
    },

    course: {
      findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          courses.find(
            (c) => (where.id && c.id === where.id) || (where.code && c.code === where.code),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: {
          departmentId: string;
          programId: string;
          code: string;
          titleEn: string;
          titleAm: string;
          description?: string | null;
          creditHours?: Prisma.Decimal | null;
        };
      }) => {
        const row = {
          id: randomUUID(),
          departmentId: data.departmentId,
          programId: data.programId,
          code: data.code,
          titleEn: data.titleEn,
          titleAm: data.titleAm,
          description: data.description ?? null,
          creditHours: data.creditHours ?? null,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        courses.push(row);
        return Promise.resolve({
          ...row,
          department: departments.find((d) => d.id === row.departmentId) ?? null,
          program: programs.find((p) => p.id === row.programId) ?? null,
        });
      },
    },

    teacher: {
      count: () => Promise.resolve(teachers.length),
      findUnique: ({ where }: { where: { id?: string; userId?: string } }) => {
        const t = teachers.find(
          (x) => (where.id && x.id === where.id) || (where.userId && x.userId === where.userId),
        );
        return Promise.resolve(
          t
            ? {
                ...t,
                user: hydrateUser(
                  must(
                    users.find((u) => u.id === t.userId),
                    `user ${t.userId}`,
                  ),
                ),
                department: t.departmentId
                  ? (departments.find((d) => d.id === t.departmentId) ?? null)
                  : null,
              }
            : null,
        );
      },
      create: ({
        data,
      }: {
        data: {
          userId: string;
          teacherCode?: string;
          titleEn?: string | null;
          titleAm?: string | null;
          firstNameEn: string;
          middleNameEn?: string | null;
          lastNameEn: string;
          firstNameAm: string;
          middleNameAm?: string | null;
          lastNameAm: string;
          departmentId?: string | null;
          phone?: string | null;
          email?: string | null;
          hireDate?: Date | null;
        };
      }) => {
        teacherSeq += 1;
        const row = {
          id: randomUUID(),
          userId: data.userId,
          teacherCode: data.teacherCode ?? `TCH-2026-${String(teacherSeq).padStart(4, '0')}`,
          titleEn: data.titleEn ?? null,
          titleAm: data.titleAm ?? null,
          firstNameEn: data.firstNameEn,
          middleNameEn: data.middleNameEn ?? null,
          lastNameEn: data.lastNameEn,
          firstNameAm: data.firstNameAm,
          middleNameAm: data.middleNameAm ?? null,
          lastNameAm: data.lastNameAm,
          departmentId: data.departmentId ?? null,
          phone: data.phone ?? null,
          email: data.email ?? null,
          hireDate: data.hireDate ?? null,
          employmentStatus: TeacherEmploymentStatus.ACTIVE,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        teachers.push(row);
        return Promise.resolve({
          ...row,
          user: hydrateUser(
            must(
              users.find((u) => u.id === row.userId),
              `user ${row.userId}`,
            ),
          ),
          department: row.departmentId
            ? (departments.find((d) => d.id === row.departmentId) ?? null)
            : null,
        });
      },
    },

    student: {
      count: () => Promise.resolve(students.length),
      findUnique: ({ where }: { where: { id?: string; userId?: string } }) => {
        const s = students.find(
          (x) => (where.id && x.id === where.id) || (where.userId && x.userId === where.userId),
        );
        return Promise.resolve(
          s
            ? {
                ...s,
                user: hydrateUser(
                  must(
                    users.find((u) => u.id === s.userId),
                    `user ${s.userId}`,
                  ),
                ),
                currentProgram: s.currentProgramId
                  ? (programs.find((p) => p.id === s.currentProgramId) ?? null)
                  : null,
                currentAcademicLevel: s.currentAcademicLevelId
                  ? (academicLevels.find((l) => l.id === s.currentAcademicLevelId) ?? null)
                  : null,
                currentClassGroup: s.currentClassGroupId
                  ? (classGroups.find((g) => g.id === s.currentClassGroupId) ?? null)
                  : null,
              }
            : null,
        );
      },
      create: ({
        data,
      }: {
        data: {
          userId: string;
          studentCode?: string;
          firstNameEn: string;
          middleNameEn?: string | null;
          lastNameEn: string;
          firstNameAm: string;
          middleNameAm?: string | null;
          lastNameAm: string;
          gender: Gender;
          dateOfBirth?: Date | null;
          phone?: string | null;
          email?: string | null;
          emergencyContactName?: string | null;
          emergencyContactPhone?: string | null;
          admissionDate: Date;
          currentProgramId?: string | null;
          currentAcademicLevelId?: string | null;
          currentClassGroupId?: string | null;
        };
      }) => {
        studentSeq += 1;
        const row = {
          id: randomUUID(),
          userId: data.userId,
          studentCode: data.studentCode ?? `EEGG-2026-${String(studentSeq).padStart(4, '0')}`,
          firstNameEn: data.firstNameEn,
          middleNameEn: data.middleNameEn ?? null,
          lastNameEn: data.lastNameEn,
          firstNameAm: data.firstNameAm,
          middleNameAm: data.middleNameAm ?? null,
          lastNameAm: data.lastNameAm,
          gender: data.gender,
          dateOfBirth: data.dateOfBirth ?? null,
          phone: data.phone ?? null,
          email: data.email ?? null,
          emergencyContactName: data.emergencyContactName ?? null,
          emergencyContactPhone: data.emergencyContactPhone ?? null,
          admissionDate: data.admissionDate,
          currentProgramId: data.currentProgramId ?? null,
          currentAcademicLevelId: data.currentAcademicLevelId ?? null,
          currentClassGroupId: data.currentClassGroupId ?? null,
          enrollmentStatus: StudentEnrollmentStatus.ACTIVE,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        students.push(row);
        return Promise.resolve({
          ...row,
          user: hydrateUser(
            must(
              users.find((u) => u.id === row.userId),
              `user ${row.userId}`,
            ),
          ),
          currentProgram: row.currentProgramId
            ? (programs.find((p) => p.id === row.currentProgramId) ?? null)
            : null,
          currentAcademicLevel: row.currentAcademicLevelId
            ? (academicLevels.find((l) => l.id === row.currentAcademicLevelId) ?? null)
            : null,
          currentClassGroup: row.currentClassGroupId
            ? (classGroups.find((g) => g.id === row.currentClassGroupId) ?? null)
            : null,
        });
      },
    },

    studentAcademicHistory: {
      create: ({ data }: { data: Omit<(typeof studentHistories)[number], 'id' | 'createdAt'> }) => {
        const row = { id: randomUUID(), ...data, createdAt: new Date() };
        studentHistories.push(row);
        return Promise.resolve(row);
      },
    },

    courseOffering: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const o = offerings.find((x) => x.id === where.id);
        return Promise.resolve(o ? attachOffering(o) : null);
      },
      findFirst: ({
        where,
      }: {
        where: {
          courseId?: string;
          semesterId?: string;
          classGroupId?: string;
          sectionCode?: string;
        };
      }) => {
        const o = offerings.find(
          (x) =>
            (where.courseId === undefined || x.courseId === where.courseId) &&
            (where.semesterId === undefined || x.semesterId === where.semesterId) &&
            (where.classGroupId === undefined || x.classGroupId === where.classGroupId) &&
            (where.sectionCode === undefined || x.sectionCode === where.sectionCode),
        );
        return Promise.resolve(o ? attachOffering(o) : null);
      },
      create: ({
        data,
      }: {
        data: {
          courseId: string;
          semesterId: string;
          classGroupId: string;
          sectionCode?: string;
          gradingPolicyVersionId?: string | null;
          maxCapacity?: number | null;
        };
      }) => {
        const row = {
          id: randomUUID(),
          courseId: data.courseId,
          semesterId: data.semesterId,
          classGroupId: data.classGroupId,
          sectionCode: data.sectionCode ?? 'A',
          gradingPolicyVersionId: data.gradingPolicyVersionId ?? null,
          maxCapacity: data.maxCapacity ?? null,
          status: 'ACTIVE',
          createdAt: new Date(),
        };
        offerings.push(row);
        return Promise.resolve(attachOffering(row));
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof offerings)[number]>;
      }) => {
        const o = must(
          offerings.find((x) => x.id === where.id),
          `offering ${where.id}`,
        );
        Object.assign(o, data);
        return Promise.resolve(attachOffering(o));
      },
    },

    teacherAssignment: {
      findFirst: ({
        where,
      }: {
        where: { teacherId?: string; courseOfferingId?: string; isActive?: boolean };
      }) => {
        const found = teacherAssignments.find(
          (a) =>
            (where.teacherId === undefined || a.teacherId === where.teacherId) &&
            (where.courseOfferingId === undefined ||
              a.courseOfferingId === where.courseOfferingId) &&
            (where.isActive === undefined || a.isActive === where.isActive),
        );
        if (!found) return Promise.resolve(null);
        const teacher = must(
          teachers.find((t) => t.id === found.teacherId),
          `teacher ${found.teacherId}`,
        );
        const off = must(
          offerings.find((o) => o.id === found.courseOfferingId),
          `offering ${found.courseOfferingId}`,
        );
        return Promise.resolve({ ...found, teacher, courseOffering: attachOffering(off) });
      },
      create: ({
        data,
      }: {
        data: {
          teacherId: string;
          courseOfferingId: string;
          assignmentRole?: string;
          assignedById: string;
        };
      }) => {
        const row = {
          id: randomUUID(),
          teacherId: data.teacherId,
          courseOfferingId: data.courseOfferingId,
          assignmentRole: data.assignmentRole ?? 'PRIMARY',
          isActive: true,
          assignedAt: new Date(),
          assignedById: data.assignedById,
        };
        teacherAssignments.push(row);
        const teacher = must(
          teachers.find((t) => t.id === row.teacherId),
          `teacher ${row.teacherId}`,
        );
        const off = must(
          offerings.find((o) => o.id === row.courseOfferingId),
          `offering ${row.courseOfferingId}`,
        );
        return Promise.resolve({ ...row, teacher, courseOffering: attachOffering(off) });
      },
    },

    enrollment: {
      findMany: ({
        where,
        skip,
        take,
      }: {
        where?: {
          id?: string | { in: string[] };
          courseOfferingId?: string;
          studentId?: string;
          status?: EnrollmentStatus;
        };
        skip?: number;
        take?: number;
      }) => {
        const idIn =
          where?.id && typeof where.id === 'object' && 'in' in where.id ? where.id.in : undefined;
        const idEq = typeof where?.id === 'string' ? where.id : undefined;
        const list = enrollments
          .filter(
            (e) =>
              (idEq === undefined || e.id === idEq) &&
              (idIn === undefined || idIn.includes(e.id)) &&
              (where?.courseOfferingId === undefined ||
                e.courseOfferingId === where.courseOfferingId) &&
              (where?.studentId === undefined || e.studentId === where.studentId) &&
              (where?.status === undefined || e.status === where.status),
          )
          .map((e) => {
            const st = must(
              students.find((s) => s.id === e.studentId),
              `student ${e.studentId}`,
            );
            const off = must(
              offerings.find((o) => o.id === e.courseOfferingId),
              `offering ${e.courseOfferingId}`,
            );
            return {
              ...e,
              student: st,
              courseOffering: attachOffering(off),
              attendanceRecords: attendanceRecords.filter((ar) => ar.enrollmentId === e.id),
              assessmentMarks: marks.filter((m) => m.enrollmentId === e.id),
              courseResult: courseResults.find((cr) => cr.enrollmentId === e.id) ?? null,
            };
          });
        return Promise.resolve(applyOrderAndSlice(list, skip, take));
      },
      count: ({ where }: { where?: { courseOfferingId?: string; status?: EnrollmentStatus } }) =>
        Promise.resolve(
          enrollments.filter(
            (e) =>
              (where?.courseOfferingId === undefined ||
                e.courseOfferingId === where.courseOfferingId) &&
              (where?.status === undefined || e.status === where.status),
          ).length,
        ),
      findFirst: ({ where }: { where: { studentId?: string; courseOfferingId?: string } }) =>
        Promise.resolve(
          enrollments.find(
            (e) =>
              (where.studentId === undefined || e.studentId === where.studentId) &&
              (where.courseOfferingId === undefined ||
                e.courseOfferingId === where.courseOfferingId),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: { studentId: string; courseOfferingId: string; enrolledById: string };
      }) => {
        const row = {
          id: randomUUID(),
          studentId: data.studentId,
          courseOfferingId: data.courseOfferingId,
          status: EnrollmentStatus.ENROLLED,
          enrolledAt: new Date(),
          enrolledById: data.enrolledById,
        };
        enrollments.push(row);
        const st = must(
          students.find((s) => s.id === row.studentId),
          `student ${row.studentId}`,
        );
        const off = must(
          offerings.find((o) => o.id === row.courseOfferingId),
          `offering ${row.courseOfferingId}`,
        );
        return Promise.resolve({ ...row, student: st, courseOffering: attachOffering(off) });
      },
    },

    attendanceSession: {
      findMany: ({ where }: { where: { courseOfferingId: string } }) =>
        Promise.resolve(
          attendanceSessions
            .filter((s) => s.courseOfferingId === where.courseOfferingId)
            .map((s) => ({
              ...s,
              conductedByTeacher: must(
                teachers.find((t) => t.id === s.conductedByTeacherId),
                `teacher ${s.conductedByTeacherId}`,
              ),
              records: attendanceRecords.filter((r) => r.attendanceSessionId === s.id),
              _count: {
                records: attendanceRecords.filter((r) => r.attendanceSessionId === s.id).length,
              },
            })),
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const s = attendanceSessions.find((x) => x.id === where.id);
        return Promise.resolve(
          s
            ? {
                ...s,
                conductedByTeacher: must(
                  teachers.find((t) => t.id === s.conductedByTeacherId),
                  `teacher ${s.conductedByTeacherId}`,
                ),
                records: attendanceRecords.filter((r) => r.attendanceSessionId === s.id),
                courseOffering: attachOffering(
                  must(
                    offerings.find((o) => o.id === s.courseOfferingId),
                    `offering ${s.courseOfferingId}`,
                  ),
                ),
              }
            : null,
        );
      },
      findFirst: ({
        where,
      }: {
        where: { courseOfferingId: string; sessionDate?: Date; sessionNumber?: number };
      }) =>
        Promise.resolve(
          attendanceSessions.find(
            (s) =>
              s.courseOfferingId === where.courseOfferingId &&
              (where.sessionDate === undefined ||
                s.sessionDate.toISOString().slice(0, 10) ===
                  where.sessionDate.toISOString().slice(0, 10)) &&
              (where.sessionNumber === undefined || s.sessionNumber === where.sessionNumber),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: {
          courseOfferingId: string;
          sessionDate: Date;
          sessionNumber?: number;
          startTime?: string | null;
          endTime?: string | null;
          topicEn?: string | null;
          topicAm?: string | null;
          conductedByTeacherId: string;
        };
      }) => {
        const row = {
          id: randomUUID(),
          courseOfferingId: data.courseOfferingId,
          sessionDate: data.sessionDate,
          sessionNumber: data.sessionNumber ?? 1,
          startTime: data.startTime ?? null,
          endTime: data.endTime ?? null,
          topicEn: data.topicEn ?? null,
          topicAm: data.topicAm ?? null,
          conductedByTeacherId: data.conductedByTeacherId,
          status: AttendanceSessionStatus.OPEN,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        attendanceSessions.push(row);
        return Promise.resolve({
          ...row,
          conductedByTeacher: must(
            teachers.find((t) => t.id === row.conductedByTeacherId),
            `teacher ${row.conductedByTeacherId}`,
          ),
          records: [],
          _count: { records: 0 },
        });
      },
    },

    attendanceRecord: {
      findMany: ({
        where,
      }: {
        where: {
          courseOfferingId?: string;
          attendanceSessionId?: string;
          enrollmentId?: string | { in: string[] };
        };
      }) => {
        const enrIn =
          where.enrollmentId && typeof where.enrollmentId === 'object' && 'in' in where.enrollmentId
            ? where.enrollmentId.in
            : undefined;
        const enrEq = typeof where.enrollmentId === 'string' ? where.enrollmentId : undefined;
        return Promise.resolve(
          attendanceRecords.filter(
            (r) =>
              (where.courseOfferingId === undefined ||
                r.courseOfferingId === where.courseOfferingId) &&
              (where.attendanceSessionId === undefined ||
                r.attendanceSessionId === where.attendanceSessionId) &&
              (enrEq === undefined || r.enrollmentId === enrEq) &&
              (enrIn === undefined || enrIn.includes(r.enrollmentId)),
          ),
        );
      },
      create: ({
        data,
      }: {
        data: Omit<(typeof attendanceRecords)[number], 'id' | 'recordedAt' | 'updatedAt'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          recordedAt: new Date(),
          updatedAt: new Date(),
        };
        attendanceRecords.push(created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof attendanceRecords)[number]>;
      }) => {
        const existing = must(
          attendanceRecords.find((r) => r.id === where.id),
          `attendanceRecord ${where.id}`,
        );
        Object.assign(existing, data, { updatedAt: new Date() });
        return Promise.resolve(existing);
      },
      upsert: ({
        where,
        create,
        update,
      }: {
        where: {
          enrollmentId_attendanceSessionId: { enrollmentId: string; attendanceSessionId: string };
        };
        create: Omit<(typeof attendanceRecords)[number], 'id' | 'recordedAt' | 'updatedAt'>;
        update: Partial<(typeof attendanceRecords)[number]>;
      }) => {
        const key = where.enrollmentId_attendanceSessionId;
        const existing = attendanceRecords.find(
          (r) =>
            r.enrollmentId === key.enrollmentId &&
            r.attendanceSessionId === key.attendanceSessionId,
        );
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return Promise.resolve(existing);
        }
        const created = {
          ...create,
          id: randomUUID(),
          recordedAt: new Date(),
          updatedAt: new Date(),
        };
        attendanceRecords.push(created);
        return Promise.resolve(created);
      },
    },

    assessmentCategory: {
      findMany: () => Promise.resolve(categories),
      findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          categories.find(
            (c) => (where.id && c.id === where.id) || (where.code && c.code === where.code),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: {
          code: string;
          nameEn: string;
          nameAm: string;
          defaultWeightPercentage: Prisma.Decimal;
        };
      }) => {
        const row = {
          id: randomUUID(),
          ...data,
          isActive: true,
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        categories.push(row);
        return Promise.resolve(row);
      },
    },

    assessment: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          assessments
            .filter(
              (a) =>
                where.courseOfferingId === undefined ||
                a.courseOfferingId === where.courseOfferingId,
            )
            .map((a) => ({
              ...a,
              category: must(
                categories.find((c) => c.id === a.categoryId),
                `cat ${a.categoryId}`,
              ),
              _count: {
                marks: marks.filter((m) => m.assessmentId === a.id).length,
              },
            })),
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const a = assessments.find((x) => x.id === where.id);
        return Promise.resolve(
          a
            ? {
                ...a,
                category: must(
                  categories.find((c) => c.id === a.categoryId),
                  `cat ${a.categoryId}`,
                ),
                _count: {
                  marks: marks.filter((m) => m.assessmentId === a.id).length,
                },
              }
            : null,
        );
      },
      create: ({
        data,
      }: {
        data: {
          courseOfferingId: string;
          categoryId: string;
          titleEn: string;
          titleAm: string | null;
          maxScore: Prisma.Decimal;
          assessmentDate?: Date | null;
          dueDate?: Date | null;
          sequenceOrder?: number;
          isPublishedToStudents?: boolean;
          createdByTeacherId: string;
        };
      }) => {
        const row = {
          id: randomUUID(),
          courseOfferingId: data.courseOfferingId,
          categoryId: data.categoryId,
          titleEn: data.titleEn,
          titleAm: data.titleAm ?? null,
          maxScore: data.maxScore,
          assessmentDate: data.assessmentDate ?? null,
          dueDate: data.dueDate ?? null,
          sequenceOrder: data.sequenceOrder ?? 1,
          isPublishedToStudents: data.isPublishedToStudents ?? false,
          isLocked: false,
          createdByTeacherId: data.createdByTeacherId,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        assessments.push(row);
        return Promise.resolve({
          ...row,
          category: must(
            categories.find((c) => c.id === row.categoryId),
            `cat ${row.categoryId}`,
          ),
          _count: { marks: 0 },
        });
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { courseOfferingId: string };
        data: { isLocked: boolean };
      }) => {
        let count = 0;
        for (const a of assessments) {
          if (a.courseOfferingId === where.courseOfferingId) {
            a.isLocked = data.isLocked;
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    studentAssessmentMark: {
      findMany: ({
        where,
      }: {
        where: {
          assessmentId?: string;
          courseOfferingId?: string;
          enrollmentId?: string | { in: string[] };
        };
      }) => {
        const enrIn =
          where.enrollmentId && typeof where.enrollmentId === 'object' && 'in' in where.enrollmentId
            ? where.enrollmentId.in
            : undefined;
        const enrEq = typeof where.enrollmentId === 'string' ? where.enrollmentId : undefined;
        return Promise.resolve(
          marks
            .filter(
              (m) =>
                (where.assessmentId === undefined || m.assessmentId === where.assessmentId) &&
                (where.courseOfferingId === undefined ||
                  m.courseOfferingId === where.courseOfferingId) &&
                (enrEq === undefined || m.enrollmentId === enrEq) &&
                (enrIn === undefined || enrIn.includes(m.enrollmentId)),
            )
            .map((m) => ({
              ...m,
              assessment: must(
                assessments.find((a) => a.id === m.assessmentId),
                `assessment ${m.assessmentId}`,
              ),
            })),
        );
      },
      create: ({
        data,
      }: {
        data: Omit<(typeof marks)[number], 'id' | 'enteredAt' | 'updatedAt' | 'version'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          version: 1,
          enteredAt: new Date(),
          updatedAt: new Date(),
        };
        marks.push(created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof marks)[number]>;
      }) => {
        const existing = must(
          marks.find((m) => m.id === where.id),
          `mark ${where.id}`,
        );
        Object.assign(existing, data, { updatedAt: new Date() });
        return Promise.resolve(existing);
      },
      upsert: ({
        where,
        create,
        update,
      }: {
        where: { enrollmentId_assessmentId: { enrollmentId: string; assessmentId: string } };
        create: Omit<(typeof marks)[number], 'id' | 'enteredAt' | 'updatedAt' | 'version'>;
        update: Partial<(typeof marks)[number]>;
      }) => {
        const key = where.enrollmentId_assessmentId;
        const existing = marks.find(
          (m) => m.enrollmentId === key.enrollmentId && m.assessmentId === key.assessmentId,
        );
        if (existing) {
          Object.assign(existing, {
            rawScore: update.rawScore ?? existing.rawScore,
            status: update.status ?? existing.status,
            remarks: update.remarks ?? existing.remarks,
            updatedById: update.updatedById ?? existing.updatedById,
            version: existing.version + 1,
            updatedAt: new Date(),
          });
          return Promise.resolve(existing);
        }
        const created = {
          ...create,
          id: randomUUID(),
          version: 1,
          enteredAt: new Date(),
          updatedAt: new Date(),
        };
        marks.push(created);
        return Promise.resolve(created);
      },
    },

    gradingPolicyVersion: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const pv = policyVersions.find((x) => x.id === where.id);
        return Promise.resolve(pv ? attachPolicyVersion(pv) : null);
      },
      findFirst: ({ where }: { where: { status?: PolicyVersionStatus } }) => {
        const pv = policyVersions.find(
          (x) => where.status === undefined || x.status === where.status,
        );
        return Promise.resolve(pv ? attachPolicyVersion(pv) : null);
      },
    },

    courseResult: {
      findMany: ({
        where,
      }: {
        where?: {
          courseOfferingId?: string;
          enrollment?: { studentId?: string };
          status?: CourseResultStatus;
        };
      }) =>
        Promise.resolve(
          courseResults
            .filter((cr) => {
              if (where?.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId)
                return false;
              if (where?.status && cr.status !== where.status) return false;
              if (where?.enrollment?.studentId) {
                const enr = enrollments.find((e) => e.id === cr.enrollmentId);
                if (!enr || enr.studentId !== where.enrollment.studentId) return false;
              }
              return true;
            })
            .map(attachCourseResult),
        ),
      findUnique: ({ where }: { where: { id?: string; enrollmentId?: string } }) => {
        const found = courseResults.find(
          (cr) =>
            (where.id !== undefined && cr.id === where.id) ||
            (where.enrollmentId !== undefined && cr.enrollmentId === where.enrollmentId),
        );
        return Promise.resolve(found ? attachCourseResult(found) : null);
      },
      findFirst: ({
        where,
      }: {
        where: {
          enrollmentId?: string;
          courseOfferingId?: string;
          status?: CourseResultStatus;
          enrollment?: { studentId?: string };
        };
      }) => {
        const found = courseResults.find((cr) => {
          if (where.enrollmentId && cr.enrollmentId !== where.enrollmentId) return false;
          if (where.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId)
            return false;
          if (where.status && cr.status !== where.status) return false;
          if (where.enrollment?.studentId) {
            const enr = enrollments.find((e) => e.id === cr.enrollmentId);
            if (!enr || enr.studentId !== where.enrollment.studentId) return false;
          }
          return true;
        });
        return Promise.resolve(found ? attachCourseResult(found) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<
          (typeof courseResults)[number],
          | 'id'
          | 'version'
          | 'revisionNumber'
          | 'publishedAt'
          | 'createdAt'
          | 'updatedAt'
          | 'latestSubmissionId'
          | 'publishedById'
        > & {
          latestSubmissionId?: string | null;
          publishedAt?: Date | null;
          publishedById?: string | null;
        };
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          latestSubmissionId: data.latestSubmissionId ?? null,
          publishedById: data.publishedById ?? null,
          publishedAt: data.publishedAt ?? null,
          revisionNumber: 1,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        courseResults.push(created);
        return Promise.resolve(attachCourseResult(created));
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof courseResults)[number]>;
      }) => {
        const found = must(
          courseResults.find((cr) => cr.id === where.id),
          `courseResult ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachCourseResult(found));
      },
      upsert: ({
        where,
        create,
        update,
      }: {
        where: { enrollmentId: string };
        create: Omit<
          (typeof courseResults)[number],
          'id' | 'createdAt' | 'updatedAt' | 'version' | 'revisionNumber'
        > & {
          version?: number;
          revisionNumber?: number;
        };
        update: Partial<(typeof courseResults)[number]>;
      }) => {
        const existing = courseResults.find((cr) => cr.enrollmentId === where.enrollmentId);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return Promise.resolve(attachCourseResult(existing));
        }
        const created = {
          ...create,
          id: randomUUID(),
          version: create.version ?? 1,
          revisionNumber: create.revisionNumber ?? 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        courseResults.push(created);
        return Promise.resolve(attachCourseResult(created));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { courseOfferingId?: string; latestSubmissionId?: string };
        data: Partial<(typeof courseResults)[number]>;
      }) => {
        let count = 0;
        for (const cr of courseResults) {
          if (where.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId) continue;
          if (where.latestSubmissionId && cr.latestSubmissionId !== where.latestSubmissionId)
            continue;
          Object.assign(cr, data, { updatedAt: new Date() });
          count++;
        }
        return Promise.resolve({ count });
      },
    },

    resultSubmission: {
      findMany: ({ where }: { where?: { courseOfferingId?: string } }) =>
        Promise.resolve(
          resultSubmissions
            .filter(
              (s) => !where?.courseOfferingId || s.courseOfferingId === where.courseOfferingId,
            )
            .map(attachSubmission),
        ),
      count: ({ where }: { where?: { courseOfferingId?: string } }) =>
        Promise.resolve(
          resultSubmissions.filter(
            (s) => !where?.courseOfferingId || s.courseOfferingId === where.courseOfferingId,
          ).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = resultSubmissions.find((s) => s.id === where.id);
        return Promise.resolve(found ? attachSubmission(found) : null);
      },
      findFirst: ({
        where,
      }: {
        where: { courseOfferingId: string; status?: { in?: SubmissionStatus[] } };
      }) => {
        const list = resultSubmissions
          .filter(
            (s) =>
              s.courseOfferingId === where.courseOfferingId &&
              (!where.status?.in || where.status.in.includes(s.status)),
          )
          .sort((a, b) => b.submissionNumber - a.submissionNumber);
        return Promise.resolve(list[0] ? attachSubmission(list[0]) : null);
      },
      create: ({
        data,
      }: {
        data: {
          courseOfferingId: string;
          gradingPolicyVersionId: string;
          submissionNumber: number;
          status: SubmissionStatus;
          submittedByTeacherId: string | null;
          submittedAt: Date | null;
          snapshotHash: string | null;
        };
      }) => {
        if (
          resultSubmissions.some(
            (s) =>
              s.courseOfferingId === data.courseOfferingId &&
              (s.status === SubmissionStatus.SUBMITTED || s.status === SubmissionStatus.APPROVED),
          )
        ) {
          return Promise.reject(makeUniqueError());
        }
        const created = {
          id: randomUUID(),
          courseOfferingId: data.courseOfferingId,
          gradingPolicyVersionId: data.gradingPolicyVersionId,
          submissionNumber: data.submissionNumber,
          status: data.status,
          submittedByTeacherId: data.submittedByTeacherId,
          submittedAt: data.submittedAt,
          reviewedByAdminId: null,
          reviewedAt: null,
          rejectionReason: null,
          approvedAt: null,
          publishedByAdminId: null,
          publishedAt: null,
          snapshotHash: data.snapshotHash,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        resultSubmissions.push(created);
        return Promise.resolve(attachSubmission(created));
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof resultSubmissions)[number]>;
      }) => {
        const found = must(
          resultSubmissions.find((s) => s.id === where.id),
          `submission ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachSubmission(found));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { courseOfferingId?: string; status?: { in?: SubmissionStatus[] } };
        data: Partial<(typeof resultSubmissions)[number]>;
      }) => {
        let count = 0;
        for (const s of resultSubmissions) {
          if (where.courseOfferingId && s.courseOfferingId !== where.courseOfferingId) continue;
          if (where.status?.in && !where.status.in.includes(s.status)) continue;
          Object.assign(s, data, { updatedAt: new Date() });
          count++;
        }
        return Promise.resolve({ count });
      },
    },

    resultSubmissionItem: {
      findMany: ({ where }: { where: { resultSubmissionId: string } }) =>
        Promise.resolve(
          submissionItems
            .filter((i) => i.resultSubmissionId === where.resultSubmissionId)
            .map((i) => {
              const enr = must(
                enrollments.find((e) => e.id === i.enrollmentId),
                `enr ${i.enrollmentId}`,
              );
              const st = must(
                students.find((s) => s.id === enr.studentId),
                `student ${enr.studentId}`,
              );
              const cr = courseResults.find((c) => c.id === i.courseResultId);
              return {
                ...i,
                enrollment: { ...enr, student: st },
                courseResult: {
                  revisions: resultRevisions
                    .filter((r) => r.courseResultId === (cr?.id ?? i.courseResultId))
                    .sort((a, b) => b.revisionNumber - a.revisionNumber),
                },
              };
            }),
        ),
      create: ({ data }: { data: Omit<(typeof submissionItems)[number], 'id' | 'createdAt'> }) => {
        const created = { ...data, id: randomUUID(), createdAt: new Date() };
        submissionItems.push(created);
        return Promise.resolve(created);
      },
      createMany: ({
        data,
      }: {
        data: Array<Omit<(typeof submissionItems)[number], 'id' | 'createdAt'>>;
      }) => {
        for (const item of data) {
          submissionItems.push({ ...item, id: randomUUID(), createdAt: new Date() });
        }
        return Promise.resolve({ count: data.length });
      },
    },

    resultRevision: {
      findMany: ({ where }: { where?: { courseResultId?: string } }) =>
        Promise.resolve(
          resultRevisions.filter(
            (r) => !where?.courseResultId || r.courseResultId === where.courseResultId,
          ),
        ),
      findFirst: ({ where }: { where: { courseResultId: string; revisionNumber?: number } }) =>
        Promise.resolve(
          resultRevisions.find(
            (r) =>
              r.courseResultId === where.courseResultId &&
              (where.revisionNumber === undefined || r.revisionNumber === where.revisionNumber),
          ) ?? null,
        ),
      create: ({ data }: { data: Omit<(typeof resultRevisions)[number], 'id' | 'createdAt'> }) => {
        const created = { ...data, id: randomUUID(), createdAt: new Date() };
        resultRevisions.push(created);
        return Promise.resolve(created);
      },
    },

    certificateTemplate: {
      findMany: () => Promise.resolve(templates),
      findUnique: ({ where }: { where: { id?: string; code?: string } }) =>
        Promise.resolve(
          templates.find(
            (t) => (where.id && t.id === where.id) || (where.code && t.code === where.code),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: Omit<(typeof templates)[number], 'id' | 'createdAt' | 'updatedAt' | 'isActive'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        templates.push(created);
        return Promise.resolve(created);
      },
    },

    certificate: {
      findMany: ({ where }: { where?: { studentId?: string } }) =>
        Promise.resolve(
          certificates
            .filter((c) => !where?.studentId || c.studentId === where.studentId)
            .map(attachCertificate),
        ),
      count: () => Promise.resolve(certificates.length),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = certificates.find((c) => c.id === where.id);
        return Promise.resolve(found ? attachCertificate(found) : null);
      },
      findFirst: ({
        where,
      }: {
        where: { OR?: Array<{ verificationToken?: string; certificateNumber?: string }> };
      }) => {
        const found = certificates.find((c) =>
          where.OR?.some(
            (cond) =>
              (cond.verificationToken && c.verificationToken === cond.verificationToken) ||
              (cond.certificateNumber && c.certificateNumber === cond.certificateNumber),
          ),
        );
        return Promise.resolve(found ? attachCertificate(found) : null);
      },
      create: ({ data }: { data: Omit<(typeof certificates)[number], 'id' | 'createdAt'> }) => {
        certSeq += 1;
        const created = {
          ...data,
          certificateNumber:
            data.certificateNumber || `CERT-2026-${String(certSeq).padStart(4, '0')}`,
          id: randomUUID(),
          createdAt: new Date(),
        };
        certificates.push(created);
        return Promise.resolve(attachCertificate(created));
      },
    },

    notification: {
      findMany: ({ where }: { where?: { userId?: string } }) =>
        Promise.resolve(notifications.filter((n) => !where?.userId || n.userId === where.userId)),
      count: ({ where }: { where?: { userId?: string; isRead?: boolean } }) =>
        Promise.resolve(
          notifications.filter(
            (n) =>
              (!where?.userId || n.userId === where.userId) &&
              (where?.isRead === undefined || n.isRead === where.isRead),
          ).length,
        ),
      create: ({
        data,
      }: {
        data: Omit<(typeof notifications)[number], 'id' | 'createdAt' | 'isRead'>;
      }) => {
        const created = { ...data, id: randomUUID(), isRead: false, createdAt: new Date() };
        notifications.push(created);
        return Promise.resolve(created);
      },
      createMany: ({
        data,
      }: {
        data: Array<Omit<(typeof notifications)[number], 'id' | 'createdAt' | 'isRead'>>;
      }) => {
        for (const item of data) {
          notifications.push({ ...item, id: randomUUID(), isRead: false, createdAt: new Date() });
        }
        return Promise.resolve({ count: data.length });
      },
    },

    auditLog: {
      create: ({ data }: { data: Omit<(typeof auditLogs)[number], 'id' | 'createdAt'> }) => {
        const row = { ...data, id: randomUUID(), createdAt: new Date() };
        auditLogs.push(row);
        return Promise.resolve(row);
      },
    },

    seedFoundation: async () => {
      const adminRole = must(
        roles.find((r) => r.code === 'SUPER_ADMIN'),
        'SUPER_ADMIN role',
      );
      const adminPasswordHash = await hashPassword('AdminPass123');
      const adminUserId = randomUUID();
      users.push({
        id: adminUserId,
        roleId: adminRole.id,
        phone: '+251911999000',
        email: 'admin@eegg.org',
        username: 'admin.phase11',
        passwordHash: adminPasswordHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      });

      const catQuizId = randomUUID();
      categories.push({
        id: catQuizId,
        code: 'EXAM',
        nameEn: 'Course Assessment',
        nameAm: 'የኮርስ ምዘና',
        defaultWeightPercentage: new Prisma.Decimal('90.00'),
        isActive: true,
        isArchived: false,
        archivedAt: null,
        createdAt: new Date(),
      });

      const policyId = randomUUID();
      const policyVersionId = randomUUID();
      gradingPolicies.push({
        id: policyId,
        code: 'E2E-STD-2026',
        nameEn: 'Standard 90/10 Policy',
        nameAm: 'መደበኛ የውጤት ፖሊሲ',
        description: '90% Assessment + 10% Attendance',
        scopeType: GradingScopeType.INSTITUTION,
        scopeId: null,
        isActive: true,
        createdById: adminUserId,
        createdAt: new Date(),
      });
      policyVersions.push({
        id: policyVersionId,
        gradingPolicyId: policyId,
        versionNumber: 1,
        status: PolicyVersionStatus.ACTIVE,
        requireWeightsSumTo100: true,
        roundingMode: RoundingMode.HALF_UP,
        roundingPrecision: 2,
        missingMarkRule: MissingMarkRule.ZERO,
        passThresholdPercentage: new Prisma.Decimal('50.00'),
        attendanceEnabled: true,
        attendanceWeightPercentage: new Prisma.Decimal('10.00'),
        attendanceMinRequiredPercentage: new Prisma.Decimal('75.00'),
        attendanceExcusedAsPresent: true,
        attendanceLateWeight: new Prisma.Decimal('0.50'),
        gpaScaleEnabled: true,
        gpaScaleMax: new Prisma.Decimal('4.00'),
        createdById: adminUserId,
        activatedById: adminUserId,
        activatedAt: new Date(),
        createdAt: new Date(),
      });
      assessmentWeights.push({
        id: randomUUID(),
        gradingPolicyVersionId: policyVersionId,
        categoryId: catQuizId,
        weightPercentage: new Prisma.Decimal('90.00'),
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      });
      gradeScales.push(
        {
          id: randomUUID(),
          gradingPolicyVersionId: policyVersionId,
          letterGrade: 'A',
          labelEn: 'Excellent',
          labelAm: 'እጅግ በጣም ጥሩ',
          minPercentage: new Prisma.Decimal('90.00'),
          maxPercentage: new Prisma.Decimal('100.00'),
          gradePoints: new Prisma.Decimal('4.00'),
          isPassing: true,
          sequenceOrder: 1,
        },
        {
          id: randomUUID(),
          gradingPolicyVersionId: policyVersionId,
          letterGrade: 'B',
          labelEn: 'Very Good',
          labelAm: 'በጣም ጥሩ',
          minPercentage: new Prisma.Decimal('75.00'),
          maxPercentage: new Prisma.Decimal('89.99'),
          gradePoints: new Prisma.Decimal('3.00'),
          isPassing: true,
          sequenceOrder: 2,
        },
        {
          id: randomUUID(),
          gradingPolicyVersionId: policyVersionId,
          letterGrade: 'F',
          labelEn: 'Fail',
          labelAm: 'ያላለፈ',
          minPercentage: new Prisma.Decimal('0.00'),
          maxPercentage: new Prisma.Decimal('74.99'),
          gradePoints: new Prisma.Decimal('0.00'),
          isPassing: false,
          sequenceOrder: 3,
        },
      );

      return { adminUserId, catQuizId, policyVersionId };
    },
  };

  return db;
}

describe('Phase 11 — Security Hardening & Full 20-Step Academic Lifecycle (e2e)', () => {
  let app: INestApplication<App>;
  const prismaMock = createPhase11PrismaMock();
  let catQuizId = '';
  let policyVersionId = '';

  beforeAll(async () => {
    const seeded = await prismaMock.seedFoundation();
    catQuizId = seeded.catQuizId;
    policyVersionId = seeded.policyVersionId;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>();
    app.enableShutdownHooks();
    app.use(cookieParser());
    app.use(
      helmet({
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        frameguard: { action: 'deny' },
        referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
        noSniff: true,
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'"],
            imgSrc: ["'self'", 'data:', 'blob:'],
            fontSrc: ["'self'", 'data:'],
            objectSrc: ["'none'"],
            frameAncestors: ["'none'"],
            baseUri: ["'self'"],
          },
        },
      }),
    );
    app.setGlobalPrefix('api/v1');
    app.use(
      '/api/v1',
      (
        _req: unknown,
        res: { setHeader: (name: string, value: string) => void },
        next: () => void,
      ) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
      },
    );
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces production Helmet CSP/no-store security headers and rejects mass-assignment payloads', async () => {
    const healthRes = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(healthRes.headers['cache-control']).toBe('no-store');
    expect(healthRes.headers['content-security-policy']).toContain("default-src 'self'");
    expect(healthRes.headers['content-security-policy']).toContain("frame-ancestors 'none'");

    await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        identifier: 'admin.phase11',
        password: 'AdminPass123',
        role: 'SUPER_ADMIN',
        tokenVersion: 99,
      })
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/course-offerings/not-a-valid-uuid/results')
      .expect(401);
  });

  it('executes the full 20-step acceptance lifecycle from admin setup to public verification without PII leaks', async () => {
    // Step 1: Super Admin logs in
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.11.0.1')
      .send({ identifier: 'admin.phase11', password: 'AdminPass123' })
      .expect(200);
    const adminToken = (adminLogin.body as { accessToken: string }).accessToken;
    expect(adminLogin.headers['cache-control']).toBe('no-store');

    // Step 2 & 3: Structure setup (Department -> Program -> Level -> Year -> Semester -> ClassGroup -> Course -> Offering)
    const deptRes = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'THEO-11', nameEn: 'Sacred Theology', nameAm: 'ትምህርተ ሃይማኖት' })
      .expect(201);
    const dept = deptRes.body as DepartmentDto;

    const progRes = await request(app.getHttpServer())
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        departmentId: dept.id,
        code: 'DIP-11',
        nameEn: 'Regular Diploma',
        nameAm: 'መደበኛ ዲፕሎማ',
        durationYears: 3,
      })
      .expect(201);
    const prog = progRes.body as ProgramDto;

    const lvlRes = await request(app.getHttpServer())
      .post('/api/v1/academic-levels')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        programId: prog.id,
        code: 'YEAR-1',
        nameEn: 'Year 1',
        nameAm: '፩ኛ ዓመት',
        sequenceOrder: 1,
      })
      .expect(201);
    const lvl = lvlRes.body as AcademicLevelDto;

    const yrRes = await request(app.getHttpServer())
      .post('/api/v1/academic-years')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: '2026',
        nameEn: '2026 EC',
        nameAm: '፳፻፲፰ ዓ.ም',
        startDate: '2026-09-11',
        endDate: '2027-07-05',
      })
      .expect(201);
    const year = yrRes.body as AcademicYearDto;

    await request(app.getHttpServer())
      .post(`/api/v1/academic-years/${year.id}/set-current`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const semRes = await request(app.getHttpServer())
      .post('/api/v1/semesters')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        academicYearId: year.id,
        code: 'SEM-1',
        nameEn: 'Semester I',
        nameAm: 'መንፈቀ ዓመት ፩',
        sequenceOrder: 1,
        startDate: '2026-09-15',
        endDate: '2027-01-30',
      })
      .expect(201);
    const semester = semRes.body as SemesterDto;

    const grpRes = await request(app.getHttpServer())
      .post('/api/v1/class-groups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        academicYearId: year.id,
        programId: prog.id,
        academicLevelId: lvl.id,
        code: 'GRP-A',
        nameEn: 'Section A',
        nameAm: 'ክፍል ሀ',
        capacity: 40,
      })
      .expect(201);
    const group = grpRes.body as ClassGroupDto;

    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        departmentId: dept.id,
        programId: prog.id,
        code: 'GEZ-101',
        titleEn: 'Geez Grammar I',
        titleAm: 'ሰዋስው ግዕዝ ፩',
        creditHours: '3',
      })
      .expect(201);
    const course = courseRes.body as CourseDto;

    const offRes = await request(app.getHttpServer())
      .post('/api/v1/course-offerings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        courseId: course.id,
        semesterId: semester.id,
        classGroupId: group.id,
        sectionCode: 'A',
        gradingPolicyVersionId: policyVersionId,
      })
      .expect(201);
    const offering = offRes.body as CourseOfferingDto;

    // Step 4 & 5: Provision Teacher & Student with auto IDs & activation codes
    const tchRes = await request(app.getHttpServer())
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Deacon',
        titleAm: 'ዲያቆን',
        firstNameEn: 'Dawit',
        lastNameEn: 'Tadesse',
        firstNameAm: 'ዳዊት',
        lastNameAm: 'ታደሰ',
        departmentId: dept.id,
        phone: '+251911220001',
      })
      .expect(201);
    const tchBody = tchRes.body as CreateTeacherWithActivationResponse;
    expect(tchBody.teacher.teacherCode).toMatch(/^TCH-\d{4}-\d{4}$/);

    const stuRes = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstNameEn: 'Lidya',
        lastNameEn: 'Tesfaye',
        firstNameAm: 'ልድያ',
        lastNameAm: 'ተስፋዬ',
        gender: 'FEMALE',
        phone: '+251911220002',
        email: 'lidya.sensitive@eegg.org',
        admissionDate: '2026-09-12',
        programId: prog.id,
        academicLevelId: lvl.id,
        classGroupId: group.id,
        academicYearId: year.id,
      })
      .expect(201);
    const stuBody = stuRes.body as CreateStudentWithActivationResponse;
    expect(stuBody.student.studentCode).toMatch(/^EEGG-\d{4}-\d{4}$/);

    // Step 6: Activate Teacher & Student accounts + Admin password reset flow
    await request(app.getHttpServer())
      .post('/api/v1/auth/activate')
      .send({
        identifier: '+251911220001',
        activationCode: tchBody.activationCode,
        newPassword: 'TeacherPass123!',
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/activate')
      .send({
        identifier: '+251911220002',
        activationCode: stuBody.activationCode,
        newPassword: 'InitialPass123!',
      })
      .expect(200);

    const resetTokenRes = await request(app.getHttpServer())
      .post(`/api/v1/users/${stuBody.student.userId}/password-reset-token`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const resetToken = (resetTokenRes.body as { resetToken: string }).resetToken;

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset-complete')
      .send({
        identifier: '+251911220002',
        resetToken,
        newPassword: 'StudentFinalPass123!',
      })
      .expect(200);

    const tchLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.11.0.2')
      .send({ identifier: '+251911220001', password: 'TeacherPass123!' })
      .expect(200);
    const teacherToken = (tchLogin.body as { accessToken: string }).accessToken;

    const stuLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', '10.11.0.3')
      .send({ identifier: '+251911220002', password: 'StudentFinalPass123!' })
      .expect(200);
    const studentToken = (stuLogin.body as { accessToken: string }).accessToken;

    // Step 7 & 8: Teacher Assignment & Student Enrollment
    await request(app.getHttpServer())
      .post('/api/v1/teacher-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        teacherId: tchBody.teacher.id,
        courseOfferingId: offering.id,
        assignmentRole: 'PRIMARY',
      })
      .expect(201);

    const enrRes = await request(app.getHttpServer())
      .post('/api/v1/enrollments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        studentId: stuBody.student.id,
        courseOfferingId: offering.id,
      })
      .expect(201);
    const enrollmentId = (enrRes.body as { id: string }).id;

    // Step 9 & 10: Attendance Session + Bulk Attendance PRESENT
    const sessRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering.id}/attendance-sessions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        sessionDate: '2026-10-01',
        sessionNumber: 1,
        topicEn: 'Geez Alphabet Overview',
        topicAm: 'የግዕዝ ፊደላት',
      })
      .expect(201);
    const sessionId = (sessRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .put(`/api/v1/attendance-sessions/${sessionId}/records/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        records: [{ enrollmentId, status: 'PRESENT' }],
      })
      .expect(200);

    // Step 11: Assessment Creation & Initial Mark Entry (70/100 => 63 + 10 attendance = 73% F under test scale)
    const assessRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering.id}/assessments`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        categoryId: catQuizId,
        titleEn: 'Comprehensive Final',
        titleAm: 'ጠቅላላ የመጨረሻ ፈተና',
        maxScore: 100,
        sequenceOrder: 1,
      })
      .expect(201);
    const assessmentId = (assessRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessmentId}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        marks: [{ enrollmentId, status: 'GRADED', rawScore: 70 }],
      })
      .expect(200);

    // Step 12 & 13: Calculate Preview -> Submit #1 (assessments locked) -> Student still sees []
    const previewRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering.id}/results/calculate-preview`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect((previewRes.body as OfferingResultsOverviewDto).results[0]?.status).toBe('DRAFT');

    const sub1Res = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering.id}/results/submit`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(201);
    const sub1Id = (sub1Res.body as ResultSubmissionDetailDto).submission.id;

    const draftStudentView = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect(draftStudentView.body as StudentPublishedResultDto[]).toEqual([]);

    // Step 14: Super Admin rejects submission #1 -> Assessments unlocked -> Teacher updates mark to 92 (92.80% A) & resubmits
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub1Id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rejectionReason: 'Recheck paper question 4 tally' })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessmentId}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        marks: [{ enrollmentId, status: 'GRADED', rawScore: 92 }],
      })
      .expect(200);

    const sub2Res = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering.id}/results/submit`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(201);
    const sub2Detail = sub2Res.body as ResultSubmissionDetailDto;
    expect(sub2Detail.submission.submissionNumber).toBe(2);

    // Step 15 & 16: Super Admin approves & publishes -> Student receives notification and views PUBLISHED result
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const publishedView = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    const pubResults = publishedView.body as StudentPublishedResultDto[];
    expect(pubResults).toHaveLength(1);
    expect(pubResults[0]?.letterGrade).toBe('A');
    expect(Number(pubResults[0]?.finalNumericScore)).toBe(92.8);

    // Step 17: Student downloads bilingual transcript PDF with embedded NotoSansEthiopic font
    const transcriptRes = await request(app.getHttpServer())
      .get('/api/v1/me/transcript/pdf')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    const transcriptBuf = transcriptRes.body as Buffer;
    expect(transcriptBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(transcriptBuf.toString('latin1')).toContain('NotoSansEthiopic');

    // Step 18, 19 & 20: Certificate Issuance -> Student Download -> PII-minimized Public Verification
    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/certificate-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'GEZ-COMP-2026',
        nameEn: 'Course Completion',
        nameAm: 'የኮርስ ማጠናቀቂያ',
        templateType: 'COURSE_COMPLETION',
        headerTextEn: 'Official Completion Certificate',
        headerTextAm: 'የትምህርት ማጠናቀቂያ የምስክር ወረቀት',
        bodyTemplateEn: 'Awarded to {{studentNameEn}} for completing {{courseTitleEn}}.',
        bodyTemplateAm: '{{studentNameAm}} {{courseTitleAm}} በብቃት አጠናቀዋል።',
        signatoryTitleEn: 'Coordinator',
        signatoryTitleAm: 'ዋና አስተባባሪ',
      })
      .expect(201);
    const tpl = tplRes.body as CertificateTemplateDto;

    const certRes = await request(app.getHttpServer())
      .post('/api/v1/certificates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        studentId: stuBody.student.id,
        templateId: tpl.id,
        courseOfferingId: offering.id,
      })
      .expect(201);
    const cert = certRes.body as IssuedCertificateAdminDto;
    expect(cert.certificateNumber).toBe('CERT-2026-0001');

    const ownCertPdf = await request(app.getHttpServer())
      .get(`/api/v1/me/certificates/${cert.id}/pdf`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(200);
    expect((ownCertPdf.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const verifyRes = await request(app.getHttpServer())
      .get(`/api/v1/public/certificates/verify/${cert.verificationToken}`)
      .expect(200);
    const verified = verifyRes.body as PublicCertificateVerificationDto;
    expect(verified.found).toBe(true);
    expect(verified.status).toBe('ISSUED');
    expect(verified.certificateNumber).toBe('CERT-2026-0001');
    expect(verified.holderNameEn).toContain('Lidya');
    const serialized = JSON.stringify(verifyRes.body);
    expect(serialized).not.toContain('+251911220002');
    expect(serialized).not.toContain('lidya.sensitive@eegg.org');
  });
});
