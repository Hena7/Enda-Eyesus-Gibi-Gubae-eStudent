import type {
  AssessmentCategoryDto,
  AssessmentDto,
  AssessmentMarkRowDto,
  AssessmentMarksResponse,
  AttendanceSessionDto,
  AttendanceSessionRecordsResponse,
  AttendanceSessionRosterRowDto,
  BulkAttendanceSaveResultDto,
  BulkMarksSaveResultDto,
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherCourseOfferingDto,
  TeacherCourseReportDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AttendanceSessionStatus, AttendanceStatus, MarkStatus, Prisma } from '@prisma/client';

import {
  buildPaginatedResponse,
  getPaginationParams,
  PaginationQueryDto,
} from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OfferingScopeService } from './offering-scope.service';
import type {
  AssessmentCategoryListQueryDto,
  BulkSaveMarksDto,
  BulkUpsertAttendanceRecordsDto,
  CreateAssessmentCategoryDto,
  CreateAssessmentDto,
  CreateAttendanceSessionDto,
  UpdateAssessmentCategoryDto,
  UpdateAssessmentDto,
  UpdateAttendanceSessionDto,
} from './teacher-operations.dto';

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function parseDateStrict(raw: string, fieldName: string): Date {
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new BadRequestException(`Invalid ${fieldName}.`);
  }
  return parsed;
}

type CategoryRow = Prisma.AssessmentCategoryGetPayload<Record<string, never>>;

type SessionWithRelations = Prisma.AttendanceSessionGetPayload<{
  include: {
    conductedByTeacher: {
      select: { firstNameEn: true; lastNameEn: true; firstNameAm: true; lastNameAm: true };
    };
    records: { select: { status: true } };
  };
}>;

type AssessmentWithRelations = Prisma.AssessmentGetPayload<{
  include: {
    category: { select: { code: true; nameEn: true; nameAm: true } };
    _count: { select: { marks: true } };
  };
}>;

