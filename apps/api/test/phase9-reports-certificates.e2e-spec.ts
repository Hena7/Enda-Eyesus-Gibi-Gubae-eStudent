import type {
  AnnouncementDto,
  CertificateTemplateDto,
  IssuedCertificateAdminDto,
  PublicCertificateVerificationDto,
  ReportResponseDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type AnnouncementAudience,
  type AnnouncementPriority,
  type AnnouncementStatus,
  type AttendanceStatus,
  type CertificateStatus,
  type CertificateTemplateType,
  CourseResultStatus,
  Gender,
  type NotificationType,
  Prisma,
  StudentEnrollmentStatus,
  TeacherEmploymentStatus,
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

function createPhase9PrismaMock() {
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
    employmentStatus: TeacherEmploymentStatus;
    isArchived: boolean;
    department: { nameEn: string } | null;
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
    enrollmentStatus: StudentEnrollmentStatus;
    isArchived: boolean;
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
  const attendanceRecords: Array<{
    enrollmentId: string;
    courseOfferingId: string;
    status: AttendanceStatus;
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
  const templates: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    templateType: CertificateTemplateType;
    layoutConfigJson: unknown;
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
    snapshotPayloadJson: unknown;
    pdfObjectKey: string | null;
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
    publishedById: string;
    publishedAt: Date | null;
    expiresAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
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
    action: string;
    entityType: string;
    entityId?: string;
    reason?: string;
  }> = [];
  let certSeq = 0;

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
    return {
      ...c,
      student: st,
      template: tpl,
      program: st.currentProgram,
      academicLevel: st.currentAcademicLevel,
      courseOffering: off ? { course: off.course } : null,
    };
  };

  const db = {
    roles,
    users,
    teachers,
    students,
    offerings,
    teacherAssignments,
    enrollments,
    attendanceRecords,
    courseResults,
    templates,
    certificates,
    announcements,
    notifications,
    auditLogs,

    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),

    $queryRaw: () => {
      certSeq += 1;
      return Promise.resolve([{ current_value: certSeq }]);
    },

    auditLog: {
      create: ({
        data,
      }: {
        data: { action: string; entityType: string; entityId?: string; reason?: string };
      }) => {
        auditLogs.push(data);
        return Promise.resolve({ id: randomUUID() });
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
      findMany: ({ where }: { where?: { status?: UserStatus; role?: { code?: RoleCode } } }) =>
        Promise.resolve(
          users.filter((u) => {
            if (where?.status && u.status !== where.status) return false;
            if (where?.role?.code) {
              const r = roles.find((rl) => rl.id === u.roleId);
              if (!r || r.code !== where.role.code) return false;
            }
            return true;
          }),
        ),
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
      findMany: () => Promise.resolve(teacherAssignments),
    },

    student: {
      findMany: () => Promise.resolve(students),
      findUnique: ({ where }: { where: { id: string } }) => {
        const st = students.find((s) => s.id === where.id);
        if (!st) return Promise.resolve(null);
        return Promise.resolve({
          ...st,
          enrollments: enrollments.filter((e) => e.studentId === st.id),
        });
      },
    },

    teacher: {
      findMany: () =>
        Promise.resolve(
          teachers.map((t) => ({
            ...t,
            _count: {
              teacherAssignments: teacherAssignments.filter((a) => a.teacherId === t.id).length,
            },
          })),
        ),
    },

    enrollment: {
      findMany: ({ where }: { where?: { courseOfferingId?: string } }) =>
        Promise.resolve(
          enrollments
            .filter(
              (e) => !where?.courseOfferingId || e.courseOfferingId === where.courseOfferingId,
            )
            .map((e) => ({
              ...e,
              student: must(
                students.find((s) => s.id === e.studentId),
                `student ${e.studentId}`,
              ),
              courseOffering: {
                ...must(
                  offerings.find((o) => o.id === e.courseOfferingId),
                  `offering ${e.courseOfferingId}`,
                ),
                _count: { attendanceSessions: 2 },
              },
              attendanceRecords: attendanceRecords.filter((r) => r.enrollmentId === e.id),
            })),
        ),
    },

    courseResult: {
      findMany: ({
        where,
      }: {
        where?: {
          status?: CourseResultStatus;
          courseOfferingId?: string;
          enrollment?: { studentId?: string };
        };
      }) =>
        Promise.resolve(
          courseResults
            .filter((cr) => {
              if (where?.status && cr.status !== where.status) return false;
              if (where?.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (where?.enrollment?.studentId) {
                const enr = enrollments.find((e) => e.id === cr.enrollmentId);
                if (!enr || enr.studentId !== where.enrollment.studentId) return false;
              }
              return true;
            })
            .map((cr) => {
              const enr = must(
                enrollments.find((e) => e.id === cr.enrollmentId),
                `enr ${cr.enrollmentId}`,
              );
              const st = must(
                students.find((s) => s.id === enr.studentId),
                `st ${enr.studentId}`,
              );
              return {
                ...cr,
                enrollment: { student: st },
                courseOffering: must(
                  offerings.find((o) => o.id === cr.courseOfferingId),
                  `off ${cr.courseOfferingId}`,
                ),
              };
            }),
        ),
      findFirst: ({
        where,
      }: {
        where?: {
          courseOfferingId?: string;
          status?: CourseResultStatus;
          isPassed?: boolean;
          enrollment?: { studentId?: string };
        };
      }) => {
        const match = courseResults.find((cr) => {
          if (where?.courseOfferingId && cr.courseOfferingId !== where.courseOfferingId) {
            return false;
          }
          if (where?.status && cr.status !== where.status) return false;
          if (where?.isPassed !== undefined && cr.isPassed !== where.isPassed) return false;
          if (where?.enrollment?.studentId) {
            const enr = enrollments.find((e) => e.id === cr.enrollmentId);
            if (!enr || enr.studentId !== where.enrollment.studentId) return false;
          }
          return true;
        });
        if (!match) return Promise.resolve(null);
        return Promise.resolve({
          ...match,
          courseOffering: must(
            offerings.find((o) => o.id === match.courseOfferingId),
            `off ${match.courseOfferingId}`,
          ),
        });
      },
    },

    certificateTemplate: {
      findMany: () => Promise.resolve(templates),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(templates.find((t) => t.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<(typeof templates)[number], 'id' | 'createdAt' | 'updatedAt'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        templates.push(created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof templates)[number]>;
      }) => {
        const found = must(
          templates.find((t) => t.id === where.id),
          `template ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    },

    certificate: {
      findMany: () => Promise.resolve(certificates.map(attachCertificate)),
      count: () => Promise.resolve(certificates.length),
      findUnique: ({ where }: { where: { id: string } }) => {
        const c = certificates.find((row) => row.id === where.id);
        return Promise.resolve(c ? attachCertificate(c) : null);
      },
      findFirst: ({ where }: { where: { OR?: Array<Record<string, string>> } }) => {
        const match = certificates.find((c) =>
          (where.OR ?? []).some(
            (cond) =>
              (cond.verificationToken && c.verificationToken === cond.verificationToken) ||
              (cond.certificateNumber && c.certificateNumber === cond.certificateNumber),
          ),
        );
        return Promise.resolve(match ? attachCertificate(match) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<
          (typeof certificates)[number],
          'id' | 'revokedAt' | 'revokedReason' | 'pdfObjectKey' | 'createdAt'
        >;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          revokedAt: null,
          revokedReason: null,
          pdfObjectKey: null,
          createdAt: new Date(),
        };
        certificates.push(created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof certificates)[number]>;
      }) => {
        const found = must(
          certificates.find((c) => c.id === where.id),
          `cert ${where.id}`,
        );
        Object.assign(found, data);
        return Promise.resolve(attachCertificate(found));
      },
    },

    announcement: {
      findMany: ({ where }: { where?: { status?: AnnouncementStatus } }) =>
        Promise.resolve(announcements.filter((a) => !where?.status || a.status === where.status)),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(announcements.find((a) => a.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<(typeof announcements)[number], 'id' | 'createdAt' | 'updatedAt'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        announcements.push(created);
        return Promise.resolve(created);
      },
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof announcements)[number]>;
      }) => {
        const found = must(
          announcements.find((a) => a.id === where.id),
          `ann ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(found);
      },
    },

    notification: {
      create: ({
        data,
      }: {
        data: Omit<(typeof notifications)[number], 'id' | 'isRead' | 'createdAt'>;
      }) => {
        const created = {
          ...data,
          id: randomUUID(),
          isRead: false,
          createdAt: new Date(),
        };
        notifications.push(created);
        return Promise.resolve(created);
      },
    },
  };

  return Object.assign(db, {
    $transaction: <T>(fn: (tx: typeof db) => Promise<T>): Promise<T> => fn(db),
  });
}

describe('Phase 9 — Institutional Reports, Bilingual PDFs, Certificates & Public Verification (E2E)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase9PrismaMock>;
  let student1Id: string;
  let student1UserId: string;
  let assignedOfferingId: string;
  let unassignedOfferingId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase9PrismaMock();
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
    const teacherUserId = randomUUID();
    student1UserId = randomUUID();
    const student2UserId = randomUUID();

    prismaMock.users.push(
      {
        id: adminUserId,
        roleId: adminRole.id,
        phone: null,
        email: null,
        username: 'admin.phase9',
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
        id: teacherUserId,
        roleId: teacherRole.id,
        phone: null,
        email: null,
        username: 'teacher.phase9',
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
        phone: '+251911223344',
        email: 'secret.s1@estudent.local',
        username: 'student1.phase9',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'am',
        tokenVersion: 0,
        lastLoginAt: null,
        activatedAt: new Date(),
        deactivatedAt: null,
        createdAt: new Date(),
      },
      {
        id: student2UserId,
        roleId: studentRole.id,
        phone: '+251922334455',
        email: null,
        username: 'student2.phase9',
        passwordHash: passHash,
        status: UserStatus.ACTIVE,
        preferredLocale: 'en',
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
      userId: teacherUserId,
      teacherCode: 'TCH-09',
      titleEn: 'Memhir',
      titleAm: 'መምህር',
      firstNameEn: 'Dawit',
      lastNameEn: 'Hailu',
      firstNameAm: 'ዳዊት',
      lastNameAm: 'ኃይሉ',
      employmentStatus: TeacherEmploymentStatus.ACTIVE,
      isArchived: false,
      department: { nameEn: 'Doctrine' },
    });

    const progId = randomUUID();
    const lvlId = randomUUID();
    student1Id = randomUUID();
    const student2Id = randomUUID();
    prismaMock.students.push(
      {
        id: student1Id,
        userId: student1UserId,
        studentCode: 'EEGG-2026-0901',
        firstNameEn: '=IMPORTXML("http://evil")',
        middleNameEn: null,
        lastNameEn: 'Abebe',
        firstNameAm: 'ሰላም',
        middleNameAm: null,
        lastNameAm: 'አበበ',
        gender: Gender.FEMALE,
        dateOfBirth: new Date('2004-01-01T00:00:00Z'),
        phone: '+251911223344',
        email: 'secret.s1@estudent.local',
        emergencyContactName: 'Abebe T.',
        emergencyContactPhone: '+251999887766',
        admissionDate: new Date('2026-09-14T00:00:00Z'),
        enrollmentStatus: StudentEnrollmentStatus.ACTIVE,
        isArchived: false,
        currentProgramId: progId,
        currentAcademicLevelId: lvlId,
        currentClassGroupId: null,
        currentProgram: {
          id: progId,
          code: 'REG',
          nameEn: 'Regular Spiritual Curriculum',
          nameAm: 'መደበኛ ሥርዓተ ትምህርት',
        },
        currentAcademicLevel: {
          id: lvlId,
          code: 'L1',
          nameEn: 'Year 1',
          nameAm: '፩ኛ ዓመት',
        },
        currentClassGroup: null,
      },
      {
        id: student2Id,
        userId: student2UserId,
        studentCode: 'EEGG-2026-0902',
        firstNameEn: 'Samuel',
        middleNameEn: null,
        lastNameEn: 'Desta',
        firstNameAm: 'ሳሙኤል',
        middleNameAm: null,
        lastNameAm: 'ደስታ',
        gender: Gender.MALE,
        dateOfBirth: null,
        phone: '+251922334455',
        email: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        admissionDate: new Date('2026-09-14T00:00:00Z'),
        enrollmentStatus: StudentEnrollmentStatus.ACTIVE,
        isArchived: false,
        currentProgramId: progId,
        currentAcademicLevelId: lvlId,
        currentClassGroupId: null,
        currentProgram: null,
        currentAcademicLevel: null,
        currentClassGroup: null,
      },
    );

    assignedOfferingId = randomUUID();
    unassignedOfferingId = randomUUID();
    prismaMock.offerings.push(
      {
        id: assignedOfferingId,
        sectionCode: 'A',
        course: {
          code: 'DOCT-101',
          titleEn: 'Christian Doctrine I',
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
        id: unassignedOfferingId,
        sectionCode: 'B',
        course: {
          code: 'HIST-101',
          titleEn: 'Church History I',
          titleAm: 'የቤተክርስቲያን ታሪክ ፩',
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
        classGroup: { nameEn: 'Group B', nameAm: 'ምድብ ለ' },
      },
    );

    prismaMock.teacherAssignments.push({
      id: randomUUID(),
      teacherId,
      courseOfferingId: assignedOfferingId,
      isActive: true,
    });

    const enr1Id = randomUUID();
    prismaMock.enrollments.push({
      id: enr1Id,
      studentId: student1Id,
      courseOfferingId: assignedOfferingId,
      status: 'ENROLLED',
      enrolledAt: new Date(),
    });

    prismaMock.courseResults.push({
      id: randomUUID(),
      enrollmentId: enr1Id,
      courseOfferingId: assignedOfferingId,
      status: CourseResultStatus.PUBLISHED,
      attendancePercentage: new Prisma.Decimal('100.00'),
      finalNumericScore: new Prisma.Decimal('92.00'),
      letterGrade: 'A',
      gradePoints: new Prisma.Decimal('4.00'),
      isPassed: true,
      publishedAt: new Date(),
      updatedAt: new Date(),
      revisionNumber: 1,
      calculationBreakdownJson: { categories: [], warnings: [] },
    });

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

  it('enforces report RBAC & formula-safe exports, generates AM/EN PDFs, verifies public certificates without PII leaks, and handles revocation & announcements', async () => {
    const adminToken = await loginAs('admin.phase9', '10.9.0.1');
    const teacherToken = await loginAs('teacher.phase9', '10.9.0.2');
    const student1Token = await loginAs('student1.phase9', '10.9.0.3');
    const student2Token = await loginAs('student2.phase9', '10.9.0.4');

    // 1. Report RBAC guards
    await request(app.getHttpServer())
      .get('/api/v1/reports/students')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/reports/students')
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/reports/course-grades?courseOfferingId=${unassignedOfferingId}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);

    // Assigned teacher exports course-grades CSV (verifies CSV formula neutralization!)
    const csvRes = await request(app.getHttpServer())
      .get(`/api/v1/reports/course-grades?courseOfferingId=${assignedOfferingId}&format=csv`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=IMPORTXML");

    // Super Admin performance JSON & PDF export
    const perfRes = await request(app.getHttpServer())
      .get('/api/v1/reports/performance')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect((perfRes.body as ReportResponseDto).total).toBe(1);

    const reportPdfRes = await request(app.getHttpServer())
      .get('/api/v1/reports/students?format=pdf&locale=am')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(reportPdfRes.headers['content-type']).toContain('application/pdf');
    expect((reportPdfRes.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    // Student downloads official transcript PDF containing embedded Ethiopic font
    const transcriptPdfRes = await request(app.getHttpServer())
      .get('/api/v1/me/transcript/pdf')
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect(transcriptPdfRes.headers['content-type']).toContain('application/pdf');
    const transcriptBuf = transcriptPdfRes.body as Buffer;
    expect(transcriptBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(transcriptBuf.toString('latin1')).toContain('NotoSansEthiopic');

    // 2. Certificate Template creation & Certificate Issuance
    const tplRes = await request(app.getHttpServer())
      .post('/api/v1/certificate-templates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'DOCT-COMP-2026',
        nameEn: 'Doctrine Completion',
        nameAm: 'የትምህርተ ሃይማኖት ማጠናቀቂያ',
        templateType: 'COURSE_COMPLETION',
        headerTextEn: 'Certificate of Excellence',
        headerTextAm: 'የትምህርት የምስክር ወረቀት',
        bodyTemplateEn: 'Awarded to {{studentNameEn}} for {{courseTitleEn}}.',
        bodyTemplateAm: '{{studentNameAm}} {{courseTitleAm}} በስኬት አጠናቀዋል።',
        signatoryTitleEn: 'Coordinator',
        signatoryTitleAm: 'ኃላፊ',
      })
      .expect(201);
    const tpl = tplRes.body as CertificateTemplateDto;

    const issueRes = await request(app.getHttpServer())
      .post('/api/v1/certificates')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        studentId: student1Id,
        templateId: tpl.id,
        courseOfferingId: assignedOfferingId,
      })
      .expect(201);
    const issued = issueRes.body as IssuedCertificateAdminDto;
    expect(issued.certificateNumber).toBe('CERT-2026-0001');
    expect(issued.status).toBe('ISSUED');
    expect(prismaMock.notifications.filter((n) => n.userId === student1UserId)).toHaveLength(1);

    // Student 1 downloads own certificate PDF; Student 2 is forbidden (403)
    const ownCertPdf = await request(app.getHttpServer())
      .get(`/api/v1/me/certificates/${issued.id}/pdf`)
      .set('Authorization', `Bearer ${student1Token}`)
      .expect(200);
    expect((ownCertPdf.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    await request(app.getHttpServer())
      .get(`/api/v1/me/certificates/${issued.id}/pdf`)
      .set('Authorization', `Bearer ${student2Token}`)
      .expect(403);

    // 3. Public certificate verification — strict PII minimization check!
    const verifyRes = await request(app.getHttpServer())
      .get(`/api/v1/public/certificates/verify/${issued.verificationToken}`)
      .expect(200);
    const ver = verifyRes.body as PublicCertificateVerificationDto & Record<string, unknown>;
    expect(ver.found).toBe(true);
    expect(ver.status).toBe('ISSUED');
    expect(ver.certificateNumber).toBe('CERT-2026-0001');
    expect(ver.holderNameAm).toBe('ሰላም አበበ');
    // Strictly NO sensitive fields leaked:
    expect(ver.phone).toBeUndefined();
    expect(ver.email).toBeUndefined();
    expect(ver.studentCode).toBeUndefined();
    expect(ver.dateOfBirth).toBeUndefined();
    expect(ver.marks).toBeUndefined();

    // Not-found token
    const missingRes = await request(app.getHttpServer())
      .get('/api/v1/public/certificates/verify/NONEXISTENT-999')
      .expect(200);
    expect((missingRes.body as PublicCertificateVerificationDto).found).toBe(false);

    // 4. Revocation reflects in public verification & AuditLog
    await request(app.getHttpServer())
      .post(`/api/v1/certificates/${issued.id}/revoke`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ revokedReason: 'Issued prior to appeal correction' })
      .expect(200);

    const verifyRevoked = await request(app.getHttpServer())
      .get(`/api/v1/public/certificates/verify/${issued.certificateNumber}`)
      .expect(200);
    expect((verifyRevoked.body as PublicCertificateVerificationDto).status).toBe('REVOKED');
    expect((verifyRevoked.body as PublicCertificateVerificationDto).revokedReason).toBe(
      'Issued prior to appeal correction',
    );
    expect(prismaMock.auditLogs.some((a) => a.action === 'CERTIFICATE_REVOKED')).toBe(true);

    // 5. Announcements admin write + broadcast notification
    await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({
        titleEn: 'Denied',
        titleAm: 'ክልክል',
        bodyEn: 'No',
        bodyAm: 'አይ',
        audienceType: 'ALL',
      })
      .expect(403);

    const annRes = await request(app.getHttpServer())
      .post('/api/v1/announcements')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Annual Program Closing',
        titleAm: 'የዓመቱ መዝጊያ መርሐግብር',
        bodyEn: 'Ceremony will be held next week.',
        bodyAm: 'ስነ ስርዓቱ በሚቀጥለው ሳምንት ይካሄዳል።',
        audienceType: 'STUDENT',
        priority: 'IMPORTANT',
        status: 'PUBLISHED',
      })
      .expect(201);
    expect((annRes.body as AnnouncementDto).status).toBe('PUBLISHED');
    expect(prismaMock.notifications.filter((n) => n.userId === student1UserId)).toHaveLength(2);
  });
});
