import type {
  BulkImportResultDto,
  BulkImportRowErrorDto,
  BulkImportStudentCreatedDto,
  CreateStudentWithActivationResponse,
  CreateTeacherWithActivationResponse,
  PaginatedResponse,
  StudentAcademicHistoryDto,
  StudentDetailDto,
  TeacherDetailDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AcademicHistoryAction,
  AcademicHistoryStatus,
  Prisma,
  RoleCode,
  StudentEnrollmentStatus,
  TeacherEmploymentStatus,
  UserStatus,
} from '@prisma/client';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import {
  generateActivationCode,
  hashSecretToken,
  normalizeIdentifier,
} from '../../common/utils/crypto.util';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import type { EnvConfig } from '../../config/env.validation';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { importStudentRowSchema, parseStudentImportFile } from './bulk-import.util';
import { CodeSequenceService } from './code-sequence.service';
import type {
  CreateStudentDto,
  CreateTeacherDto,
  ListStudentsQueryDto,
  ListTeachersQueryDto,
  PromoteStudentDto,
  UpdateStudentDto,
  UpdateTeacherDto,
} from './people.dto';

const ACTIVATION_TTL_HOURS = 72;

const STUDENT_INCLUDE = {
  user: { select: { status: true } },
  currentProgram: { select: { nameEn: true, nameAm: true } },
  currentAcademicLevel: { select: { nameEn: true, nameAm: true } },
  currentClassGroup: { select: { nameEn: true, nameAm: true } },
} as const;

const TEACHER_INCLUDE = {
  user: { select: { status: true } },
  department: { select: { nameEn: true, nameAm: true } },
} as const;

type StudentWithRelations = Prisma.StudentGetPayload<{ include: typeof STUDENT_INCLUDE }>;
type TeacherWithRelations = Prisma.TeacherGetPayload<{ include: typeof TEACHER_INCLUDE }>;

export interface CreateStudentInput {
  studentCode?: string;
  firstNameEn: string;
  middleNameEn?: string;
  lastNameEn?: string;
  firstNameAm: string;
  middleNameAm?: string;
  lastNameAm?: string;
  gender: 'MALE' | 'FEMALE';
  dateOfBirth?: string;
  phone?: string;
  email?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  serviceDepartment?: string;
  universityDepartment?: string;
  studyYear?: string;
  dormBlock?: string;
  dormRoom?: string;
  admissionDate: string;
  programId?: string;
  academicLevelId?: string;
  classGroupId?: string;
  academicYearId?: string;
  preferredLocale?: 'am' | 'en';
}

