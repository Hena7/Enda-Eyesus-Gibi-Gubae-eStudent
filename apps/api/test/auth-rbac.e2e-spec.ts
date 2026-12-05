import type {
  AuditLogEntryDto,
  IssuedActivationCodeResponse,
  IssuedResetTokenResponse,
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherCourseOfferingDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { UserStatus, type RoleCode } from '@prisma/client';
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

interface MemStudent {
  id: string;
  userId: string;
  studentCode: string;
  firstNameEn: string;
  middleNameEn: string | null;
  lastNameEn: string;
  firstNameAm: string;
  middleNameAm: string | null;
  lastNameAm: string;
  gender: 'MALE' | 'FEMALE';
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
  isArchived: boolean;
  createdAt: Date;
  user: { status: UserStatus };
  currentProgram: { id: string; code: string; nameEn: string; nameAm: string } | null;
  currentAcademicLevel: { id: string; code: string; nameEn: string; nameAm: string } | null;
  currentClassGroup: { id: string; code: string; nameEn: string; nameAm: string } | null;
}

interface MemTeacher {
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
}

interface LoginResponseBody {
  accessToken: string;
  refreshToken: string;
}

function mustFind<T>(item: T | undefined, label: string): T {
  if (!item) {
    throw new Error(`Missing test record: ${label}`);
  }
  return item;
}

function createInMemoryPrisma() {
  const roles: Array<{ id: string; code: RoleCode; permissions: string[] }> = [
    {
      id: randomUUID(),
      code: 'SUPER_ADMIN',
      permissions: ['users:manage', 'settings:manage', 'audit:read'],
    },
    {
      id: randomUUID(),
      code: 'TEACHER',
      permissions: ['attendance:write', 'marks:write'],
    },
    {
      id: randomUUID(),
      code: 'STUDENT',
      permissions: ['student_portal:read_self'],
    },
  ];

  const users: MemUser[] = [];
  const students: MemStudent[] = [];
  const teachers: MemTeacher[] = [];
  const offerings: Array<{
    id: string;
    courseCode: string;
    courseTitleEn: string;
    courseTitleAm: string;
    semesterNameEn: string;
    semesterNameAm: string;
    classGroupNameEn: string;
    classGroupNameAm: string;
    sectionCode: string;
  }> = [];
  const teacherAssignments: Array<{
    id: string;
    teacherId: string;
    courseOfferingId: string;
    assignmentRole: 'PRIMARY' | 'CO_TEACHER';
    isActive: boolean;
    assignedAt: Date;
  }> = [];
  const enrollments: Array<{
    id: string;
    studentId: string;
    courseOfferingId: string;
    status: 'ENROLLED' | 'DROPPED' | 'COMPLETED' | 'WITHDRAWN';
    enrolledAt: Date;
  }> = [];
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
  const passwordResetTokens: Array<{
    id: string;
    userId: string;
    tokenHash: string;
    issuedByAdminId: string | null;
    expiresAt: Date;
    usedAt: Date | null;
    createdAt: Date;
  }> = [];
  const auditLogs: Array<{
    id: string;
    actorUserId: string | null;
    actorRole: string | null;
    action: string;
    entityType: string;
    entityId: string | null;
    beforeJson: unknown;
    afterJson: unknown;
    reason: string | null;
    createdAt: Date;
  }> = [];
  const systemSettings: Array<{
    id: string;
    key: string;
    valueJson: unknown;
    category: string;
    description: string | null;
    updatedById: string | null;
    updatedAt: Date;
  }> = [];

  const hydrateUser = (u: MemUser) => {
    const role = mustFind(
      roles.find((r) => r.id === u.roleId),
      `role ${u.roleId}`,
    );
    const studentProfile = students.find((s) => s.userId === u.id) ?? null;
    const teacherProfile = teachers.find((t) => t.userId === u.id) ?? null;
    return {
      ...u,
      role: {
        id: role.id,
        code: role.code,
        rolePermissions: role.permissions.map((code) => ({ permission: { code } })),
      },
      studentProfile,
      teacherProfile,
    };
  };

  const db = {
    roles,
    users,
    students,
    teachers,
    offerings,
    teacherAssignments,
    enrollments,
    auditLogs,
    isHealthy: jest.fn().mockResolvedValue(true),
    onModuleInit: jest.fn(),
    onModuleDestroy: jest.fn(),
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => fn(db),

    role: {
      findUnique: ({ where }: { where: { code: RoleCode } }) =>
        Promise.resolve(roles.find((r) => r.code === where.code) ?? null),
    },

    user: {
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = users.find((u) => u.id === where.id);
        return Promise.resolve(found ? hydrateUser(found) : null);
      },
      findFirst: ({ where }: { where: { OR: Array<Record<string, unknown>> } }) => {
        const match = users.find((u) =>
          where.OR.some((cond) => {
            if (typeof cond.phone === 'string' && u.phone === cond.phone) return true;
            if (cond.email && typeof cond.email === 'object' && 'equals' in cond.email) {
              const target = (cond.email as { equals: string }).equals.toLowerCase();
              return u.email?.toLowerCase() === target;
            }
            if (cond.username && typeof cond.username === 'object' && 'equals' in cond.username) {
              const target = (cond.username as { equals: string }).equals.toLowerCase();
              return u.username?.toLowerCase() === target;
            }
            return false;
          }),
        );
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      findMany: () =>
        Promise.resolve(
          users.map((u) => ({
            ...hydrateUser(u),
            _count: {
              refreshSessions: refreshSessions.filter(
                (s) => s.userId === u.id && s.revokedAt === null && s.expiresAt > new Date(),
              ).length,
            },
          })),
        ),
      count: () => Promise.resolve(users.length),
      create: ({ data }: { data: Partial<MemUser> & { roleId: string } }) => {
        if (
          (data.username && users.some((u) => u.username === data.username)) ||
          (data.email && users.some((u) => u.email === data.email)) ||
          (data.phone && users.some((u) => u.phone === data.phone))
        ) {
          return Promise.reject(new Error('Duplicate user'));
        }
        const created: MemUser = {
          id: randomUUID(),
          roleId: data.roleId,
          phone: data.phone ?? null,
          email: data.email ?? null,
          username: data.username ?? null,
          passwordHash: data.passwordHash ?? null,
          status: data.status ?? UserStatus.PENDING_ACTIVATION,
          preferredLocale: data.preferredLocale ?? 'am',
          tokenVersion: 1,
          lastLoginAt: null,
          activatedAt: null,
          deactivatedAt: null,
          createdAt: new Date(),
        };
        users.push(created);
        return Promise.resolve(hydrateUser(created));
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const user = mustFind(
          users.find((u) => u.id === where.id),
          `user ${where.id}`,
        );
        for (const [k, v] of Object.entries(data)) {
          if (k === 'tokenVersion' && typeof v === 'object' && v && 'increment' in v) {
            user.tokenVersion += (v as { increment: number }).increment;
          } else {
            (user as unknown as Record<string, unknown>)[k] = v;
          }
        }
        return Promise.resolve(hydrateUser(user));
      },
    },

    activationCode: {
      findFirst: ({ where }: { where: { userId: string } }) => {
        const matches = activationCodes
          .filter((c) => c.userId === where.userId && c.usedAt === null && c.expiresAt > new Date())
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return Promise.resolve(matches[0] ?? null);
      },
      create: ({
        data,
      }: {
        data: { userId: string; codeHash: string; expiresAt: Date; createdById: string };
      }) => {
        const item = {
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
        activationCodes.push(item);
        return Promise.resolve(item);
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const item = mustFind(
          activationCodes.find((c) => c.id === where.id),
          `activationCode ${where.id}`,
        );
        if (data.attempts && typeof data.attempts === 'object' && 'increment' in data.attempts) {
          item.attempts += (data.attempts as { increment: number }).increment;
        }
        if ('usedAt' in data) {
          item.usedAt = data.usedAt as Date | null;
        }
        return Promise.resolve(item);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId: string; usedAt: null };
        data: { usedAt: Date };
      }) => {
        let count = 0;
        for (const c of activationCodes) {
          if (c.userId === where.userId && c.usedAt === null) {
            c.usedAt = data.usedAt;
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    refreshSession: {
      findUnique: ({ where }: { where: { tokenHash: string } }) => {
        const found = refreshSessions.find((s) => s.tokenHash === where.tokenHash);
        if (!found) return Promise.resolve(null);
        const user = mustFind(
          users.find((u) => u.id === found.userId),
          `user ${found.userId}`,
        );
        return Promise.resolve({ ...found, user: hydrateUser(user) });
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
        const item = {
          id: randomUUID(),
          userId: data.userId,
          tokenFamilyId: data.tokenFamilyId,
          tokenHash: data.tokenHash,
          userAgent: data.userAgent,
          ipHash: data.ipHash,
          expiresAt: data.expiresAt,
          revokedAt: null,
          revokedReason: null,
          replacedBySessionId: null,
          createdAt: new Date(),
        };
        refreshSessions.push(item);
        return Promise.resolve(item);
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const item = mustFind(
          refreshSessions.find((s) => s.id === where.id),
          `refreshSession ${where.id}`,
        );
        Object.assign(item, data);
        return Promise.resolve(item);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId?: string; tokenFamilyId?: string; revokedAt: null };
        data: Record<string, unknown>;
      }) => {
        let count = 0;
        for (const s of refreshSessions) {
          const matchesUser = !where.userId || s.userId === where.userId;
          const matchesFam = !where.tokenFamilyId || s.tokenFamilyId === where.tokenFamilyId;
          if (matchesUser && matchesFam && s.revokedAt === null) {
            Object.assign(s, data);
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    passwordResetToken: {
      findUnique: ({ where }: { where: { tokenHash: string } }) =>
        Promise.resolve(passwordResetTokens.find((t) => t.tokenHash === where.tokenHash) ?? null),
      create: ({
        data,
      }: {
        data: {
          userId: string;
          tokenHash: string;
          issuedByAdminId: string | null;
          expiresAt: Date;
        };
      }) => {
        const item = {
          id: randomUUID(),
          userId: data.userId,
          tokenHash: data.tokenHash,
          issuedByAdminId: data.issuedByAdminId,
          expiresAt: data.expiresAt,
          usedAt: null,
          createdAt: new Date(),
        };
        passwordResetTokens.push(item);
        return Promise.resolve(item);
      },
      update: ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        const item = mustFind(
          passwordResetTokens.find((t) => t.id === where.id),
          `passwordResetToken ${where.id}`,
        );
        Object.assign(item, data);
        return Promise.resolve(item);
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { userId: string; usedAt: null };
        data: { usedAt: Date };
      }) => {
        let count = 0;
        for (const t of passwordResetTokens) {
          if (t.userId === where.userId && t.usedAt === null) {
            t.usedAt = data.usedAt;
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    auditLog: {
      create: ({
        data,
      }: {
        data: {
          actorUserId: string | null;
          actorRole: string | null;
          action: string;
          entityType: string;
          entityId: string | null;
          beforeJson?: unknown;
          afterJson?: unknown;
          reason: string | null;
        };
      }) => {
        const entry = {
          id: randomUUID(),
          actorUserId: data.actorUserId,
          actorRole: data.actorRole,
          action: data.action,
          entityType: data.entityType,
          entityId: data.entityId,
          beforeJson: data.beforeJson ?? null,
          afterJson: data.afterJson ?? null,
          reason: data.reason,
          createdAt: new Date(),
        };
        auditLogs.push(entry);
        return Promise.resolve(entry);
      },
      findMany: () => Promise.resolve(auditLogs),
      count: () => Promise.resolve(auditLogs.length),
    },

    systemSetting: {
      findMany: () => Promise.resolve(systemSettings),
      findUnique: ({ where }: { where: { key: string } }) =>
        Promise.resolve(systemSettings.find((s) => s.key === where.key) ?? null),
      upsert: ({
        where,
        create,
        update,
      }: {
        where: { key: string };
        create: {
          key: string;
          valueJson: unknown;
          category: string;
          description?: string;
          updatedById?: string;
        };
        update: Record<string, unknown>;
      }) => {
        const existing = systemSettings.find((s) => s.key === where.key);
        if (existing) {
          Object.assign(existing, update, { updatedAt: new Date() });
          return Promise.resolve(existing);
        }
        const created = {
          id: randomUUID(),
          key: create.key,
          valueJson: create.valueJson,
          category: create.category,
          description: create.description ?? null,
          updatedById: create.updatedById ?? null,
          updatedAt: new Date(),
        };
        systemSettings.push(created);
        return Promise.resolve(created);
      },
    },

    student: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(students.find((s) => s.id === where.id) ?? null),
    },

    courseOffering: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(offerings.find((o) => o.id === where.id) ?? null),
    },

    teacherAssignment: {
      findMany: ({ where }: { where: { teacherId: string; isActive: boolean } }) =>
        Promise.resolve(
          teacherAssignments
            .filter((a) => a.teacherId === where.teacherId && a.isActive === where.isActive)
            .map((a) => {
              const offering = mustFind(
                offerings.find((o) => o.id === a.courseOfferingId),
                `offering ${a.courseOfferingId}`,
              );
              return {
                ...a,
                courseOffering: {
                  ...offering,
                  course: {
                    code: offering.courseCode,
                    titleEn: offering.courseTitleEn,
                    titleAm: offering.courseTitleAm,
                  },
                  semester: {
                    nameEn: offering.semesterNameEn,
                    nameAm: offering.semesterNameAm,
                  },
                  classGroup: {
                    nameEn: offering.classGroupNameEn,
                    nameAm: offering.classGroupNameAm,
                  },
                  _count: {
                    enrollments: enrollments.filter(
                      (e) => e.courseOfferingId === offering.id && e.status === 'ENROLLED',
                    ).length,
                  },
                },
              };
            }),
        ),
      count: ({ where }: { where: { teacherId: string; isActive: boolean } }) =>
        Promise.resolve(
          teacherAssignments.filter(
            (a) => a.teacherId === where.teacherId && a.isActive === where.isActive,
          ).length,
        ),
      findFirst: ({
        where,
      }: {
        where: { teacherId: string; courseOfferingId: string; isActive: boolean };
      }) =>
        Promise.resolve(
          teacherAssignments.find(
            (a) =>
              a.teacherId === where.teacherId &&
              a.courseOfferingId === where.courseOfferingId &&
              a.isActive === where.isActive,
          ) ?? null,
        ),
    },

    enrollment: {
      findMany: ({
        where,
      }: {
        where: { courseOfferingId?: string; studentId?: string; status?: string };
      }) =>
        Promise.resolve(
          enrollments
            .filter((e) => {
              if (where.courseOfferingId && e.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (where.studentId && e.studentId !== where.studentId) return false;
              if (where.status && e.status !== where.status) return false;
              return true;
            })
            .map((e) => {
              const student = mustFind(
                students.find((s) => s.id === e.studentId),
                `student ${e.studentId}`,
              );
              const offering = mustFind(
                offerings.find((o) => o.id === e.courseOfferingId),
                `offering ${e.courseOfferingId}`,
              );
              return {
                ...e,
                student,
                courseOffering: {
                  ...offering,
                  course: {
                    code: offering.courseCode,
                    titleEn: offering.courseTitleEn,
                    titleAm: offering.courseTitleAm,
                  },
                  semester: {
                    nameEn: offering.semesterNameEn,
                    nameAm: offering.semesterNameAm,
                  },
                },
              };
            }),
        ),
      count: ({
        where,
      }: {
        where: { courseOfferingId?: string; studentId?: string; status?: string };
      }) =>
        Promise.resolve(
          enrollments.filter((e) => {
            if (where.courseOfferingId && e.courseOfferingId !== where.courseOfferingId) {
              return false;
            }
            if (where.studentId && e.studentId !== where.studentId) return false;
            if (where.status && e.status !== where.status) return false;
            return true;
          }).length,
        ),
    },
  };

  return db;
}

describe('Phase 3 Authentication, RBAC & Ownership (e2e)', () => {
  let app: INestApplication<App>;
  let prismaFake: ReturnType<typeof createInMemoryPrisma>;

  let adminUserId: string;
  let teacherAUserId: string;
  let teacherBUserId: string;
  let studentAUserId: string;
  let studentBUserId: string;
  let studentAId: string;
  let studentBId: string;
  let offering1Id: string;
  let offering2Id: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaFake = createInMemoryPrisma();

    const adminRoleId = mustFind(
      prismaFake.roles.find((r) => r.code === 'SUPER_ADMIN'),
      'SUPER_ADMIN role',
    ).id;
    const teacherRoleId = mustFind(
      prismaFake.roles.find((r) => r.code === 'TEACHER'),
      'TEACHER role',
    ).id;
    const studentRoleId = mustFind(
      prismaFake.roles.find((r) => r.code === 'STUDENT'),
      'STUDENT role',
    ).id;

    const passHash = await hashPassword('TestPass123');

    adminUserId = randomUUID();
    teacherAUserId = randomUUID();
    teacherBUserId = randomUUID();
    studentAUserId = randomUUID();
    studentBUserId = randomUUID();

    prismaFake.users.push(
      {
        id: adminUserId,
        roleId: adminRoleId,
        phone: '+251900000001',
        email: 'admin@test.invalid',
        username: 'admin.test',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: teacherAUserId,
        roleId: teacherRoleId,
        phone: '+251900000101',
        email: null,
        username: 'teacher.a',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: teacherBUserId,
        roleId: teacherRoleId,
        phone: '+251900000102',
        email: null,
        username: 'teacher.b',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: studentAUserId,
        roleId: studentRoleId,
        phone: '+251900000201',
        email: null,
        username: 'student.a',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: studentBUserId,
        roleId: studentRoleId,
        phone: '+251900000202',
        email: null,
        username: 'student.b',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
    );

    const teacherAId = randomUUID();
    const teacherBId = randomUUID();
    prismaFake.teachers.push(
      {
        id: teacherAId,
        userId: teacherAUserId,
        teacherCode: 'TCH-001',
        titleEn: 'Memhir',
        titleAm: 'መምህር',
        firstNameEn: 'Teacher',
        lastNameEn: 'Alpha',
        firstNameAm: 'መምህር',
        lastNameAm: 'አልፋ',
        employmentStatus: 'ACTIVE',
      },
      {
        id: teacherBId,
        userId: teacherBUserId,
        teacherCode: 'TCH-002',
        titleEn: 'Memhir',
        titleAm: 'መምህር',
        firstNameEn: 'Teacher',
        lastNameEn: 'Beta',
        firstNameAm: 'መምህር',
        lastNameAm: 'ቤታ',
        employmentStatus: 'ACTIVE',
      },
    );

    studentAId = randomUUID();
    studentBId = randomUUID();
    prismaFake.students.push(
      {
        id: studentAId,
        userId: studentAUserId,
        studentCode: 'STU-001',
        firstNameEn: 'Student',
        middleNameEn: null,
        lastNameEn: 'One',
        firstNameAm: 'ተማሪ',
        middleNameAm: null,
        lastNameAm: 'አንድ',
        gender: 'MALE',
        dateOfBirth: null,
        phone: '+251900000201',
        email: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        admissionDate: new Date(),
        enrollmentStatus: 'ACTIVE',
        currentProgramId: null,
        currentAcademicLevelId: null,
        currentClassGroupId: null,
        isArchived: false,
        createdAt: new Date(),
        user: { status: UserStatus.ACTIVE },
        currentProgram: null,
        currentAcademicLevel: null,
        currentClassGroup: null,
      },
      {
        id: studentBId,
        userId: studentBUserId,
        studentCode: 'STU-002',
        firstNameEn: 'Student',
        middleNameEn: null,
        lastNameEn: 'Two',
        firstNameAm: 'ተማሪ',
        middleNameAm: null,
        lastNameAm: 'ሁለት',
        gender: 'FEMALE',
        dateOfBirth: null,
        phone: '+251900000202',
        email: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        admissionDate: new Date(),
        enrollmentStatus: 'ACTIVE',
        currentProgramId: null,
        currentAcademicLevelId: null,
        currentClassGroupId: null,
        isArchived: false,
        createdAt: new Date(),
        user: { status: UserStatus.ACTIVE },
        currentProgram: null,
        currentAcademicLevel: null,
        currentClassGroup: null,
      },
    );

    offering1Id = randomUUID();
    offering2Id = randomUUID();
    prismaFake.offerings.push(
      {
        id: offering1Id,
        courseCode: 'DOCT-101',
        courseTitleEn: 'Christian Doctrine',
        courseTitleAm: 'ትምህርተ ሃይማኖት',
        semesterNameEn: 'Sem 1',
        semesterNameAm: 'መንፈቀ ዓመት ፩',
        classGroupNameEn: 'Group A',
        classGroupNameAm: 'ምድብ ሀ',
        sectionCode: 'A',
      },
      {
        id: offering2Id,
        courseCode: 'GEEZ-101',
        courseTitleEn: "Ge'ez Reading",
        courseTitleAm: 'የግዕዝ ንባብ',
        semesterNameEn: 'Sem 1',
        semesterNameAm: 'መንፈቀ ዓመት ፩',
        classGroupNameEn: 'Group A',
        classGroupNameAm: 'ምድብ ሀ',
        sectionCode: 'A',
      },
    );

    prismaFake.teacherAssignments.push(
      {
        id: randomUUID(),
        teacherId: teacherAId,
        courseOfferingId: offering1Id,
        assignmentRole: 'PRIMARY',
        isActive: true,
        assignedAt: new Date(),
      },
      {
        id: randomUUID(),
        teacherId: teacherBId,
        courseOfferingId: offering2Id,
        assignmentRole: 'PRIMARY',
        isActive: true,
        assignedAt: new Date(),
      },
    );

    prismaFake.enrollments.push(
      {
        id: randomUUID(),
        studentId: studentAId,
        courseOfferingId: offering1Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
      {
        id: randomUUID(),
        studentId: studentBId,
        courseOfferingId: offering2Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
    );

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prismaFake)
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

  function loginAs(identifier: string, password: string, forwardedFor?: string) {
    const req = request(app.getHttpServer()).post('/api/v1/auth/login');
    if (forwardedFor) {
      void req.set('X-Forwarded-For', forwardedFor);
    }
    return req.send({ identifier, password });
  }

  it('denies unauthenticated requests by default', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    await request(app.getHttpServer()).get('/api/v1/users').expect(401);
    await request(app.getHttpServer()).get('/api/v1/teacher/courses').expect(401);
    await request(app.getHttpServer()).get('/api/v1/me/profile').expect(401);
  });

  it('enforces student self-ownership and blocks cross-student & privileged endpoints', async () => {
    const loginRes = await loginAs('student.a', 'TestPass123', '10.0.0.1').expect(200);
    const loginBody = loginRes.body as LoginResponseBody;
    const studentAToken = loginBody.accessToken;

    await request(app.getHttpServer())
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as { studentCode: string };
        expect(body.studentCode).toBe('STU-001');
      });

    await request(app.getHttpServer())
      .get(`/api/v1/students/${studentAId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/me/courses')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as PaginatedResponse<{ courseCode: string }>;
        expect(body.data).toHaveLength(1);
        expect(body.data[0]?.courseCode).toBe('DOCT-101');
      });

    // Cross-student access MUST fail with 403
    await request(app.getHttpServer())
      .get(`/api/v1/students/${studentBId}`)
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    // Student accessing Teacher or Admin endpoints MUST fail with 403
    await request(app.getHttpServer())
      .get('/api/v1/teacher/courses')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/settings')
      .set('Authorization', `Bearer ${studentAToken}`)
      .expect(403);
  });

  it('enforces teacher assigned-course ownership and blocks unassigned course access', async () => {
    const loginRes = await loginAs('teacher.a', 'TestPass123', '10.0.0.2').expect(200);
    const teacherAToken = (loginRes.body as LoginResponseBody).accessToken;

    await request(app.getHttpServer())
      .get('/api/v1/teacher/courses')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as PaginatedResponse<TeacherCourseOfferingDto>;
        expect(body.data).toHaveLength(1);
        expect(body.data[0]?.offeringId).toBe(offering1Id);
      });

    await request(app.getHttpServer())
      .get(`/api/v1/teacher/courses/${offering1Id}/students`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as PaginatedResponse<OfferingStudentSummaryDto>;
        expect(body.data).toHaveLength(1);
        expect(body.data[0]?.studentCode).toBe('STU-001');
      });

    // Cross-teacher access to Teacher B's Offering 2 MUST fail with 403 Forbidden
    await request(app.getHttpServer())
      .get(`/api/v1/teacher/courses/${offering2Id}/students`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/me/profile')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(403);
  });

  it('supports Super Admin user creation, one-time activation, refresh rotation, reuse revocation, password reset, and deactivation', async () => {
    const adminLogin = await loginAs('admin.test', 'TestPass123', '10.0.0.3').expect(200);
    const adminToken = (adminLogin.body as LoginResponseBody).accessToken;

    const createRes = await request(app.getHttpServer())
      .post('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        roleCode: 'STUDENT',
        username: 'student.new',
        phone: '0911998877',
        preferredLocale: 'am',
      })
      .expect(201);

    const createdBody = createRes.body as IssuedActivationCodeResponse;
    const newUserId = createdBody.user.id;
    const activationCode = createdBody.activationCode;
    expect(createdBody.user.status).toBe('PENDING_ACTIVATION');
    expect(activationCode).toHaveLength(10);

    // Unactivated user cannot log in yet
    await loginAs('student.new', 'AnyPass123', '10.0.0.4').expect(401);

    // Wrong activation code rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/activate')
      .send({
        identifier: '0911998877',
        activationCode: 'WRONGCODE1',
        newPassword: 'Activated123',
      })
      .expect(400);

    // Valid activation succeeds and stores Argon2id hash
    await request(app.getHttpServer())
      .post('/api/v1/auth/activate')
      .send({
        identifier: '0911998877',
        activationCode,
        newPassword: 'Activated123',
      })
      .expect(200);

    // Reusing same activation code rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/activate')
      .send({
        identifier: '0911998877',
        activationCode,
        newPassword: 'Activated123',
      })
      .expect(400);

    // Activated user logs in via normalized phone number
    const userLogin = await loginAs('+251911998877', 'Activated123', '10.0.0.5').expect(200);
    const userLoginBody = userLogin.body as LoginResponseBody;
    const refreshToken1 = userLoginBody.refreshToken;

    // Refresh token rotation
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshToken1 })
      .expect(200);
    const refreshToken2 = (refreshRes.body as LoginResponseBody).refreshToken;
    expect(refreshToken2).not.toBe(refreshToken1);

    // Refresh token reuse detection revokes entire token family
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshToken1 })
      .expect(401);
    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: refreshToken2 })
      .expect(401);

    // User logs in again and changes password
    const userLogin2 = await loginAs('student.new', 'Activated123', '10.0.0.6').expect(200);
    const accessBeforePwChange = (userLogin2.body as LoginResponseBody).accessToken;

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/change')
      .set('Authorization', `Bearer ${accessBeforePwChange}`)
      .send({ currentPassword: 'Activated123', newPassword: 'ChangedPass456' })
      .expect(200);

    // Prior access token invalidated immediately via tokenVersion increment
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessBeforePwChange}`)
      .expect(401);

    // Admin-assisted password reset
    const resetIssue = await request(app.getHttpServer())
      .post(`/api/v1/users/${newUserId}/password-reset-token`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const resetBody = resetIssue.body as IssuedResetTokenResponse;

    await request(app.getHttpServer())
      .post('/api/v1/auth/password/reset-complete')
      .send({
        identifier: 'student.new',
        resetToken: resetBody.resetToken,
        newPassword: 'ResetFinal789',
      })
      .expect(200);

    const userLogin3 = await loginAs('student.new', 'ResetFinal789', '10.0.0.7').expect(200);
    const userLogin3Body = userLogin3.body as LoginResponseBody;

    // Admin deactivates user -> access and refresh tokens both immediately fail
    await request(app.getHttpServer())
      .patch(`/api/v1/users/${newUserId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE', reason: 'Completed pilot test' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userLogin3Body.accessToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .send({ refreshToken: userLogin3Body.refreshToken })
      .expect(401);

    await request(app.getHttpServer())
      .put('/api/v1/settings/institution.name')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        category: 'INSTITUTION',
        valueJson: { en: 'Enda Eyesus Gibi Gubae', am: 'እንዳ ኢየሱስ ግቢ ጉባኤ' },
      })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200)
      .expect((res) => {
        const body = res.body as PaginatedResponse<AuditLogEntryDto>;
        expect(body.data.length).toBeGreaterThan(0);
      });
  });

  it('enforces login rate limiting after excessive attempts', async () => {
    for (let i = 0; i < 5; i++) {
      await loginAs('unknown.rate.limit', 'WrongPassword1', '10.0.0.99').expect(401);
    }

    await loginAs('unknown.rate.limit', 'WrongPassword1', '10.0.0.99').expect(429);
  });
});
