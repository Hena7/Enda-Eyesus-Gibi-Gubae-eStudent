import type {
  AcademicLevelDto,
  AcademicYearDto,
  BulkImportResultDto,
  ClassGroupDto,
  CourseDto,
  CourseOfferingDto,
  CreateStudentWithActivationResponse,
  CreateTeacherWithActivationResponse,
  DepartmentDto,
  EnrollmentDto,
  PaginatedResponse,
  ProgramDto,
  SemesterDto,
  StudentAcademicHistoryDto,
  TeacherAssignmentDto,
} from '@estudent/contracts';
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { Prisma, UserStatus, type RoleCode } from '@prisma/client';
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

interface MemDepartment {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  description: string | null;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
}

interface MemProgram {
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
}

interface MemYear {
  id: string;
  code: string;
  nameEn: string;
  nameAm: string;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  status: string;
  createdAt: Date;
}

interface MemSemester {
  id: string;
  academicYearId: string;
  code: string;
  nameEn: string;
  nameAm: string;
  sequenceOrder: number;
  startDate: Date;
  endDate: Date;
  isCurrent: boolean;
  status: string;
  createdAt: Date;
}

interface MemLevel {
  id: string;
  programId: string;
  code: string;
  nameEn: string;
  nameAm: string;
  sequenceOrder: number;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
}

interface MemClassGroup {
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
}

interface MemCourse {
  id: string;
  departmentId: string | null;
  programId: string | null;
  code: string;
  titleEn: string;
  titleAm: string;
  creditHours: Prisma.Decimal | null;
  descriptionEn: string | null;
  descriptionAm: string | null;
  isActive: boolean;
  isArchived: boolean;
  archivedAt: Date | null;
  createdAt: Date;
}

interface MemOffering {
  id: string;
  courseId: string;
  semesterId: string;
  classGroupId: string;
  sectionCode: string;
  maxCapacity: number | null;
  status: string;
  createdAt: Date;
}

interface MemTeacher {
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
  specialization: string | null;
  phone: string | null;
  email: string | null;
  hireDate: Date | null;
  employmentStatus: string;
  isArchived: boolean;
  archivedAt: Date | null;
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
  archivedAt: Date | null;
  createdAt: Date;
}

interface MemHistory {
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
  createdAt: Date;
}

interface MemAssignment {
  id: string;
  teacherId: string;
  courseOfferingId: string;
  assignmentRole: string;
  isActive: boolean;
  assignedAt: Date;
  unassignedAt: Date | null;
}

interface MemEnrollment {
  id: string;
  studentId: string;
  courseOfferingId: string;
  status: string;
  enrolledAt: Date;
  droppedAt: Date | null;
  enrolledById: string;
}

interface LoginResponseBody {
  accessToken: string;
}

function must<T>(val: T | undefined, label: string): T {
  if (val === undefined) throw new Error(`Missing test fixture: ${label}`);
  return val;
}

function makeConflictError(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
    code: 'P2002',
    clientVersion: '6.19.3',
  });
}