@Injectable()
export class PeopleService {
  private readonly pepper: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService<EnvConfig, true>,
    private readonly auditService: AuditService,
    private readonly codeSequenceService: CodeSequenceService,
  ) {
    this.pepper = this.configService.get('TOKEN_HASH_PEPPER', { infer: true });
  }

  private toStudentDto(row: StudentWithRelations): StudentDetailDto {
    return {
      id: row.id,
      userId: row.userId,
      userStatus: row.user.status,
      studentCode: row.studentCode,
      firstNameEn: row.firstNameEn,
      middleNameEn: row.middleNameEn,
      lastNameEn: row.lastNameEn,
      firstNameAm: row.firstNameAm,
      middleNameAm: row.middleNameAm,
      lastNameAm: row.lastNameAm,
      gender: row.gender,
      dateOfBirth: row.dateOfBirth ? row.dateOfBirth.toISOString().slice(0, 10) : null,
      phone: row.phone,
      email: row.email,
      emergencyContactName: row.emergencyContactName,
      emergencyContactPhone: row.emergencyContactPhone,
      serviceDepartment: row.serviceDepartment,
      universityDepartment: row.universityDepartment,
      studyYear: row.studyYear,
      dormBlock: row.dormBlock,
      dormRoom: row.dormRoom,
      admissionDate: row.admissionDate.toISOString().slice(0, 10),
      enrollmentStatus: row.enrollmentStatus,
      currentProgramId: row.currentProgramId,
      currentProgramNameEn: row.currentProgram?.nameEn ?? null,
      currentProgramNameAm: row.currentProgram?.nameAm ?? null,
      currentAcademicLevelId: row.currentAcademicLevelId,
      currentAcademicLevelNameEn: row.currentAcademicLevel?.nameEn ?? null,
      currentAcademicLevelNameAm: row.currentAcademicLevel?.nameAm ?? null,
      currentClassGroupId: row.currentClassGroupId,
      currentClassGroupNameEn: row.currentClassGroup?.nameEn ?? null,
      currentClassGroupNameAm: row.currentClassGroup?.nameAm ?? null,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toTeacherDto(row: TeacherWithRelations): TeacherDetailDto {
    return {
      id: row.id,
      userId: row.userId,
      userStatus: row.user.status,
      teacherCode: row.teacherCode,
      titleEn: row.titleEn,
      titleAm: row.titleAm,
      firstNameEn: row.firstNameEn,
      middleNameEn: row.middleNameEn,
      lastNameEn: row.lastNameEn,
      firstNameAm: row.firstNameAm,
      middleNameAm: row.middleNameAm,
      lastNameAm: row.lastNameAm,
      departmentId: row.departmentId,
      departmentNameEn: row.department?.nameEn ?? null,
      departmentNameAm: row.department?.nameAm ?? null,
      specialization: row.specialization,
      phone: row.phone,
      email: row.email,
      hireDate: row.hireDate ? row.hireDate.toISOString().slice(0, 10) : null,
      employmentStatus: row.employmentStatus,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async createStudentTx(
    tx: Prisma.TransactionClient,
    studentRoleId: string,
    dto: CreateStudentInput,
    actor: AuthenticatedUser,
  ): Promise<CreateStudentWithActivationResponse> {
    const normalizedPhone = dto.phone ? normalizeIdentifier(dto.phone) : null;
    const normalizedEmail = dto.email ? normalizeIdentifier(dto.email) : null;

    if (!normalizedPhone && !normalizedEmail) {
      throw new BadRequestException(
        'Either phone or email is required for student account creation.',
      );
    }

    const admissionDate = new Date(dto.admissionDate);
    if (Number.isNaN(admissionDate.getTime())) {
      throw new BadRequestException('Invalid admissionDate.');
    }

    const studentCode = dto.studentCode?.trim()
      ? dto.studentCode.trim().toUpperCase()
      : await this.codeSequenceService.generateStudentCode(tx, admissionDate.getUTCFullYear());

    const rawCode = generateActivationCode(10);
    const codeHash = hashSecretToken(rawCode, this.pepper);
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_HOURS * 60 * 60 * 1000);

    const user = await tx.user.create({
      data: {
        roleId: studentRoleId,
        phone: normalizedPhone,
        email: normalizedEmail,
        username: studentCode.toLowerCase(),
        status: UserStatus.PENDING_ACTIVATION,
        preferredLocale: dto.preferredLocale ?? 'am',
      },
    });

    await tx.activationCode.create({
      data: {
        userId: user.id,
        codeHash,
        expiresAt,
        createdById: actor.id,
      },
    });

    const student = await tx.student.create({
      data: {
        userId: user.id,
        studentCode,
        firstNameEn: dto.firstNameEn.trim(),
        middleNameEn: dto.middleNameEn?.trim() || null,
        lastNameEn: dto.lastNameEn?.trim() ?? '',
        firstNameAm: dto.firstNameAm.trim(),
        middleNameAm: dto.middleNameAm?.trim() || null,
        lastNameAm: dto.lastNameAm?.trim() ?? '',
        gender: dto.gender,
        dateOfBirth: dto.dateOfBirth ? new Date(dto.dateOfBirth) : null,
        phone: normalizedPhone,
        email: normalizedEmail,
        emergencyContactName: dto.emergencyContactName?.trim() || null,
        emergencyContactPhone: dto.emergencyContactPhone
          ? normalizeIdentifier(dto.emergencyContactPhone)
          : null,
        serviceDepartment: dto.serviceDepartment?.trim() || null,
        universityDepartment: dto.universityDepartment?.trim() || null,
        studyYear: dto.studyYear?.trim() || null,
        dormBlock: dto.dormBlock?.trim() || null,
        dormRoom: dto.dormRoom?.trim() || null,
        admissionDate,
        enrollmentStatus: StudentEnrollmentStatus.ACTIVE,
        currentProgramId: dto.programId ?? null,
        currentAcademicLevelId: dto.academicLevelId ?? null,
        currentClassGroupId: dto.classGroupId ?? null,
      },
      include: STUDENT_INCLUDE,
    });

    if (dto.academicYearId && dto.programId && dto.academicLevelId) {
      await tx.studentAcademicHistory.create({
        data: {
          studentId: student.id,
          academicYearId: dto.academicYearId,
          programId: dto.programId,
          academicLevelId: dto.academicLevelId,
          classGroupId: dto.classGroupId ?? null,
          actionType: AcademicHistoryAction.ADMITTED,
          status: AcademicHistoryStatus.IN_PROGRESS,
          promotedById: actor.id,
          effectiveDate: admissionDate,
          remarks: 'Initial registration placement',
        },
      });
    }

    await this.auditService.record(
      {
        actorUserId: actor.id,
        actorRole: actor.roleCode,
        action: 'STUDENT_CREATED',
        entityType: 'Student',
        entityId: student.id,
        afterJson: { studentCode, phone: normalizedPhone, email: normalizedEmail },
      },
      tx,
    );

    return {
      student: this.toStudentDto(student),
      activationCode: rawCode,
      expiresAt: expiresAt.toISOString(),
    };
  }

  // -------------------- Students CRUD & Lifecycle --------------------

  async listStudents(query: ListStudentsQueryDto): Promise<PaginatedResponse<StudentDetailDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.StudentWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.programId ? { currentProgramId: query.programId } : {}),
      ...(query.academicLevelId ? { currentAcademicLevelId: query.academicLevelId } : {}),
      ...(query.classGroupId ? { currentClassGroupId: query.classGroupId } : {}),
      ...(query.enrollmentStatus ? { enrollmentStatus: query.enrollmentStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { studentCode: { contains: query.search, mode: 'insensitive' } },
              { firstNameEn: { contains: query.search, mode: 'insensitive' } },
              { lastNameEn: { contains: query.search, mode: 'insensitive' } },
              { firstNameAm: { contains: query.search, mode: 'insensitive' } },
              { lastNameAm: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.student.findMany({
        where,
        include: STUDENT_INCLUDE,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.student.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toStudentDto(r)),
      total,
      query,
    );
  }

  async createStudent(
    dto: CreateStudentDto,
    actor: AuthenticatedUser,
  ): Promise<CreateStudentWithActivationResponse> {
    const studentRole = await this.prisma.role.findUnique({ where: { code: RoleCode.STUDENT } });
    if (!studentRole) {
      throw new BadRequestException('STUDENT role is not configured.');
    }

    try {
      return await this.prisma.$transaction((tx) =>
        this.createStudentTx(tx, studentRole.id, dto, actor),
      );
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A student with this Student ID, phone, email, or username already exists.',
      );
    }
  }

  async getStudentById(actor: AuthenticatedUser, studentId: string): Promise<StudentDetailDto> {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: STUDENT_INCLUDE,
    });
    if (!student) {
      throw new NotFoundException('Student not found.');
    }
    if (actor.roleCode !== 'SUPER_ADMIN' && student.userId !== actor.id) {
      throw new ForbiddenException('You can only access your own student record.');
    }
    return this.toStudentDto(student);
  }

  async updateStudent(
    id: string,
    dto: UpdateStudentDto,
    actor: AuthenticatedUser,
  ): Promise<StudentDetailDto> {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Student not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const student = await tx.student.update({
          where: { id },
          data: {
            ...(dto.firstNameEn !== undefined ? { firstNameEn: dto.firstNameEn.trim() } : {}),
            ...(dto.middleNameEn !== undefined
              ? { middleNameEn: dto.middleNameEn.trim() || null }
              : {}),
            ...(dto.lastNameEn !== undefined ? { lastNameEn: dto.lastNameEn.trim() } : {}),
            ...(dto.firstNameAm !== undefined ? { firstNameAm: dto.firstNameAm.trim() } : {}),
            ...(dto.middleNameAm !== undefined
              ? { middleNameAm: dto.middleNameAm.trim() || null }
              : {}),
            ...(dto.lastNameAm !== undefined ? { lastNameAm: dto.lastNameAm.trim() } : {}),
            ...(dto.gender !== undefined ? { gender: dto.gender } : {}),
            ...(dto.dateOfBirth !== undefined ? { dateOfBirth: new Date(dto.dateOfBirth) } : {}),
            ...(dto.phone !== undefined ? { phone: normalizeIdentifier(dto.phone) } : {}),
            ...(dto.email !== undefined ? { email: normalizeIdentifier(dto.email) } : {}),
            ...(dto.emergencyContactName !== undefined
              ? { emergencyContactName: dto.emergencyContactName.trim() || null }
              : {}),
            ...(dto.emergencyContactPhone !== undefined
              ? { emergencyContactPhone: normalizeIdentifier(dto.emergencyContactPhone) }
              : {}),
            ...(dto.serviceDepartment !== undefined
              ? { serviceDepartment: dto.serviceDepartment.trim() || null }
              : {}),
            ...(dto.universityDepartment !== undefined
              ? { universityDepartment: dto.universityDepartment.trim() || null }
              : {}),
            ...(dto.studyYear !== undefined ? { studyYear: dto.studyYear.trim() || null } : {}),
            ...(dto.dormBlock !== undefined ? { dormBlock: dto.dormBlock.trim() || null } : {}),
            ...(dto.dormRoom !== undefined ? { dormRoom: dto.dormRoom.trim() || null } : {}),
            ...(dto.enrollmentStatus !== undefined
              ? { enrollmentStatus: dto.enrollmentStatus }
              : {}),
            ...(dto.programId !== undefined ? { currentProgramId: dto.programId } : {}),
            ...(dto.academicLevelId !== undefined
              ? { currentAcademicLevelId: dto.academicLevelId }
              : {}),
            ...(dto.classGroupId !== undefined ? { currentClassGroupId: dto.classGroupId } : {}),
          },
          include: STUDENT_INCLUDE,
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'STUDENT_UPDATED',
            entityType: 'Student',
            entityId: id,
          },
          tx,
        );
        return student;
      });
      return this.toStudentDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'Duplicate student identifier conflict.');
    }
  }

  async promoteStudent(
    studentId: string,
    dto: PromoteStudentDto,
    actor: AuthenticatedUser,
  ): Promise<StudentAcademicHistoryDto> {
    const [student, level] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: studentId } }),
      this.prisma.academicLevel.findUnique({ where: { id: dto.academicLevelId } }),
    ]);

    if (!student || student.isArchived) {
      throw new NotFoundException('Active student not found.');
    }
    if (!level || level.programId !== dto.programId) {
      throw new BadRequestException('Target academic level must belong to the selected program.');
    }

    const effectiveDate = new Date(dto.effectiveDate);
    if (Number.isNaN(effectiveDate.getTime())) {
      throw new BadRequestException('Invalid effectiveDate.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.student.update({
        where: { id: studentId },
        data: {
          currentProgramId: dto.programId,
          currentAcademicLevelId: dto.academicLevelId,
          currentClassGroupId: dto.classGroupId ?? null,
          ...(dto.enrollmentStatus !== undefined ? { enrollmentStatus: dto.enrollmentStatus } : {}),
        },
      });

      const history = await tx.studentAcademicHistory.create({
        data: {
          studentId,
          academicYearId: dto.academicYearId,
          semesterId: dto.semesterId ?? null,
          programId: dto.programId,
          academicLevelId: dto.academicLevelId,
          classGroupId: dto.classGroupId ?? null,
          actionType: dto.actionType ?? AcademicHistoryAction.PROMOTED,
          status: dto.status ?? AcademicHistoryStatus.IN_PROGRESS,
          promotedById: actor.id,
          effectiveDate,
          remarks: dto.remarks?.trim() ?? null,
        },
        include: {
          academicYear: { select: { nameEn: true, nameAm: true } },
          semester: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
          academicLevel: { select: { nameEn: true, nameAm: true } },
          classGroup: { select: { nameEn: true, nameAm: true } },
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'STUDENT_PROMOTED',
          entityType: 'Student',
          entityId: studentId,
          afterJson: {
            academicYearId: dto.academicYearId,
            programId: dto.programId,
            academicLevelId: dto.academicLevelId,
            actionType: history.actionType,
          },
        },
        tx,
      );

      return history;
    });

    return {
      id: created.id,
      studentId: created.studentId,
      academicYearId: created.academicYearId,
      academicYearNameEn: created.academicYear.nameEn,
      academicYearNameAm: created.academicYear.nameAm,
      semesterId: created.semesterId,
      semesterNameEn: created.semester?.nameEn ?? null,
      semesterNameAm: created.semester?.nameAm ?? null,
      programId: created.programId,
      programNameEn: created.program.nameEn,
      programNameAm: created.program.nameAm,
      academicLevelId: created.academicLevelId,
      academicLevelNameEn: created.academicLevel.nameEn,
      academicLevelNameAm: created.academicLevel.nameAm,
      classGroupId: created.classGroupId,
      classGroupNameEn: created.classGroup?.nameEn ?? null,
      classGroupNameAm: created.classGroup?.nameAm ?? null,
      actionType: created.actionType,
      status: created.status,
      effectiveDate: created.effectiveDate.toISOString().slice(0, 10),
      remarks: created.remarks,
      createdAt: created.createdAt.toISOString(),
    };
  }

  async getStudentHistory(
    actor: AuthenticatedUser,
    studentId: string,
  ): Promise<StudentAcademicHistoryDto[]> {
    const student = await this.prisma.student.findUnique({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Student not found.');
    if (actor.roleCode !== 'SUPER_ADMIN' && student.userId !== actor.id) {
      throw new ForbiddenException('You can only access your own academic history.');
    }

    const rows = await this.prisma.studentAcademicHistory.findMany({
      where: { studentId },
      include: {
        academicYear: { select: { nameEn: true, nameAm: true } },
        semester: { select: { nameEn: true, nameAm: true } },
        program: { select: { nameEn: true, nameAm: true } },
        academicLevel: { select: { nameEn: true, nameAm: true } },
        classGroup: { select: { nameEn: true, nameAm: true } },
      },
      orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((row) => ({
      id: row.id,
      studentId: row.studentId,
      academicYearId: row.academicYearId,
      academicYearNameEn: row.academicYear.nameEn,
      academicYearNameAm: row.academicYear.nameAm,
      semesterId: row.semesterId,
      semesterNameEn: row.semester?.nameEn ?? null,
      semesterNameAm: row.semester?.nameAm ?? null,
      programId: row.programId,
      programNameEn: row.program.nameEn,
      programNameAm: row.program.nameAm,
      academicLevelId: row.academicLevelId,
      academicLevelNameEn: row.academicLevel.nameEn,
      academicLevelNameAm: row.academicLevel.nameAm,
      classGroupId: row.classGroupId,
      classGroupNameEn: row.classGroup?.nameEn ?? null,
      classGroupNameAm: row.classGroup?.nameAm ?? null,
      actionType: row.actionType,
      status: row.status,
      effectiveDate: row.effectiveDate.toISOString().slice(0, 10),
      remarks: row.remarks,
      createdAt: row.createdAt.toISOString(),
    }));
  }

  async archiveStudent(id: string, actor: AuthenticatedUser): Promise<StudentDetailDto> {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Student not found.');

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const student = await tx.student.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: now,
          enrollmentStatus: StudentEnrollmentStatus.ARCHIVED,
        },
        include: STUDENT_INCLUDE,
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: {
          status: UserStatus.INACTIVE,
          deactivatedAt: now,
          tokenVersion: { increment: 1 },
        },
      });

      await tx.refreshSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'STUDENT_ARCHIVED' },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'STUDENT_ARCHIVED',
          entityType: 'Student',
          entityId: id,
        },
        tx,
      );

      return student;
    });

    return this.toStudentDto(updated);
  }

  async importStudents(
    file: Express.Multer.File | undefined,
    dryRun: boolean,
    actor: AuthenticatedUser,
  ): Promise<BulkImportResultDto> {
    if (!file) {
      throw new BadRequestException('A .csv or .xlsx file is required.');
    }

    const parsedRows = await parseStudentImportFile(file);
    const [programs, levels, academicYears, classGroups, existingUsers, studentRole] =
      await Promise.all([
        this.prisma.program.findMany({
          where: { isArchived: false },
          select: { id: true, code: true },
        }),
        this.prisma.academicLevel.findMany({
          where: { isArchived: false },
          select: { id: true, programId: true, code: true },
        }),
        this.prisma.academicYear.findMany({ select: { id: true, code: true } }),
        this.prisma.classGroup.findMany({
          where: { isArchived: false },
          select: {
            id: true,
            academicYearId: true,
            programId: true,
            academicLevelId: true,
            code: true,
          },
        }),
        this.prisma.user.findMany({ select: { phone: true, email: true } }),
        this.prisma.role.findUnique({ where: { code: RoleCode.STUDENT } }),
      ]);

    if (!studentRole) {
      throw new BadRequestException('STUDENT role is not configured.');
    }

    const programMap = new Map(programs.map((p) => [p.code.toUpperCase(), p.id]));
    const yearMap = new Map(academicYears.map((y) => [y.code.toUpperCase(), y.id]));
    const existingPhones = new Set(existingUsers.map((u) => u.phone).filter(Boolean));
    const existingEmails = new Set(
      existingUsers.map((u) => u.email?.toLowerCase()).filter(Boolean),
    );
    const batchPhones = new Set<string>();
    const batchEmails = new Set<string>();

    const errors: BulkImportRowErrorDto[] = [];
    const validInputs: Array<{ rowNumber: number; dto: CreateStudentInput }> = [];

    for (const item of parsedRows) {
      const checked = importStudentRowSchema.safeParse(item.raw);
      const idLabel =
        item.raw.phone || item.raw.email || item.raw.firstNameEn || `row-${String(item.rowNumber)}`;

      if (!checked.success) {
        errors.push({
          rowNumber: item.rowNumber,
          identifier: idLabel,
          message: checked.error.issues.map((i) => i.message).join('; '),
        });
        continue;
      }

      const row = checked.data;
      const normalizedPhone = row.phone ? normalizeIdentifier(row.phone) : undefined;
      const normalizedEmail = row.email ? normalizeIdentifier(row.email) : undefined;

      if (
        normalizedPhone &&
        (existingPhones.has(normalizedPhone) || batchPhones.has(normalizedPhone))
      ) {
        errors.push({
          rowNumber: item.rowNumber,
          identifier: normalizedPhone,
          message: 'Duplicate phone number in database or uploaded file.',
        });
        continue;
      }
      if (
        normalizedEmail &&
        (existingEmails.has(normalizedEmail) || batchEmails.has(normalizedEmail))
      ) {
        errors.push({
          rowNumber: item.rowNumber,
          identifier: normalizedEmail,
          message: 'Duplicate email in database or uploaded file.',
        });
        continue;
      }

      let programId: string | undefined;
      let academicLevelId: string | undefined;
      let academicYearId: string | undefined;
      let classGroupId: string | undefined;

      if (row.programCode) {
        programId = programMap.get(row.programCode.toUpperCase());
        if (!programId) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message: `Unknown programCode: ${row.programCode}`,
          });
          continue;
        }
      }

      if (row.academicLevelCode) {
        if (!programId) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message: 'programCode is required when academicLevelCode is provided.',
          });
          continue;
        }
        const level = levels.find(
          (l) =>
            l.programId === programId &&
            l.code.toUpperCase() === row.academicLevelCode.toUpperCase(),
        );
        if (!level) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message: `Unknown academicLevelCode ${row.academicLevelCode} for program ${row.programCode}`,
          });
          continue;
        }
        academicLevelId = level.id;
      }

      if (row.academicYearCode) {
        academicYearId = yearMap.get(row.academicYearCode.toUpperCase());
        if (!academicYearId) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message: `Unknown academicYearCode: ${row.academicYearCode}`,
          });
          continue;
        }
      }

      if (row.classGroupCode) {
        if (!programId || !academicLevelId || !academicYearId) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message:
              'programCode, academicLevelCode, and academicYearCode are required with classGroupCode.',
          });
          continue;
        }
        const group = classGroups.find(
          (g) =>
            g.academicYearId === academicYearId &&
            g.programId === programId &&
            g.academicLevelId === academicLevelId &&
            g.code.toUpperCase() === row.classGroupCode.toUpperCase(),
        );
        if (!group) {
          errors.push({
            rowNumber: item.rowNumber,
            identifier: idLabel,
            message: `Unknown classGroupCode: ${row.classGroupCode}`,
          });
          continue;
        }
        classGroupId = group.id;
      }

      if (normalizedPhone) batchPhones.add(normalizedPhone);
      if (normalizedEmail) batchEmails.add(normalizedEmail);

      validInputs.push({
        rowNumber: item.rowNumber,
        dto: {
          firstNameEn: row.firstNameEn,
          middleNameEn: row.middleNameEn || undefined,
          lastNameEn: row.lastNameEn,
          firstNameAm: row.firstNameAm,
          middleNameAm: row.middleNameAm || undefined,
          lastNameAm: row.lastNameAm,
          gender: row.gender,
          phone: normalizedPhone,
          email: normalizedEmail,
          admissionDate: row.admissionDate,
          programId,
          academicLevelId,
          academicYearId,
          classGroupId,
          serviceDepartment: row.serviceDepartment || undefined,
          universityDepartment: row.universityDepartment || undefined,
          studyYear: row.studyYear || undefined,
          dormBlock: row.dormBlock || undefined,
          dormRoom: row.dormRoom || undefined,
        },
      });
    }

    if (dryRun || errors.length > 0) {
      return {
        dryRun: true,
        totalRows: parsedRows.length,
        validRows: validInputs.length,
        createdCount: 0,
        errors,
        createdStudents: [],
      };
    }

    const createdStudents: BulkImportStudentCreatedDto[] = await this.prisma.$transaction(
      async (tx) => {
        const list: BulkImportStudentCreatedDto[] = [];
        for (const entry of validInputs) {
          const created = await this.createStudentTx(tx, studentRole.id, entry.dto, actor);
          list.push({
            rowNumber: entry.rowNumber,
            studentCode: created.student.studentCode,
            fullNameEn: `${created.student.firstNameEn} ${created.student.lastNameEn}`,
            activationCode: created.activationCode,
          });
        }
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'STUDENTS_BULK_IMPORTED',
            entityType: 'Student',
            afterJson: { createdCount: list.length },
          },
          tx,
        );
        return list;
      },
    );

    return {
      dryRun: false,
      totalRows: parsedRows.length,
      validRows: validInputs.length,
      createdCount: createdStudents.length,
      errors: [],
      createdStudents,
    };
  }

  // -------------------- Teachers CRUD & Lifecycle --------------------

  async listTeachers(query: ListTeachersQueryDto): Promise<PaginatedResponse<TeacherDetailDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.TeacherWhereInput = {
      ...(query.includeArchived ? {} : { isArchived: false }),
      ...(query.departmentId ? { departmentId: query.departmentId } : {}),
      ...(query.employmentStatus ? { employmentStatus: query.employmentStatus } : {}),
      ...(query.search
        ? {
            OR: [
              { teacherCode: { contains: query.search, mode: 'insensitive' } },
              { firstNameEn: { contains: query.search, mode: 'insensitive' } },
              { lastNameEn: { contains: query.search, mode: 'insensitive' } },
              { firstNameAm: { contains: query.search, mode: 'insensitive' } },
              { lastNameAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.teacher.findMany({
        where,
        include: TEACHER_INCLUDE,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.teacher.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toTeacherDto(r)),
      total,
      query,
    );
  }

  async createTeacher(
    dto: CreateTeacherDto,
    actor: AuthenticatedUser,
  ): Promise<CreateTeacherWithActivationResponse> {
    const normalizedPhone = dto.phone ? normalizeIdentifier(dto.phone) : null;
    const normalizedEmail = dto.email ? normalizeIdentifier(dto.email) : null;
    if (!normalizedPhone && !normalizedEmail) {
      throw new BadRequestException(
        'Either phone or email is required for teacher account creation.',
      );
    }

    const teacherRole = await this.prisma.role.findUnique({ where: { code: RoleCode.TEACHER } });
    if (!teacherRole) {
      throw new BadRequestException('TEACHER role is not configured.');
    }

    const rawCode = generateActivationCode(10);
    const codeHash = hashSecretToken(rawCode, this.pepper);
    const expiresAt = new Date(Date.now() + ACTIVATION_TTL_HOURS * 60 * 60 * 1000);
    const refYear = dto.hireDate
      ? new Date(dto.hireDate).getUTCFullYear()
      : new Date().getUTCFullYear();

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const teacherCode = dto.teacherCode?.trim()
          ? dto.teacherCode.trim().toUpperCase()
          : await this.codeSequenceService.generateTeacherCode(tx, refYear);

        const user = await tx.user.create({
          data: {
            roleId: teacherRole.id,
            phone: normalizedPhone,
            email: normalizedEmail,
            username: teacherCode.toLowerCase(),
            status: UserStatus.PENDING_ACTIVATION,
            preferredLocale: dto.preferredLocale ?? 'am',
          },
        });

        await tx.activationCode.create({
          data: {
            userId: user.id,
            codeHash,
            expiresAt,
            createdById: actor.id,
          },
        });

        const teacher = await tx.teacher.create({
          data: {
            userId: user.id,
            teacherCode,
            titleEn: dto.titleEn?.trim() || null,
            titleAm: dto.titleAm?.trim() || null,
            firstNameEn: dto.firstNameEn.trim(),
            middleNameEn: dto.middleNameEn?.trim() || null,
            lastNameEn: dto.lastNameEn?.trim() ?? '',
            firstNameAm: dto.firstNameAm.trim(),
            middleNameAm: dto.middleNameAm?.trim() || null,
            lastNameAm: dto.lastNameAm?.trim() ?? '',
            departmentId: dto.departmentId ?? null,
            specialization: dto.specialization?.trim() || null,
            phone: normalizedPhone,
            email: normalizedEmail,
            hireDate: dto.hireDate ? new Date(dto.hireDate) : null,
            employmentStatus: TeacherEmploymentStatus.ACTIVE,
          },
          include: TEACHER_INCLUDE,
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'TEACHER_CREATED',
            entityType: 'Teacher',
            entityId: teacher.id,
            afterJson: { teacherCode },
          },
          tx,
        );

        return teacher;
      });

      return {
        teacher: this.toTeacherDto(created),
        activationCode: rawCode,
        expiresAt: expiresAt.toISOString(),
      };
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A teacher with this Teacher ID, phone, email, or username already exists.',
      );
    }
  }

  async updateTeacher(
    id: string,
    dto: UpdateTeacherDto,
    actor: AuthenticatedUser,
  ): Promise<TeacherDetailDto> {
    const existing = await this.prisma.teacher.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Teacher not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const teacher = await tx.teacher.update({
          where: { id },
          data: {
            ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() || null } : {}),
            ...(dto.titleAm !== undefined ? { titleAm: dto.titleAm.trim() || null } : {}),
            ...(dto.firstNameEn !== undefined ? { firstNameEn: dto.firstNameEn.trim() } : {}),
            ...(dto.middleNameEn !== undefined
              ? { middleNameEn: dto.middleNameEn.trim() || null }
              : {}),
            ...(dto.lastNameEn !== undefined ? { lastNameEn: dto.lastNameEn.trim() } : {}),
            ...(dto.firstNameAm !== undefined ? { firstNameAm: dto.firstNameAm.trim() } : {}),
            ...(dto.middleNameAm !== undefined
              ? { middleNameAm: dto.middleNameAm.trim() || null }
              : {}),
            ...(dto.lastNameAm !== undefined ? { lastNameAm: dto.lastNameAm.trim() } : {}),
            ...(dto.departmentId !== undefined ? { departmentId: dto.departmentId } : {}),
            ...(dto.specialization !== undefined
              ? { specialization: dto.specialization.trim() || null }
              : {}),
            ...(dto.phone !== undefined ? { phone: normalizeIdentifier(dto.phone) } : {}),
            ...(dto.email !== undefined ? { email: normalizeIdentifier(dto.email) } : {}),
            ...(dto.hireDate !== undefined ? { hireDate: new Date(dto.hireDate) } : {}),
            ...(dto.employmentStatus !== undefined
              ? { employmentStatus: dto.employmentStatus }
              : {}),
          },
          include: TEACHER_INCLUDE,
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'TEACHER_UPDATED',
            entityType: 'Teacher',
            entityId: id,
          },
          tx,
        );
        return teacher;
      });
      return this.toTeacherDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'Duplicate teacher identifier conflict.');
    }
  }

  async archiveTeacher(id: string, actor: AuthenticatedUser): Promise<TeacherDetailDto> {
    const existing = await this.prisma.teacher.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Teacher not found.');

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const teacher = await tx.teacher.update({
        where: { id },
        data: {
          isArchived: true,
          archivedAt: now,
          employmentStatus: TeacherEmploymentStatus.ARCHIVED,
        },
        include: TEACHER_INCLUDE,
      });

      await tx.user.update({
        where: { id: existing.userId },
        data: {
          status: UserStatus.INACTIVE,
          deactivatedAt: now,
          tokenVersion: { increment: 1 },
        },
      });

      await tx.refreshSession.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'TEACHER_ARCHIVED' },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'TEACHER_ARCHIVED',
          entityType: 'Teacher',
          entityId: id,
        },
        tx,
      );
      return teacher;
    });

    return this.toTeacherDto(updated);
  }
}
