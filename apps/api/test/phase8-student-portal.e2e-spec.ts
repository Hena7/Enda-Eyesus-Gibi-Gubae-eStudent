import type {
  AnnouncementDto,
  NotificationDto,
  NotificationListResponseDto,
  PaginatedResponse,
  StudentAcademicHistoryResponseDto,
  StudentAssessmentItemDto,
  StudentAttendanceOverviewDto,
  StudentCertificateDto,
  StudentDashboardSummaryDto,
  StudentEnrolledCourseDto,
  StudentProfileDetailDto,
  StudentTranscriptResponseDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  AcademicHistoryAction,
  AcademicHistoryStatus,
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementStatus,
  AttendanceStatus,
  CertificateStatus,
  CertificateTemplateType,
  CourseResultStatus,
  Gender,
  MarkStatus,
  NotificationType,
  Prisma,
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

interface LoginResponseBody {
  accessToken: string;
}

function must<T>(value: T | undefined, label: string): T {
  if (value === undefined) throw new Error(`Missing test fixture: ${label}`);
  return value;
}

function createPhase8PrismaMock() {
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
  const teachers: Array<{
    id: string;
    userId: string;
    teacherCode: string;
    titleEn: string | null;
    titleAm: string | null;
    firstNameEn: string;
    lastNameEn: string;
    firstNameAm: string;
    lastNameAm: string;
    employmentStatus: string;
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
    enrollmentStatus: string;
    currentProgramId: string | null;
    currentAcademicLevelId: string | null;
    currentClassGroupId: string | null;
    currentProgram: { id: string; code: string; nameEn: string; nameAm: string } | null;
    currentAcademicLevel: { id: string; code: string; nameEn: string; nameAm: string } | null;
    currentClassGroup: { id: string; code: string; nameEn: string; nameAm: string } | null;
  }> = [];

  const offerings: Array<{
    id: string;
    sectionCode: string;
    course: {
      code: string;
      titleEn: string;
      titleAm: string;
      creditHours: Prisma.Decimal | null;
    };
    semester: {
      code: string;
      nameEn: string;
      nameAm: string;
      sequenceOrder: number;
      academicYear: { code: string; nameEn: string; nameAm: string; startDate: Date };
    };
    classGroup: { nameEn: string; nameAm: string };
  }> = [];

  const teacherAssignments: Array<{
    id: string;
    teacherId: string;
    courseOfferingId: string;
    isActive: boolean;
  }> = [];
  const enrollments: Array<{
    id: string;
    studentId: string;
    courseOfferingId: string;
    status: string;
    enrolledAt: Date;
  }> = [];
  const sessions: Array<{
    id: string;
    courseOfferingId: string;
    sessionDate: Date;
    sessionNumber: number;
    topicEn: string | null;
    topicAm: string | null;
  }> = [];
  const attendanceRecords: Array<{
    id: string;
    enrollmentId: string;
    courseOfferingId: string;
    attendanceSessionId: string;
    status: AttendanceStatus;
    remarks: string | null;
  }> = [];
  const assessments: Array<{
    id: string;
    courseOfferingId: string;
    titleEn: string;
    titleAm: string | null;
    maxScore: Prisma.Decimal;
    assessmentDate: Date | null;
    dueDate: Date | null;
    sequenceOrder: number;
    isPublishedToStudents: boolean;
    category: { code: string; nameEn: string; nameAm: string };
  }> = [];
  const marks: Array<{
    id: string;
    enrollmentId: string;
    assessmentId: string;
    status: MarkStatus;
    rawScore: Prisma.Decimal | null;
    remarks: string | null;
  }> = [];
  const courseResults: Array<{
    id: string;
    enrollmentId: string;
    courseOfferingId: string;
    status: CourseResultStatus;
    attendancePercentage: Prisma.Decimal | null;
    finalNumericScore: Prisma.Decimal;
    letterGrade: string;
    gradePoints: Prisma.Decimal | null;
    isPassed: boolean;
    publishedAt: Date | null;
    updatedAt: Date;
    revisionNumber: number;
    calculationBreakdownJson: unknown;
  }> = [];
  const academicHistories: Array<{
    id: string;
    studentId: string;
    actionType: AcademicHistoryAction;
    status: AcademicHistoryStatus;
    effectiveDate: Date;
    remarks: string | null;
    academicYear: { code: string; nameEn: string; nameAm: string };
    semester: { nameEn: string; nameAm: string } | null;
    program: { nameEn: string; nameAm: string };
    academicLevel: { nameEn: string; nameAm: string };
    classGroup: { nameEn: string; nameAm: string } | null;
  }> = [];
  const certificates: Array<{
    id: string;
    certificateNumber: string;
    verificationToken: string;
    studentId: string;
    issueDate: Date;
    status: CertificateStatus;
    revokedAt: Date | null;
    revokedReason: string | null;
    template: {
      code: string;
      nameEn: string;
      nameAm: string;
      templateType: CertificateTemplateType;
      headerTextEn: string;
      headerTextAm: string;
      bodyTemplateEn: string;
      bodyTemplateAm: string;
      signatoryTitleEn: string;
      signatoryTitleAm: string;
    };
    program: { nameEn: string; nameAm: string } | null;
    academicLevel: { nameEn: string; nameAm: string } | null;
    courseOffering: { course: { titleEn: string; titleAm: string } } | null;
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
    readAt: Date | null;
    createdAt: Date;
  }> = [];
  const announcements: Array<{
    id: string;
    titleEn: string;
    titleAm: string;
    bodyEn: string;
    bodyAm: string;
    audienceType: AnnouncementAudience;
    targetId: string | null;
    priority: AnnouncementPriority;
    status: AnnouncementStatus;
    publishedAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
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

  const attachOffering = (off: (typeof offerings)[number]) => ({
    ...off,
    teacherAssignments: teacherAssignments
      .filter((a) => a.courseOfferingId === off.id && a.isActive)
      .map((a) => ({
        teacher: must(
          teachers.find((t) => t.id === a.teacherId),
          `teacher ${a.teacherId}`,
        ),
      })),
    _count: {
      attendanceSessions: sessions.filter((s) => s.courseOfferingId === off.id).length,
    },
  });

  const db = {
    roles,
    users,
    teachers,
    students,
    offerings,
    teacherAssignments,
    enrollments,
    sessions,
    attendanceRecords,
    assessments,
    marks,
    courseResults,
    academicHistories,
    certificates,
    notifications,
    announcements,

    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),

    auditLog: {
      create: () => Promise.resolve({ id: randomUUID() }),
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

    student: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const st = students.find((s) => s.id === where.id);
        if (!st) return Promise.resolve(null);
        return Promise.resolve({
          ...st,
          enrollments: enrollments.filter((e) => e.studentId === st.id && e.status === 'ENROLLED'),
        });
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const st = must(
          students.find((s) => s.id === where.id),
          `student ${where.id}`,
        );
        Object.assign(st, data);
        return Promise.resolve({
          ...st,
          enrollments: enrollments.filter((e) => e.studentId === st.id && e.status === 'ENROLLED'),
        });
      },
    },

    teacherAssignment: {
      findMany: ({ where }: { where?: { teacherId?: string; isActive?: boolean } }) =>
        Promise.resolve(
          teacherAssignments.filter(
            (a) =>
              (!where?.teacherId || a.teacherId === where.teacherId) &&
              (where?.isActive === undefined || a.isActive === where.isActive),
          ),
        ),
    },

    enrollment: {
      findMany: ({ where }: { where?: { studentId?: string; courseOfferingId?: string } }) =>
        Promise.resolve(
          enrollments
            .filter((e) => {
              if (where?.studentId && e.studentId !== where.studentId) return false;
              if (where?.courseOfferingId && e.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              return true;
            })
            .map((e) => {
              const off = must(
                offerings.find((o) => o.id === e.courseOfferingId),
                `offering ${e.courseOfferingId}`,
              );
              const recs = attendanceRecords
                .filter((r) => r.enrollmentId === e.id)
                .map((r) => ({
                  ...r,
                  attendanceSession: must(
                    sessions.find((s) => s.id === r.attendanceSessionId),
                    `session ${r.attendanceSessionId}`,
                  ),
                }));
              return {
                ...e,
                courseOffering: attachOffering(off),
                attendanceRecords: recs,
              };
            }),
        ),
      count: ({ where }: { where?: { studentId?: string; status?: string } }) =>
        Promise.resolve(
          enrollments.filter(
            (e) =>
              (!where?.studentId || e.studentId === where.studentId) &&
              (!where?.status || e.status === where.status),
          ).length,
        ),
    },

    assessment: {
      findMany: ({
        where,
      }: {
        where?: {
          isPublishedToStudents?: boolean;
          courseOfferingId?: string;
          courseOffering?: { enrollments?: { some?: { studentId?: string } } };
        };
      }) => {
        const targetStudentId = where?.courseOffering?.enrollments?.some?.studentId;
        return Promise.resolve(
          assessments
            .filter((a) => {
              if (
                where?.isPublishedToStudents !== undefined &&
                a.isPublishedToStudents !== where.isPublishedToStudents
              ) {
                return false;
              }
              if (where?.courseOfferingId && a.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (
                targetStudentId &&
                !enrollments.some(
                  (e) =>
                    e.courseOfferingId === a.courseOfferingId && e.studentId === targetStudentId,
                )
              ) {
                return false;
              }
              return true;
            })
            .map((a) => {
              const off = must(
                offerings.find((o) => o.id === a.courseOfferingId),
                `offering ${a.courseOfferingId}`,
              );
              return {
                ...a,
                courseOffering: off,
                marks: marks.filter((m) => {
                  if (m.assessmentId !== a.id) return false;
                  if (!targetStudentId) return true;
                  const enr = enrollments.find((e) => e.id === m.enrollmentId);
                  return enr?.studentId === targetStudentId;
                }),
              };
            }),
        );
      },
      count: ({
        where,
      }: {
        where?: {
          isPublishedToStudents?: boolean;
          courseOffering?: { enrollments?: { some?: { studentId?: string; status?: string } } };
        };
      }) => {
        const targetStudentId = where?.courseOffering?.enrollments?.some?.studentId;
        return Promise.resolve(
          assessments.filter((a) => {
            if (
              where?.isPublishedToStudents !== undefined &&
              a.isPublishedToStudents !== where.isPublishedToStudents
            ) {
              return false;
            }
            if (
              targetStudentId &&
              !enrollments.some(
                (e) =>
                  e.courseOfferingId === a.courseOfferingId &&
                  e.studentId === targetStudentId &&
                  e.status === 'ENROLLED',
              )
            ) {
              return false;
            }
            return true;
          }).length,
        );
      },
    },

    courseResult: {
      findMany: ({
        where,
      }: {
        where?: { status?: CourseResultStatus; enrollment?: { studentId?: string } };
      }) =>
        Promise.resolve(
          courseResults
            .filter((cr) => {
              if (where?.status && cr.status !== where.status) return false;
              if (where?.enrollment?.studentId) {
                const enr = enrollments.find((e) => e.id === cr.enrollmentId);
                if (!enr || enr.studentId !== where.enrollment.studentId) return false;
              }
              return true;
            })
            .map((cr) => ({
              ...cr,
              courseOffering: must(
                offerings.find((o) => o.id === cr.courseOfferingId),
                `offering ${cr.courseOfferingId}`,
              ),
            })),
        ),
      count: ({
        where,
      }: {
        where?: { status?: CourseResultStatus; enrollment?: { studentId?: string } };
      }) =>
        Promise.resolve(
          courseResults.filter((cr) => {
            if (where?.status && cr.status !== where.status) return false;
            if (where?.enrollment?.studentId) {
              const enr = enrollments.find((e) => e.id === cr.enrollmentId);
              if (!enr || enr.studentId !== where.enrollment.studentId) return false;
            }
            return true;
          }).length,
        ),
    },

    studentAcademicHistory: {
      findMany: ({ where }: { where?: { studentId?: string } }) =>
        Promise.resolve(
          academicHistories.filter((h) => !where?.studentId || h.studentId === where.studentId),
        ),
    },

    certificate: {
      findMany: ({ where }: { where?: { studentId?: string } }) =>
        Promise.resolve(
          certificates.filter((c) => !where?.studentId || c.studentId === where.studentId),
        ),
      count: ({ where }: { where?: { studentId?: string; status?: CertificateStatus } }) =>
        Promise.resolve(
          certificates.filter(
            (c) =>
              (!where?.studentId || c.studentId === where.studentId) &&
              (!where?.status || c.status === where.status),
          ).length,
        ),
    },

    notification: {
      findMany: ({ where }: { where?: { userId?: string; isRead?: boolean } }) =>
        Promise.resolve(
          notifications.filter((n) => {
            if (where?.userId && n.userId !== where.userId) return false;
            if (where?.isRead !== undefined && n.isRead !== where.isRead) return false;
            return true;
          }),
        ),
      count: ({ where }: { where?: { userId?: string; isRead?: boolean } }) =>
        Promise.resolve(
          notifications.filter((n) => {
            if (where?.userId && n.userId !== where.userId) return false;
            if (where?.isRead !== undefined && n.isRead !== where.isRead) return false;
            return true;
          }).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(notifications.find((n) => n.id === where.id) ?? null),
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: { isRead?: boolean; readAt?: Date | null };
      }) => {
        const found = must(
          notifications.find((n) => n.id === where.id),
          `notification ${where.id}`,
        );
        Object.assign(found, data);
        return Promise.resolve(found);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId?: string; isRead?: boolean };
        data: { isRead?: boolean; readAt?: Date | null };
      }) => {
        let count = 0;
        for (const n of notifications) {
          if (where.userId && n.userId !== where.userId) continue;
          if (where.isRead !== undefined && n.isRead !== where.isRead) continue;
          Object.assign(n, data);
          count++;
        }
        return Promise.resolve({ count });
      },
    },

    announcement: {
      findMany: ({
        where,
      }: {
        where?: {
          status?: AnnouncementStatus;
          AND?: Array<{ OR?: Array<Record<string, unknown>> }>;
        };
      }) => {
        const audienceConds = where?.AND?.[1]?.OR ?? [];
        const allowedAudiences = audienceConds.map((c) => ({
          type: c.audienceType as AnnouncementAudience,
          targetId: c.targetId as string | { in: string[] } | undefined,
        }));
        const now = new Date();
        return Promise.resolve(
          announcements.filter((a) => {
            if (where?.status && a.status !== where.status) return false;
            if (a.expiresAt && a.expiresAt <= now) return false;
            if (allowedAudiences.length === 0) return true;
            return allowedAudiences.some((cond) => {
              if (cond.type !== a.audienceType) return false;
              if (!cond.targetId) return true;
              if (typeof cond.targetId === 'string') return a.targetId === cond.targetId;
              return a.targetId !== null && cond.targetId.in.includes(a.targetId);
            });
          }),
        );
      },
      count: () =>
        Promise.resolve(
          announcements.filter(
            (a) =>
              a.status === AnnouncementStatus.PUBLISHED &&
              (a.audienceType === AnnouncementAudience.ALL ||
                a.audienceType === AnnouncementAudience.STUDENT),
          ).length,
        ),
    },
  };

  return Object.assign(db, {
    $transaction: <T>(fn: (tx: typeof db) => Promise<T>): Promise<T> => fn(db),
  });
}