function createPhase4PrismaMock() {
  const roles: Array<{ id: string; code: RoleCode; permissions: string[] }> = [
    { id: randomUUID(), code: 'SUPER_ADMIN', permissions: ['users:manage', 'settings:manage'] },
    { id: randomUUID(), code: 'TEACHER', permissions: ['courses:read'] },
    { id: randomUUID(), code: 'STUDENT', permissions: ['profile:read'] },
  ];

  const users: MemUser[] = [];
  const departments: MemDepartment[] = [];
  const programs: MemProgram[] = [];
  const academicYears: MemYear[] = [];
  const semesters: MemSemester[] = [];
  const academicLevels: MemLevel[] = [];
  const classGroups: MemClassGroup[] = [];
  const courses: MemCourse[] = [];
  const offerings: MemOffering[] = [];
  const teachers: MemTeacher[] = [];
  const students: MemStudent[] = [];
  const histories: MemHistory[] = [];
  const assignments: MemAssignment[] = [];
  const enrollments: MemEnrollment[] = [];
  const sequences = new Map<string, number>();

  const attachStudent = (s: MemStudent) => {
    const user = must(
      users.find((u) => u.id === s.userId),
      `user ${s.userId}`,
    );
    const prog = s.currentProgramId ? programs.find((p) => p.id === s.currentProgramId) : undefined;
    const lvl = s.currentAcademicLevelId
      ? academicLevels.find((l) => l.id === s.currentAcademicLevelId)
      : undefined;
    const grp = s.currentClassGroupId
      ? classGroups.find((g) => g.id === s.currentClassGroupId)
      : undefined;
    return {
      ...s,
      user: { status: user.status },
      currentProgram: prog ? { nameEn: prog.nameEn, nameAm: prog.nameAm } : null,
      currentAcademicLevel: lvl ? { nameEn: lvl.nameEn, nameAm: lvl.nameAm } : null,
      currentClassGroup: grp ? { nameEn: grp.nameEn, nameAm: grp.nameAm } : null,
    };
  };

  const attachTeacher = (t: MemTeacher) => {
    const user = must(
      users.find((u) => u.id === t.userId),
      `user ${t.userId}`,
    );
    const dept = t.departmentId ? departments.find((d) => d.id === t.departmentId) : undefined;
    return {
      ...t,
      user: { status: user.status },
      department: dept ? { nameEn: dept.nameEn, nameAm: dept.nameAm } : null,
    };
  };

  const attachOffering = (o: MemOffering) => {
    const course = must(
      courses.find((c) => c.id === o.courseId),
      `course ${o.courseId}`,
    );
    const semester = must(
      semesters.find((s) => s.id === o.semesterId),
      `semester ${o.semesterId}`,
    );
    const classGroup = must(
      classGroups.find((g) => g.id === o.classGroupId),
      `classGroup ${o.classGroupId}`,
    );
    return {
      ...o,
      course: { code: course.code, titleEn: course.titleEn, titleAm: course.titleAm },
      semester: { nameEn: semester.nameEn, nameAm: semester.nameAm },
      classGroup: { nameEn: classGroup.nameEn, nameAm: classGroup.nameAm },
      _count: {
        enrollments: enrollments.filter(
          (e) => e.courseOfferingId === o.id && e.status === 'ENROLLED',
        ).length,
        teacherAssignments: assignments.filter((a) => a.courseOfferingId === o.id && a.isActive)
          .length,
      },
    };
  };

  const hydrateUser = (u: MemUser) => {
    const role = must(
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

  const baseDb = {
    roles,
    users,
    students,
    teachers,
    isHealthy: () => Promise.resolve(true),
    onModuleInit: () => Promise.resolve(),
    onModuleDestroy: () => Promise.resolve(),

    $queryRaw: (_strings: TemplateStringsArray, ...values: unknown[]) => {
      const scope = typeof values[1] === 'string' ? values[1] : 'STUDENT:2026';
      const next = (sequences.get(scope) ?? 0) + 1;
      sequences.set(scope, next);
      return Promise.resolve([{ current_value: next }]);
    },

    auditLog: {
      create: () => Promise.resolve({ id: randomUUID() }),
    },

    systemSetting: {
      findUnique: () => Promise.resolve(null),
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
      findUnique: ({ where }: { where: { id: string } }) => {
        const match = users.find((u) => u.id === where.id);
        return Promise.resolve(match ? hydrateUser(match) : null);
      },
      findMany: () => Promise.resolve(users),
      create: ({ data }: { data: Partial<MemUser> & { roleId: string } }) => {
        if (
          (data.phone && users.some((u) => u.phone === data.phone)) ||
          (data.email && users.some((u) => u.email === data.email))
        ) {
          return Promise.reject(makeConflictError());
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
        return Promise.resolve(created);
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
        const user = must(
          users.find((u) => u.id === where.id),
          `user ${where.id}`,
        );
        if (data.status !== undefined) user.status = data.status;
        if (data.lastLoginAt !== undefined) user.lastLoginAt = data.lastLoginAt;
        if (data.deactivatedAt !== undefined) user.deactivatedAt = data.deactivatedAt;
        if (typeof data.tokenVersion === 'number') {
          user.tokenVersion = data.tokenVersion;
        } else if (data.tokenVersion && typeof data.tokenVersion === 'object') {
          user.tokenVersion += data.tokenVersion.increment;
        }
        if (data.phone !== undefined) user.phone = data.phone;
        if (data.email !== undefined) user.email = data.email;
        if (data.preferredLocale !== undefined) user.preferredLocale = data.preferredLocale;
        return Promise.resolve(user);
      },
    },

    refreshSession: {
      create: ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: randomUUID(), ...data }),
      updateMany: () => Promise.resolve({ count: 0 }),
    },

    activationCode: {
      create: ({ data }: { data: Record<string, unknown> }) =>
        Promise.resolve({ id: randomUUID(), ...data }),
    },

    department: {
      findMany: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          departments.filter((d) =>
            where.isArchived === undefined ? true : d.isArchived === where.isArchived,
          ),
        ),
      count: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          departments.filter((d) =>
            where.isArchived === undefined ? true : d.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(departments.find((d) => d.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemDepartment, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        if (departments.some((d) => d.code === data.code)) {
          return Promise.reject(makeConflictError());
        }
        const row: MemDepartment = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        departments.push(row);
        return Promise.resolve(row);
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemDepartment> }) => {
        const row = must(
          departments.find((d) => d.id === where.id),
          `department ${where.id}`,
        );
        Object.assign(row, data);
        return Promise.resolve(row);
      },
    },

    program: {
      findMany: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          programs
            .filter((p) =>
              where.isArchived === undefined ? true : p.isArchived === where.isArchived,
            )
            .map((p) => {
              const dept = must(
                departments.find((d) => d.id === p.departmentId),
                'dept',
              );
              return { ...p, department: { nameEn: dept.nameEn, nameAm: dept.nameAm } };
            }),
        ),
      count: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          programs.filter((p) =>
            where.isArchived === undefined ? true : p.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(programs.find((p) => p.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemProgram, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        if (programs.some((p) => p.departmentId === data.departmentId && p.code === data.code)) {
          return Promise.reject(makeConflictError());
        }
        const row: MemProgram = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        programs.push(row);
        const dept = must(
          departments.find((d) => d.id === row.departmentId),
          'dept',
        );
        return Promise.resolve({
          ...row,
          department: { nameEn: dept.nameEn, nameAm: dept.nameAm },
        });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemProgram> }) => {
        const row = must(
          programs.find((p) => p.id === where.id),
          `program ${where.id}`,
        );
        Object.assign(row, data);
        const dept = must(
          departments.find((d) => d.id === row.departmentId),
          'dept',
        );
        return Promise.resolve({
          ...row,
          department: { nameEn: dept.nameEn, nameAm: dept.nameAm },
        });
      },
    },

    academicYear: {
      findMany: () => Promise.resolve(academicYears),
      count: () => Promise.resolve(academicYears.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(academicYears.find((y) => y.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemYear, 'id' | 'isCurrent' | 'createdAt'> & { isCurrent?: boolean };
      }) => {
        if (academicYears.some((y) => y.code === data.code)) {
          return Promise.reject(makeConflictError());
        }
        const row: MemYear = {
          ...data,
          id: randomUUID(),
          isCurrent: data.isCurrent ?? false,
          createdAt: new Date(),
        };
        academicYears.push(row);
        return Promise.resolve(row);
      },
      updateMany: ({ data }: { data: Partial<MemYear> }) => {
        academicYears.forEach((y) => {
          Object.assign(y, data);
        });
        return Promise.resolve({ count: academicYears.length });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemYear> }) => {
        const row = must(
          academicYears.find((y) => y.id === where.id),
          `year ${where.id}`,
        );
        Object.assign(row, data);
        return Promise.resolve(row);
      },
    },

    semester: {
      findMany: () =>
        Promise.resolve(
          semesters.map((s) => {
            const yr = must(
              academicYears.find((y) => y.id === s.academicYearId),
              'year',
            );
            return { ...s, academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm } };
          }),
        ),
      count: () => Promise.resolve(semesters.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(semesters.find((s) => s.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemSemester, 'id' | 'isCurrent' | 'createdAt'> & { isCurrent?: boolean };
      }) => {
        const row: MemSemester = {
          ...data,
          id: randomUUID(),
          isCurrent: data.isCurrent ?? false,
          createdAt: new Date(),
        };
        semesters.push(row);
        const yr = must(
          academicYears.find((y) => y.id === row.academicYearId),
          'year',
        );
        return Promise.resolve({ ...row, academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm } });
      },
      updateMany: ({ data }: { data: Partial<MemSemester> }) => {
        semesters.forEach((s) => {
          Object.assign(s, data);
        });
        return Promise.resolve({ count: semesters.length });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemSemester> }) => {
        const row = must(
          semesters.find((s) => s.id === where.id),
          `semester ${where.id}`,
        );
        Object.assign(row, data);
        const yr = must(
          academicYears.find((y) => y.id === row.academicYearId),
          'year',
        );
        return Promise.resolve({ ...row, academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm } });
      },
    },

    academicLevel: {
      findMany: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          academicLevels
            .filter((l) =>
              where.isArchived === undefined ? true : l.isArchived === where.isArchived,
            )
            .map((l) => {
              const prog = must(
                programs.find((p) => p.id === l.programId),
                'prog',
              );
              return { ...l, program: { nameEn: prog.nameEn, nameAm: prog.nameAm } };
            }),
        ),
      count: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          academicLevels.filter((l) =>
            where.isArchived === undefined ? true : l.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(academicLevels.find((l) => l.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemLevel, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        const row: MemLevel = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        academicLevels.push(row);
        const prog = must(
          programs.find((p) => p.id === row.programId),
          'prog',
        );
        return Promise.resolve({ ...row, program: { nameEn: prog.nameEn, nameAm: prog.nameAm } });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemLevel> }) => {
        const row = must(
          academicLevels.find((l) => l.id === where.id),
          'level',
        );
        Object.assign(row, data);
        const prog = must(
          programs.find((p) => p.id === row.programId),
          'prog',
        );
        return Promise.resolve({ ...row, program: { nameEn: prog.nameEn, nameAm: prog.nameAm } });
      },
    },

    classGroup: {
      findMany: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          classGroups
            .filter((g) =>
              where.isArchived === undefined ? true : g.isArchived === where.isArchived,
            )
            .map((g) => {
              const yr = must(
                academicYears.find((y) => y.id === g.academicYearId),
                'yr',
              );
              const prog = must(
                programs.find((p) => p.id === g.programId),
                'prog',
              );
              const lvl = must(
                academicLevels.find((l) => l.id === g.academicLevelId),
                'lvl',
              );
              return {
                ...g,
                academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm },
                program: { nameEn: prog.nameEn, nameAm: prog.nameAm },
                academicLevel: { nameEn: lvl.nameEn, nameAm: lvl.nameAm },
              };
            }),
        ),
      count: () => Promise.resolve(classGroups.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(classGroups.find((g) => g.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemClassGroup, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        const row: MemClassGroup = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        classGroups.push(row);
        const yr = must(
          academicYears.find((y) => y.id === row.academicYearId),
          'yr',
        );
        const prog = must(
          programs.find((p) => p.id === row.programId),
          'prog',
        );
        const lvl = must(
          academicLevels.find((l) => l.id === row.academicLevelId),
          'lvl',
        );
        return Promise.resolve({
          ...row,
          academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm },
          program: { nameEn: prog.nameEn, nameAm: prog.nameAm },
          academicLevel: { nameEn: lvl.nameEn, nameAm: lvl.nameAm },
        });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemClassGroup> }) => {
        const row = must(
          classGroups.find((g) => g.id === where.id),
          'group',
        );
        Object.assign(row, data);
        return Promise.resolve(row);
      },
    },

    course: {
      findMany: () =>
        Promise.resolve(courses.map((c) => ({ ...c, department: null, program: null }))),
      count: () => Promise.resolve(courses.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(courses.find((c) => c.id === where.id) ?? null),
      create: ({
        data,
      }: {
        data: Omit<MemCourse, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        const row: MemCourse = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        courses.push(row);
        return Promise.resolve({ ...row, department: null, program: null });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemCourse> }) => {
        const row = must(
          courses.find((c) => c.id === where.id),
          'course',
        );
        Object.assign(row, data);
        return Promise.resolve({ ...row, department: null, program: null });
      },
    },

    courseOffering: {
      findMany: () => Promise.resolve(offerings.map(attachOffering)),
      count: () => Promise.resolve(offerings.length),
      findUnique: ({ where }: { where: { id: string } }) => {
        const row = offerings.find((o) => o.id === where.id);
        return Promise.resolve(row ? attachOffering(row) : null);
      },
      create: ({ data }: { data: Omit<MemOffering, 'id' | 'createdAt'> }) => {
        const row: MemOffering = { ...data, id: randomUUID(), createdAt: new Date() };
        offerings.push(row);
        return Promise.resolve(attachOffering(row));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemOffering> }) => {
        const row = must(
          offerings.find((o) => o.id === where.id),
          'offering',
        );
        Object.assign(row, data);
        return Promise.resolve(attachOffering(row));
      },
    },

    teacherAssignment: {
      findMany: () =>
        Promise.resolve(
          assignments.map((a) => {
            const t = must(
              teachers.find((x) => x.id === a.teacherId),
              'teacher',
            );
            const o = must(
              offerings.find((x) => x.id === a.courseOfferingId),
              'offering',
            );
            const c = must(
              courses.find((x) => x.id === o.courseId),
              'course',
            );
            const s = must(
              semesters.find((x) => x.id === o.semesterId),
              'semester',
            );
            return {
              ...a,
              teacher: t,
              courseOffering: { ...o, course: c, semester: s },
            };
          }),
        ),
      count: () => Promise.resolve(assignments.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(assignments.find((a) => a.id === where.id) ?? null),
      findFirst: ({
        where,
      }: {
        where: { teacherId?: string; courseOfferingId?: string; isActive?: boolean };
      }) =>
        Promise.resolve(
          assignments.find(
            (a) =>
              (!where.teacherId || a.teacherId === where.teacherId) &&
              (!where.courseOfferingId || a.courseOfferingId === where.courseOfferingId) &&
              (where.isActive === undefined || a.isActive === where.isActive),
          ) ?? null,
        ),
      create: ({
        data,
      }: {
        data: Omit<MemAssignment, 'id' | 'isActive' | 'assignedAt' | 'unassignedAt'>;
      }) => {
        const row: MemAssignment = {
          ...data,
          id: randomUUID(),
          isActive: true,
          assignedAt: new Date(),
          unassignedAt: null,
        };
        assignments.push(row);
        const t = must(
          teachers.find((x) => x.id === row.teacherId),
          'teacher',
        );
        const o = must(
          offerings.find((x) => x.id === row.courseOfferingId),
          'offering',
        );
        const c = must(
          courses.find((x) => x.id === o.courseId),
          'course',
        );
        const s = must(
          semesters.find((x) => x.id === o.semesterId),
          'semester',
        );
        return Promise.resolve({
          ...row,
          teacher: t,
          courseOffering: { ...o, course: c, semester: s },
        });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemAssignment> }) => {
        const row = must(
          assignments.find((a) => a.id === where.id),
          'assignment',
        );
        Object.assign(row, data);
        const t = must(
          teachers.find((x) => x.id === row.teacherId),
          'teacher',
        );
        const o = must(
          offerings.find((x) => x.id === row.courseOfferingId),
          'offering',
        );
        const c = must(
          courses.find((x) => x.id === o.courseId),
          'course',
        );
        const s = must(
          semesters.find((x) => x.id === o.semesterId),
          'semester',
        );
        return Promise.resolve({
          ...row,
          teacher: t,
          courseOffering: { ...o, course: c, semester: s },
        });
      },
    },

    enrollment: {
      findMany: ({
        where,
      }: {
        where?: { courseOfferingId?: string; studentId?: { in?: string[] } | string };
      }) =>
        Promise.resolve(
          enrollments
            .filter((e) => {
              if (where?.courseOfferingId && e.courseOfferingId !== where.courseOfferingId) {
                return false;
              }
              if (where?.studentId) {
                if (typeof where.studentId === 'string') return e.studentId === where.studentId;
                if (where.studentId.in) return where.studentId.in.includes(e.studentId);
              }
              return true;
            })
            .map((e) => {
              const st = must(
                students.find((x) => x.id === e.studentId),
                'student',
              );
              const o = must(
                offerings.find((x) => x.id === e.courseOfferingId),
                'offering',
              );
              const c = must(
                courses.find((x) => x.id === o.courseId),
                'course',
              );
              const s = must(
                semesters.find((x) => x.id === o.semesterId),
                'semester',
              );
              return { ...e, student: st, courseOffering: { ...o, course: c, semester: s } };
            }),
        ),
      count: () => Promise.resolve(enrollments.length),
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(enrollments.find((e) => e.id === where.id) ?? null),
      createMany: ({
        data,
      }: {
        data: Array<Omit<MemEnrollment, 'id' | 'enrolledAt' | 'droppedAt'>>;
      }) => {
        data.forEach((d) => {
          enrollments.push({ ...d, id: randomUUID(), enrolledAt: new Date(), droppedAt: null });
        });
        return Promise.resolve({ count: data.length });
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemEnrollment> }) => {
        const row = must(
          enrollments.find((e) => e.id === where.id),
          'enrollment',
        );
        Object.assign(row, data);
        const st = must(
          students.find((x) => x.id === row.studentId),
          'student',
        );
        const o = must(
          offerings.find((x) => x.id === row.courseOfferingId),
          'offering',
        );
        const c = must(
          courses.find((x) => x.id === o.courseId),
          'course',
        );
        const s = must(
          semesters.find((x) => x.id === o.semesterId),
          'semester',
        );
        return Promise.resolve({
          ...row,
          student: st,
          courseOffering: { ...o, course: c, semester: s },
        });
      },
    },

    teacher: {
      findMany: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          teachers
            .filter((t) =>
              where.isArchived === undefined ? true : t.isArchived === where.isArchived,
            )
            .map(attachTeacher),
        ),
      count: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          teachers.filter((t) =>
            where.isArchived === undefined ? true : t.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id?: string; userId?: string } }) => {
        const match = teachers.find((t) => t.id === where.id || t.userId === where.userId);
        return Promise.resolve(match ? attachTeacher(match) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<MemTeacher, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        const row: MemTeacher = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        teachers.push(row);
        return Promise.resolve(attachTeacher(row));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemTeacher> }) => {
        const row = must(
          teachers.find((t) => t.id === where.id),
          'teacher',
        );
        Object.assign(row, data);
        return Promise.resolve(attachTeacher(row));
      },
    },

    student: {
      findMany: ({ where }: { where: { isArchived?: boolean; currentClassGroupId?: string } }) =>
        Promise.resolve(
          students
            .filter((s) => {
              if (where.isArchived !== undefined && s.isArchived !== where.isArchived) return false;
              if (
                where.currentClassGroupId !== undefined &&
                s.currentClassGroupId !== where.currentClassGroupId
              ) {
                return false;
              }
              return true;
            })
            .map(attachStudent),
        ),
      count: ({ where }: { where: { isArchived?: boolean } }) =>
        Promise.resolve(
          students.filter((s) =>
            where.isArchived === undefined ? true : s.isArchived === where.isArchived,
          ).length,
        ),
      findUnique: ({ where }: { where: { id?: string; userId?: string } }) => {
        const match = students.find((s) => s.id === where.id || s.userId === where.userId);
        return Promise.resolve(match ? attachStudent(match) : null);
      },
      create: ({
        data,
      }: {
        data: Omit<MemStudent, 'id' | 'isArchived' | 'archivedAt' | 'createdAt'>;
      }) => {
        const row: MemStudent = {
          ...data,
          id: randomUUID(),
          isArchived: false,
          archivedAt: null,
          createdAt: new Date(),
        };
        students.push(row);
        return Promise.resolve(attachStudent(row));
      },
      update: ({ where, data }: { where: { id: string }; data: Partial<MemStudent> }) => {
        const row = must(
          students.find((s) => s.id === where.id),
          'student',
        );
        Object.assign(row, data);
        return Promise.resolve(attachStudent(row));
      },
    },

    studentAcademicHistory: {
      findMany: ({ where }: { where: { studentId: string } }) =>
        Promise.resolve(
          histories
            .filter((h) => h.studentId === where.studentId)
            .map((h) => {
              const yr = must(
                academicYears.find((y) => y.id === h.academicYearId),
                'yr',
              );
              const sem = h.semesterId ? semesters.find((s) => s.id === h.semesterId) : undefined;
              const prog = must(
                programs.find((p) => p.id === h.programId),
                'prog',
              );
              const lvl = must(
                academicLevels.find((l) => l.id === h.academicLevelId),
                'lvl',
              );
              const grp = h.classGroupId
                ? classGroups.find((g) => g.id === h.classGroupId)
                : undefined;
              return {
                ...h,
                academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm },
                semester: sem ? { nameEn: sem.nameEn, nameAm: sem.nameAm } : null,
                program: { nameEn: prog.nameEn, nameAm: prog.nameAm },
                academicLevel: { nameEn: lvl.nameEn, nameAm: lvl.nameAm },
                classGroup: grp ? { nameEn: grp.nameEn, nameAm: grp.nameAm } : null,
              };
            }),
        ),
      create: ({ data }: { data: Omit<MemHistory, 'id' | 'createdAt'> }) => {
        const row: MemHistory = { ...data, id: randomUUID(), createdAt: new Date() };
        histories.push(row);
        const yr = must(
          academicYears.find((y) => y.id === row.academicYearId),
          'yr',
        );
        const sem = row.semesterId ? semesters.find((s) => s.id === row.semesterId) : undefined;
        const prog = must(
          programs.find((p) => p.id === row.programId),
          'prog',
        );
        const lvl = must(
          academicLevels.find((l) => l.id === row.academicLevelId),
          'lvl',
        );
        const grp = row.classGroupId
          ? classGroups.find((g) => g.id === row.classGroupId)
          : undefined;
        return Promise.resolve({
          ...row,
          academicYear: { nameEn: yr.nameEn, nameAm: yr.nameAm },
          semester: sem ? { nameEn: sem.nameEn, nameAm: sem.nameAm } : null,
          program: { nameEn: prog.nameEn, nameAm: prog.nameAm },
          academicLevel: { nameEn: lvl.nameEn, nameAm: lvl.nameAm },
          classGroup: grp ? { nameEn: grp.nameEn, nameAm: grp.nameAm } : null,
        });
      },
    },
  };

  return {
    ...baseDb,
    $transaction: async <T>(fn: (tx: typeof baseDb) => Promise<T>) => fn(baseDb),
  };
}

