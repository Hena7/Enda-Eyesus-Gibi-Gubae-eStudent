import type {
  CourseResultDto,
  OfferingResultsOverviewDto,
  PaginatedResponse,
  ResultSubmissionDetailDto,
  ResultSubmissionSummaryDto,
  StudentPublishedResultDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type AttendanceStatus,
  type CourseResultStatus,
  GradingScopeType,
  MarkStatus,
  MissingMarkRule,
  type NotificationType,
  PolicyVersionStatus,
  Prisma,
  RoundingMode,
  SubmissionStatus,
  UserStatus,
  type RoleCode,
} from '@prisma/client';
import cookieParser from 'cookie-parser';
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

interface MemTeacher {
  id: string;
  userId: string;
  teacherCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  employmentStatus: string;
}

interface MemStudent {
  id: string;
  userId: string;
  studentCode: string;
  firstNameEn: string;
  lastNameEn: string;
  firstNameAm: string;
  lastNameAm: string;
  enrollmentStatus: string;
}

interface MemOffering {
  id: string;
  courseId: string;
  semesterId: string;
  classGroupId: string;
  sectionCode: string;
  gradingPolicyVersionId: string | null;
  status: string;
  course: { id: string; code: string; titleEn: string; titleAm: string };
  semester: { nameEn: string; nameAm: string };
  classGroup: { programId: string; nameEn: string; nameAm: string };
}

interface MemEnrollment {
  id: string;
  studentId: string;
  courseOfferingId: string;
  status: string;
}

interface MemCategory {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  isActive: boolean;
  isArchived: boolean;
}