@Injectable()
export class TeacherOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly scopeService: OfferingScopeService,
  ) {}

  // -------------------- Assessment Categories --------------------

  private toCategoryDto(row: CategoryRow): AssessmentCategoryDto {
    return {
      id: row.id,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      description: row.description,
      isActive: row.isActive,
      isArchived: row.isArchived,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listCategories(
    query: AssessmentCategoryListQueryDto,
  ): Promise<PaginatedResponse<AssessmentCategoryDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.AssessmentCategoryWhereInput = {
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
      this.prisma.assessmentCategory.findMany({
        where,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.assessmentCategory.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toCategoryDto(r)),
      total,
      query,
    );
  }

  async createCategory(
    dto: CreateAssessmentCategoryDto,
    actor: AuthenticatedUser,
  ): Promise<AssessmentCategoryDto> {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const category = await tx.assessmentCategory.create({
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
            action: 'ASSESSMENT_CATEGORY_CREATED',
            entityType: 'AssessmentCategory',
            entityId: category.id,
            afterJson: { code: category.code, nameEn: category.nameEn },
          },
          tx,
        );
        return category;
      });
      return this.toCategoryDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'An assessment category with this code already exists.');
    }
  }

  async updateCategory(
    id: string,
    dto: UpdateAssessmentCategoryDto,
    actor: AuthenticatedUser,
  ): Promise<AssessmentCategoryDto> {
    const existing = await this.prisma.assessmentCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Assessment category not found.');

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const category = await tx.assessmentCategory.update({
          where: { id },
          data: {
            ...(dto.code !== undefined ? { code: normalizeCode(dto.code) } : {}),
            ...(dto.nameEn !== undefined ? { nameEn: dto.nameEn.trim() } : {}),
            ...(dto.nameAm !== undefined ? { nameAm: dto.nameAm.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description.trim() || null }
              : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ASSESSMENT_CATEGORY_UPDATED',
            entityType: 'AssessmentCategory',
            entityId: id,
            beforeJson: { code: existing.code, nameEn: existing.nameEn },
            afterJson: { code: category.code, nameEn: category.nameEn },
          },
          tx,
        );
        return category;
      });
      return this.toCategoryDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'An assessment category with this code already exists.');
    }
  }

  async archiveCategory(id: string, actor: AuthenticatedUser): Promise<AssessmentCategoryDto> {
    const existing = await this.prisma.assessmentCategory.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Assessment category not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const category = await tx.assessmentCategory.update({
        where: { id },
        data: { isActive: false, isArchived: true },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ASSESSMENT_CATEGORY_ARCHIVED',
          entityType: 'AssessmentCategory',
          entityId: id,
        },
        tx,
      );
      return category;
    });
    return this.toCategoryDto(updated);
  }

  // -------------------- Scoped Offering Roster --------------------

  async getOfferingRoster(
    actor: AuthenticatedUser,
    offeringId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<OfferingStudentSummaryDto>> {
    await this.scopeService.verifyOfferingAccess(actor, offeringId);
    const { skip, take } = getPaginationParams(query);

    const where: Prisma.EnrollmentWhereInput = {
      courseOfferingId: offeringId,
      status: 'ENROLLED',
      ...(query.search
        ? {
            student: {
              OR: [
                { studentCode: { contains: query.search, mode: 'insensitive' } },
                { firstNameEn: { contains: query.search, mode: 'insensitive' } },
                { lastNameEn: { contains: query.search, mode: 'insensitive' } },
                { firstNameAm: { contains: query.search, mode: 'insensitive' } },
                { lastNameAm: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        include: {
          student: {
            select: {
              id: true,
              studentCode: true,
              firstNameEn: true,
              lastNameEn: true,
              firstNameAm: true,
              lastNameAm: true,
            },
          },
        },
        orderBy: { enrolledAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.enrollment.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((e) => ({
        enrollmentId: e.id,
        studentId: e.student.id,
        studentCode: e.student.studentCode,
        firstNameEn: e.student.firstNameEn,
        lastNameEn: e.student.lastNameEn,
        firstNameAm: e.student.firstNameAm,
        lastNameAm: e.student.lastNameAm,
        enrollmentStatus: e.status,
      })),
      total,
      query,
    );
  }

  // -------------------- Attendance Sessions & Records --------------------

  private toSessionDto(row: SessionWithRelations): AttendanceSessionDto {
    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    let excusedCount = 0;
    for (const r of row.records) {
      if (r.status === AttendanceStatus.PRESENT) presentCount++;
      else if (r.status === AttendanceStatus.ABSENT) absentCount++;
      else if (r.status === AttendanceStatus.LATE) lateCount++;
      else excusedCount++;
    }

    return {
      id: row.id,
      courseOfferingId: row.courseOfferingId,
      sessionDate: row.sessionDate.toISOString().slice(0, 10),
      sessionNumber: row.sessionNumber,
      startTime: row.startTime,
      endTime: row.endTime,
      topicEn: row.topicEn,
      topicAm: row.topicAm,
      conductedByTeacherId: row.conductedByTeacherId,
      conductedByNameEn: `${row.conductedByTeacher.firstNameEn} ${row.conductedByTeacher.lastNameEn}`,
      conductedByNameAm: `${row.conductedByTeacher.firstNameAm} ${row.conductedByTeacher.lastNameAm}`,
      status: row.status,
      presentCount,
      absentCount,
      lateCount,
      excusedCount,
      recordedCount: row.records.length,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listAttendanceSessions(
    actor: AuthenticatedUser,
    offeringId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<AttendanceSessionDto>> {
    await this.scopeService.verifyOfferingAccess(actor, offeringId);
    const { skip, take } = getPaginationParams(query);

    const where: Prisma.AttendanceSessionWhereInput = {
      courseOfferingId: offeringId,
      ...(query.search
        ? {
            OR: [
              { topicEn: { contains: query.search, mode: 'insensitive' } },
              { topicAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.attendanceSession.findMany({
        where,
        include: {
          conductedByTeacher: {
            select: { firstNameEn: true, lastNameEn: true, firstNameAm: true, lastNameAm: true },
          },
          records: { select: { status: true } },
        },
        orderBy: [{ sessionDate: 'desc' }, { sessionNumber: 'desc' }],
        skip,
        take,
      }),
      this.prisma.attendanceSession.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toSessionDto(r)),
      total,
      query,
    );
  }

  async createAttendanceSession(
    actor: AuthenticatedUser,
    offeringId: string,
    dto: CreateAttendanceSessionDto,
  ): Promise<AttendanceSessionDto> {
    const { actingTeacherId } = await this.scopeService.verifyOfferingAccess(actor, offeringId, {
      requireTeacherActorId: true,
      requireMutableGrades: true,
    });
    const sessionDate = parseDateStrict(dto.sessionDate, 'sessionDate');

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const session = await tx.attendanceSession.create({
          data: {
            courseOfferingId: offeringId,
            sessionDate,
            sessionNumber: dto.sessionNumber ?? 1,
            startTime: dto.startTime?.trim() || null,
            endTime: dto.endTime?.trim() || null,
            topicEn: dto.topicEn?.trim() || null,
            topicAm: dto.topicAm?.trim() || null,
            conductedByTeacherId: actingTeacherId,
            status: AttendanceSessionStatus.OPEN,
          },
          include: {
            conductedByTeacher: {
              select: { firstNameEn: true, lastNameEn: true, firstNameAm: true, lastNameAm: true },
            },
            records: { select: { status: true } },
          },
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'ATTENDANCE_SESSION_CREATED',
            entityType: 'AttendanceSession',
            entityId: session.id,
            afterJson: {
              courseOfferingId: offeringId,
              sessionDate: dto.sessionDate,
              sessionNumber: session.sessionNumber,
            },
          },
          tx,
        );

        return session;
      });
      return this.toSessionDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'An attendance session already exists for this course offering, date, and session number.',
      );
    }
  }

  async updateAttendanceSession(
    actor: AuthenticatedUser,
    sessionId: string,
    dto: UpdateAttendanceSessionDto,
  ): Promise<AttendanceSessionDto> {
    const existing = await this.prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!existing) throw new NotFoundException('Attendance session not found.');

    await this.scopeService.verifyOfferingAccess(actor, existing.courseOfferingId);

    const updated = await this.prisma.$transaction(async (tx) => {
      const session = await tx.attendanceSession.update({
        where: { id: sessionId },
        data: {
          ...(dto.startTime !== undefined ? { startTime: dto.startTime.trim() || null } : {}),
          ...(dto.endTime !== undefined ? { endTime: dto.endTime.trim() || null } : {}),
          ...(dto.topicEn !== undefined ? { topicEn: dto.topicEn.trim() || null } : {}),
          ...(dto.topicAm !== undefined ? { topicAm: dto.topicAm.trim() || null } : {}),
          ...(dto.status !== undefined ? { status: dto.status } : {}),
        },
        include: {
          conductedByTeacher: {
            select: { firstNameEn: true, lastNameEn: true, firstNameAm: true, lastNameAm: true },
          },
          records: { select: { status: true } },
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ATTENDANCE_SESSION_UPDATED',
          entityType: 'AttendanceSession',
          entityId: sessionId,
          afterJson: { status: session.status },
        },
        tx,
      );
      return session;
    });

    return this.toSessionDto(updated);
  }

  async getSessionRecords(
    actor: AuthenticatedUser,
    sessionId: string,
  ): Promise<AttendanceSessionRecordsResponse> {
    const session = await this.prisma.attendanceSession.findUnique({
      where: { id: sessionId },
      include: {
        conductedByTeacher: {
          select: { firstNameEn: true, lastNameEn: true, firstNameAm: true, lastNameAm: true },
        },
        records: true,
      },
    });
    if (!session) throw new NotFoundException('Attendance session not found.');

    await this.scopeService.verifyOfferingAccess(actor, session.courseOfferingId, {
      requireMutableGrades: true,
    });

    const enrollments = await this.prisma.enrollment.findMany({
      where: { courseOfferingId: session.courseOfferingId, status: 'ENROLLED' },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAm: true,
            lastNameAm: true,
          },
        },
      },
      orderBy: [{ student: { firstNameEn: 'asc' } }, { student: { lastNameEn: 'asc' } }],
    });

    const recordMap = new Map(session.records.map((r) => [r.enrollmentId, r]));
    const roster: AttendanceSessionRosterRowDto[] = enrollments.map((e) => {
      const rec = recordMap.get(e.id);
      return {
        enrollmentId: e.id,
        studentId: e.student.id,
        studentCode: e.student.studentCode,
        firstNameEn: e.student.firstNameEn,
        lastNameEn: e.student.lastNameEn,
        firstNameAm: e.student.firstNameAm,
        lastNameAm: e.student.lastNameAm,
        recordId: rec?.id ?? null,
        status: rec?.status ?? null,
        remarks: rec?.remarks ?? null,
        recordedAt: rec ? rec.recordedAt.toISOString() : null,
        updatedAt: rec ? rec.updatedAt.toISOString() : null,
      };
    });

    return {
      session: this.toSessionDto(session),
      roster,
    };
  }

  async bulkUpsertSessionRecords(
    actor: AuthenticatedUser,
    sessionId: string,
    dto: BulkUpsertAttendanceRecordsDto,
  ): Promise<BulkAttendanceSaveResultDto> {
    const session = await this.prisma.attendanceSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new NotFoundException('Attendance session not found.');

    await this.scopeService.verifyOfferingAccess(actor, session.courseOfferingId, {
      requireMutableGrades: true,
    });

    if (session.status === AttendanceSessionStatus.FINALIZED && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ConflictException('Attendance session is finalized. Reopen it before editing.');
    }

    const enrollmentIds = dto.records.map((r) => r.enrollmentId);
    if (new Set(enrollmentIds).size !== enrollmentIds.length) {
      throw new BadRequestException('Duplicate enrollmentId entries are not allowed in a batch.');
    }

    return this.prisma.$transaction(async (tx) => {
      const validEnrollments = await tx.enrollment.findMany({
        where: {
          id: { in: enrollmentIds },
          courseOfferingId: session.courseOfferingId,
          status: 'ENROLLED',
        },
        select: { id: true },
      });

      if (validEnrollments.length !== enrollmentIds.length) {
        throw new BadRequestException(
          'One or more enrollments do not actively belong to this course offering.',
        );
      }

      const existingRecords = await tx.attendanceRecord.findMany({
        where: {
          attendanceSessionId: session.id,
          enrollmentId: { in: enrollmentIds },
        },
        select: { id: true, enrollmentId: true },
      });
      const existingByEnrollment = new Map(existingRecords.map((r) => [r.enrollmentId, r.id]));

      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;

      for (const entry of dto.records) {
        if (entry.status === AttendanceStatus.PRESENT) presentCount++;
        else if (entry.status === AttendanceStatus.ABSENT) absentCount++;
        else if (entry.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;

        const existingId = existingByEnrollment.get(entry.enrollmentId);
        if (existingId) {
          await tx.attendanceRecord.update({
            where: { id: existingId },
            data: {
              status: entry.status,
              remarks: entry.remarks?.trim() || null,
              updatedById: actor.id,
            },
          });
        } else {
          await tx.attendanceRecord.create({
            data: {
              courseOfferingId: session.courseOfferingId,
              attendanceSessionId: session.id,
              enrollmentId: entry.enrollmentId,
              status: entry.status,
              remarks: entry.remarks?.trim() || null,
              recordedById: actor.id,
              updatedById: actor.id,
            },
          });
        }
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ATTENDANCE_RECORDS_SAVED',
          entityType: 'AttendanceSession',
          entityId: session.id,
          afterJson: {
            savedCount: dto.records.length,
            presentCount,
            absentCount,
            lateCount,
            excusedCount,
          },
        },
        tx,
      );

      return {
        sessionId: session.id,
        savedCount: dto.records.length,
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
      };
    });
  }

  // -------------------- Assessments & Bulk Marks --------------------

  private toAssessmentDto(row: AssessmentWithRelations): AssessmentDto {
    return {
      id: row.id,
      courseOfferingId: row.courseOfferingId,
      categoryId: row.categoryId,
      categoryCode: row.category.code,
      categoryNameEn: row.category.nameEn,
      categoryNameAm: row.category.nameAm,
      titleEn: row.titleEn,
      titleAm: row.titleAm,
      maxScore: row.maxScore.toString(),
      assessmentDate: row.assessmentDate ? row.assessmentDate.toISOString().slice(0, 10) : null,
      dueDate: row.dueDate ? row.dueDate.toISOString().slice(0, 10) : null,
      sequenceOrder: row.sequenceOrder,
      isPublishedToStudents: row.isPublishedToStudents,
      isLocked: row.isLocked,
      gradedCount: row._count.marks,
      createdByTeacherId: row.createdByTeacherId,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listAssessments(
    actor: AuthenticatedUser,
    offeringId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<AssessmentDto>> {
    await this.scopeService.verifyOfferingAccess(actor, offeringId);
    const { skip, take } = getPaginationParams(query);

    const where: Prisma.AssessmentWhereInput = {
      courseOfferingId: offeringId,
      ...(query.search
        ? {
            OR: [
              { titleEn: { contains: query.search, mode: 'insensitive' } },
              { titleAm: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.assessment.findMany({
        where,
        include: {
          category: { select: { code: true, nameEn: true, nameAm: true } },
          _count: { select: { marks: true } },
        },
        orderBy: [{ sequenceOrder: 'asc' }, { createdAt: 'asc' }],
        skip,
        take,
      }),
      this.prisma.assessment.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toAssessmentDto(r)),
      total,
      query,
    );
  }

  async createAssessment(
    actor: AuthenticatedUser,
    offeringId: string,
    dto: CreateAssessmentDto,
  ): Promise<AssessmentDto> {
    const { actingTeacherId } = await this.scopeService.verifyOfferingAccess(actor, offeringId, {
      requireTeacherActorId: true,
      requireMutableGrades: true,
    });

    const category = await this.prisma.assessmentCategory.findUnique({
      where: { id: dto.categoryId },
    });
    if (!category || category.isArchived || !category.isActive) {
      throw new BadRequestException('Selected assessment category does not exist or is inactive.');
    }

    const assessmentDate = dto.assessmentDate
      ? parseDateStrict(dto.assessmentDate, 'assessmentDate')
      : null;
    const dueDate = dto.dueDate ? parseDateStrict(dto.dueDate, 'dueDate') : null;

    const created = await this.prisma.$transaction(async (tx) => {
      const assessment = await tx.assessment.create({
        data: {
          courseOfferingId: offeringId,
          categoryId: dto.categoryId,
          titleEn: dto.titleEn.trim(),
          titleAm: dto.titleAm?.trim() || null,
          maxScore: new Prisma.Decimal(dto.maxScore),
          assessmentDate,
          dueDate,
          sequenceOrder: dto.sequenceOrder ?? 1,
          isPublishedToStudents: dto.isPublishedToStudents ?? false,
          createdByTeacherId: actingTeacherId,
        },
        include: {
          category: { select: { code: true, nameEn: true, nameAm: true } },
          _count: { select: { marks: true } },
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ASSESSMENT_CREATED',
          entityType: 'Assessment',
          entityId: assessment.id,
          afterJson: {
            courseOfferingId: offeringId,
            titleEn: assessment.titleEn,
            maxScore: assessment.maxScore.toString(),
          },
        },
        tx,
      );

      return assessment;
    });

    return this.toAssessmentDto(created);
  }

  async updateAssessment(
    actor: AuthenticatedUser,
    assessmentId: string,
    dto: UpdateAssessmentDto,
  ): Promise<AssessmentDto> {
    const existing = await this.prisma.assessment.findUnique({ where: { id: assessmentId } });
    if (!existing) throw new NotFoundException('Assessment not found.');

    await this.scopeService.verifyOfferingAccess(actor, existing.courseOfferingId, {
      requireMutableGrades: true,
    });

    if (existing.isLocked && actor.roleCode !== 'SUPER_ADMIN') {
      throw new ConflictException('Assessment is locked and cannot be edited.');
    }

    if (dto.categoryId !== undefined) {
      const category = await this.prisma.assessmentCategory.findUnique({
        where: { id: dto.categoryId },
      });
      if (!category || category.isArchived || !category.isActive) {
        throw new BadRequestException(
          'Selected assessment category does not exist or is inactive.',
        );
      }
    }

    if (dto.maxScore !== undefined) {
      const marks = await this.prisma.studentAssessmentMark.findMany({
        where: { assessmentId, rawScore: { not: null } },
        select: { rawScore: true },
      });
      for (const m of marks) {
        if (m.rawScore !== null && Number(m.rawScore.toString()) > dto.maxScore) {
          throw new BadRequestException(
            `New maxScore (${String(dto.maxScore)}) cannot be lower than an already recorded mark (${m.rawScore.toString()}).`,
          );
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const assessment = await tx.assessment.update({
        where: { id: assessmentId },
        data: {
          ...(dto.categoryId !== undefined ? { categoryId: dto.categoryId } : {}),
          ...(dto.titleEn !== undefined ? { titleEn: dto.titleEn.trim() } : {}),
          ...(dto.titleAm !== undefined ? { titleAm: dto.titleAm.trim() || null } : {}),
          ...(dto.maxScore !== undefined ? { maxScore: new Prisma.Decimal(dto.maxScore) } : {}),
          ...(dto.assessmentDate !== undefined
            ? {
                assessmentDate: dto.assessmentDate
                  ? parseDateStrict(dto.assessmentDate, 'assessmentDate')
                  : null,
              }
            : {}),
          ...(dto.dueDate !== undefined
            ? { dueDate: dto.dueDate ? parseDateStrict(dto.dueDate, 'dueDate') : null }
            : {}),
          ...(dto.sequenceOrder !== undefined ? { sequenceOrder: dto.sequenceOrder } : {}),
          ...(dto.isPublishedToStudents !== undefined
            ? { isPublishedToStudents: dto.isPublishedToStudents }
            : {}),
          ...(dto.isLocked !== undefined ? { isLocked: dto.isLocked } : {}),
        },
        include: {
          category: { select: { code: true, nameEn: true, nameAm: true } },
          _count: { select: { marks: true } },
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ASSESSMENT_UPDATED',
          entityType: 'Assessment',
          entityId: assessmentId,
          afterJson: {
            titleEn: assessment.titleEn,
            maxScore: assessment.maxScore.toString(),
            isLocked: assessment.isLocked,
          },
        },
        tx,
      );

      return assessment;
    });

    return this.toAssessmentDto(updated);
  }

  async deleteAssessment(
    actor: AuthenticatedUser,
    assessmentId: string,
  ): Promise<{ deleted: true }> {
    const existing = await this.prisma.assessment.findUnique({ where: { id: assessmentId } });
    if (!existing) throw new NotFoundException('Assessment not found.');

    await this.scopeService.verifyOfferingAccess(actor, existing.courseOfferingId, {
      requireMutableGrades: true,
    });

    if (existing.isLocked) {
      throw new ConflictException('Locked assessment cannot be deleted.');
    }

    const markCount = await this.prisma.studentAssessmentMark.count({
      where: { assessmentId },
    });
    if (markCount > 0) {
      throw new ConflictException('Cannot delete an assessment that already has recorded marks.');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.assessment.delete({ where: { id: assessmentId } });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ASSESSMENT_DELETED',
          entityType: 'Assessment',
          entityId: assessmentId,
          beforeJson: { titleEn: existing.titleEn },
        },
        tx,
      );
    });

    return { deleted: true };
  }

  async getAssessmentMarks(
    actor: AuthenticatedUser,
    assessmentId: string,
  ): Promise<AssessmentMarksResponse> {
    const assessment = await this.prisma.assessment.findUnique({
      where: { id: assessmentId },
      include: {
        category: { select: { code: true, nameEn: true, nameAm: true } },
        marks: true,
        _count: { select: { marks: true } },
      },
    });
    if (!assessment) throw new NotFoundException('Assessment not found.');

    await this.scopeService.verifyOfferingAccess(actor, assessment.courseOfferingId, {
      requireMutableGrades: true,
    });

    const enrollments = await this.prisma.enrollment.findMany({
      where: { courseOfferingId: assessment.courseOfferingId, status: 'ENROLLED' },
      include: {
        student: {
          select: {
            id: true,
            studentCode: true,
            firstNameEn: true,
            lastNameEn: true,
            firstNameAm: true,
            lastNameAm: true,
          },
        },
      },
      orderBy: [{ student: { firstNameEn: 'asc' } }, { student: { lastNameEn: 'asc' } }],
    });

    const markMap = new Map(assessment.marks.map((m) => [m.enrollmentId, m]));
    const roster: AssessmentMarkRowDto[] = enrollments.map((e) => {
      const m = markMap.get(e.id);
      return {
        enrollmentId: e.id,
        studentId: e.student.id,
        studentCode: e.student.studentCode,
        firstNameEn: e.student.firstNameEn,
        lastNameEn: e.student.lastNameEn,
        firstNameAm: e.student.firstNameAm,
        lastNameAm: e.student.lastNameAm,
        markId: m?.id ?? null,
        rawScore: m?.rawScore !== null && m?.rawScore !== undefined ? m.rawScore.toString() : null,
        status: m?.status ?? null,
        remarks: m?.remarks ?? null,
        version: m?.version ?? 0,
        updatedAt: m ? m.updatedAt.toISOString() : null,
      };
    });

    return {
      assessment: this.toAssessmentDto(assessment),
      roster,
    };
  }

  async bulkSaveMarks(
    actor: AuthenticatedUser,
    assessmentId: string,
    dto: BulkSaveMarksDto,
  ): Promise<BulkMarksSaveResultDto> {
    const assessment = await this.prisma.assessment.findUnique({ where: { id: assessmentId } });
    if (!assessment) throw new NotFoundException('Assessment not found.');

    await this.scopeService.verifyOfferingAccess(actor, assessment.courseOfferingId, {
      requireMutableGrades: true,
    });

    if (assessment.isLocked) {
      throw new ConflictException('Assessment is locked for mark edits.');
    }

    const enrollmentIds = dto.marks.map((m) => m.enrollmentId);
    if (new Set(enrollmentIds).size !== enrollmentIds.length) {
      throw new BadRequestException('Duplicate enrollmentId entries are not allowed in a batch.');
    }

    const maxScoreNum = Number(assessment.maxScore.toString());
    for (const entry of dto.marks) {
      if (entry.status === MarkStatus.GRADED) {
        if (
          entry.rawScore === null ||
          entry.rawScore === undefined ||
          !Number.isFinite(entry.rawScore)
        ) {
          throw new BadRequestException('A numeric rawScore is required when status is GRADED.');
        }
        if (entry.rawScore < 0 || entry.rawScore > maxScoreNum) {
          throw new BadRequestException(
            `Score ${String(entry.rawScore)} must be between 0 and maxScore (${String(maxScoreNum)}).`,
          );
        }
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const validEnrollments = await tx.enrollment.findMany({
        where: {
          id: { in: enrollmentIds },
          courseOfferingId: assessment.courseOfferingId,
          status: 'ENROLLED',
        },
        select: { id: true },
      });

      if (validEnrollments.length !== enrollmentIds.length) {
        throw new BadRequestException(
          'One or more enrollments do not actively belong to this course offering.',
        );
      }

      const existingMarks = await tx.studentAssessmentMark.findMany({
        where: {
          assessmentId: assessment.id,
          enrollmentId: { in: enrollmentIds },
        },
      });
      const existingByEnrollment = new Map(existingMarks.map((m) => [m.enrollmentId, m]));

      for (const entry of dto.marks) {
        const existing = existingByEnrollment.get(entry.enrollmentId);
        if (existing) {
          if (entry.expectedVersion !== undefined && existing.version !== entry.expectedVersion) {
            throw new ConflictException(
              'Marks were updated in another session (STALE_VERSION). Reload before saving.',
            );
          }
          await tx.studentAssessmentMark.update({
            where: { id: existing.id },
            data: {
              status: entry.status,
              rawScore:
                entry.status === MarkStatus.GRADED &&
                entry.rawScore !== null &&
                entry.rawScore !== undefined
                  ? new Prisma.Decimal(entry.rawScore)
                  : null,
              remarks: entry.remarks?.trim() || null,
              updatedById: actor.id,
              version: existing.version + 1,
            },
          });
        } else {
          if (entry.expectedVersion !== undefined && entry.expectedVersion !== 0) {
            throw new ConflictException(
              'Mark entry already exists with a newer version (STALE_VERSION). Reload before saving.',
            );
          }
          await tx.studentAssessmentMark.create({
            data: {
              courseOfferingId: assessment.courseOfferingId,
              enrollmentId: entry.enrollmentId,
              assessmentId: assessment.id,
              status: entry.status,
              rawScore:
                entry.status === MarkStatus.GRADED &&
                entry.rawScore !== null &&
                entry.rawScore !== undefined
                  ? new Prisma.Decimal(entry.rawScore)
                  : null,
              remarks: entry.remarks?.trim() || null,
              enteredById: actor.id,
              updatedById: actor.id,
              version: 1,
            },
          });
        }
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ASSESSMENT_MARKS_SAVED',
          entityType: 'Assessment',
          entityId: assessment.id,
          afterJson: { savedCount: dto.marks.length },
        },
        tx,
      );

      return {
        assessmentId: assessment.id,
        savedCount: dto.marks.length,
      };
    });
  }

  // -------------------- Scoped Course Reports --------------------

  async getCourseReport(
    actor: AuthenticatedUser,
    offeringId: string,
  ): Promise<TeacherCourseReportDto> {
    const { offering } = await this.scopeService.verifyOfferingAccess(actor, offeringId);

    const [enrollments, sessions, assessments, primaryAssignment] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { courseOfferingId: offeringId, status: 'ENROLLED' },
        include: {
          student: {
            select: {
              studentCode: true,
              firstNameEn: true,
              lastNameEn: true,
              firstNameAm: true,
              lastNameAm: true,
            },
          },
          attendanceRecords: {
            where: { courseOfferingId: offeringId },
            select: { status: true },
          },
          assessmentMarks: {
            where: { courseOfferingId: offeringId },
            select: { assessmentId: true, rawScore: true, status: true },
          },
        },
        orderBy: [{ student: { firstNameEn: 'asc' } }, { student: { lastNameEn: 'asc' } }],
      }),
      this.prisma.attendanceSession.count({ where: { courseOfferingId: offeringId } }),
      this.prisma.assessment.findMany({
        where: { courseOfferingId: offeringId },
        include: { category: { select: { nameEn: true, nameAm: true } } },
        orderBy: [{ sequenceOrder: 'asc' }, { createdAt: 'asc' }],
      }),
      this.prisma.teacherAssignment.findFirst({
        where: {
          courseOfferingId: offeringId,
          ...(actor.teacherProfile?.id ? { teacherId: actor.teacherProfile.id } : {}),
          isActive: true,
        },
        select: { assignmentRole: true },
      }),
    ]);

    const offeringSummary: TeacherCourseOfferingDto = {
      offeringId: offering.id,
      courseCode: offering.course.code,
      courseTitleEn: offering.course.titleEn,
      courseTitleAm: offering.course.titleAm,
      semesterNameEn: offering.semester.nameEn,
      semesterNameAm: offering.semester.nameAm,
      classGroupNameEn: offering.classGroup.nameEn,
      classGroupNameAm: offering.classGroup.nameAm,
      sectionCode: offering.sectionCode,
      assignmentRole: primaryAssignment?.assignmentRole ?? 'PRIMARY',
      enrolledCount: enrollments.length,
    };

    const attendanceSummary = enrollments.map((e) => {
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      for (const rec of e.attendanceRecords) {
        if (rec.status === AttendanceStatus.PRESENT) presentCount++;
        else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
        else if (rec.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;
      }
      const rate = sessions > 0 ? Math.round((presentCount / sessions) * 1000) / 10 : 0;

      return {
        enrollmentId: e.id,
        studentCode: e.student.studentCode,
        firstNameEn: e.student.firstNameEn,
        lastNameEn: e.student.lastNameEn,
        firstNameAm: e.student.firstNameAm,
        lastNameAm: e.student.lastNameAm,
        totalSessions: sessions,
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
        attendanceRatePercent: rate,
      };
    });

    const assessmentColumns = assessments.map((a) => ({
      assessmentId: a.id,
      titleEn: a.titleEn,
      titleAm: a.titleAm,
      categoryNameEn: a.category.nameEn,
      categoryNameAm: a.category.nameAm,
      maxScore: a.maxScore.toString(),
      isLocked: a.isLocked,
    }));

    const gradebookRows = enrollments.map((e) => {
      const scores: Record<string, { rawScore: string | null; status: MarkStatus | null }> = {};
      for (const col of assessments) {
        scores[col.id] = { rawScore: null, status: null };
      }
      for (const m of e.assessmentMarks) {
        scores[m.assessmentId] = {
          rawScore: m.rawScore !== null ? m.rawScore.toString() : null,
          status: m.status,
        };
      }
      return {
        enrollmentId: e.id,
        studentCode: e.student.studentCode,
        firstNameEn: e.student.firstNameEn,
        lastNameEn: e.student.lastNameEn,
        firstNameAm: e.student.firstNameAm,
        lastNameAm: e.student.lastNameAm,
        scores,
      };
    });

    return {
      offering: offeringSummary,
      totalSessions: sessions,
      totalAssessments: assessments.length,
      attendanceSummary,
      assessments: assessmentColumns,
      gradebookRows,
    };
  }
}