describe('Phase 4 Super Admin Academic Management (e2e)', () => {
  let app: INestApplication<App>;
  let prismaMock: ReturnType<typeof createPhase4PrismaMock>;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgresql://estudent:estudent@localhost:5432/estudent';
    process.env.JWT_ACCESS_SECRET = 'test-jwt-secret-minimum-32-characters-long';
    process.env.TOKEN_HASH_PEPPER = 'test-pepper-secret-minimum-32-characters-long';
    process.env.SKIP_DB_CONNECT = 'true';

    prismaMock = createPhase4PrismaMock();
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
    prismaMock.users.push(
      {
        id: randomUUID(),
        roleId: adminRoleId,
        phone: '+251900000010',
        email: null,
        username: 'super.phase4',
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
        phone: '+251900000011',
        email: null,
        username: 'teacher.phase4',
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
        id: randomUUID(),
        roleId: studentRoleId,
        phone: '+251900000012',
        email: null,
        username: 'student.phase4',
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

  it('denies TEACHER and STUDENT access to Super Admin Phase 4 management endpoints', async () => {
    const teacherToken = await loginAs('teacher.phase4', '10.4.0.1');
    const studentToken = await loginAs('student.phase4', '10.4.0.2');

    for (const token of [teacherToken, studentToken]) {
      await request(app.getHttpServer())
        .post('/api/v1/departments')
        .set('Authorization', `Bearer ${token}`)
        .send({ code: 'DEP', nameEn: 'Dept', nameAm: 'ክፍል' })
        .expect(403);

      await request(app.getHttpServer())
        .get('/api/v1/students')
        .set('Authorization', `Bearer ${token}`)
        .expect(403);

      await request(app.getHttpServer())
        .post('/api/v1/course-offerings')
        .set('Authorization', `Bearer ${token}`)
        .send({})
        .expect(403);
    }
  });

  it('manages configurable academic entities, people lifecycle, ID sequence, promotion, bulk CSV import, delivery, and archive', async () => {
    const adminToken = await loginAs('super.phase4', '10.4.0.3');

    // 1. Department + duplicate check
    const deptRes = await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'THEO', nameEn: 'Orthodox Theology', nameAm: 'ነገረ መለኮት' })
      .expect(201);
    const dept = deptRes.body as DepartmentDto;
    expect(dept.code).toBe('THEO');

    await request(app.getHttpServer())
      .post('/api/v1/departments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'THEO', nameEn: 'Dup', nameAm: 'ድጋሚ' })
      .expect(409);

    // 2. Program & Levels
    const progRes = await request(app.getHttpServer())
      .post('/api/v1/programs')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        departmentId: dept.id,
        code: 'DIP-THEO',
        nameEn: 'Diploma Program',
        nameAm: 'ዲፕሎማ',
        durationYears: 3,
      })
      .expect(201);
    const prog = progRes.body as ProgramDto;

    const lvl1Res = await request(app.getHttpServer())
      .post('/api/v1/academic-levels')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        programId: prog.id,
        code: 'LVL-1',
        nameEn: 'Year 1',
        nameAm: '፩ኛ ዓመት',
        sequenceOrder: 1,
      })
      .expect(201);
    const lvl1 = lvl1Res.body as AcademicLevelDto;

    const lvl2Res = await request(app.getHttpServer())
      .post('/api/v1/academic-levels')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        programId: prog.id,
        code: 'LVL-2',
        nameEn: 'Year 2',
        nameAm: '፪ኛ ዓመት',
        sequenceOrder: 2,
      })
      .expect(201);
    const lvl2 = lvl2Res.body as AcademicLevelDto;

    // 3. Academic Year & Semester + set-current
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

    // 4. Class Group & Course
    const grpRes = await request(app.getHttpServer())
      .post('/api/v1/class-groups')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        academicYearId: year.id,
        programId: prog.id,
        academicLevelId: lvl1.id,
        code: 'GRP-A',
        nameEn: 'Group A',
        nameAm: 'ምድብ ሀ',
        capacity: 50,
      })
      .expect(201);
    const group = grpRes.body as ClassGroupDto;

    const courseRes = await request(app.getHttpServer())
      .post('/api/v1/courses')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        departmentId: dept.id,
        programId: prog.id,
        code: 'DOG-101',
        titleEn: 'Dogma I',
        titleAm: 'ትምህርተ ሃይማኖት ፩',
        creditHours: '3',
      })
      .expect(201);
    const course = courseRes.body as CourseDto;

    // 5. Register Teacher with auto Teacher ID
    const tchRes = await request(app.getHttpServer())
      .post('/api/v1/teachers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        titleEn: 'Deacon',
        titleAm: 'ዲያቆን',
        firstNameEn: 'Bereket',
        lastNameEn: 'Alemu',
        firstNameAm: 'በረከት',
        lastNameAm: 'ዓለሙ',
        departmentId: dept.id,
        phone: '+251911000111',
      })
      .expect(201);
    const tchBody = tchRes.body as CreateTeacherWithActivationResponse;
    expect(tchBody.teacher.teacherCode).toMatch(/^TCH-\d{4}-\d{4}$/);
    expect(tchBody.activationCode).toHaveLength(10);

    // 6. Register Student with auto Student ID, campus/service fields & initial history
    const stuRes = await request(app.getHttpServer())
      .post('/api/v1/students')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        firstNameEn: 'Selam',
        lastNameEn: 'Bekele',
        firstNameAm: 'ሰላም',
        lastNameAm: 'በቀለ',
        gender: 'FEMALE',
        phone: '+251911000222',
        admissionDate: '2026-09-12',
        serviceDepartment: 'ትምህርት ክፍል',
        universityDepartment: 'Animal Science',
        studyYear: '1ኛ ዓመት',
        dormBlock: 'A',
        dormRoom: '101',
        programId: prog.id,
        academicLevelId: lvl1.id,
        classGroupId: group.id,
        academicYearId: year.id,
      })
      .expect(201);
    const stuBody = stuRes.body as CreateStudentWithActivationResponse;
    expect(stuBody.student.studentCode).toMatch(/^EEGG-2026-\d{4}$/);
    expect(stuBody.student.serviceDepartment).toBe('ትምህርት ክፍል');
    expect(stuBody.student.universityDepartment).toBe('Animal Science');
    expect(stuBody.student.studyYear).toBe('1ኛ ዓመት');
    expect(stuBody.student.dormBlock).toBe('A');
    expect(stuBody.student.dormRoom).toBe('101');
    expect(stuBody.activationCode).toHaveLength(10);

    // Admin updates campus fields and clears dormRoom
    const patchedStuRes = await request(app.getHttpServer())
      .patch(`/api/v1/students/${stuBody.student.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dormBlock: 'B', dormRoom: '' })
      .expect(200);
    expect((patchedStuRes.body as CreateStudentWithActivationResponse['student']).dormBlock).toBe(
      'B',
    );
    expect(
      (patchedStuRes.body as CreateStudentWithActivationResponse['student']).dormRoom,
    ).toBeNull();

    // 7. Promote Student & verify chronological history
    await request(app.getHttpServer())
      .post(`/api/v1/students/${stuBody.student.id}/promote`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        academicYearId: year.id,
        semesterId: semester.id,
        programId: prog.id,
        academicLevelId: lvl2.id,
        actionType: 'PROMOTED',
        status: 'IN_PROGRESS',
        effectiveDate: '2026-10-01',
        remarks: 'Moved to Year 2',
      })
      .expect(200);

    const historyRes = await request(app.getHttpServer())
      .get(`/api/v1/students/${stuBody.student.id}/history`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const history = historyRes.body as StudentAcademicHistoryDto[];
    expect(history).toHaveLength(2);

    // 8. Bulk CSV import (template, dryRun, commit)
    const templateRes = await request(app.getHttpServer())
      .get('/api/v1/students/import/template')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(templateRes.text).toContain('firstNameEn');

    const csvPayload = [
      'firstNameEn,middleNameEn,lastNameEn,firstNameAm,middleNameAm,lastNameAm,gender,phone,email,admissionDate,programCode,academicLevelCode,classGroupCode,academicYearCode',
      'Dawit,,Kifle,ዳዊት,,ክፍሌ,MALE,+251911000333,,2026-09-12,DIP-THEO,LVL-1,GRP-A,2026',
      'InvalidRow,,NoContact,ስም,,የአያት,MALE,,,2026-09-12,,,,',
    ].join('\n');

    const dryRunRes = await request(app.getHttpServer())
      .post('/api/v1/students/import?dryRun=true')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(csvPayload, 'utf8'), 'import.csv')
      .expect(200);
    const dryBody = dryRunRes.body as BulkImportResultDto;
    expect(dryBody.totalRows).toBe(2);
    expect(dryBody.validRows).toBe(1);
    expect(dryBody.errors).toHaveLength(1);
    expect(dryBody.createdCount).toBe(0);

    const validCsv = [
      'firstNameEn,middleNameEn,lastNameEn,firstNameAm,middleNameAm,lastNameAm,gender,phone,email,admissionDate,programCode,academicLevelCode,classGroupCode,academicYearCode,serviceDepartment,universityDepartment,studyYear,dormBlock,dormRoom',
      'Dawit,,Kifle,ዳዊት,,ክፍሌ,MALE,+251911000333,,2026-09-12,DIP-THEO,LVL-1,GRP-A,2026,መዝሙር ክፍል,Computer Science,2ኛ ዓመት,C,204',
    ].join('\n');

    const commitRes = await request(app.getHttpServer())
      .post('/api/v1/students/import?dryRun=false')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from(validCsv, 'utf8'), 'import.csv')
      .expect(200);
    const commitBody = commitRes.body as BulkImportResultDto;
    expect(commitBody.createdCount).toBe(1);
    expect(commitBody.createdStudents[0]?.studentCode).toBe('EEGG-2026-0002');
    expect(commitBody.createdStudents[0]?.activationCode).toHaveLength(10);

    // 9. Course Offering, Teacher Assignment, Bulk Enrollment by Class Group
    const offRes = await request(app.getHttpServer())
      .post('/api/v1/course-offerings')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        courseId: course.id,
        semesterId: semester.id,
        classGroupId: group.id,
        sectionCode: 'A',
      })
      .expect(201);
    const offering = offRes.body as CourseOfferingDto;

    const assignRes = await request(app.getHttpServer())
      .post('/api/v1/teacher-assignments')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        teacherId: tchBody.teacher.id,
        courseOfferingId: offering.id,
        assignmentRole: 'PRIMARY',
      })
      .expect(201);
    const assignment = assignRes.body as TeacherAssignmentDto;
    expect(assignment.isActive).toBe(true);

    const bulkEnrollRes = await request(app.getHttpServer())
      .post('/api/v1/enrollments/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        courseOfferingId: offering.id,
        classGroupId: group.id,
      })
      .expect(200);
    expect((bulkEnrollRes.body as { enrolledCount: number }).enrolledCount).toBe(1);

    const dupBulkRes = await request(app.getHttpServer())
      .post('/api/v1/enrollments/bulk')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        courseOfferingId: offering.id,
        classGroupId: group.id,
      })
      .expect(200);
    expect(dupBulkRes.body as { enrolledCount: number; skippedDuplicates: number }).toEqual({
      enrolledCount: 0,
      skippedDuplicates: 1,
    });

    const enrollListRes = await request(app.getHttpServer())
      .get('/api/v1/enrollments')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const firstEnrollment = (enrollListRes.body as PaginatedResponse<EnrollmentDto>).data[0];
    expect(firstEnrollment).toBeDefined();

    if (firstEnrollment) {
      await request(app.getHttpServer())
        .patch(`/api/v1/enrollments/${firstEnrollment.id}/status`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ status: 'DROPPED' })
        .expect(200);
    }

    // 10. Archive student preserves history while deactivating login user
    await request(app.getHttpServer())
      .post(`/api/v1/students/${stuBody.student.id}/archive`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const archivedHistoryRes = await request(app.getHttpServer())
      .get(`/api/v1/students/${stuBody.student.id}/history`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(archivedHistoryRes.body as StudentAcademicHistoryDto[]).toHaveLength(2);
  });
});
