import type {
  CalculationBreakdownDto,
  PaginatedResponse,
  StudentEnrolledCourseDto,
  StudentPublishedResultDto,
} from '@estudent/contracts';
import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  buildPaginatedResponse,
  getPaginationParams,
  PaginationQueryDto,
} from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class StudentAccessService {
  constructor(private readonly prisma: PrismaService) {}

  async getStudentById(actor: AuthenticatedUser, studentId: string) {
    const student = await this.prisma.student.findUnique({
      where: { id: studentId },
      include: {
        currentProgram: { select: { id: true, code: true, nameEn: true, nameAm: true } },
        currentAcademicLevel: { select: { id: true, code: true, nameEn: true, nameAm: true } },
        currentClassGroup: { select: { id: true, code: true, nameEn: true, nameAm: true } },
      },
    });

    if (!student) {
      throw new NotFoundException('Student not found.');
    }

    if (actor.roleCode !== 'SUPER_ADMIN' && student.userId !== actor.id) {
      throw new ForbiddenException('You can only access your own student record.');
    }

    return student;
  }

  async getMyProfile(actor: AuthenticatedUser) {
    if (!actor.studentProfile) {
      throw new ForbiddenException('No student profile linked to this account.');
    }
    return this.getStudentById(actor, actor.studentProfile.id);
  }

  async getMyCourses(
    actor: AuthenticatedUser,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<StudentEnrolledCourseDto>> {
    if (!actor.studentProfile) {
      throw new ForbiddenException('No student profile linked to this account.');
    }

    const { skip, take } = getPaginationParams(query);
    const where = { studentId: actor.studentProfile.id };

    const [enrollments, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        include: {
          courseOffering: {
            include: {
              course: true,
              semester: true,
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
      enrollments.map((e) => ({
        enrollmentId: e.id,
        offeringId: e.courseOffering.id,
        courseCode: e.courseOffering.course.code,
        courseTitleEn: e.courseOffering.course.titleEn,
        courseTitleAm: e.courseOffering.course.titleAm,
        semesterNameEn: e.courseOffering.semester.nameEn,
        semesterNameAm: e.courseOffering.semester.nameAm,
        sectionCode: e.courseOffering.sectionCode,
        status: e.status,
      })),
      total,
      query,
    );
  }

  async getMyResults(actor: AuthenticatedUser): Promise<StudentPublishedResultDto[]> {
    if (!actor.studentProfile) {
      throw new ForbiddenException('No student profile linked to this account.');
    }

    const published = await this.prisma.courseResult.findMany({
      where: {
        status: 'PUBLISHED',
        enrollment: { studentId: actor.studentProfile.id },
      },
      include: {
        courseOffering: {
          select: {
            sectionCode: true,
            course: { select: { code: true, titleEn: true, titleAm: true } },
            semester: { select: { nameEn: true, nameAm: true } },
          },
        },
      },
      orderBy: [{ publishedAt: 'desc' }, { updatedAt: 'desc' }],
    });

    return published.map((r) => ({
      courseResultId: r.id,
      enrollmentId: r.enrollmentId,
      courseOfferingId: r.courseOfferingId,
      courseCode: r.courseOffering.course.code,
      courseTitleEn: r.courseOffering.course.titleEn,
      courseTitleAm: r.courseOffering.course.titleAm,
      semesterNameEn: r.courseOffering.semester.nameEn,
      semesterNameAm: r.courseOffering.semester.nameAm,
      sectionCode: r.courseOffering.sectionCode,
      finalNumericScore: r.finalNumericScore.toString(),
      letterGrade: r.letterGrade,
      gradePoints: r.gradePoints ? r.gradePoints.toString() : null,
      isPassed: r.isPassed,
      attendancePercentage: r.attendancePercentage ? r.attendancePercentage.toString() : null,
      publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
      revisionNumber: r.revisionNumber,
      calculationBreakdownJson: r.calculationBreakdownJson as unknown as CalculationBreakdownDto,
    }));
  }
}

@ApiTags('Student Self-Service')
@ApiBearerAuth()
@Controller()
export class StudentAccessController {
  constructor(private readonly studentAccessService: StudentAccessService) {}

  @Roles('STUDENT')
  @Get('me/profile')
  @ApiOperation({ summary: 'Get authenticated student own profile' })
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.studentAccessService.getMyProfile(user);
  }

  @Roles('STUDENT')
  @Get('me/courses')
  @ApiOperation({ summary: 'List courses the authenticated student is enrolled in' })
  getMyCourses(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<StudentEnrolledCourseDto>> {
    return this.studentAccessService.getMyCourses(user, query);
  }

  @Roles('STUDENT')
  @Get('me/results')
  @ApiOperation({ summary: 'List ONLY officially PUBLISHED course results for the student' })
  getMyResults(@CurrentUser() user: AuthenticatedUser): Promise<StudentPublishedResultDto[]> {
    return this.studentAccessService.getMyResults(user);
  }
}

@Module({
  controllers: [StudentAccessController],
  providers: [StudentAccessService],
  exports: [StudentAccessService],
})
export class StudentAccessModule {}
