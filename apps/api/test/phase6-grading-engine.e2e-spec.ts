import type {
  GradingPolicyDto,
  GradingPolicyVersionDto,
  PolicySimulationResponseDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  type AttendanceStatus,
  type GradingScopeType,
  MarkStatus,
  MissingMarkRule,
  type PolicyVersionStatus,
  Prisma,
  RoundingMode,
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

interface MemPolicy {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  scopeType: GradingScopeType;
  programId: string | null;
  courseId: string | null;
  isActive: boolean;
  createdById: string;
  createdAt: Date;
  updatedAt: Date;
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
  activatedById: string | null;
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

interface LoginResponseBody {
  accessToken: string;
}

function must<T>(val: T | undefined, label: string): T {
  if (val === undefined) throw new Error(`Missing test fixture: ${label}`);
  return val;
}

function createPhase6PrismaMock() {
  const roles: Array<{ id: string; code: RoleCode; permissions: string[] }> = [
    { id: randomUUID(), code: 'SUPER_ADMIN', permissions: ['grading_policies:manage'] },
    { id: randomUUID(), code: 'TEACHER', permissions: ['reports:course'] },
    { id: randomUUID(), code: 'STUDENT', permissions: ['student_portal:read_self'] },
  ];

  const users: MemUser[] = [];
  const categories: Array<{
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    isActive: boolean;
    isArchived: boolean;
  }> = [];
  const policies: MemPolicy[] = [];
  const versions: MemPolicyVersion[] = [];
  const weights: MemWeight[] = [];
  const scales: MemScale[] = [];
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
  const enrollments: Array<{
    id: string;
    studentId: string;
    courseOfferingId: string;
    status: string;
    student: { studentCode: string; firstNameEn: string; lastNameEn: string };
  }> = [];
  const assessments: Array<{
    id: string;
    courseOfferingId: string;
    categoryId: string;
    maxScore: Prisma.Decimal;
    sequenceOrder: number;
  }> = [];
  const marks: Array<{
    enrollmentId: string;
    courseOfferingId: string;
    assessmentId: string;
    status: MarkStatus;
    rawScore: Prisma.Decimal | null;
  }> = [];
  const attendanceRecords: Array<{
    enrollmentId: string;
    courseOfferingId: string;
    status: AttendanceStatus;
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
      studentProfile: null,
      teacherProfile: null,
    };
  };

  const attachPolicy = (p: MemPolicy) => ({
    ...p,
    program: null,
    course: null,
    versions: versions.filter((v) => v.policyId === p.id).sort((a, b) => b.version - a.version),
  });

  const attachVersion = (v: MemPolicyVersion) => {
    const policy = must(
      policies.find((p) => p.id === v.policyId),
      `policy ${v.policyId}`,
    );
    return {
      ...v,
      policy: {
        id: policy.id,
        code: policy.code,
        nameEn: policy.nameEn,
        nameAm: policy.nameAm,
      },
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

  const baseDb = {
    roles,
    users,
    categories,
    policies,
    versions,
    offerings,
    enrollments,
    assessments,
    marks,
    attendanceRecords,

    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),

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

    assessmentCategory: {
      findMany: ({ where }: { where?: { id?: { in?: string[] }; isArchived?: boolean } }) =>
        Promise.resolve(
          categories.filter((c) => {
            if (where?.isArchived !== undefined && c.isArchived !== where.isArchived) return false;
            if (where?.id?.in && !where.id.in.includes(c.id)) return false;
            return true;
          }),
        ),
    },

    gradingPolicy: {
      findMany: ({
        where,
      }: {
        where?: { isActive?: boolean; versions?: { some?: { status?: PolicyVersionStatus } } };
      }) =>
        Promise.resolve(
          policies
            .filter((p) => {
              if (where?.isActive !== undefined && p.isActive !== where.isActive) return false;
              if (where?.versions?.some?.status) {
                const targetStatus = where.versions.some.status;
                return versions.some((v) => v.policyId === p.id && v.status === targetStatus);
              }
              return true;
            })
            .map(attachPolicy),
        ),
      count: () => Promise.resolve(policies.length),
      create: ({
        data,
      }: {
        data: {
          code: string;
          nameEn: string;
          nameAm: string;
          description: string | null;
          scopeType: GradingScopeType;
          programId: string | null;
          courseId: string | null;
          createdById: string;
          versions: {
            create: {
              version: number;
              status: PolicyVersionStatus;
              passThresholdPercentage: Prisma.Decimal;
              isImmutable: boolean;
            };
          };
        };
      }) => {
        const pol: MemPolicy = {
          id: randomUUID(),
          code: data.code,
          nameEn: data.nameEn,
          nameAm: data.nameAm,
          description: data.description,
          scopeType: data.scopeType,
          programId: data.programId,
          courseId: data.courseId,
          isActive: true,
          createdById: data.createdById,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        policies.push(pol);

        const ver: MemPolicyVersion = {
          id: randomUUID(),
          policyId: pol.id,
          version: data.versions.create.version,
          status: data.versions.create.status,
          requireWeightsSumTo100: true,
          roundingMode: RoundingMode.HALF_UP,
          roundingPrecision: 2,
          missingMarkRule: MissingMarkRule.ZERO,
          passThresholdPercentage: data.versions.create.passThresholdPercentage,
          attendanceEnabled: false,
          attendanceWeightPercentage: new Prisma.Decimal(0),
          attendanceMinRequiredPercentage: null,
          attendanceExcusedAsPresent: true,
          attendanceLateWeight: new Prisma.Decimal('0.50'),
          gpaScaleEnabled: false,
          gpaScaleMax: null,
          isImmutable: data.versions.create.isImmutable,
          activatedById: null,
          activatedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        versions.push(ver);
        return Promise.resolve(attachPolicy(pol));
      },
    },

    gradingPolicyVersion: {
      findMany: ({ where }: { where: { policyId: string } }) =>
        Promise.resolve(versions.filter((v) => v.policyId === where.policyId)),
      findUnique: ({ where }: { where: { id: string } }) => {
        const found = versions.find((v) => v.id === where.id);
        return Promise.resolve(found ? attachVersion(found) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<
          MemPolicyVersion,
          'id' | 'activatedById' | 'activatedAt' | 'createdAt' | 'updatedAt'
        > & {
          assessmentWeights?: { create: Array<Omit<MemWeight, 'id' | 'policyVersionId'>> };
          gradeScales?: { create: Array<Omit<MemScale, 'id' | 'policyVersionId'>> };
        };
      }) => {
        const verId = randomUUID();
        const ver: MemPolicyVersion = {
          id: verId,
          policyId: data.policyId,
          version: data.version,
          status: data.status,
          requireWeightsSumTo100: data.requireWeightsSumTo100,
          roundingMode: data.roundingMode,
          roundingPrecision: data.roundingPrecision,
          missingMarkRule: data.missingMarkRule,
          passThresholdPercentage: data.passThresholdPercentage,
          attendanceEnabled: data.attendanceEnabled,
          attendanceWeightPercentage: data.attendanceWeightPercentage,
          attendanceMinRequiredPercentage: data.attendanceMinRequiredPercentage,
          attendanceExcusedAsPresent: data.attendanceExcusedAsPresent,
          attendanceLateWeight: data.attendanceLateWeight,
          gpaScaleEnabled: data.gpaScaleEnabled,
          gpaScaleMax: data.gpaScaleMax,
          isImmutable: data.isImmutable,
          activatedById: null,
          activatedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        versions.push(ver);
        for (const w of data.assessmentWeights?.create ?? []) {
          weights.push({ ...w, id: randomUUID(), policyVersionId: verId });
        }
        for (const s of data.gradeScales?.create ?? []) {
          scales.push({ ...s, id: randomUUID(), policyVersionId: verId });
        }
        return Promise.resolve(attachVersion(ver));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemPolicyVersion> }) => {
        const found = must(
          versions.find((v) => v.id === where.id),
          `version ${where.id}`,
        );
        Object.assign(found, data, { updatedAt: new Date() });
        return Promise.resolve(attachVersion(found));
      },
      updateMany: ({
        where,
        data,
      }: {
        where: { policyId: string; status: PolicyVersionStatus };
        data: Partial<MemPolicyVersion>;
      }) => {
        let count = 0;
        for (const v of versions) {
          if (v.policyId === where.policyId && v.status === where.status) {
            Object.assign(v, data, { updatedAt: new Date() });
            count++;
          }
        }
        return Promise.resolve({ count });
      },
    },

    assessmentWeight: {
      deleteMany: ({ where }: { where: { policyVersionId: string } }) => {
        for (let i = weights.length - 1; i >= 0; i--) {
          if (weights[i]?.policyVersionId === where.policyVersionId) weights.splice(i, 1);
        }
        return Promise.resolve({ count: 1 });
      },
      create: ({ data }: { data: Omit<MemWeight, 'id'> }) => {
        const row = { ...data, id: randomUUID() };
        weights.push(row);
        return Promise.resolve(row);
      },
    },

    gradeScale: {
      deleteMany: ({ where }: { where: { policyVersionId: string } }) => {
        for (let i = scales.length - 1; i >= 0; i--) {
          if (scales[i]?.policyVersionId === where.policyVersionId) scales.splice(i, 1);
        }
        return Promise.resolve({ count: 1 });
      },
      create: ({ data }: { data: Omit<MemScale, 'id'> }) => {
        const row = { ...data, id: randomUUID() };
        scales.push(row);
        return Promise.resolve(row);
      },
    },

    courseOffering: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(offerings.find((o) => o.id === where.id) ?? null),
      update: ({
        where,
        data,
      }: {
        where: { id: string };
        data: Partial<(typeof offerings)[number]>;
      }) => {
        const found = must(
          offerings.find((o) => o.id === where.id),
          `offering ${where.id}`,
        );
        Object.assign(found, data);
        return Promise.resolve({
          ...found,
          course: { code: 'THEO-101', titleEn: 'Doctrine', titleAm: 'ትምህርተ ሃይማኖት' },
          semester: { nameEn: 'Sem 1', nameAm: 'መንፈቀ ዓመት ፩' },
          classGroup: { nameEn: 'Group A', nameAm: 'ምድብ ሀ' },
          _count: { enrollments: enrollments.length, teacherAssignments: 1 },
        });
      },
    },

    enrollment: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          enrollments
            .filter((e) => !where.courseOfferingId || e.courseOfferingId === where.courseOfferingId)
            .map((e) => ({
              ...e,
              attendanceRecords: attendanceRecords.filter((r) => r.enrollmentId === e.id),
              assessmentMarks: marks.filter((m) => m.enrollmentId === e.id),
            })),
        ),
    },

    assessment: {
      findMany: ({ where }: { where: { courseOfferingId?: string } }) =>
        Promise.resolve(
          assessments.filter(
            (a) => !where.courseOfferingId || a.courseOfferingId === where.courseOfferingId,
          ),
        ),
    },
  };

  return {
    ...baseDb,
    $transaction: <T>(fn: (tx: typeof baseDb) => Promise<T>): Promise<T> => fn(baseDb),
  };
}

describe('Phase 6 Configurable Grading Engine (e2e)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase6PrismaMock>;
  let catMidId: string;
  let catFinalId: string;
  let offeringId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase6PrismaMock();
    const adminRoleId = must(
      prismaMock.roles.find((r) => r.code === 'SUPER_ADMIN'),
      'SUPER_ADMIN role',
    ).id;
    const teacherRoleId = must(
      prismaMock.roles.find((r) => r.code === 'TEACHER'),
      'TEACHER role',
    ).id;

    const passHash = await hashPassword('TestPass123');
    prismaMock.users.push(
      {
        id: randomUUID(),
        roleId: adminRoleId,
        phone: '+251900002001',
        email: null,
        username: 'admin.phase6',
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
        id: randomUUID(),
        roleId: teacherRoleId,
        phone: '+251900002002',
        email: null,
        username: 'teacher.phase6',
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

    catMidId = randomUUID();
    catFinalId = randomUUID();
    prismaMock.categories.push(
      {
        id: catMidId,
        code: 'MIDTERM',
        nameEn: 'Midterm',
        nameAm: 'መካከለኛ ፈተና',
        isActive: true,
        isArchived: false,
      },
      {
        id: catFinalId,
        code: 'FINAL_EXAM',
        nameEn: 'Final Exam',
        nameAm: 'መጨረሻ ፈተና',
        isActive: true,
        isArchived: false,
      },
    );

    offeringId = randomUUID();
    prismaMock.offerings.push({
      id: offeringId,
      courseId: randomUUID(),
      semesterId: randomUUID(),
      classGroupId: randomUUID(),
      sectionCode: 'A',
      gradingPolicyVersionId: null,
      maxCapacity: 50,
      status: 'ACTIVE',
      createdAt: new Date(),
    });

    const enr1Id = randomUUID();
    prismaMock.enrollments.push({
      id: enr1Id,
      studentId: randomUUID(),
      courseOfferingId: offeringId,
      status: 'ENROLLED',
      student: { studentCode: 'EEGG-2026-0001', firstNameEn: 'Selam', lastNameEn: 'Bekele' },
    });

    const aMidId = randomUUID();
    const aFinId = randomUUID();
    prismaMock.assessments.push(
      {
        id: aMidId,
        courseOfferingId: offeringId,
        categoryId: catMidId,
        maxScore: new Prisma.Decimal(30),
        sequenceOrder: 1,
      },
      {
        id: aFinId,
        courseOfferingId: offeringId,
        categoryId: catFinalId,
        maxScore: new Prisma.Decimal(70),
        sequenceOrder: 2,
      },
    );

    prismaMock.marks.push(
      {
        enrollmentId: enr1Id,
        courseOfferingId: offeringId,
        assessmentId: aMidId,
        status: MarkStatus.GRADED,
        rawScore: new Prisma.Decimal(27),
      },
      {
        enrollmentId: enr1Id,
        courseOfferingId: offeringId,
        assessmentId: aFinId,
        status: MarkStatus.GRADED,
        rawScore: new Prisma.Decimal(63),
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

  it('creates policy drafts, rejects invalid activation, simulates dry-runs, enforces immutability, and clones new drafts', async () => {
    const adminToken = await loginAs('admin.phase6', '10.6.0.1');
    const teacherToken = await loginAs('teacher.phase6', '10.6.0.2');

    // Teacher cannot create or mutate grading policies
    await request(app.getHttpServer())
      .post('/api/v1/grading-policies')
      .set('Authorization', `Bearer ${teacherToken}`)
      .send({ code: 'NOPE', nameEn: 'Denied', nameAm: 'ክልክል' })
      .expect(403);

    // 1. Admin creates policy + v1 DRAFT
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/grading-policies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        code: 'INST-MAIN',
        nameEn: 'Main Curriculum Policy',
        nameAm: 'ዋና የውጤት ፖሊሲ',
        passThresholdPercentage: 50,
      })
      .expect(201);
    const createdPolicy = createRes.body as GradingPolicyDto;
    const v1Id = must(createdPolicy.versions[0]?.id, 'v1Id');

    // Teacher cannot inspect DRAFT versions
    await request(app.getHttpServer())
      .get(`/api/v1/grading-policies/versions/${v1Id}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(403);

    // 2. Patch invalid weights (sum = 90) -> activation must reject with 400
    await request(app.getHttpServer())
      .patch(`/api/v1/grading-policies/versions/${v1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        requireWeightsSumTo100: true,
        roundingMode: 'HALF_UP',
        roundingPrecision: 2,
        missingMarkRule: 'ZERO',
        passThresholdPercentage: 50,
        assessmentWeights: [
          { categoryId: catMidId, weightPercentage: 30 },
          { categoryId: catFinalId, weightPercentage: 60 },
        ],
        gradeScales: [
          {
            letterGrade: 'A',
            minPercentage: 90,
            maxPercentage: 100,
            isPassing: true,
            sequenceOrder: 1,
          },
          {
            letterGrade: 'B',
            minPercentage: 50,
            maxPercentage: 89.99,
            isPassing: true,
            sequenceOrder: 2,
          },
          {
            letterGrade: 'F',
            minPercentage: 0,
            maxPercentage: 49.99,
            isPassing: false,
            sequenceOrder: 3,
          },
        ],
      })
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v1Id}/activate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    // Attempting to attach DRAFT version to course offering fails with 400
    await request(app.getHttpServer())
      .patch(`/api/v1/course-offerings/${offeringId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ gradingPolicyVersionId: v1Id })
      .expect(400);

    // 3. Fix weights to sum to 100 (30% + 70%)
    await request(app.getHttpServer())
      .patch(`/api/v1/grading-policies/versions/${v1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        assessmentWeights: [
          { categoryId: catMidId, weightPercentage: 30 },
          { categoryId: catFinalId, weightPercentage: 70 },
        ],
      })
      .expect(200);

    // 4. Dry-run Simulation on Synthetic Students AND Existing CourseOffering
    const simSynRes = await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v1Id}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        syntheticStudents: [
          {
            studentLabel: 'High Scorer',
            scores: [
              { categoryId: catMidId, rawScore: 27, maxScore: 30 },
              { categoryId: catFinalId, rawScore: 63, maxScore: 70 },
            ],
          },
          {
            studentLabel: 'Low Scorer',
            scores: [
              { categoryId: catMidId, rawScore: 10, maxScore: 30 },
              { categoryId: catFinalId, rawScore: 25, maxScore: 70 },
            ],
          },
        ],
      })
      .expect(200);
    const simSyn = simSynRes.body as PolicySimulationResponseDto;
    expect(simSyn.totalStudents).toBe(2);
    expect(simSyn.passedCount).toBe(1);
    expect(simSyn.results[0]?.breakdown.finalNumericScore).toBe('90.00');
    expect(simSyn.results[0]?.breakdown.letterGrade).toBe('A');

    const simOfferingRes = await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v1Id}/simulate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ courseOfferingId: offeringId })
      .expect(200);
    const simOff = simOfferingRes.body as PolicySimulationResponseDto;
    expect(simOff.totalStudents).toBe(1);
    expect(simOff.results[0]?.breakdown.finalNumericScore).toBe('90.00');

    // 5. Activate v1 -> sets ACTIVE + isImmutable = true
    const activateRes = await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v1Id}/activate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const activatedV1 = activateRes.body as GradingPolicyVersionDto;
    expect(activatedV1.status).toBe('ACTIVE');
    expect(activatedV1.isImmutable).toBe(true);

    // Teacher can now inspect ACTIVE version
    await request(app.getHttpServer())
      .get(`/api/v1/grading-policies/versions/${v1Id}`)
      .set('Authorization', `Bearer ${teacherToken}`)
      .expect(200);

    // Active version can be assigned to CourseOffering cleanly
    await request(app.getHttpServer())
      .patch(`/api/v1/course-offerings/${offeringId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ gradingPolicyVersionId: v1Id })
      .expect(200);

    // Mutating immutable version is rejected with 409 Conflict
    await request(app.getHttpServer())
      .patch(`/api/v1/grading-policies/versions/${v1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ passThresholdPercentage: 60 })
      .expect(409);

    // 6. Clone v1 into v2 DRAFT and activate v2 -> v1 retires automatically
    const cloneRes = await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v1Id}/clone-draft`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(201);
    const v2 = cloneRes.body as GradingPolicyVersionDto;
    expect(v2.version).toBe(2);
    expect(v2.status).toBe('DRAFT');
    expect(v2.isImmutable).toBe(false);

    await request(app.getHttpServer())
      .post(`/api/v1/grading-policies/versions/${v2.id}/activate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const v1After = (
      await request(app.getHttpServer())
        .get(`/api/v1/grading-policies/versions/${v1Id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200)
    ).body as GradingPolicyVersionDto;
    expect(v1After.status).toBe('RETIRED');
  });
});
