import type {
  AssessmentCategoryDto,
  AssessmentDto,
  AssessmentMarksResponse,
  AttendanceSessionDto,
  AttendanceSessionRecordsResponse,
  TeacherCourseReportDto,
  TeacherDashboardSummaryDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type AttendanceSessionStatus,
  type AttendanceStatus,
  type MarkStatus,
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
  status: string;
  sectionCode: string;
  course: { code: string; titleEn: string; titleAm: string };
  semester: { nameEn: string; nameAm: string };
  classGroup: { nameEn: string; nameAm: string };
}

interface MemAssignment {
  id: string;
  teacherId: string;
  courseOfferingId: string;
  assignmentRole: 'PRIMARY' | 'CO_TEACHER';
  isActive: boolean;
  assignedAt: Date;
}

interface MemEnrollment {
  id: string;
  studentId: string;
  courseOfferingId: string;
  status: 'ENROLLED' | 'DROPPED' | 'COMPLETED' | 'WITHDRAWN';
  enrolledAt: Date;
}

interface MemCategory {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface MemSession {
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
}

interface MemAttendanceRecord {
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
}

interface MemAssessment {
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

function createPhase5PrismaMock() {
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
  const teacherAssignments: MemAssignment[] = [];
  const enrollments: MemEnrollment[] = [];
  const categories: MemCategory[] = [];
  const sessions: MemSession[] = [];
  const attendanceRecords: MemAttendanceRecord[] = [];
  const assessments: MemAssessment[] = [];
  const marks: MemMark[] = [];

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

  const attachSession = (s: MemSession) => {
    const teacher = must(
      teachers.find((t) => t.id === s.conductedByTeacherId),
      `teacher ${s.conductedByTeacherId}`,
    );
    const recs = attendanceRecords.filter((r) => r.attendanceSessionId === s.id);
    return {
      ...s,
      conductedByTeacher: {
        firstNameEn: teacher.firstNameEn,
        lastNameEn: teacher.lastNameEn,
        firstNameAm: teacher.firstNameAm,
        lastNameAm: teacher.lastNameAm,
      },
      records: recs,
    };
  };

  const attachAssessment = (a: MemAssessment) => {
    const category = must(
      categories.find((c) => c.id === a.categoryId),
      `category ${a.categoryId}`,
    );
    const assessmentMarks = marks.filter((m) => m.assessmentId === a.id);
    return {
      ...a,
      category: {
        code: category.code,
        nameEn: category.nameEn,
        nameAm: category.nameAm,
      },
      marks: assessmentMarks,
      _count: { marks: assessmentMarks.length },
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
    sessions,
    attendanceRecords,
    assessments,
    marks,

    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),

    auditLog: {
      create: () => Promise.resolve({ id: randomUUID() }),
    },

    resultSubmission: {
      findFirst: () => Promise.resolve(null),
    },

    role: {
      findUnique: ({ where }: { where: { code?: RoleCode; id?: string } }) =>
        Promise.resolve(roles.find((r) => r.code === where.code || r.id === where.id) ?? null),
    },

    user: {
      findFirst: ({ where }: { where: { OR?: Array<Record<string, unknown>> } }) => {
        const match = users.find((u) =>
          (where.OR ?? []).some((cond) => {
            if (typeof cond.phone === 'string' && u.phone === cond.phone) return true;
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
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = offerings.find((o) => o.id === where.id);
        return Promise.resolve(found ?? null);
      },
    },

    teacherAssignment: {
      findMany: ({ where }: { where: { teacherId?: string; isActive?: boolean } }) =>
        Promise.resolve(
          teacherAssignments
            .filter(
              (a) =>
                (!where.teacherId || a.teacherId === where.teacherId) &&
                (where.isActive === undefined || a.isActive === where.isActive),
            )
            .map((a) => {
              const offering = must(
                offerings.find((o) => o.id === a.courseOfferingId),
                `offering ${a.courseOfferingId}`,
              );
              return {
                ...a,
                courseOffering: {
                  ...offering,
                  _count: {
                    enrollments: enrollments.filter(
                      (e) => e.courseOfferingId === offering.id && e.status === 'ENROLLED',
                    ).length,
                  },
                },
              };
            }),
        ),
      count: ({ where }: { where: { teacherId?: string; isActive?: boolean } }) =>
        Promise.resolve(
          teacherAssignments.filter(
            (a) =>
              (!where.teacherId || a.teacherId === where.teacherId) &&
              (where.isActive === undefined || a.isActive === where.isActive),
          ).length,
        ),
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
      count: ({ where }: { where: { courseOfferingId?: string; status?: string } }) =>
        Promise.resolve(
          enrollments.filter(
            (e) =>
              (!where.courseOfferingId || e.courseOfferingId === where.courseOfferingId) &&
              (!where.status || e.status === where.status),
          ).length,
        ),
    },

    assessmentCategory: {
      findMany: ({ where }: { where?: { isArchived?: boolean } }) =>
        Promise.resolve(
          categories.filter((c) =>
            where?.isArchived === undefined ? true : c.isArchived === where.isArchived,
          ),
        ),
      count: ({ where }: { where?: { isArchived?: boolean } }) =>
        Promise.resolve(
          categories.filter((c) =>
            where?.isArchived === undefined ? true : c.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(categories.find((c) => c.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: {
          code: string;
          nameEn: string;
          nameAm: string;
          description: string | null;
          isActive: boolean;
        };
      }) => {
        if (categories.some((c) => c.code === data.code)) {
          return Promise.reject(makeUniqueError());
        }
        const created: MemCategory = {
          id: randomUUID(),
          code: data.code,
          nameEn: data.nameEn,
          nameAm: data.nameAm,
          description: data.description,
          isActive: data.isActive,
          isArchived: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        categories.push(created);
        return Promise.resolve(created);
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemCategory> }) => {
        const found = must(
          categories.find((c) => c.id === where.id),
          `category ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    },

    attendanceSession: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          sessions
            .filter((s) => !where.courseOfferingId || s.courseOfferingId === where.courseOfferingId)
            .map(attachSession),
        ),
      count: ({ where }: { where: { courseOfferingId?: string | { in: string[] } } }) =>
        Promise.resolve(
          sessions.filter((s) => {
            if (!where.courseOfferingId) return true;
            if (typeof where.courseOfferingId === 'string') {
              return s.courseOfferingId === where.courseOfferingId;
            }
            return where.courseOfferingId.in.includes(s.courseOfferingId);
          }).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = sessions.find((s) => s.id === where.id);
        return Promise.resolve(found ? attachSession(found) : null);
      },
      create: ({ data }: { data: Omit<MemSession, 'id' | 'createdAt' | 'updatedAt'> }) => {
        const dup = sessions.some(
          (s) =>
            s.courseOfferingId === data.courseOfferingId &&
            s.sessionDate.toISOString().slice(0, 10) ===
              data.sessionDate.toISOString().slice(0, 10) &&
            s.sessionNumber === data.sessionNumber,
        );
        if (dup) return Promise.reject(makeUniqueError());
        const created: MemSession = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        sessions.push(created);
        return Promise.resolve(attachSession(created));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemSession> }) => {
        const found = must(
          sessions.find((s) => s.id === where.id),
          `session ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachSession(found));
      },
    },

    attendanceRecord: {
      findMany: ({
        where,
      }: {
        where: { attendanceSessionId?: string; enrollmentId?: { in?: string[] } };
      }) =>
        Promise.resolve(
          attendanceRecords.filter((r) => {
            if (where.attendanceSessionId && r.attendanceSessionId !== where.attendanceSessionId) {
              return false;
            }
            if (where.enrollmentId?.in && !where.enrollmentId.in.includes(r.enrollmentId)) {
              return false;
            }
            return true;
          }),
        ),
      create: ({
        data,
      }: {
        data: Omit<MemAttendanceRecord, 'id' | 'recordedAt' | 'updatedAt'>;
      }) => {
        const created: MemAttendanceRecord = {
          ...data,
          id: randomUUID(),
          recordedAt: new Date(),
          updatedAt: new Date(),
        };
        attendanceRecords.push(created);
        return Promise.resolve(created);
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemAttendanceRecord> }) => {
        const found = must(
          attendanceRecords.find((r) => r.id === where.id),
          `attendance record ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    },

    assessment: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          assessments
            .filter((a) => !where.courseOfferingId || a.courseOfferingId === where.courseOfferingId)
            .map(attachAssessment),
        ),
      count: ({ where }: { where: { courseOfferingId?: string | { in: string[] } } }) =>
        Promise.resolve(
          assessments.filter((a) => {
            if (!where.courseOfferingId) return true;
            if (typeof where.courseOfferingId === 'string') {
              return a.courseOfferingId === where.courseOfferingId;
            }
            return where.courseOfferingId.in.includes(a.courseOfferingId);
          }).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = assessments.find((a) => a.id === where.id);
        return Promise.resolve(found ? attachAssessment(found) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<MemAssessment, 'id' | 'isLocked' | 'createdAt' | 'updatedAt'>;
      }) => {
        const created: MemAssessment = {
          ...data,
          id: randomUUID(),
          isLocked: false,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        assessments.push(created);
        return Promise.resolve(attachAssessment(created));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemAssessment> }) => {
        const found = must(
          assessments.find((a) => a.id === where.id),
          `assessment ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachAssessment(found));
      },
      delete: ({ where }: { where: { id: string } }) => {
        const idx = assessments.findIndex((a) => a.id === where.id);
        if (idx >= 0) assessments.splice(idx, 1);
        return Promise.resolve({ id: where.id });
      },
    },

    studentAssessmentMark: {
      findMany: ({
        where,
      }: {
        where: { assessmentId?: string; enrollmentId?: { in?: string[] } };
      }) =>
        Promise.resolve(
          marks.filter((m) => {
            if (where.assessmentId && m.assessmentId !== where.assessmentId) return false;
            if (where.enrollmentId?.in && !where.enrollmentId.in.includes(m.enrollmentId)) {
              return false;
            }
            return true;
          }),
        ),
      count: ({ where }: { where: { assessmentId?: string } }) =>
        Promise.resolve(
          marks.filter((m) => !where.assessmentId || m.assessmentId === where.assessmentId).length,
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
  };

  return {
    ...baseDb,
    $transaction: <T>(fn: (tx: typeof baseDb) => Promise<T>): Promise<T> => fn(baseDb),
  };
}

describe('Phase 5 Teacher Operations, Attendance, Assessments & Marks (e2e)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase5PrismaMock>;

  let offering1Id: string;
  let offering2Id: string;
  let enrollment1Id: string;
  let enrollment2Id: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase5PrismaMock();
    const adminRoleId = must(
      prismaMock.roles.find((r) => r.code === 'SUPER_ADMIN'),
      'SUPER_ADMIN role',
    ).id;
    const teacherRoleId = must(
      prismaMock.roles.find((r) => r.code === 'TEACHER'),
      'TEACHER role',
    ).id;
    const studentRoleId = must(
      prismaMock.roles.find((r) => r.code === 'STUDENT'),
      'STUDENT role',
    ).id;

    const passHash = await hashPassword('TestPass123');
    const adminUserId = randomUUID();
    const teacherAUserId = randomUUID();
    const teacherBUserId = randomUUID();
    const student1UserId = randomUUID();
    const student2UserId = randomUUID();

    prismaMock.users.push(
      {
        id: adminUserId,
        roleId: adminRoleId,
        phone: '+251900001001',
        email: null,
        username: 'admin.phase5',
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
        phone: '+251900001002',
        email: null,
        username: 'teacher.a.phase5',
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
        phone: '+251900001003',
        email: null,
        username: 'teacher.b.phase5',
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
        id: student1UserId,
        roleId: studentRoleId,
        phone: '+251900001004',
        email: null,
        username: 'student.phase5',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 1,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
    );

    const teacherAId = randomUUID();
    const teacherBId = randomUUID();
    prismaMock.teachers.push(
      {
        id: teacherAId,
        userId: teacherAUserId,
        teacherCode: 'TCH-P5-01',
        titleEn: 'Deacon',
        titleAm: 'ዲያቆን',
        firstNameEn: 'Dawit',
        lastNameEn: 'Hailu',
        firstNameAm: 'ዳዊት',
        lastNameAm: 'ኃይሉ',
        employmentStatus: 'ACTIVE',
      },
      {
        id: teacherBId,
        userId: teacherBUserId,
        teacherCode: 'TCH-P5-02',
        titleEn: 'Memhir',
        titleAm: 'መምህር',
        firstNameEn: 'Samuel',
        lastNameEn: 'Girma',
        firstNameAm: 'ሳሙኤል',
        lastNameAm: 'ግርማ',
        employmentStatus: 'ACTIVE',
      },
    );

    const student1Id = randomUUID();
    const student2Id = randomUUID();
    prismaMock.students.push(
      {
        id: student1Id,
        userId: student1UserId,
        studentCode: 'EEGG-2026-0001',
        firstNameEn: 'Hanna',
        lastNameEn: 'Mekonnen',
        firstNameAm: 'ሃና',
        lastNameAm: 'መኮንን',
        enrollmentStatus: 'ACTIVE',
      },
      {
        id: student2Id,
        userId: student2UserId,
        studentCode: 'EEGG-2026-0002',
        firstNameEn: 'Yonas',
        lastNameEn: 'Tadesse',
        firstNameAm: 'ዮናስ',
        lastNameAm: 'ታደሰ',
        enrollmentStatus: 'ACTIVE',
      },
    );

    offering1Id = randomUUID();
    offering2Id = randomUUID();
    prismaMock.offerings.push(
      {
        id: offering1Id,
        status: 'ACTIVE',
        sectionCode: 'A',
        course: { code: 'THEO-101', titleEn: 'Christian Doctrine I', titleAm: 'ትምህርተ ሃይማኖት ፩' },
        semester: { nameEn: 'Semester I', nameAm: 'መንፈቀ ዓመት ፩' },
        classGroup: { nameEn: 'Year 1 Group A', nameAm: '፩ኛ ዓመት ምድብ ሀ' },
      },
      {
        id: offering2Id,
        status: 'ACTIVE',
        sectionCode: 'A',
        course: { code: 'GEEZ-101', titleEn: 'Ge-ez Fundamentals', titleAm: 'ግዕዝ ፩' },
        semester: { nameEn: 'Semester I', nameAm: 'መንፈቀ ዓመት ፩' },
        classGroup: { nameEn: 'Year 1 Group B', nameAm: '፩ኛ ዓመት ምድብ ለ' },
      },
    );

    prismaMock.teacherAssignments.push(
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

    enrollment1Id = randomUUID();
    enrollment2Id = randomUUID();
    prismaMock.enrollments.push(
      {
        id: enrollment1Id,
        studentId: student1Id,
        courseOfferingId: offering1Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
      },
      {
        id: enrollment2Id,
        studentId: student2Id,
        courseOfferingId: offering2Id,
        status: 'ENROLLED',
        enrolledAt: new Date(),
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

  it('enforces unassigned teacher 403 isolation and student 403 denial across Phase 5 endpoints', async () => {
    const teacherAToken = await loginAs('teacher.a.phase5', '10.5.0.1');
    const teacherBToken = await loginAs('teacher.b.phase5', '10.5.0.2');
    const studentToken = await loginAs('student.phase5', '10.5.0.3');

    // Student denied on all teacher operations endpoints
    await request(app.getHttpServer())
      .get('/api/v1/teacher/dashboard')
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/course-offerings/${offering1Id}/attendance-sessions`)
      .set('Authorization', `Bearer ${studentToken}`)
      .expect(403);

    // Teacher denied write access to assessment categories
    await request(app.getHttpServer())
      .post('/api/v1/assessment-categories')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ code: 'QUIZ', nameEn: 'Quiz', nameAm: 'አጭር ፈተና' })
      .expect(403);

    // Unassigned teacher B denied access to offering 1 across roster, attendance, assessments, report
    await request(app.getHttpServer())
      .get(`/api/v1/course-offerings/${offering1Id}/roster`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering1Id}/attendance-sessions`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .send({ sessionDate: '2026-10-15' })
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/course-offerings/${offering1Id}/reports/teacher`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .expect(403);

    // Teacher A can read own dashboard
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/teacher/dashboard')
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    const dash = dashRes.body as TeacherDashboardSummaryDto;
    expect(dash.assignedOfferingsCount).toBe(1);
    expect(dash.offerings[0]?.offeringId).toBe(offering1Id);
  });

  it('enforces attendance same-offering constraint, finalization lock, assessment max-score validation, optimistic concurrency, and course reports', async () => {
    const adminToken = await loginAs('admin.phase5', '10.5.0.4');
    const teacherAToken = await loginAs('teacher.a.phase5', '10.5.0.5');
    const teacherBToken = await loginAs('teacher.b.phase5', '10.5.0.6');

    // 1. Admin configures assessment category (+ duplicate 409 check)
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/assessment-categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'QUIZ', nameEn: 'Quiz', nameAm: 'አጭር ፈተና' })
      .expect(201);
    const category = catRes.body as AssessmentCategoryDto;

    await request(app.getHttpServer())
      .post('/api/v1/assessment-categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'quiz', nameEn: 'Dup', nameAm: 'ድጋሚ' })
      .expect(409);

    // 2. Teacher A creates Attendance Session (+ duplicate check)
    const sesRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering1Id}/attendance-sessions`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        sessionDate: '2026-10-16',
        sessionNumber: 1,
        topicEn: 'Introduction to Dogma',
        topicAm: 'የትምህርተ ሃይማኖት መግቢያ',
      })
      .expect(201);
    const session = sesRes.body as AttendanceSessionDto;

    await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering1Id}/attendance-sessions`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ sessionDate: '2026-10-16', sessionNumber: 1 })
      .expect(409);

    // 3. Same-offering constraint: enrollment2 belongs to offering2, MUST be rejected cleanly!
    await request(app.getHttpServer())
      .put(`/api/v1/attendance-sessions/${session.id}/records/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        records: [
          { enrollmentId: enrollment1Id, status: 'PRESENT' },
          { enrollmentId: enrollment2Id, status: 'PRESENT' },
        ],
      })
      .expect(400);

    // Valid bulk attendance save succeeds
    await request(app.getHttpServer())
      .put(`/api/v1/attendance-sessions/${session.id}/records/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        records: [{ enrollmentId: enrollment1Id, status: 'PRESENT', remarks: 'On time' }],
      })
      .expect(200);

    const recsRes = await request(app.getHttpServer())
      .get(`/api/v1/attendance-sessions/${session.id}/records`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    expect((recsRes.body as AttendanceSessionRecordsResponse).roster[0]?.status).toBe('PRESENT');

    // Finalizing session prevents teacher modifications (409); reopening restores editing
    await request(app.getHttpServer())
      .patch(`/api/v1/attendance-sessions/${session.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ status: 'FINALIZED' })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/attendance-sessions/${session.id}/records/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ records: [{ enrollmentId: enrollment1Id, status: 'LATE' }] })
      .expect(409);

    // 4. Assessments + maxScore + marks validation + same-offering + version conflict
    const assessRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering1Id}/assessments`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        categoryId: category.id,
        titleEn: 'Quiz 1',
        titleAm: 'አጭር ፈተና ፩',
        maxScore: 20,
        sequenceOrder: 1,
      })
      .expect(201);
    const assessment = assessRes.body as AssessmentDto;

    // Teacher B gets 403 accessing Teacher A's assessment marks
    await request(app.getHttpServer())
      .get(`/api/v1/assessments/${assessment.id}/marks`)
      .set('Authorization', `Bearer ${teacherBToken}`)
      .expect(403);

    // Negative / over maxScore / missing rawScore for GRADED rejected (400)
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: 25, expectedVersion: 0 },
        ],
      })
      .expect(400);

    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: -2, expectedVersion: 0 },
        ],
      })
      .expect(400);

    // Same-offering constraint rejects enrollment2Id belonging to offering2
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment2Id, status: 'GRADED', rawScore: 15, expectedVersion: 0 },
        ],
      })
      .expect(400);

    // Valid save succeeds and bumps version from 0 -> 1
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: 18, expectedVersion: 0 },
        ],
      })
      .expect(200);

    const marksView = (
      await request(app.getHttpServer())
        .get(`/api/v1/assessments/${assessment.id}/marks`)
        .set('Authorization', `Bearer ${teacherAToken}`)
        .expect(200)
    ).body as AssessmentMarksResponse;
    expect(marksView.roster[0]?.version).toBe(1);
    expect(marksView.roster[0]?.rawScore).toBe('18');

    // Optimistic concurrency rejection with stale expectedVersion 0 -> 409 Conflict
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: 19, expectedVersion: 0 },
        ],
      })
      .expect(409);

    // Fresh save with expectedVersion 1 -> succeeds
    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: 19, expectedVersion: 1 },
        ],
      })
      .expect(200);

    // Deleting an assessment that already has marks -> 409 Conflict
    await request(app.getHttpServer())
      .delete(`/api/v1/assessments/${assessment.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(409);

    // Lowering maxScore below recorded mark (19 -> 10) -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/assessments/${assessment.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ maxScore: 10 })
      .expect(400);

    // Locking assessment blocks teacher mark mutations -> 409
    await request(app.getHttpServer())
      .patch(`/api/v1/assessments/${assessment.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ isLocked: true })
      .expect(200);

    await request(app.getHttpServer())
      .put(`/api/v1/assessments/${assessment.id}/marks/bulk`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({
        marks: [
          { enrollmentId: enrollment1Id, status: 'GRADED', rawScore: 20, expectedVersion: 2 },
        ],
      })
      .expect(409);

    // 5. Ungraded assessment delete succeeds cleanly
    const extraRes = await request(app.getHttpServer())
      .post(`/api/v1/course-offerings/${offering1Id}/assessments`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .send({ categoryId: category.id, titleEn: 'Unused Quiz', maxScore: 10 })
      .expect(201);
    const extraAssessment = extraRes.body as AssessmentDto;
    await request(app.getHttpServer())
      .delete(`/api/v1/assessments/${extraAssessment.id}`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);

    // 6. Course Report returns attendance summary & gradebook matrix
    const reportRes = await request(app.getHttpServer())
      .get(`/api/v1/course-offerings/${offering1Id}/reports/teacher`)
      .set('Authorization', `Bearer ${teacherAToken}`)
      .expect(200);
    const report = reportRes.body as TeacherCourseReportDto;
    expect(report.totalSessions).toBe(1);
    expect(report.totalAssessments).toBe(1);
    expect(report.attendanceSummary[0]?.attendanceRatePercent).toBe(100);
    expect(report.gradebookRows[0]?.scores[assessment.id]?.rawScore).toBe('19');
  });
});