interface MemAssessment {
  id: string;
  courseOfferingId: string;
  categoryId: string;
  titleEn: string;
  titleAm: string | null;
  maxScore: Prisma.Decimal;
  sequenceOrder: number;
  isPublishedToStudents: boolean;
  isLocked: boolean;
  createdByTeacherId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface MemMark {
  id: string;
  courseOfferingId: string;
  enrollmentId: string;
  assessmentId: string;
  rawScore: Prisma.Decimal | null;
  status: MarkStatus;
  remarks: string | null;
  enteredById: string;
  updatedById: string;
  version: number;
  enteredAt: Date;
  updatedAt: Date;
}

interface MemPolicy {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  scopeType: GradingScopeType;
  programId: string | null;
  courseId: string | null;
  isActive: boolean;
}

interface MemPolicyVersion {
  id: string;
  policyId: string;
  version: number;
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
  isImmutable: boolean;
  activatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MemWeight {
  id: string;
  policyVersionId: string;
  categoryId: string;
  weightPercentage: Prisma.Decimal;
  minAssessmentsCount: number;
  dropLowestCount: number;
}

interface MemScale {
  id: string;
  policyVersionId: string;
  letterGrade: string;
  labelEn: string | null;
  labelAm: string | null;
  minPercentage: Prisma.Decimal;
  maxPercentage: Prisma.Decimal;
  gradePoints: Prisma.Decimal | null;
  isPassing: boolean;
  sequenceOrder: number;
}

interface MemCourseResult {
  id: string;
  enrollmentId: string;
  courseOfferingId: string;
  gradingPolicyVersionId: string;
  latestSubmissionId: string | null;
  status: CourseResultStatus;
  attendancePercentage: Prisma.Decimal | null;
  attendanceScore: Prisma.Decimal | null;
  weightedAssessmentScore: Prisma.Decimal;
  finalNumericScore: Prisma.Decimal;
  letterGrade: string;
  gradePoints: Prisma.Decimal | null;
  isPassed: boolean;
  calculationBreakdownJson: unknown;
  isLocked: boolean;
  publishedAt: Date | null;
  revisionNumber: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MemResultSubmission {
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
}

interface MemSubmissionItem {
  id: string;
  resultSubmissionId: string;
  enrollmentId: string;
  courseResultId: string;
  frozenAssessmentMarksJson: unknown;
  attendancePercentage: Prisma.Decimal | null;
  finalNumericScore: Prisma.Decimal;
  letterGrade: string;
  gradePoints: Prisma.Decimal | null;
  isPassed: boolean;
  calculationBreakdownJson: unknown;
  createdAt: Date;
}

interface MemRevision {
  id: string;
  courseResultId: string;
  enrollmentId: string;
  revisionNumber: number;
  gradingPolicyVersionId: string;
  previousScore: Prisma.Decimal | null;
  newScore: Prisma.Decimal;
  previousLetterGrade: string | null;
  newLetterGrade: string;
  previousIsPassed: boolean | null;
  newIsPassed: boolean;
  previousBreakdownJson: unknown;
  newBreakdownJson: unknown;
  reason: string;
  requestedById: string;
  approvedById: string | null;
  createdAt: Date;
}

interface MemNotification {
  id: string;
  userId: string;
  type: NotificationType;
  titleEn: string;
  titleAm: string;
  messageEn: string;
  messageAm: string;
  referenceType: string | null;
  referenceId: string | null;
  createdAt: Date;
}

interface LoginResponseBody {
  accessToken: string;
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing test fixture: ${label}`);
  return value;
}

function makeUniqueError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.3',
  });
}

function createPhase7PrismaMock() {
  const roles: Array<{ id: string; code: RoleCode; permissions: string[] }> = [
    { id: randomUUID(), code: 'SUPER_ADMIN', permissions: ['users:manage', 'settings:manage'] },
    {
      id: randomUUID(),
      code: 'TEACHER',
      permissions: ['attendance:write', 'assessments:manage', 'marks:write', 'reports:course'],
    },
    { id: randomUUID(), code: 'STUDENT', permissions: ['student_portal:read_self'] },
  ];

  const users: MemUser[] = [];
  const teachers: MemTeacher[] = [];
  const students: MemStudent[] = [];
  const offerings: MemOffering[] = [];
  const teacherAssignments: Array<{
    id: string;
    teacherId: string;
    courseOfferingId: string;
    isActive: boolean;
  }> = [];
  const enrollments: MemEnrollment[] = [];
  const categories: MemCategory[] = [];
  const assessments: MemAssessment[] = [];
  const marks: MemMark[] = [];
  const attendanceRecords: Array<{
    enrollmentId: string;
    courseOfferingId: string;
    status: AttendanceStatus;
  }> = [];
  const policies: MemPolicy[] = [];
  const versions: MemPolicyVersion[] = [];
  const weights: MemWeight[] = [];
  const scales: MemScale[] = [];
  const courseResults: MemCourseResult[] = [];
  const resultSubmissions: MemResultSubmission[] = [];
  const submissionItems: MemSubmissionItem[] = [];
  const resultRevisions: MemRevision[] = [];
  const notifications: MemNotification[] = [];
  const auditLogs: Array<{
    action: string;
    entityType: string;
    entityId?: string;
    reason?: string;
  }> = [];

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

  const attachPolicyVersion = (v: MemPolicyVersion) => {
    const policy = must(
      policies.find((p) => p.id === v.policyId),
      `policy ${v.policyId}`,
    );
    return {
      ...v,
      policy,
      assessmentWeights: weights
        .filter((w) => w.policyVersionId === v.id)
        .map((w) => {
          const cat = must(
            categories.find((c) => c.id === w.categoryId),
            `category ${w.categoryId}`,
          );
          return {
            ...w,
            category: { code: cat.code, nameEn: cat.nameEn, nameAm: cat.nameAm },
          };
        }),
      gradeScales: scales
        .filter((s) => s.policyVersionId === v.id)
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder),
    };
  };

  const attachCourseResult = (cr: MemCourseResult) => {
    const enr = must(
      enrollments.find((e) => e.id === cr.enrollmentId),
      `enrollment ${cr.enrollmentId}`,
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
      enrollment: {
        ...enr,
        student: st,
        attendanceRecords: attendanceRecords.filter((r) => r.enrollmentId === enr.id),
      },
      courseOffering: off,
      revisions: resultRevisions
        .filter((r) => r.courseResultId === cr.id)
        .sort((a, b) => b.revisionNumber - a.revisionNumber),
    };
  };

  const attachSubmission = (s: MemResultSubmission) => {
    const off = must(
      offerings.find((o) => o.id === s.courseOfferingId),
      `offering ${s.courseOfferingId}`,
    );
    const pv = attachPolicyVersion(
      must(
        versions.find((v) => v.id === s.gradingPolicyVersionId),
        `version ${s.gradingPolicyVersionId}`,
      ),
    );
    const teacher = s.submittedByTeacherId
      ? (teachers.find((t) => t.id === s.submittedByTeacherId) ?? null)
      : null;
    const items = submissionItems
      .filter((i) => i.resultSubmissionId === s.id)
      .map((i) => {
        const enr = must(
          enrollments.find((e) => e.id === i.enrollmentId),
          `enrollment ${i.enrollmentId}`,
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
      courseOffering: off,
      gradingPolicyVersion: pv,
      submittedByTeacher: teacher,
      _count: { items: items.length },
      items,
    };
  };

  const baseDb = {
    roles,
    users,
    teachers,
    students,
    offerings,
    teacherAssignments,
    enrollments,
    categories,
    assessments,
    marks,
    attendanceRecords,
    policies,
    versions,
    weights,
    scales,
    courseResults,
    resultSubmissions,
    submissionItems,
    resultRevisions,
    notifications,
    auditLogs,

    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),

    auditLog: {
      create: ({
        data,
      }: {
        data: { action: string; entityType: string; entityId?: string; reason?: string };
      }) => {
        auditLogs.push({
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
          reason: data.reason,
        });
        return Promise.resolve({ id: randomUUID(), ...data });
      },
    },

    role: {
      findUnique: ({ where }: { where: { code?: RoleCode; id?: string } }) =>
        Promise.resolve(roles.find((r) => r.code === where.code || r.id === where.id) ?? null),
    },

    user: {
      findFirst: ({ where }: { where: { OR?: Array<Record<string, unknown>> } }) => {
        const match = users.find((u) =>
          (where.OR ?? []).some((cond) => {
            if (cond.username && typeof cond.username === 'object' && 'equals' in cond.username) {
              const target = (cond.username as { equals: string }).equals.toLowerCase();
              return u.username?.toLowerCase() === target;
            }
            return false;
          }),
        );
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      findUnique: ({ where }: { where: { id: string } }) => {
        const match = users.find((u) => u.id === where.id);
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemUser> }) => {
        const match = must(
          users.find((u) => u.id === where.id),
          `user ${where.id}`,
        );
        Object.assign(match, data);
        return Promise.resolve(hydrateUser(match));
      },
    },

    refreshSession: {
      create: ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: randomUUID(), ...data }),
    },

    courseOffering: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(offerings.find((o) => o.id === where.id) ?? null),
    },

    teacherAssignment: {
      findFirst: ({
        where,
      }: {
        where: { teacherId?: string; courseOfferingId?: string; isActive?: boolean };
      }) =>
        Promise.resolve(
          teacherAssignments.find(
            (a) =>
              (!where.teacherId || a.teacherId === where.teacherId) &&
              (!where.courseOfferingId || a.courseOfferingId === where.courseOfferingId) &&
              (where.isActive === undefined || a.isActive === where.isActive),
          ) ?? null,
        ),
    },

    enrollment: {
      findMany: ({
        where,
      }: {
        where: { id?: { in?: string[] }; courseOfferingId?: string; status?: string };
      }) =>
        Promise.resolve(
          enrollments
            .filter((e) => {
              if (where.id?.in && !where.id.in.includes(e.id)) return false;
              if (where.courseOfferingId && e.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (where.status && e.status !== where.status) return false;
              return true;
            })
            .map((e) => ({
              ...e,
              student: must(
                students.find((s) => s.id === e.studentId),
                `student ${e.studentId}`,
              ),
              attendanceRecords: attendanceRecords.filter((r) => r.enrollmentId === e.id),
              assessmentMarks: marks.filter((m) => m.enrollmentId === e.id),
            })),
        ),
    },

    assessment: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          assessments
            .filter((a) => !where.courseOfferingId || a.courseOfferingId === where.courseOfferingId)
            .map((a) => {
              const cat = must(
                categories.find((c) => c.id === a.categoryId),
                `category ${a.categoryId}`,
              );
              return { ...a, category: { code: cat.code } };
            }),
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = assessments.find((a) => a.id === where.id);
        return Promise.resolve(found ?? null);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { courseOfferingId?: string };
        data: Partial<MemAssessment>;
      }) => {
        let count = 0;
        for (const a of assessments) {
          if (!where.courseOfferingId || a.courseOfferingId === where.courseOfferingId) {
            Object.assign(a, data, { updatedAt: new Date() });
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    studentAssessmentMark: {
      findFirst: ({ where }: { where: { enrollmentId?: string; assessmentId?: string } }) =>
        Promise.resolve(
          marks.find(
            (m) =>
              (!where.enrollmentId || m.enrollmentId === where.enrollmentId) &&
              (!where.assessmentId || m.assessmentId === where.assessmentId),
          ) ?? null,
        ),
      findMany: ({
        where,
      }: {
        where: {
          assessmentId?: string;
          courseOfferingId?: string;
          enrollmentId?: string | { in?: string[] };
        };
      }) =>
        Promise.resolve(
          marks.filter((m) => {
            if (where.assessmentId && m.assessmentId !== where.assessmentId) return false;
            if (where.courseOfferingId && m.courseOfferingId !== where.courseOfferingId) {
              return false;
            }
            if (typeof where.enrollmentId === 'string' && m.enrollmentId !== where.enrollmentId) {
              return false;
            }
            if (
              typeof where.enrollmentId === 'object' &&
              where.enrollmentId.in &&
              !where.enrollmentId.in.includes(m.enrollmentId)
            ) {
              return false;
            }
            return true;
          }),
        ),
      create: ({ data }: { data: Omit<MemMark, 'id' | 'enteredAt' | 'updatedAt'> }) => {
        const created: MemMark = {
          ...data,
          id: randomUUID(),
          enteredAt: new Date(),
          updatedAt: new Date(),
        };
        marks.push(created);
        return Promise.resolve(created);
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemMark> }) => {
        const found = must(
          marks.find((m) => m.id === where.id),
          `mark ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    },