describe('Phase 8 — Student Portal Self-Service & Communication (E2E)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase8PrismaMock>;
  let s1NotificationId: string;
  let s1Notification2Id: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase8PrismaMock();
    const passHash = await hashPassword('TestPass123');

    const teacherRole = must(
      prismaMock.roles.find((r) => r.code === 'TEACHER'),
      'TEACHER role',
    );
    const studentRole = must(
      prismaMock.roles.find((r) => r.code === 'STUDENT'),
      'STUDENT role',
    );

    const tUserId = randomUUID();
    const s1UserId = randomUUID();
    const s2UserId = randomUUID();

    prismaMock.users.push(
      {
        id: tUserId,
        roleId: teacherRole.id,
        phone: null,
        email: null,
        username: 'teacher.phase8',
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
        id: s1UserId,
        roleId: studentRole.id,
        phone: '+251900000801',
        email: 's1.p8@estudent.local',
        username: 'student1.phase8',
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
        id: s2UserId,
        roleId: studentRole.id,
        phone: '+251900000802',
        email: 's2.p8@estudent.local',
        username: 'student2.phase8',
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

    const teacherId = randomUUID();
    prismaMock.teachers.push({
      id: teacherId,
      userId: tUserId,
      teacherCode: 'TCH-08',
      titleEn: 'Memhir',
      titleAm: 'መምህር',
      firstNameEn: 'Dawit',
      lastNameEn: 'Kassa',
      firstNameAm: 'ዳዊት',
      lastNameAm: 'ካሳ',
      employmentStatus: 'ACTIVE',
    });

    const program1Id = randomUUID();
    const otherProgramId = randomUUID();
    const level1Id = randomUUID();
    const classGroupId = randomUUID();

    const s1Id = randomUUID();
    const s2Id = randomUUID();
    prismaMock.students.push(
      {
        id: s1Id,
        userId: s1UserId,
        studentCode: 'EEGG-2026-0801',
        firstNameEn: 'Hanna',
        middleNameEn: null,
        lastNameEn: 'Girma',
        firstNameAm: 'ሐና',
        middleNameAm: null,
        lastNameAm: 'ግርማ',
        gender: Gender.FEMALE,
        dateOfBirth: null,
        phone: '+251900000801',
        email: 's1.p8@estudent.local',
        emergencyContactName: 'Girma Tadesse',
        emergencyContactPhone: '+251911000000',
        admissionDate: new Date('2026-09-14T00:00:00Z'),
        enrollmentStatus: 'ACTIVE',
        currentProgramId: program1Id,
        currentAcademicLevelId: level1Id,
        currentClassGroupId: classGroupId,
        currentProgram: {
          id: program1Id,
          code: 'REG-CERT',
          nameEn: 'Regular Spiritual Curriculum',
          nameAm: 'መደበኛ ሥርዓተ ትምህርት',
        },
        currentAcademicLevel: {
          id: level1Id,
          code: 'LVL-1',
          nameEn: 'Year 1',
          nameAm: '፩ኛ ዓመት',
        },
        currentClassGroup: {
          id: classGroupId,
          code: 'GRP-A',
          nameEn: 'Group A',
          nameAm: 'ምድብ ሀ',
        },
      },
      {
        id: s2Id,
        userId: s2UserId,
        studentCode: 'EEGG-2026-0802',
        firstNameEn: 'Yonas',
        middleNameEn: null,
        lastNameEn: 'Bekele',
        firstNameAm: 'ዮናስ',
        middleNameAm: null,
        lastNameAm: 'በቀለ',
        gender: Gender.MALE,
        dateOfBirth: null,
        phone: '+251900000802',
        email: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        admissionDate: new Date('2026-09-14T00:00:00Z'),
        enrollmentStatus: 'ACTIVE',
        currentProgramId: otherProgramId,
        currentAcademicLevelId: level1Id,
        currentClassGroupId: null,
        currentProgram: {
          id: otherProgramId,
          code: 'OTH',
          nameEn: 'Other Program',
          nameAm: 'ሌላ መርሐግብር',
        },
        currentAcademicLevel: null,
        currentClassGroup: null,
      },
    );

    const off1Id = randomUUID();
    const off2Id = randomUUID();
    prismaMock.offerings.push(
      {
        id: off1Id,
        sectionCode: 'A',
        course: {
          code: 'DOCT-101',
          titleEn: 'Doctrine I',
          titleAm: 'ትምህርተ ሃይማኖት ፩',
          creditHours: new Prisma.Decimal('3.00'),
        },
        semester: {
          code: 'SEM-1',
          nameEn: 'First Semester',
          nameAm: 'አንደኛ መንፈቀ ዓመት',
          sequenceOrder: 1,
          academicYear: {
            code: 'AY-2026',
            nameEn: '2026 Academic Year',
            nameAm: '2019 ዓ.ም.',
            startDate: new Date('2026-09-14T00:00:00Z'),
          },
        },
        classGroup: { nameEn: 'Group A', nameAm: 'ምድብ ሀ' },
      },
      {
        id: off2Id,
        sectionCode: 'B',
        course: {
          code: 'GEEZ-101',
          titleEn: "Ge'ez I",
          titleAm: 'ግዕዝ ፩',
          creditHours: new Prisma.Decimal('2.00'),
        },
        semester: {
          code: 'SEM-1',
          nameEn: 'First Semester',
          nameAm: 'አንደኛ መንፈቀ ዓመት',
          sequenceOrder: 1,
          academicYear: {
            code: 'AY-2026',
            nameEn: '2026 Academic Year',
            nameAm: '2019 ዓ.ም.',
            startDate: new Date('2026-09-14T00:00:00Z'),
          },
        },
        classGroup: { nameEn: 'Group A', nameAm: 'ምድብ ሀ' },
      },
    );

    prismaMock.teacherAssignments.push({
      id: randomUUID(),
      teacherId,
      courseOfferingId: off1Id,
      isActive: true,
    });

    const enr1Off1 = randomUUID();
    const enr1Off2 = randomUUID();
    const enr2Off2 = randomUUID();
    prismaMock.enrollments.push(
      {
        id: enr1Off1,
        studentId: s1Id,
        courseOfferingId: off1Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
      {
        id: enr1Off2,
        studentId: s1Id,
        courseOfferingId: off2Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
      {
        id: enr2Off2,
        studentId: s2Id,
        courseOfferingId: off2Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
    );

    const ses1 = randomUUID();
    const ses2 = randomUUID();
    prismaMock.sessions.push(
      {
        id: ses1,
        courseOfferingId: off1Id,
        sessionDate: new Date('2026-10-01T00:00:00Z'),
        sessionNumber: 1,
        topicEn: 'Week 1 Lesson',
        topicAm: 'የ፩ኛ ሳምንት ትምህርት',
      },
      {
        id: ses2,
        courseOfferingId: off1Id,
        sessionDate: new Date('2026-10-08T00:00:00Z'),
        sessionNumber: 2,
        topicEn: 'Week 2 Lesson',
        topicAm: 'የ፪ኛ ሳምንት ትምህርት',
      },
    );
    prismaMock.attendanceRecords.push(
      {
        id: randomUUID(),
        enrollmentId: enr1Off1,
        courseOfferingId: off1Id,
        attendanceSessionId: ses1,
        status: AttendanceStatus.PRESENT,
        remarks: null,
      },
      {
        id: randomUUID(),
        enrollmentId: enr1Off1,
        courseOfferingId: off1Id,
        attendanceSessionId: ses2,
        status: AttendanceStatus.ABSENT,
        remarks: null,
      },
    );

    const publishedAssessId = randomUUID();
    const hiddenAssessId = randomUUID();
    prismaMock.assessments.push(
      {
        id: publishedAssessId,
        courseOfferingId: off1Id,
        titleEn: 'Published Quiz 1',
        titleAm: 'ይፋ የተደረገ ፈተና ፩',
        maxScore: new Prisma.Decimal(20),
        assessmentDate: new Date('2026-10-15T00:00:00Z'),
        dueDate: null,
        sequenceOrder: 1,
        isPublishedToStudents: true,
        category: { code: 'QUIZ', nameEn: 'Quiz', nameAm: 'አጭር ፈተና' },
      },
      {
        id: hiddenAssessId,
        courseOfferingId: off1Id,
        titleEn: 'Internal Draft Exam',
        titleAm: 'ድብቅ ረቂቅ ፈተና',
        maxScore: new Prisma.Decimal(80),
        assessmentDate: null,
        dueDate: null,
        sequenceOrder: 2,
        isPublishedToStudents: false,
        category: { code: 'EXAM', nameEn: 'Exam', nameAm: 'ፈተና' },
      },
    );
    prismaMock.marks.push({
      id: randomUUID(),
      enrollmentId: enr1Off1,
      assessmentId: publishedAssessId,
      status: MarkStatus.GRADED,
      rawScore: new Prisma.Decimal(18),
      remarks: 'Good work',
    });

    // Results: DOCT-101 is PUBLISHED (88 -> A), GEEZ-101 is DRAFT (should stay hidden)
    prismaMock.courseResults.push(
      {
        id: randomUUID(),
        enrollmentId: enr1Off1,
        courseOfferingId: off1Id,
        status: CourseResultStatus.PUBLISHED,
        attendancePercentage: new Prisma.Decimal('50.00'),
        finalNumericScore: new Prisma.Decimal('88.00'),
        letterGrade: 'A',
        gradePoints: new Prisma.Decimal('4.00'),
        isPassed: true,
        publishedAt: new Date(),
        updatedAt: new Date(),
        revisionNumber: 1,
        calculationBreakdownJson: { categories: [], warnings: [] },
      },
      {
        id: randomUUID(),
        enrollmentId: enr1Off2,
        courseOfferingId: off2Id,
        status: CourseResultStatus.DRAFT,
        attendancePercentage: null,
        finalNumericScore: new Prisma.Decimal('60.00'),
        letterGrade: 'C',
        gradePoints: new Prisma.Decimal('2.00'),
        isPassed: true,
        publishedAt: null,
        updatedAt: new Date(),
        revisionNumber: 1,
        calculationBreakdownJson: { categories: [], warnings: [] },
      },
    );

    prismaMock.academicHistories.push({
      id: randomUUID(),
      studentId: s1Id,
      actionType: AcademicHistoryAction.ADMITTED,
      status: AcademicHistoryStatus.IN_PROGRESS,
      effectiveDate: new Date('2026-09-14T00:00:00Z'),
      remarks: 'Initial Year 1 admission',
      academicYear: { code: 'AY-2026', nameEn: '2026 Academic Year', nameAm: '2019 ዓ.ም.' },
      semester: { nameEn: 'First Semester', nameAm: 'አንደኛ መንፈቀ ዓመት' },
      program: { nameEn: 'Regular Spiritual Curriculum', nameAm: 'መደበኛ ሥርዓተ ትምህርት' },
      academicLevel: { nameEn: 'Year 1', nameAm: '፩ኛ ዓመት' },
      classGroup: { nameEn: 'Group A', nameAm: 'ምድብ ሀ' },
    });

    prismaMock.certificates.push(
      {
        id: randomUUID(),
        certificateNumber: 'CERT-2026-0001',
        verificationToken: 'verif-token-s1',
        studentId: s1Id,
        issueDate: new Date('2026-12-01T00:00:00Z'),
        status: CertificateStatus.ISSUED,
        revokedAt: null,
        revokedReason: null,
        template: {
          code: 'COURSE-CERT',
          nameEn: 'Course Completion Certificate',
          nameAm: 'የኮርስ ማጠናቀቂያ የምስክር ወረቀት',
          templateType: CertificateTemplateType.COURSE_COMPLETION,
          headerTextEn: 'Certificate of Completion',
          headerTextAm: 'የትምህርት ማጠናቀቂያ ምስክር ወረቀት',
          bodyTemplateEn: 'Awarded to the student for successful course completion.',
          bodyTemplateAm: 'ትምህርቱን በስኬት ስላጠናቀቁ ተሰጥቷል።',
          signatoryTitleEn: 'Academic Coordinator',
          signatoryTitleAm: 'የትምህርት ክፍል ኃላፊ',
        },
        program: { nameEn: 'Regular Spiritual Curriculum', nameAm: 'መደበኛ ሥርዓተ ትምህርት' },
        academicLevel: { nameEn: 'Year 1', nameAm: '፩ኛ ዓመት' },
        courseOffering: { course: { titleEn: 'Doctrine I', titleAm: 'ትምህርተ ሃይማኖት ፩' } },
      },
      {
        id: randomUUID(),
        certificateNumber: 'CERT-2026-0002',
        verificationToken: 'verif-token-s2',
        studentId: s2Id,
        issueDate: new Date('2026-12-01T00:00:00Z'),
        status: CertificateStatus.ISSUED,
        revokedAt: null,
        revokedReason: null,
        template: {
          code: 'COURSE-CERT',
          nameEn: 'Course Completion Certificate',
          nameAm: 'የኮርስ ማጠናቀቂያ የምስክር ወረቀት',
          templateType: CertificateTemplateType.COURSE_COMPLETION,
          headerTextEn: 'Certificate of Completion',
          headerTextAm: 'የትምህርት ማጠናቀቂያ ምስክር ወረቀት',
          bodyTemplateEn: 'Awarded',
          bodyTemplateAm: 'ተሰጥቷል',
          signatoryTitleEn: 'Academic Coordinator',
          signatoryTitleAm: 'የትምህርት ክፍል ኃላፊ',
        },
        program: null,
        academicLevel: null,
        courseOffering: null,
      },
    );

    s1NotificationId = randomUUID();
    s1Notification2Id = randomUUID();
    prismaMock.notifications.push(
      {
        id: s1NotificationId,
        userId: s1UserId,
        type: NotificationType.RESULT_PUBLISHED,
        titleEn: 'Result Published: DOCT-101',
        titleAm: 'ውጤት ይፋ ሆኗል: DOCT-101',
        messageEn: 'Your final result for DOCT-101 has been published.',
        messageAm: 'የDOCT-101 ውጤትዎ ይፋ ሆኗል።',
        referenceType: 'CourseResult',
        referenceId: null,
        isRead: false,
        readAt: null,
        createdAt: new Date(),
      },
      {
        id: s1Notification2Id,
        userId: s1UserId,
        type: NotificationType.ANNOUNCEMENT,
        titleEn: 'Welcome Notice',
        titleAm: 'እንኳን ደህና መጡ',
        messageEn: 'Portal welcome guide.',
        messageAm: 'የፖርታል መመሪያ።',
        referenceType: null,
        referenceId: null,
        isRead: false,
        readAt: null,
        createdAt: new Date(),
      },
    );

    prismaMock.announcements.push(
      {
        id: randomUUID(),
        titleEn: 'Semester Schedule',
        titleAm: 'የመንፈቀ ዓመት መርሐግብር',
        bodyEn: 'Published to all students.',
        bodyAm: 'ለሁሉም ተማሪዎች።',
        audienceType: AnnouncementAudience.STUDENT,
        targetId: null,
        priority: AnnouncementPriority.IMPORTANT,
        status: AnnouncementStatus.PUBLISHED,
        publishedAt: new Date(),
        expiresAt: null,
        createdAt: new Date(),
      },
      {
        id: randomUUID(),
        titleEn: 'Faculty Only Notice',
        titleAm: 'ለመምህራን ብቻ',
        bodyEn: 'Teachers only.',
        bodyAm: 'ለመምህራን ብቻ።',
        audienceType: AnnouncementAudience.TEACHER,
        targetId: null,
        priority: AnnouncementPriority.NORMAL,
        status: AnnouncementStatus.PUBLISHED,
        publishedAt: new Date(),
        expiresAt: null,
        createdAt: new Date(),
      },
      {
        id: randomUUID(),
        titleEn: 'Unpublished Draft',
        titleAm: 'ያልታተመ ረቂቅ',
        bodyEn: 'Draft.',
        bodyAm: 'ረቂቅ።',
        audienceType: AnnouncementAudience.ALL,
        targetId: null,
        priority: AnnouncementPriority.NORMAL,
        status: AnnouncementStatus.DRAFT,
        publishedAt: null,
        expiresAt: null,
        createdAt: new Date(),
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

  it('provides full self-service student views while enforcing self-isolation, unpublished guards, and role boundaries', async () => {
    const teacherToken = await loginAs('teacher.phase8', '10.8.0.1');
    const student1Token = await loginAs('student1.phase8', '10.8.0.2');
    const student2Token = await loginAs('student2.phase8', '10.8.0.3');

    // Non-student cannot access student /me/* endpoints
    await request(app.getHttpServer())
      .get('/api/v1/me/dashboard')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/me/transcript')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);

    // Dashboard KPIs
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/me/dashboard')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const dash = dashRes.body as StudentDashboardSummaryDto;
    expect(dash.enrolledCoursesCount).toBe(2);
    expect(dash.overallAttendanceRatePercent).toBe(50);
    expect(dash.publishedAssessmentsCount).toBe(1);
    expect(dash.publishedResultsCount).toBe(1);
    expect(dash.unreadNotificationsCount).toBe(2);
    expect(dash.issuedCertificatesCount).toBe(1);

    // Profile & Courses with instructors
    const profRes = await request(app.getHttpServer())
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((profRes.body as StudentProfileDetailDto).studentCode).toBe('EEGG-2026-0801');

    // Student edits own Gibi Gubae service division & university campus details
    const patchProfRes = await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({
        serviceDepartment: 'ትምህርት ክፍል',
        universityDepartment: 'Animal Science',
        studyYear: '1ኛ ዓመት',
        dormBlock: 'A',
        dormRoom: '101',
      })
      .expect(200);
    const patchedProf = patchProfRes.body as StudentProfileDetailDto;
    expect(patchedProf.serviceDepartment).toBe('ትምህርት ክፍል');
    expect(patchedProf.universityDepartment).toBe('Animal Science');
    expect(patchedProf.studyYear).toBe('1ኛ ዓመት');
    expect(patchedProf.dormBlock).toBe('A');
    expect(patchedProf.dormRoom).toBe('101');

    // Mass assignment of studentCode/programId rejected cleanly (400) & Teacher cannot hit /me/profile (403)
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${student1Token}`)
      .send({ studentCode: 'HACKED-0001' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/v1/me/profile')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ dormBlock: 'B' })
      .expect(403);

    const coursesRes = await request(app.getHttpServer())
      .get('/api/v1/me/courses')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const courses = coursesRes.body as PaginatedResponse<StudentEnrolledCourseDto>;
    expect(courses.data).toHaveLength(2);
    const doctCourse = must(
      courses.data.find((c) => c.courseCode === 'DOCT-101'),
      'DOCT-101 course',
    );
    expect(doctCourse.teacherNamesEn).toEqual(['Memhir Dawit Kassa']);

    // Attendance scoped to Student 1
    const attRes = await request(app.getHttpServer())
      .get('/api/v1/me/attendance')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const att = attRes.body as StudentAttendanceOverviewDto;
    expect(att.overallRatePercent).toBe(50);
    expect(att.records).toHaveLength(2);

    // Assessments strictly exclude unpublished draft assessments
    const assessRes = await request(app.getHttpServer())
      .get('/api/v1/me/assessments')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const assessList = assessRes.body as StudentAssessmentItemDto[];
    expect(assessList).toHaveLength(1);
    expect(assessList[0]?.titleEn).toBe('Published Quiz 1');
    expect(assessList[0]?.rawScore).toBe('18');

    // Transcript & Academic History strictly include ONLY PUBLISHED results (GEEZ-101 DRAFT stays hidden!)
    const transcriptRes = await request(app.getHttpServer())
      .get('/api/v1/me/transcript')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const transcript = transcriptRes.body as StudentTranscriptResponseDto;
    expect(transcript.totalPublishedCourses).toBe(1);
    expect(transcript.cumulativeAverageScore).toBe('88.00');
    expect(transcript.cumulativeGpa).toBe('4.00');

    const histRes = await request(app.getHttpServer())
      .get('/api/v1/me/academic-history')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const hist = histRes.body as StudentAcademicHistoryResponseDto;
    expect(hist.history).toHaveLength(1);
    expect(hist.publishedResults).toHaveLength(1);

    // Certificates isolated per student
    const certsRes = await request(app.getHttpServer())
      .get('/api/v1/me/certificates')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const certs = certsRes.body as StudentCertificateDto[];
    expect(certs).toHaveLength(1);
    expect(certs[0]?.certificateNumber).toBe('CERT-2026-0001');

    // Notifications: Student 2 cannot mark Student 1's notification read (403)
    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${s1NotificationId}/read`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);

    const notifRes = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((notifRes.body as NotificationListResponseDto).unreadCount).toBe(2);

    const readOneRes = await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${s1NotificationId}/read`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((readOneRes.body as NotificationDto).isRead).toBe(true);

    await request(app.getHttpServer())
      .patch('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);

    const notifAfter = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((notifAfter.body as NotificationListResponseDto).unreadCount).toBe(0);

    // Announcements filtered by audience + PUBLISHED status
    const annRes = await request(app.getHttpServer())
      .get('/api/v1/announcements')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    const annList = annRes.body as AnnouncementDto[];
    expect(annList).toHaveLength(1);
    expect(annList[0]?.titleEn).toBe('Semester Schedule');
  });
});
