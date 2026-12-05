import type {
  AcademicLevelDto,
  AcademicYearDto,
  ClassGroupDto,
  CourseDto,
  DepartmentDto,
  PaginatedResponse,
  ProgramDto,
  SemesterDto,
} from '@estudent/contracts';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AcademicYearStatus, Prisma, SemesterStatus } from '@prisma/client';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  AcademicListQueryDto,
  CreateAcademicLevelDto,
  CreateAcademicYearDto,
  CreateClassGroupDto,
  CreateCourseDto,
  CreateDepartmentDto,
  CreateProgramDto,
  CreateSemesterDto,
  UpdateAcademicLevelDto,
  UpdateAcademicYearDto,
  UpdateClassGroupDto,
  UpdateCourseDto,
  UpdateDepartmentDto,
  UpdateProgramDto,
  UpdateSemesterDto,
} from './academics.dto';

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function assertValidDateRange(
  startIso: string,
  endIso: string,
): { startDate: Date; endDate: Date } {
  const startDate = new Date(startIso);
  const endDate = new Date(endIso);
  if (
    Number.isNaN(startDate.getTime()) ||
    Number.isNaN(endDate.getTime()) ||
    endDate <= startDate
  ) {
    throw new BadRequestException('End date must be strictly after start date.');
  }
  return { startDate, endDate };
}