    gradingPolicyVersion: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const v = versions.find((row) => row.id === where.id);
        return Promise.resolve(v ? attachPolicyVersion(v) : null);
      },
      findMany: ({
        where,
      }: {
        where?: { status?: PolicyVersionStatus; policy?: { isActive?: boolean } };
      }) =>
        Promise.resolve(
          versions
            .filter((v) => {
              if (where?.status && v.status !== where.status) return false;
              const p = policies.find((row) => row.id === v.policyId);
              if (where?.policy?.isActive !== undefined && p?.isActive !== where.policy.isActive) {
                return false;
              }
              return true;
            })
            .map(attachPolicyVersion),
        ),
    },

    courseResult: {
      findMany: ({
        where,
      }: {
        where?: {
          courseOfferingId?: string;
          status?: CourseResultStatus;
          enrollment?: { studentId?: string };
        };
      }) =>
        Promise.resolve(
          courseResults
            .filter((cr) => {
              if (where?.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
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
      create: ({
        data,
      }: {
        data: Omit<
          MemCourseResult,
          | 'id'
          | 'version'
          | 'revisionNumber'
          | 'publishedAt'
          | 'createdAt'
          | 'updatedAt'
          | 'latestSubmissionId'
        > & {
          latestSubmissionId?: string | null;
          publishedAt?: Date | null;
        };
      }) => {
        const created: MemCourseResult = {
          ...data,
          id: randomUUID(),
          latestSubmissionId: data.latestSubmissionId ?? null,
          publishedAt: data.publishedAt ?? null,
          revisionNumber: 1,
          version: 1,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        courseResults.push(created);
        return Promise.resolve(attachCourseResult(created));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemCourseResult> }) => {
        const found = must(
          courseResults.find((cr) => cr.id === where.id),
          `courseResult ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachCourseResult(found));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { latestSubmissionId?: string };
        data: Partial<MemCourseResult>;
      }) => {
        let count = 0;
        for (const cr of courseResults) {
          if (!where.latestSubmissionId || cr.latestSubmissionId === where.latestSubmissionId) {
            Object.assign(cr, data, { updatedAt: new Date() });
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    resultSubmission: {
      findMany: ({ where }: { where?: { courseOfferingId?: string; status?: SubmissionStatus } }) =>
        Promise.resolve(
          resultSubmissions
            .filter((s) => {
              if (where?.courseOfferingId && s.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (where?.status && s.status !== where.status) return false;
              return true;
            })
            .sort((a, b) => b.submissionNumber - a.submissionNumber)
            .map(attachSubmission),
        ),
      count: ({ where }: { where?: { courseOfferingId?: string; status?: SubmissionStatus } }) =>
        Promise.resolve(
          resultSubmissions.filter((s) => {
            if (where?.courseOfferingId && s.courseOfferingId !== where.courseOfferingId) {
              return false;
            }
            if (where?.status && s.status !== where.status) return false;
            return true;
          }).length,
        ),
      findFirst: ({
        where,
      }: {
        where: {
          courseOfferingId?: string;
          status?: { in?: SubmissionStatus[] } | SubmissionStatus;
        };
      }) =>
        Promise.resolve(
          resultSubmissions.find((s) => {
            if (where.courseOfferingId && s.courseOfferingId !== where.courseOfferingId) {
              return false;
            }
            if (where.status) {
              if (typeof where.status === 'string' && s.status !== where.status) return false;
              if (
                typeof where.status === 'object' &&
                where.status.in &&
                !where.status.in.includes(s.status)
              ) {
                return false;
              }
            }
            return true;
          }) ?? null,
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = resultSubmissions.find((s) => s.id === where.id);
        return Promise.resolve(found ? attachSubmission(found) : null);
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
        const activeConflict = resultSubmissions.some(
          (s) =>
            s.courseOfferingId === data.courseOfferingId &&
            (s.status === SubmissionStatus.SUBMITTED || s.status === SubmissionStatus.APPROVED),
        );
        if (activeConflict) {
          return Promise.reject(makeUniqueError());
        }
        const created: MemResultSubmission = {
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
      update: ({ where, data }: { where: { id: string }; data: Partial<MemResultSubmission> }) => {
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
        data: Partial<MemResultSubmission>;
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
                `enrollment ${i.enrollmentId}`,
              );
              const st = must(
                students.find((s) => s.id === enr.studentId),
                `student ${enr.studentId}`,
              );
              return { ...i, enrollment: { ...enr, student: st } };
            }),
        ),
      create: ({ data }: { data: Omit<MemSubmissionItem, 'id' | 'createdAt'> }) => {
        const created: MemSubmissionItem = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
        };
        submissionItems.push(created);
        return Promise.resolve(created);
      },
    },

    resultRevision: {
      findMany: ({
        where,
      }: {
        where?: { courseResultId?: string; courseResult?: { courseOfferingId?: string } };
      }) =>
        Promise.resolve(
          resultRevisions.filter((r) => {
            if (where?.courseResultId && r.courseResultId !== where.courseResultId) return false;
            if (where?.courseResult?.courseOfferingId) {
              const cr = courseResults.find((c) => c.id === r.courseResultId);
              if (!cr || cr.courseOfferingId !== where.courseResult.courseOfferingId) return false;
            }
            return true;
          }),
        ),
      findFirst: ({ where }: { where: { courseResultId: string; revisionNumber: number } }) =>
        Promise.resolve(
          resultRevisions.find(
            (r) =>
              r.courseResultId === where.courseResultId &&
              r.revisionNumber === where.revisionNumber,
          ) ?? null,
        ),
      create: ({ data }: { data: Omit<MemRevision, 'id' | 'createdAt'> }) => {
        const created: MemRevision = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
        };
        resultRevisions.push(created);
        return Promise.resolve(created);
      },
    },

    notification: {
      findMany: ({ where }: { where?: { userId?: string } }) =>
        Promise.resolve(notifications.filter((n) => !where?.userId || n.userId === where.userId)),
      create: ({ data }: { data: Omit<MemNotification, 'id' | 'createdAt'> }) => {
        const created: MemNotification = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
        };
        notifications.push(created);
        return Promise.resolve(created);
      },
    },
  };

  return Object.assign(baseDb, {
    $transaction: <T>(fn: (tx: typeof baseDb) => Promise<T>): Promise<T> => fn(baseDb),
  });
}

describe('Phase 7 — Result Approval, Publication, Security & Revision Workflow (E2E)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase7PrismaMock>;
  let offeringId: string;
  let assessQuizId: string;
  let assessExamId: string;
  let enr1Id: string;
  let enr2Id: string;
  let student1UserId: string;
  let student2UserId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase7PrismaMock();
    const passHash = await hashPassword('TestPass123');

    const adminRole = must(
      prismaMock.roles.find((r) => r.code === 'SUPER_ADMIN'),
      'SUPER_ADMIN role',
    );
    const teacherRole = must(
      prismaMock.roles.find((r) => r.code === 'TEACHER'),
      'TEACHER role',
    );
    const studentRole = must(
      prismaMock.roles.find((r) => r.code === 'STUDENT'),
      'STUDENT role',
    );

    const adminUserId = randomUUID();
    const t1UserId = randomUUID();
    const t2UserId = randomUUID();
    student1UserId = randomUUID();
    student2UserId = randomUUID();

    prismaMock.users.push(
      {
        id: adminUserId,
        roleId: adminRole.id,
        phone: null,
        email: 'admin.p7@estudent.local',
        username: 'admin.phase7',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: t1UserId,
        roleId: teacherRole.id,
        phone: null,
        email: 't1.p7@estudent.local',
        username: 'teacher1.phase7',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: t2UserId,
        roleId: teacherRole.id,
        phone: null,
        email: 't2.p7@estudent.local',
        username: 'teacher2.phase7',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: student1UserId,
        roleId: studentRole.id,
        phone: null,
        email: 's1.p7@estudent.local',
        username: 'student1.phase7',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: student2UserId,
        roleId: studentRole.id,
        phone: null,
        email: 's2.p7@estudent.local',
        username: 'student2.phase7',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
    );

    const t1Id = randomUUID();
    const t2Id = randomUUID();
    prismaMock.teachers.push(
      {
        id: t1Id,
        userId: t1UserId,
        teacherCode: 'TCH-01',
        firstNameEn: 'Dawit',
        lastNameEn: 'Tadesse',
        firstNameAm: 'ዳዊት',
        lastNameAm: 'ታደሰ',
        employmentStatus: 'ACTIVE',
      },
      {
        id: t2Id,
        userId: t2UserId,
        teacherCode: 'TCH-02',
        firstNameEn: 'Mulugeta',
        lastNameEn: 'Ayele',
        firstNameAm: 'ሙሉጌታ',
        lastNameAm: 'አየለ',
        employmentStatus: 'ACTIVE',
      },
    );

    const s1Id = randomUUID();
    const s2Id = randomUUID();
    prismaMock.students.push(
      {
        id: s1Id,
        userId: student1UserId,
        studentCode: 'EEGG-2026-0101',
        firstNameEn: 'Abel',
        lastNameEn: 'Kebede',
        firstNameAm: 'አቤል',
        lastNameAm: 'ከበደ',
        enrollmentStatus: 'ACTIVE',
      },
      {
        id: s2Id,
        userId: student2UserId,
        studentCode: 'EEGG-2026-0102',
        firstNameEn: 'Bethlehem',
        lastNameEn: 'Tesfaye',
        firstNameAm: 'ቤተልሔም',
        lastNameAm: 'ተስፋዬ',
        enrollmentStatus: 'ACTIVE',
      },
    );

    const programId = randomUUID();
    const courseId = randomUUID();
    offeringId = randomUUID();
    prismaMock.offerings.push({
      id: offeringId,
      courseId,
      semesterId: randomUUID(),
      classGroupId: randomUUID(),
      sectionCode: 'SEC-A',
      gradingPolicyVersionId: null,
      status: 'ACTIVE',
      course: {
        id: courseId,
        code: 'THEO-101',
        titleEn: 'Orthodox Foundations I',
        titleAm: 'መሠረተ ሃይማኖት ፩',
      },
      semester: { nameEn: '2026 Semester I', nameAm: '2018 ዓ.ም. መንፈቀ ዓመት ፩' },
      classGroup: { programId, nameEn: 'Year 1 Group A', nameAm: '፩ኛ ዓመት ምድብ ሀ' },
    });

    prismaMock.teacherAssignments.push({
      id: randomUUID(),
      teacherId: t1Id,
      courseOfferingId: offeringId,
      isActive: true,
    });

    enr1Id = randomUUID();
    enr2Id = randomUUID();
    prismaMock.enrollments.push(
      { id: enr1Id, studentId: s1Id, courseOfferingId: offeringId, status: 'ENROLLED' },
      { id: enr2Id, studentId: s2Id, courseOfferingId: offeringId, status: 'ENROLLED' },
    );

    const catQuizId = randomUUID();
    const catExamId = randomUUID();
    prismaMock.categories.push(
      {
        id: catQuizId,
        code: 'QUIZ',
        nameEn: 'Quizzes',
        nameAm: 'አጭር ፈተና',
        isActive: true,
        isArchived: false,
      },
      {
        id: catExamId,
        code: 'EXAM',
        nameEn: 'Final Exam',
        nameAm: 'ዋና ፈተና',
        isActive: true,
        isArchived: false,
      },
    );

    const policyId = randomUUID();
    const pvId = randomUUID();
    prismaMock.policies.push({
      id: policyId,
      code: 'INST-P7',
      nameEn: 'Institution Grading Rule',
      nameAm: 'የግቢ ጉባኤ ውጤት ፖሊሲ',
      scopeType: GradingScopeType.INSTITUTION,
      programId: null,
      courseId: null,
      isActive: true,
    });
    prismaMock.versions.push({
      id: pvId,
      policyId,
      version: 1,
      status: PolicyVersionStatus.ACTIVE,
      requireWeightsSumTo100: true,
      roundingMode: RoundingMode.HALF_UP,
      roundingPrecision: 2,
      missingMarkRule: MissingMarkRule.ZERO,
      passThresholdPercentage: new Prisma.Decimal(50),
      attendanceEnabled: false,
      attendanceWeightPercentage: new Prisma.Decimal(0),
      attendanceMinRequiredPercentage: null,
      attendanceExcusedAsPresent: true,
      attendanceLateWeight: new Prisma.Decimal(0.5),
      gpaScaleEnabled: true,
      gpaScaleMax: new Prisma.Decimal(4),
      isImmutable: true,
      activatedAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    prismaMock.weights.push(
      {
        id: randomUUID(),
        policyVersionId: pvId,
        categoryId: catQuizId,
        weightPercentage: new Prisma.Decimal(40),
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
      {
        id: randomUUID(),
        policyVersionId: pvId,
        categoryId: catExamId,
        weightPercentage: new Prisma.Decimal(60),
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
    );
    prismaMock.scales.push(
      {
        id: randomUUID(),
        policyVersionId: pvId,
        letterGrade: 'A',
        labelEn: 'Excellent',
        labelAm: 'በጣም ጥሩ',
        minPercentage: new Prisma.Decimal(85),
        maxPercentage: new Prisma.Decimal(100),
        gradePoints: new Prisma.Decimal(4),
        isPassing: true,
        sequenceOrder: 1,
      },
      {
        id: randomUUID(),
        policyVersionId: pvId,
        letterGrade: 'B',
        labelEn: 'Very Good',
        labelAm: 'ጥሩ',
        minPercentage: new Prisma.Decimal(70),
        maxPercentage: new Prisma.Decimal(84.99),
        gradePoints: new Prisma.Decimal(3),
        isPassing: true,
        sequenceOrder: 2,
      },
      {
        id: randomUUID(),
        policyVersionId: pvId,
        letterGrade: 'C',
        labelEn: 'Pass',
        labelAm: 'አላፊ',
        minPercentage: new Prisma.Decimal(50),
        maxPercentage: new Prisma.Decimal(69.99),
        gradePoints: new Prisma.Decimal(2),
        isPassing: true,
        sequenceOrder: 3,
      },
      {
        id: randomUUID(),
        policyVersionId: pvId,
        letterGrade: 'F',
        labelEn: 'Fail',
        labelAm: 'ወድቋል',
        minPercentage: new Prisma.Decimal(0),
        maxPercentage: new Prisma.Decimal(49.99),
        gradePoints: new Prisma.Decimal(0),
        isPassing: false,
        sequenceOrder: 4,
      },
    );

    assessQuizId = randomUUID();
    assessExamId = randomUUID();
    prismaMock.assessments.push(
      {
        id: assessQuizId,
        courseOfferingId: offeringId,
        categoryId: catQuizId,
        titleEn: 'Quiz 1',
        titleAm: 'አጭር ፈተና ፩',
        maxScore: new Prisma.Decimal(20),
        sequenceOrder: 1,
        isPublishedToStudents: false,
        isLocked: false,
        createdByTeacherId: t1Id,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: assessExamId,
        courseOfferingId: offeringId,
        categoryId: catExamId,
        titleEn: 'Final Exam',
        titleAm: 'ዋና ፈተና',
        maxScore: new Prisma.Decimal(100),
        sequenceOrder: 2,
        isPublishedToStudents: false,
        isLocked: false,
        createdByTeacherId: t1Id,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    );

    // Student 1: 18/20 (36.00) + 80/100 (48.00) = 84.00 -> B
    // Student 2: 8/20 (16.00) + 40/100 (24.00) = 40.00 -> F (before correction)
    prismaMock.marks.push(
      {
        id: randomUUID(),
        courseOfferingId: offeringId,
        enrollmentId: enr1Id,
        assessmentId: assessQuizId,
        rawScore: new Prisma.Decimal(18),
        status: MarkStatus.GRADED,
        remarks: null,
        enteredById: t1UserId,
        updatedById: t1UserId,
        version: 1,
        enteredAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: randomUUID(),
        courseOfferingId: offeringId,
        enrollmentId: enr1Id,
        assessmentId: assessExamId,
        rawScore: new Prisma.Decimal(80),
        status: MarkStatus.GRADED,
        remarks: null,
        enteredById: t1UserId,
        updatedById: t1UserId,
        version: 1,
        enteredAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: randomUUID(),
        courseOfferingId: offeringId,
        enrollmentId: enr2Id,
        assessmentId: assessQuizId,
        rawScore: new Prisma.Decimal(8),
        status: MarkStatus.GRADED,
        remarks: null,
        enteredById: t1UserId,
        updatedById: t1UserId,
        version: 1,
        enteredAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: randomUUID(),
        courseOfferingId: offeringId,
        enrollmentId: enr2Id,
        assessmentId: assessExamId,
        rawScore: new Prisma.Decimal(40),
        status: MarkStatus.GRADED,
        remarks: null,
        enteredById: t1UserId,
        updatedById: t1UserId,
        version: 1,
        enteredAt: new Date(),
        updatedAt: new Date(),
      },
    );

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaMock)
      .compile();

    const nestApp = moduleRef.createNestApplication<NestExpressApplication>();
    nestApp.set('trust proxy', 1);
    nestApp.use(cookieParser());
    nestApp.setGlobalPrefix('api/v1');
    nestApp.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await nestApp.init();
    app = nestApp;
  });

  afterAll(async () => {
    await app.close();
  });

  async function loginAs(username: string, ip: string): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('X-Forwarded-For', ip)
      .send({ identifier: username, password: 'TestPass123' })
      .expect(200);
    return (res.body as LoginResponseBody).accessToken;
  }

  it('enforces unassigned isolation, unpublished leak prevention, lock guards, rejection/resubmit, snapshot integrity, publication notifications, and audited revisions', async () => {
    const adminToken = await loginAs('admin.phase7', '10.7.0.1');
    const teacherToken = await loginAs('teacher1.phase7', '10.7.0.2');
    const unassignedToken = await loginAs('teacher2.phase7', '10.7.0.3');
    const student1Token = await loginAs('student1.phase7', '10.7.0.4');
    const student2Token = await loginAs('student2.phase7', '10.7.0.5');

    // 1. Unassigned teacher cannot inspect, preview, or submit this offering
    await request(app.getHttpServer())
      .get(`/api/v1/course-offerings/${offeringId}/results`)
      .set('Authorization', `Bearer ${unassignedToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/calculate-preview`)
      .set('Authorization', `Bearer ${unassignedToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/submit`)
      .set('Authorization', `Bearer ${unassignedToken}`)
      .expect(403);

    // 2. Teacher1 calculates DRAFT preview
    const previewRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/calculate-preview`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    const previewBody = previewRes.body as OfferingResultsOverviewDto;
    expect(previewBody.results).toHaveLength(2);
    expect(previewBody.results.every((r) => r.status === 'DRAFT')).toBe(true);

    // Unpublished Result Leak Check: students see NOTHING while DRAFT
    const s1DraftMe = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(s1DraftMe.body as StudentPublishedResultDto[]).toEqual([]);

    // 3. Privilege escalation check: teacher & student cannot list/approve/publish
    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/submit`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(403);

    // 4. Teacher1 submits -> freezes snapshot & locks assessments
    const sub1Res = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/submit`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(201);
    const sub1Detail = sub1Res.body as ResultSubmissionDetailDto;
    expect(sub1Detail.submission.submissionNumber).toBe(1);
    expect(sub1Detail.submission.status).toBe('SUBMITTED');
    expect(sub1Detail.submission.snapshotHash).toMatch(/^[a-f0-9]{64}$/);
    expect(prismaMock.assessments.every((a) => a.isLocked)).toBe(true);

    // Duplicate submission must fail (409)
    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/submit`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(409);

    // Teacher mark edit tamper attempt while SUBMITTED must fail (409)
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessQuizId}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        marks: [{ enrollmentId: enr2Id, status: 'GRADED', rawScore: 16 }],
      })
      .expect(409);

    // Unassigned teacher cannot inspect submission detail (403)
    await request(app.getHttpServer())
      .get(`/api/v1/result-submissions/${sub1Detail.submission.id}`)
      .set('Authorization', `Bearer ${unassignedToken}`)
      .expect(403);

    // Student still sees [] while SUBMITTED
    const s1SubMe = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(s1SubMe.body).toEqual([]);

    // Privilege escalation: teacher cannot approve/reject/publish
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub1Detail.submission.id}/approve`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub1Detail.submission.id}/reject`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ rejectionReason: 'Not allowed' })
      .expect(403);

    // 5. Super Admin rejection requires non-trivial reason (400 if empty/short)
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub1Detail.submission.id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rejectionReason: 'no' })
      .expect(400);

    const rejectRes = await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub1Detail.submission.id}/reject`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ rejectionReason: 'Please re-verify Student 2 quiz score sheet.' })
      .expect(200);
    expect((rejectRes.body as ResultSubmissionDetailDto).submission.status).toBe('REJECTED');
    expect(prismaMock.assessments.every((a) => !a.isLocked)).toBe(true);

    // Teacher1 corrects Student 2 Quiz mark from 8 to 16 (32.00 + 24.00 = 56.00 -> C pass)
    const s2QuizMark = must(
      prismaMock.marks.find((m) => m.enrollmentId === enr2Id && m.assessmentId === assessQuizId),
      's2 quiz mark',
    );
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessQuizId}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        marks: [
          {
            enrollmentId: enr2Id,
            status: 'GRADED',
            rawScore: 16,
            expectedVersion: s2QuizMark.version,
          },
        ],
      })
      .expect(200);

    // Teacher1 resubmits (#2); submission #1 becomes SUPERSEDED
    const sub2Res = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offeringId}/results/submit`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(201);
    const sub2Detail = sub2Res.body as ResultSubmissionDetailDto;
    expect(sub2Detail.submission.submissionNumber).toBe(2);
    expect(sub2Detail.submission.status).toBe('SUBMITTED');
    const sub1After = prismaMock.resultSubmissions.find((s) => s.id === sub1Detail.submission.id);
    expect(sub1After?.status).toBe('SUPERSEDED');

    // Admin cannot publish before approving
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);

    // 6. Snapshot integrity verification blocks approval if stored item was tampered in DB
    const tamperedItem = must(
      prismaMock.submissionItems.find((i) => i.resultSubmissionId === sub2Detail.submission.id),
      'sub2 item',
    );
    const originalScore = tamperedItem.finalNumericScore;
    tamperedItem.finalNumericScore = new Prisma.Decimal(99.99);
    await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(409);
    tamperedItem.finalNumericScore = originalScore;

    // Clean approval succeeds
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/approve`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((approveRes.body as ResultSubmissionDetailDto).submission.status).toBe('APPROVED');

    // Unpublished Leak Check: APPROVED is still invisible to students!
    const s2ApprovedMe = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(200);
    expect(s2ApprovedMe.body).toEqual([]);

    // Admin list queue endpoint returns paginated submissions
    const queueRes = await request(app.getHttpServer())
      .get('/api/v1/result-submissions?status=APPROVED')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((queueRes.body as PaginatedResponse<ResultSubmissionSummaryDto>).data).toHaveLength(1);

    // 7. Super Admin publishes -> atomic CourseResult PUBLISHED + Revision v1 + Notifications + AuditLog
    const publishRes = await request(app.getHttpServer())
      .post(`/api/v1/result-submissions/${sub2Detail.submission.id}/publish`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const publishedDetail = publishRes.body as ResultSubmissionDetailDto;
    expect(publishedDetail.submission.status).toBe('PUBLISHED');
    expect(prismaMock.resultRevisions).toHaveLength(2);
    expect(prismaMock.notifications.filter((n) => n.userId === student1UserId)).toHaveLength(1);
    expect(prismaMock.notifications.filter((n) => n.userId === student2UserId)).toHaveLength(1);

    // Teacher STILL cannot mutate marks after publication (409)
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessQuizId}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        marks: [{ enrollmentId: enr1Id, status: 'GRADED', rawScore: 20 }],
      })
      .expect(409);

