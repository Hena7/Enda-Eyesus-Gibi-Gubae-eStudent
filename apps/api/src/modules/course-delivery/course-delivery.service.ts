import type {
  CourseOfferingDto,
  EnrollmentDto,
  PaginatedResponse,
  TeacherAssignmentDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CourseOfferingStatus,
  EnrollmentStatus,
  PolicyVersionStatus,
  Prisma,
  TeacherAssignmentRole,
} from '@prisma/client';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import type {
  BulkEnrollmentDto,
  CourseOfferingListQueryDto,
  CreateCourseOfferingDto,
  CreateEnrollmentDto,
  CreateTeacherAssignmentDto,
  EnrollmentListQueryDto,
  TeacherAssignmentListQueryDto,
  UpdateCourseOfferingDto,
  UpdateEnrollmentStatusDto,
} from './course-delivery.dto';

const OFFERING_INCLUDE = {
  course: { select: { code: true, titleEn: true, titleAm: true } },
  semester: { select: { nameEn: true, nameAm: true } },
  classGroup: { select: { nameEn: true, nameAm: true } },
  _count: {
    select: {
      enrollments: { where: { status: EnrollmentStatus.ENROLLED } },
      teacherAssignments: { where: { isActive: true } },
    },
  },
} as const;

@Injectable()
export class CourseDeliveryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private toOfferingDto(
    row: Prisma.CourseOfferingGetPayload<{ include: typeof OFFERING_INCLUDE }>,
  ): CourseOfferingDto {
    return {
      id: row.id,
      courseId: row.courseId,
      courseCode: row.course.code,
      courseTitleEn: row.course.titleEn,
      courseTitleAm: row.course.titleAm,
      semesterId: row.semesterId,
      semesterNameEn: row.semester.nameEn,
      semesterNameAm: row.semester.nameAm,
      classGroupId: row.classGroupId,
      classGroupNameEn: row.classGroup.nameEn,
      classGroupNameAm: row.classGroup.nameAm,
      sectionCode: row.sectionCode,
      maxCapacity: row.maxCapacity,
      status: row.status,
      gradingPolicyVersionId: row.gradingPolicyVersionId ?? null,
      enrolledCount: row._count.enrollments,
      assignedTeachersCount: row._count.teacherAssignments,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async listOfferings(
    query: CourseOfferingListQueryDto,
  ): Promise<PaginatedResponse<CourseOfferingDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.CourseOfferingWhereInput = {
      ...(query.semesterId ? { semesterId: query.semesterId } : {}),
      ...(query.classGroupId ? { classGroupId: query.classGroupId } : {}),
      ...(query.courseId ? { courseId: query.courseId } : {}),
      ...(query.status
        ? { status: query.status }
        : { status: { not: CourseOfferingStatus.ARCHIVED } }),
      ...(query.search
        ? {
            course: {
              OR: [
                { code: { contains: query.search, mode: 'insensitive' } },
                { titleEn: { contains: query.search, mode: 'insensitive' } },
                { titleAm: { contains: query.search, mode: 'insensitive' } },
              ],
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.courseOffering.findMany({
        where,
        include: OFFERING_INCLUDE,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.courseOffering.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toOfferingDto(r)),
      total,
      query,
    );
  }

  private async assertActivePolicyVersion(versionId?: string | null): Promise<void> {
    if (!versionId) return;
    const policyVersion = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      select: { status: true },
    });
    if (!policyVersion || policyVersion.status !== PolicyVersionStatus.ACTIVE) {
      throw new BadRequestException('Selected grading policy version must exist and be ACTIVE.');
    }
  }

  async createOffering(
    dto: CreateCourseOfferingDto,
    actor: AuthenticatedUser,
  ): Promise<CourseOfferingDto> {
    await this.assertActivePolicyVersion(dto.gradingPolicyVersionId);

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const offering = await tx.courseOffering.create({
          data: {
            courseId: dto.courseId,
            semesterId: dto.semesterId,
            classGroupId: dto.classGroupId,
            sectionCode: (dto.sectionCode ?? 'A').trim().toUpperCase(),
            gradingPolicyVersionId: dto.gradingPolicyVersionId ?? null,
            maxCapacity: dto.maxCapacity ?? null,
            status: dto.status ?? CourseOfferingStatus.ACTIVE,
          },
          include: OFFERING_INCLUDE,
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'COURSE_OFFERING_CREATED',
            entityType: 'CourseOffering',
            entityId: offering.id,
          },
          tx,
        );
        return offering;
      });
      return this.toOfferingDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A course offering for this course, semester, class group, and section already exists.',
      );
    }
  }

  async updateOffering(
    id: string,
    dto: UpdateCourseOfferingDto,
    actor: AuthenticatedUser,
  ): Promise<CourseOfferingDto> {
    const existing = await this.prisma.courseOffering.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course offering not found.');

    await this.assertActivePolicyVersion(dto.gradingPolicyVersionId);

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        const offering = await tx.courseOffering.update({
          where: { id },
          data: {
            ...(dto.courseId !== undefined ? { courseId: dto.courseId } : {}),
            ...(dto.semesterId !== undefined ? { semesterId: dto.semesterId } : {}),
            ...(dto.classGroupId !== undefined ? { classGroupId: dto.classGroupId } : {}),
            ...(dto.sectionCode !== undefined
              ? { sectionCode: dto.sectionCode.trim().toUpperCase() }
              : {}),
            ...(dto.gradingPolicyVersionId !== undefined
              ? { gradingPolicyVersionId: dto.gradingPolicyVersionId }
              : {}),
            ...(dto.maxCapacity !== undefined ? { maxCapacity: dto.maxCapacity } : {}),
            ...(dto.status !== undefined ? { status: dto.status } : {}),
          },
          include: OFFERING_INCLUDE,
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'COURSE_OFFERING_UPDATED',
            entityType: 'CourseOffering',
            entityId: id,
          },
          tx,
        );
        return offering;
      });
      return this.toOfferingDto(updated);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'A course offering for this course, semester, class group, and section already exists.',
      );
    }
  }

  async archiveOffering(id: string, actor: AuthenticatedUser): Promise<CourseOfferingDto> {
    const existing = await this.prisma.courseOffering.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Course offering not found.');

    const updated = await this.prisma.$transaction(async (tx) => {
      const offering = await tx.courseOffering.update({
        where: { id },
        data: { status: CourseOfferingStatus.ARCHIVED },
        include: OFFERING_INCLUDE,
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'COURSE_OFFERING_ARCHIVED',
          entityType: 'CourseOffering',
          entityId: id,
        },
        tx,
      );
      return offering;
    });
    return this.toOfferingDto(updated);
  }

  // -------------------- Teacher Assignments --------------------

  private toAssignmentDto(row: {
    id: string;
    teacherId: string;
    courseOfferingId: string;
    assignmentRole: TeacherAssignmentRole;
    isActive: boolean;
    assignedAt: Date;
    unassignedAt: Date | null;
    teacher: {
      teacherCode: string;
      firstNameEn: string;
      lastNameEn: string;
      firstNameAm: string;
      lastNameAm: string;
    };
    courseOffering: {
      sectionCode: string;
      course: { code: string; titleEn: string; titleAm: string };
      semester: { nameEn: string; nameAm: string };
    };
  }): TeacherAssignmentDto {
    return {
      id: row.id,
      teacherId: row.teacherId,
      teacherCode: row.teacher.teacherCode,
      teacherNameEn: `${row.teacher.firstNameEn} ${row.teacher.lastNameEn}`,
      teacherNameAm: `${row.teacher.firstNameAm} ${row.teacher.lastNameAm}`,
      courseOfferingId: row.courseOfferingId,
      courseCode: row.courseOffering.course.code,
      courseTitleEn: row.courseOffering.course.titleEn,
      courseTitleAm: row.courseOffering.course.titleAm,
      semesterNameEn: row.courseOffering.semester.nameEn,
      semesterNameAm: row.courseOffering.semester.nameAm,
      sectionCode: row.courseOffering.sectionCode,
      assignmentRole: row.assignmentRole,
      isActive: row.isActive,
      assignedAt: row.assignedAt.toISOString(),
      unassignedAt: row.unassignedAt ? row.unassignedAt.toISOString() : null,
    };
  }

  async listTeacherAssignments(
    query: TeacherAssignmentListQueryDto,
  ): Promise<PaginatedResponse<TeacherAssignmentDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.TeacherAssignmentWhereInput = {
      ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
      ...(query.teacherId ? { teacherId: query.teacherId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : { isActive: true }),
    };

    const [rows, total] = await Promise.all([
      this.prisma.teacherAssignment.findMany({
        where,
        include: {
          teacher: {
            select: {
              teacherCode: true,
              firstNameEn: true,
              lastNameEn: true,
              firstNameAm: true,
              lastNameAm: true,
            },
          },
          courseOffering: {
            select: {
              sectionCode: true,
              course: { select: { code: true, titleEn: true, titleAm: true } },
              semester: { select: { nameEn: true, nameAm: true } },
            },
          },
        },
        orderBy: { assignedAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.teacherAssignment.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toAssignmentDto(r)),
      total,
      query,
    );
  }

  async assignTeacher(
    dto: CreateTeacherAssignmentDto,
    actor: AuthenticatedUser,
  ): Promise<TeacherAssignmentDto> {
    const [teacher, offering, existingActive] = await Promise.all([
      this.prisma.teacher.findUnique({ where: { id: dto.teacherId } }),
      this.prisma.courseOffering.findUnique({ where: { id: dto.courseOfferingId } }),
      this.prisma.teacherAssignment.findFirst({
        where: {
          teacherId: dto.teacherId,
          courseOfferingId: dto.courseOfferingId,
          isActive: true,
        },
      }),
    ]);

    if (!teacher || teacher.isArchived) {
      throw new BadRequestException('Target teacher does not exist or is archived.');
    }
    if (!offering || offering.status === CourseOfferingStatus.ARCHIVED) {
      throw new BadRequestException('Target course offering does not exist or is archived.');
    }
    if (existingActive) {
      throw new ConflictException('Teacher is already actively assigned to this course offering.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const assignment = await tx.teacherAssignment.create({
          data: {
            teacherId: dto.teacherId,
            courseOfferingId: dto.courseOfferingId,
            assignmentRole: dto.assignmentRole ?? TeacherAssignmentRole.PRIMARY,
            isActive: true,
            assignedById: actor.id,
          },
          include: {
            teacher: {
              select: {
                teacherCode: true,
                firstNameEn: true,
                lastNameEn: true,
                firstNameAm: true,
                lastNameAm: true,
              },
            },
            courseOffering: {
              select: {
                sectionCode: true,
                course: { select: { code: true, titleEn: true, titleAm: true } },
                semester: { select: { nameEn: true, nameAm: true } },
              },
            },
          },
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'TEACHER_ASSIGNED',
            entityType: 'TeacherAssignment',
            entityId: assignment.id,
            afterJson: {
              teacherId: dto.teacherId,
              courseOfferingId: dto.courseOfferingId,
            },
          },
          tx,
        );

        return assignment;
      });
      return this.toAssignmentDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'Teacher is already actively assigned to this course offering.',
      );
    }
  }

  async unassignTeacher(id: string, actor: AuthenticatedUser): Promise<TeacherAssignmentDto> {
    const existing = await this.prisma.teacherAssignment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Teacher assignment not found.');
    if (!existing.isActive) {
      throw new ConflictException('Teacher assignment is already inactive.');
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      const assignment = await tx.teacherAssignment.update({
        where: { id },
        data: { isActive: false, unassignedAt: new Date() },
        include: {
          teacher: {
            select: {
              teacherCode: true,
              firstNameEn: true,
              lastNameEn: true,
              firstNameAm: true,
              lastNameAm: true,
            },
          },
          courseOffering: {
            select: {
              sectionCode: true,
              course: { select: { code: true, titleEn: true, titleAm: true } },
              semester: { select: { nameEn: true, nameAm: true } },
            },
          },
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'TEACHER_UNASSIGNED',
          entityType: 'TeacherAssignment',
          entityId: id,
        },
        tx,
      );
      return assignment;
    });
    return this.toAssignmentDto(updated);
  }

  // -------------------- Enrollments --------------------

  private toEnrollmentDto(row: {
    id: string;
    studentId: string;
    courseOfferingId: string;
    status: EnrollmentStatus;
    enrolledAt: Date;
    droppedAt: Date | null;
    student: {
      studentCode: string;
      firstNameEn: string;
      lastNameEn: string;
      firstNameAm: string;
      lastNameAm: string;
    };
    courseOffering: {
      sectionCode: string;
      course: { code: string; titleEn: string; titleAm: string };
      semester: { nameEn: string; nameAm: string };
    };
  }): EnrollmentDto {
    return {
      id: row.id,
      studentId: row.studentId,
      studentCode: row.student.studentCode,
      studentNameEn: `${row.student.firstNameEn} ${row.student.lastNameEn}`,
      studentNameAm: `${row.student.firstNameAm} ${row.student.lastNameAm}`,
      courseOfferingId: row.courseOfferingId,
      courseCode: row.courseOffering.course.code,
      courseTitleEn: row.courseOffering.course.titleEn,
      courseTitleAm: row.courseOffering.course.titleAm,
      semesterNameEn: row.courseOffering.semester.nameEn,
      semesterNameAm: row.courseOffering.semester.nameAm,
      sectionCode: row.courseOffering.sectionCode,
      status: row.status,
      enrolledAt: row.enrolledAt.toISOString(),
      droppedAt: row.droppedAt ? row.droppedAt.toISOString() : null,
    };
  }

  async listEnrollments(query: EnrollmentListQueryDto): Promise<PaginatedResponse<EnrollmentDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.EnrollmentWhereInput = {
      ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
      ...(query.studentId ? { studentId: query.studentId } : {}),
      ...(query.status ? { status: query.status } : {}),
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
              studentCode: true,
              firstNameEn: true,
              lastNameEn: true,
              firstNameAm: true,
              lastNameAm: true,
            },
          },
          courseOffering: {
            select: {
              sectionCode: true,
              course: { select: { code: true, titleEn: true, titleAm: true } },
              semester: { select: { nameEn: true, nameAm: true } },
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
      rows.map((r) => this.toEnrollmentDto(r)),
      total,
      query,
    );
  }

  async createEnrollment(
    dto: CreateEnrollmentDto,
    actor: AuthenticatedUser,
  ): Promise<EnrollmentDto> {
    const [student, offering] = await Promise.all([
      this.prisma.student.findUnique({ where: { id: dto.studentId } }),
      this.prisma.courseOffering.findUnique({
        where: { id: dto.courseOfferingId },
        include: {
          _count: { select: { enrollments: { where: { status: EnrollmentStatus.ENROLLED } } } },
        },
      }),
    ]);

    if (!student || student.isArchived) {
      throw new BadRequestException('Student does not exist or is archived.');
    }
    if (!offering || offering.status === CourseOfferingStatus.ARCHIVED) {
      throw new BadRequestException('Course offering does not exist or is archived.');
    }
    if (offering.maxCapacity !== null && offering._count.enrollments >= offering.maxCapacity) {
      throw new ConflictException('Course offering has reached its maximum capacity.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const enrollment = await tx.enrollment.create({
          data: {
            studentId: dto.studentId,
            courseOfferingId: dto.courseOfferingId,
            status: EnrollmentStatus.ENROLLED,
            enrolledById: actor.id,
          },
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
            courseOffering: {
              select: {
                sectionCode: true,
                course: { select: { code: true, titleEn: true, titleAm: true } },
                semester: { select: { nameEn: true, nameAm: true } },
              },
            },
          },
        });
        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'STUDENT_ENROLLED',
            entityType: 'Enrollment',
            entityId: enrollment.id,
            afterJson: { studentId: dto.studentId, courseOfferingId: dto.courseOfferingId },
          },
          tx,
        );
        return enrollment;
      });
      return this.toEnrollmentDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'Student is already enrolled in this course offering.');
    }
  }

  async bulkEnroll(
    dto: BulkEnrollmentDto,
    actor: AuthenticatedUser,
  ): Promise<{ enrolledCount: number; skippedDuplicates: number }> {
    if (!dto.studentIds?.length && !dto.classGroupId) {
      throw new BadRequestException('Provide studentIds or a classGroupId.');
    }

    const offering = await this.prisma.courseOffering.findUnique({
      where: { id: dto.courseOfferingId },
    });
    if (!offering || offering.status === CourseOfferingStatus.ARCHIVED) {
      throw new BadRequestException('Course offering does not exist or is archived.');
    }

    let targetStudentIds: string[] = dto.studentIds ?? [];
    if (dto.classGroupId) {
      const groupStudents = await this.prisma.student.findMany({
        where: {
          currentClassGroupId: dto.classGroupId,
          isArchived: false,
          enrollmentStatus: 'ACTIVE',
        },
        select: { id: true },
      });
      targetStudentIds = Array.from(
        new Set([...targetStudentIds, ...groupStudents.map((s) => s.id)]),
      );
    }

    if (targetStudentIds.length === 0) {
      return { enrolledCount: 0, skippedDuplicates: 0 };
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.enrollment.findMany({
        where: {
          courseOfferingId: dto.courseOfferingId,
          studentId: { in: targetStudentIds },
        },
        select: { studentId: true },
      });
      const existingSet = new Set(existing.map((e) => e.studentId));
      const newIds = targetStudentIds.filter((id) => !existingSet.has(id));

      if (newIds.length > 0) {
        await tx.enrollment.createMany({
          data: newIds.map((studentId) => ({
            studentId,
            courseOfferingId: dto.courseOfferingId,
            status: EnrollmentStatus.ENROLLED,
            enrolledById: actor.id,
          })),
          skipDuplicates: true,
        });
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'STUDENT_BULK_ENROLLED',
          entityType: 'CourseOffering',
          entityId: dto.courseOfferingId,
          afterJson: { enrolledCount: newIds.length, skippedDuplicates: existingSet.size },
        },
        tx,
      );

      return {
        enrolledCount: newIds.length,
        skippedDuplicates: existingSet.size,
      };
    });
  }

  async updateEnrollmentStatus(
    id: string,
    dto: UpdateEnrollmentStatusDto,
    actor: AuthenticatedUser,
  ): Promise<EnrollmentDto> {
    const existing = await this.prisma.enrollment.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Enrollment not found.');

    const isDropped =
      dto.status === EnrollmentStatus.DROPPED || dto.status === EnrollmentStatus.WITHDRAWN;

    const updated = await this.prisma.$transaction(async (tx) => {
      const enrollment = await tx.enrollment.update({
        where: { id },
        data: {
          status: dto.status,
          droppedAt: isDropped ? new Date() : null,
        },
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
          courseOffering: {
            select: {
              sectionCode: true,
              course: { select: { code: true, titleEn: true, titleAm: true } },
              semester: { select: { nameEn: true, nameAm: true } },
            },
          },
        },
      });
      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'ENROLLMENT_STATUS_UPDATED',
          entityType: 'Enrollment',
          entityId: id,
          beforeJson: { status: existing.status },
          afterJson: { status: dto.status },
        },
        tx,
      );
      return enrollment;
    });
    return this.toEnrollmentDto(updated);
  }
}