@Injectable()
export class AcademicsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  // -------------------- Departments --------------------

  private toDepartmentDto(row: {
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    description: string | null;
    isActive: boolean;
    isArchived: boolean;
    archivedAt: Date | null;
    createdAt: Date;
  }): DepartmentDto {
    return {
      ...row,
      archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listDepartments(query: AcademicListQueryDto): Promise<PaginatedResponse<DepartmentDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.DepartmentWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.department.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.department.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toDepartmentDto(r)),
      total,
      query,
    );
  }

  async createDepartment(
    dto: CreateDepartmentDto,
    actor: AuthenticatedUser,
  ): Promise<DepartmentDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const dept = await tx.department.create({
          data: {
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            description: dto.description?.trim() ?? null,
            isActive: dto.isActive ?? true,
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'DEPARTMENT_CREATED',
            entityType: 'Department',
            entityId: dept.id,
            afterJson: { code: dept.code, nameEn: dept.nameEn },
          },
          tx,
        );
        return dept;
      });
      return this.toDepartmentDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A department with this code already exists.');
    }
  }

  async updateDepartment(
    id: string,
    dto: UpdateDepartmentDto,
    actor: AuthenticatedUser,
  ): Promise<DepartmentDto> {
    const existing = await this.prisma.department.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const dept = await tx.department.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'DEPARTMENT_UPDATED',
            entityType: 'Department',
            entityId: id,
            beforeJson: { code: existing.code, nameEn: existing.nameEn },
            afterJson: { code: dept.code, nameEn: dept.nameEn },
          },
          tx,
        );
        return dept;
      });
      return this.toDepartmentDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A department with this code already exists.');
    }
  }

  async archiveDepartment(id: string, actor: AuthenticatedUser): Promise<DepartmentDto> {
    const existing = await this.prisma.department.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Department not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const dept = await tx.department.update({
        where: { id },
        data: { isArchived: true, isActive: false, archivedAt: new Date() },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'DEPARTMENT_ARCHIVED',
          entityType: 'Department',
          entityId: id,
        },
        tx,
      );
      return dept;
    });
    return this.toDepartmentDto(updated);
  }

  // -------------------- Programs --------------------

  private toProgramDto(row: {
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
    department: { nameEn: string; nameAm: string };
  }): ProgramDto {
    return {
      id: row.id,
      departmentId: row.departmentId,
      departmentNameEn: row.department.nameEn,
      departmentNameAm: row.department.nameAm,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      durationYears: row.durationYears,
      description: row.description,
      isActive: row.isActive,
      isArchived: row.isArchived,
      archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listPrograms(query: AcademicListQueryDto): Promise<PaginatedResponse<ProgramDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.ProgramWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.program.findMany({
        where,
        include: { department: { select: { nameEn: true, nameAm: true } } },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.program.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toProgramDto(r)),
      total,
      query,
    );
  }

  async createProgram(dto: CreateProgramDto, actor: AuthenticatedUser): Promise<ProgramDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const prog = await tx.program.create({
          data: {
            departmentId: dto.departmentId,
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            durationYears: dto.durationYears ?? null,
            description: dto.description?.trim() ?? null,
            isActive: dto.isActive ?? true,
          },
          include: { department: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'PROGRAM_CREATED',
            entityType: 'Program',
            entityId: prog.id,
            afterJson: { code: prog.code, nameEn: prog.nameEn },
          },
          tx,
        );
        return prog;
      });
      return this.toProgramDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A program with this code already exists.');
    }
  }

  async updateProgram(
    id: string,
    dto: UpdateProgramDto,
    actor: AuthenticatedUser,
  ): Promise<ProgramDto> {
    const existing = await this.prisma.program.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Program not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const prog = await tx.program.update({
          where: { id },
          data: {
            ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.durationYears !== undefined ? { durationYears: dto.durationYears } : {}),
            ...(dto.description !== undefined ? { description: dto.description.trim() } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: { department: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'PROGRAM_UPDATED',
            entityType: 'Program',
            entityId: id,
          },
          tx,
        );
        return prog;
      });
      return this.toProgramDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A program with this code already exists.');
    }
  }

  async archiveProgram(id: string, actor: AuthenticatedUser): Promise<ProgramDto> {
    const existing = await this.prisma.program.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Program not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const prog = await tx.program.update({
        where: { id },
        data: { isArchived: true, isActive: false, archivedAt: new Date() },
        include: { department: { select: { nameEn: true, nameAm: true } } },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'PROGRAM_ARCHIVED',
          entityType: 'Program',
          entityId: id,
        },
        tx,
      );
      return prog;
    });
    return this.toProgramDto(updated);
  }

  // -------------------- Academic Years --------------------

  private toAcademicYearDto(row: {
    id: string;
    code: string;
    nameEn: string;
    nameAm: string;
    startDate: Date;
    endDate: Date;
    isCurrent: boolean;
    status: AcademicYearStatus;
    createdAt: Date;
  }): AcademicYearDto {
    return {
      ...row,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate.toISOString().slice(0, 10),
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listAcademicYears(
    query: AcademicListQueryDto,
  ): Promise<PaginatedResponse<AcademicYearDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.AcademicYearWhereInput = {
      ...(query.includeArchived ? {} : { status: { not: AcademicYearStatus.ARCHIVED } }),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.academicYear.findMany({
        where,
        orderBy: { startDate: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.academicYear.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toAcademicYearDto(r)),
      total,
      query,
    );
  }

  async createAcademicYear(
    dto: CreateAcademicYearDto,
    actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    const { startDate, endDate } = assertValidDateRange(dto.startDate, dto.endDate);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const year = await tx.academicYear.create({
          data: {
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            startDate,
            endDate,
            status: dto.status ?? AcademicYearStatus.PLANNED,
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ACADEMIC_YEAR_CREATED',
            entityType: 'AcademicYear',
            entityId: year.id,
            afterJson: { code: year.code },
          },
          tx,
        );
        return year;
      });
      return this.toAcademicYearDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'An academic year with this code already exists.');
    }
  }

  async updateAcademicYear(
    id: string,
    dto: UpdateAcademicYearDto,
    actor: AuthenticatedUser,
  ): Promise<AcademicYearDto> {
    const existing = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Academic year not found.');

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (endDate <= startDate) {
      throw new BadRequestException('End date must be strictly after start date.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const year = await tx.academicYear.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            startDate,
            endDate,
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ACADEMIC_YEAR_UPDATED',
            entityType: 'AcademicYear',
            entityId: id,
          },
          tx,
        );
        return year;
      });
      return this.toAcademicYearDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'An academic year with this code already exists.');
    }
  }

  async setCurrentAcademicYear(id: string, actor: AuthenticatedUser): Promise<AcademicYearDto> {
    const existing = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Academic year not found.');
    if (existing.status === AcademicYearStatus.ARCHIVED) {
      throw new BadRequestException('Archived academic year cannot be marked current.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.academicYear.updateMany({
        where: { isCurrent: true, id: { not: id } },
        data: { isCurrent: false },
      });
      const year = await tx.academicYear.update({
        where: { id },
        data: { isCurrent: true, status: AcademicYearStatus.ACTIVE },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ACADEMIC_YEAR_SET_CURRENT',
          entityType: 'AcademicYear',
          entityId: id,
        },
        tx,
      );
      return year;
    });
    return this.toAcademicYearDto(updated);
  }

  async archiveAcademicYear(id: string, actor: AuthenticatedUser): Promise<AcademicYearDto> {
    const existing = await this.prisma.academicYear.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Academic year not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const year = await tx.academicYear.update({
        where: { id },
        data: { isCurrent: false, status: AcademicYearStatus.ARCHIVED },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ACADEMIC_YEAR_ARCHIVED',
          entityType: 'AcademicYear',
          entityId: id,
        },
        tx,
      );
      return year;
    });
    return this.toAcademicYearDto(updated);
  }

  // -------------------- Semesters --------------------

  private toSemesterDto(row: {
    id: string;
    academicYearId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    sequenceOrder: number;
    startDate: Date;
    endDate: Date;
    isCurrent: boolean;
    status: SemesterStatus;
    createdAt: Date;
    academicYear: { nameEn: string; nameAm: string };
  }): SemesterDto {
    return {
      id: row.id,
      academicYearId: row.academicYearId,
      academicYearNameEn: row.academicYear.nameEn,
      academicYearNameAm: row.academicYear.nameAm,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      sequenceOrder: row.sequenceOrder,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate.toISOString().slice(0, 10),
      isCurrent: row.isCurrent,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listSemesters(query: AcademicListQueryDto): Promise<PaginatedResponse<SemesterDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.SemesterWhereInput = {
      ...(query.includeArchived ? {} : { status: { not: SemesterStatus.ARCHIVED } }),
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.semester.findMany({
        where,
        include: { academicYear: { select: { nameEn: true, nameAm: true } } },
        orderBy: [{ academicYearId: 'desc' }, { sequenceOrder: 'asc' }],
        skip,
        take,
      }),
      this.prisma.semester.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toSemesterDto(r)),
      total,
      query,
    );
  }

  async createSemester(dto: CreateSemesterDto, actor: AuthenticatedUser): Promise<SemesterDto> {
    const { startDate, endDate } = assertValidDateRange(dto.startDate, dto.endDate);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const sem = await tx.semester.create({
          data: {
            academicYearId: dto.academicYearId,
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            sequenceOrder: dto.sequenceOrder,
            startDate,
            endDate,
            status: dto.status ?? SemesterStatus.PLANNED,
          },
          include: { academicYear: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'SEMESTER_CREATED',
            entityType: 'Semester',
            entityId: sem.id,
            afterJson: { code: sem.code, academicYearId: sem.academicYearId },
          },
          tx,
        );
        return sem;
      });
      return this.toSemesterDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A semester with this code or sequence order already exists in the academic year.',
      );
    }
  }

  async updateSemester(
    id: string,
    dto: UpdateSemesterDto,
    actor: AuthenticatedUser,
  ): Promise<SemesterDto> {
    const existing = await this.prisma.semester.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Semester not found.');

    const startDate = dto.startDate ? new Date(dto.startDate) : existing.startDate;
    const endDate = dto.endDate ? new Date(dto.endDate) : existing.endDate;
    if (endDate <= startDate) {
      throw new BadRequestException('End date must be strictly after start date.');
    }

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const sem = await tx.semester.update({
          where: { id },
          data: {
            ...(dto.academicYearId !== undefined ? { academicYearId: dto.academicYearId } : {}),
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.sequenceOrder !== undefined ? { sequenceOrder: dto.sequenceOrder } : {}),
            startDate,
            endDate,
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
          include: { academicYear: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'SEMESTER_UPDATED',
            entityType: 'Semester',
            entityId: id,
          },
          tx,
        );
        return sem;
      });
      return this.toSemesterDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A semester with this code or sequence order already exists in the academic year.',
      );
    }
  }

  async setCurrentSemester(id: string, actor: AuthenticatedUser): Promise<SemesterDto> {
    const existing = await this.prisma.semester.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Semester not found.');
    if (existing.status === SemesterStatus.ARCHIVED) {
      throw new BadRequestException('Archived semester cannot be marked current.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.semester.updateMany({
        where: { isCurrent: true, id: { not: id } },
        data: { isCurrent: false },
      });
      const sem = await tx.semester.update({
        where: { id },
        data: { isCurrent: true, status: SemesterStatus.ACTIVE },
        include: { academicYear: { select: { nameEn: true, nameAm: true } } },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'SEMESTER_SET_CURRENT',
          entityType: 'Semester',
          entityId: id,
        },
        tx,
      );
      return sem;
    });
    return this.toSemesterDto(updated);
  }

  async archiveSemester(id: string, actor: AuthenticatedUser): Promise<SemesterDto> {
    const existing = await this.prisma.semester.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Semester not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const sem = await tx.semester.update({
        where: { id },
        data: { isCurrent: false, status: SemesterStatus.ARCHIVED },
        include: { academicYear: { select: { nameEn: true, nameAm: true } } },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'SEMESTER_ARCHIVED',
          entityType: 'Semester',
          entityId: id,
        },
        tx,
      );
      return sem;
    });
    return this.toSemesterDto(updated);
  }

  // -------------------- Academic Levels --------------------

  private toAcademicLevelDto(row: {
    id: string;
    programId: string;
    code: string;
    nameEn: string;
    nameAm: string;
    sequenceOrder: number;
    isActive: boolean;
    isArchived: boolean;
    createdAt: Date;
    program: { nameEn: string; nameAm: string };
  }): AcademicLevelDto {
    return {
      id: row.id,
      programId: row.programId,
      programNameEn: row.program.nameEn,
      programNameAm: row.program.nameAm,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      sequenceOrder: row.sequenceOrder,
      isActive: row.isActive,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listAcademicLevels(
    query: AcademicListQueryDto,
  ): Promise<PaginatedResponse<AcademicLevelDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.AcademicLevelWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.academicLevel.findMany({
        where,
        include: { program: { select: { nameEn: true, nameAm: true } } },
        orderBy: [{ programId: 'asc' }, { sequenceOrder: 'asc' }],
        skip,
        take,
      }),
      this.prisma.academicLevel.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toAcademicLevelDto(r)),
      total,
      query,
    );
  }

  async createAcademicLevel(
    dto: CreateAcademicLevelDto,
    actor: AuthenticatedUser,
  ): Promise<AcademicLevelDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const level = await tx.academicLevel.create({
          data: {
            programId: dto.programId,
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            sequenceOrder: dto.sequenceOrder,
            isActive: dto.isActive ?? true,
          },
          include: { program: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ACADEMIC_LEVEL_CREATED',
            entityType: 'AcademicLevel',
            entityId: level.id,
          },
          tx,
        );
        return level;
      });
      return this.toAcademicLevelDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'An academic level with this code or sequence order already exists in this program.',
      );
    }
  }

  async updateAcademicLevel(
    id: string,
    dto: UpdateAcademicLevelDto,
    actor: AuthenticatedUser,
  ): Promise<AcademicLevelDto> {
    const existing = await this.prisma.academicLevel.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Academic level not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const level = await tx.academicLevel.update({
          where: { id },
          data: {
            ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.sequenceOrder !== undefined ? { sequenceOrder: dto.sequenceOrder } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: { program: { select: { nameEn: true, nameAm: true } } },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ACADEMIC_LEVEL_UPDATED',
            entityType: 'AcademicLevel',
            entityId: id,
          },
          tx,
        );
        return level;
      });
      return this.toAcademicLevelDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'An academic level with this code or sequence order already exists in this program.',
      );
    }
  }

  async archiveAcademicLevel(id: string, actor: AuthenticatedUser): Promise<AcademicLevelDto> {
    const existing = await this.prisma.academicLevel.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Academic level not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const level = await tx.academicLevel.update({
        where: { id },
        data: { isArchived: true, isActive: false, archivedAt: new Date() },
        include: { program: { select: { nameEn: true, nameAm: true } } },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ACADEMIC_LEVEL_ARCHIVED',
          entityType: 'AcademicLevel',
          entityId: id,
        },
        tx,
      );
      return level;
    });
    return this.toAcademicLevelDto(updated);
  }

  // -------------------- Class Groups --------------------

  private toClassGroupDto(row: {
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
    createdAt: Date;
    academicYear: { nameEn: string; nameAm: string };
    program: { nameEn: string; nameAm: string };
    academicLevel: { nameEn: string; nameAm: string };
  }): ClassGroupDto {
    return {
      id: row.id,
      academicYearId: row.academicYearId,
      academicYearNameEn: row.academicYear.nameEn,
      academicYearNameAm: row.academicYear.nameAm,
      programId: row.programId,
      programNameEn: row.program.nameEn,
      programNameAm: row.program.nameAm,
      academicLevelId: row.academicLevelId,
      academicLevelNameEn: row.academicLevel.nameEn,
      academicLevelNameAm: row.academicLevel.nameAm,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      capacity: row.capacity,
      isActive: row.isActive,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listClassGroups(query: AcademicListQueryDto): Promise<PaginatedResponse<ClassGroupDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.ClassGroupWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.academicLevelId ? { academicLevelId: query.academicLevelId } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { nameEn: { contains: query.search, mode: 'insensitive' } },
              { nameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.classGroup.findMany({
        where,
        include: {
          academicYear: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
          academicLevel: { select: { nameEn: true, nameAm: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.classGroup.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toClassGroupDto(r)),
      total,
      query,
    );
  }

  async createClassGroup(
    dto: CreateClassGroupDto,
    actor: AuthenticatedUser,
  ): Promise<ClassGroupDto> {
    const level = await this.prisma.academicLevel.findUnique({
      where: { id: dto.academicLevelId },
    });
    if (!level || level.programId !== dto.programId) {
      throw new BadRequestException('Academic level must belong to the selected program.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const group = await tx.classGroup.create({
          data: {
            academicYearId: dto.academicYearId,
            programId: dto.programId,
            academicLevelId: dto.academicLevelId,
            code: normalizeCode(dto.code),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            capacity: dto.capacity ?? null,
            isActive: dto.isActive ?? true,
          },
          include: {
            academicYear: { select: { nameEn: true, nameAm: true } },
            program: { select: { nameEn: true, nameAm: true } },
            academicLevel: { select: { nameEn: true, nameAm: true } },
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'CLASS_GROUP_CREATED',
            entityType: 'ClassGroup',
            entityId: group.id,
          },
          tx,
        );
        return group;
      });
      return this.toClassGroupDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A class group with this code already exists for this academic year, program, and level.',
      );
    }
  }

  async updateClassGroup(
    id: string,
    dto: UpdateClassGroupDto,
    actor: AuthenticatedUser,
  ): Promise<ClassGroupDto> {
    const existing = await this.prisma.classGroup.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Class group not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const group = await tx.classGroup.update({
          where: { id },
          data: {
            ...(dto.academicYearId !== undefined ? { academicYearId: dto.academicYearId } : {}),
            ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
            ...(dto.academicLevelId !== undefined ? { academicLevelId: dto.academicLevelId } : {}),
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.capacity !== undefined ? { capacity: dto.capacity } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: {
            academicYear: { select: { nameEn: true, nameAm: true } },
            program: { select: { nameEn: true, nameAm: true } },
            academicLevel: { select: { nameEn: true, nameAm: true } },
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'CLASS_GROUP_UPDATED',
            entityType: 'ClassGroup',
            entityId: id,
          },
          tx,
        );
        return group;
      });
      return this.toClassGroupDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A class group with this code already exists for this academic year, program, and level.',
      );
    }
  }

  async archiveClassGroup(id: string, actor: AuthenticatedUser): Promise<ClassGroupDto> {
    const existing = await this.prisma.classGroup.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Class group not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const group = await tx.classGroup.update({
        where: { id },
        data: { isArchived: true, isActive: false, archivedAt: new Date() },
        include: {
          academicYear: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
          academicLevel: { select: { nameEn: true, nameAm: true } },
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'CLASS_GROUP_ARCHIVED',
          entityType: 'ClassGroup',
          entityId: id,
        },
        tx,
      );
      return group;
    });
    return this.toClassGroupDto(updated);
  }

  // -------------------- Courses --------------------

  private toCourseDto(row: {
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
    createdAt: Date;
    department: { nameEn: string; nameAm: string } | null;
    program: { nameEn: string; nameAm: string } | null;
  }): CourseDto {
    return {
      id: row.id,
      departmentId: row.departmentId,
      departmentNameEn: row.department?.nameEn ?? null,
      departmentNameAm: row.department?.nameAm ?? null,
      programId: row.programId,
      programNameEn: row.program?.nameEn ?? null,
      programNameAm: row.program?.nameAm ?? null,
      code: row.code,
      titleEn: row.titleEn,
      titleAm: row.titleAm,
      creditHours: row.creditHours ? row.creditHours.toString() : null,
      descriptionEn: row.descriptionEn,
      descriptionAm: row.descriptionAm,
      isActive: row.isActive,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listCourses(query: AcademicListQueryDto): Promise<PaginatedResponse<CourseDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.CourseWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.programId ? { programId: query.programId } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { titleEn: { contains: query.search, mode: 'insensitive' } },
              { titleAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.course.findMany({
        where,
        include: {
          department: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
        },
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.course.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toCourseDto(r)),
      total,
      query,
    );
  }

  async createCourse(dto: CreateCourseDto, actor: AuthenticatedUser): Promise<CourseDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const course = await tx.course.create({
          data: {
            departmentId: dto.departmentId ?? null,
            programId: dto.programId ?? null,
            code: normalizeCode(dto.code),
            titleEn: dto.titleEn.trim(),
            titleAm: dto.titleAm.trim(),
            creditHours: dto.creditHours ? new Prisma.Decimal(dto.creditHours) : null,
            descriptionEn: dto.descriptionEn?.trim() ?? null,
            descriptionAm: dto.descriptionAm?.trim() ?? null,
            isActive: dto.isActive ?? true,
          },
          include: {
            department: { select: { nameEn: true, nameAm: true } },
            program: { select: { nameEn: true, nameAm: true } },
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'COURSE_CREATED',
            entityType: 'Course',
            entityId: course.id,
            afterJson: { code: course.code, titleEn: course.titleEn },
          },
          tx,
        );
        return course;
      });
      return this.toCourseDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A course with this code already exists.');
    }
  }

  async updateCourse(
    id: string,
    dto: UpdateCourseDto,
    actor: AuthenticatedUser,
  ): Promise<CourseDto> {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const course = await tx.course.update({
          where: { id },
          data: {
            ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
            ...(dto.programId !== undefined ? { programId: dto.programId } : {}),
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() } : {}),
            ...(dto.titleAm !== undefined ? { titleAm: dto.titleAm.trim() } : {}),
            ...(dto.creditHours !== undefined
              ? { creditHours: new Prisma.Decimal(dto.creditHours) }
              : {}),
            ...(dto.descriptionEn !== undefined ? { descriptionEn: dto.descriptionEn.trim() } : {}),
            ...(dto.descriptionAm !== undefined ? { descriptionAm: dto.descriptionAm.trim() } : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
          include: {
            department: { select: { nameEn: true, nameAm: true } },
            program: { select: { nameEn: true, nameAm: true } },
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'COURSE_UPDATED',
            entityType: 'Course',
            entityId: id,
          },
          tx,
        );
        return course;
      });
      return this.toCourseDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A course with this code already exists.');
    }
  }

  async archiveCourse(id: string, actor: AuthenticatedUser): Promise<CourseDto> {
    const existing = await this.prisma.course.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const course = await tx.course.update({
        where: { id },
        data: { isArchived: true, isActive: false, archivedAt: new Date() },
        include: {
          department: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'COURSE_ARCHIVED',
          entityType: 'Course',
          entityId: id,
        },
        tx,
      );
      return course;
    });
    return this.toCourseDto(updated);
  }
}