    // Now Students see ONLY their own published results!
    const s1PublishedRes = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const s1Results = s1PublishedRes.body as StudentPublishedResultDto[];
    expect(s1Results).toHaveLength(1);
    expect(s1Results[0]?.finalNumericScore).toBe('84');
    expect(s1Results[0]?.letterGrade).toBe('B');

    const s2PublishedRes = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(200);
    const s2Results = s2PublishedRes.body as StudentPublishedResultDto[];
    expect(s2Results).toHaveLength(1);
    expect(s2Results[0]?.finalNumericScore).toBe('56');
    expect(s2Results[0]?.letterGrade).toBe('C');
    expect(s2Results[0]?.isPassed).toBe(true);

    // 8. Post-Publication Audited Revision on Student1 CourseResult
    const s1CourseResultId = must(s1Results[0]?.courseResultId, 's1CourseResultId');

    // Teacher cannot issue revision (403)
    await request(app.getHttpServer())
      .post(`/api/v1/results/${s1CourseResultId}/revisions`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ reason: 'Unauthorized attempt by teacher' })
      .expect(403);

    // Missing/short reason rejected (400)
    await request(app.getHttpServer())
      .post(`/api/v1/results/${s1CourseResultId}/revisions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ reason: 'fix' })
      .expect(400);

    // Admin updates Student1 Final Exam from 80 -> 90 (36.00 + 54.00 = 90.00 -> A!)
    const revisionRes = await request(app.getHttpServer())
      .post(`/api/v1/results/${s1CourseResultId}/revisions`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        reason: 'Approved exam remarking appeal: Question 4 awarded +10 marks.',
        markCorrections: [
          {
            assessmentId: assessExamId,
            status: 'GRADED',
            rawScore: 90,
            remarks: 'Recount appeal verified by academic board',
          },
        ],
      })
      .expect(201);
    const revisedDto = revisionRes.body as CourseResultDto;
    expect(revisedDto.finalNumericScore).toBe('90');
    expect(revisedDto.letterGrade).toBe('A');
    expect(revisedDto.revisionNumber).toBe(2);

    // Verify immutable ResultRevision v2 record, Student notification #2, and AuditLog
    const s1Revs = prismaMock.resultRevisions.filter((r) => r.courseResultId === s1CourseResultId);
    expect(s1Revs).toHaveLength(2);
    expect(s1Revs[1]?.revisionNumber).toBe(2);
    expect(s1Revs[1]?.previousScore?.toString()).toBe('84');
    expect(s1Revs[1]?.newScore.toString()).toBe('90');
    expect(s1Revs[1]?.previousLetterGrade).toBe('B');
    expect(s1Revs[1]?.newLetterGrade).toBe('A');
    expect(prismaMock.notifications.filter((n) => n.userId === student1UserId)).toHaveLength(2);
    expect(prismaMock.auditLogs.some((a) => a.action === 'COURSE_RESULT_REVISED')).toBe(true);

    // Student1 /me/results immediately reflects the revised published A (90)
    const s1RevisedMe = await request(app.getHttpServer())
      .get('/api/v1/me/results')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((s1RevisedMe.body as StudentPublishedResultDto[])[0]?.letterGrade).toBe('A');
    expect((s1RevisedMe.body as StudentPublishedResultDto[])[0]?.revisionNumber).toBe(2);
  });
});
