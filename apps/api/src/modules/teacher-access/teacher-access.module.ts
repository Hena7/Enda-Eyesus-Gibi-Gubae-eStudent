import type {
  OfferingStudentSummaryDto,
  PaginatedResponse,
  TeacherCourseOfferingDto,
  TeacherDashboardSummaryDto,
} from '@estudent/contracts';
import {
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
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
export class TeacherAccessService {
  constructor(private readonly prisma: PrismaService) {}

  private requireTeacherProfileId(user: AuthenticatedUser): string {
    if (!user.teacherProfile) {
      throw new ForbiddenException('No active teacher profile linked to this account.');
    }
    return user.teacherProfile.id;
  }

  async listAssignedCourses(
    user: AuthenticatedUser,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<TeacherCourseOfferingDto>> {
    const teacherId = this.requireTeacherProfileId(user);
    const { skip, take } = getPaginationParams(query);

    const where = {
      teacherId,
      isActive: true,
      ...(query.search
        ? {
            courseOffering: {
              course: {
                OR: [
                  { code: { contains: query.search, mode: 'insensitive' as const } },
                  { titleEn: { contains: query.search, mode: 'insensitive' as const } },
                  { titleAm: { contains: query.search, mode: 'insensitive' as const } },
                ],
              },
            },
          }
        : {}),
    };

    const [assignments, total] = await Promise.all([
      this.prisma.teacherAssignment.findMany({
        where,
        include: {
          courseOffering: {
            include: {
              course: true,
              semester: true,
              classGroup: true,
              _count: {
                select: {
                  enrollments: { where: { status: 'ENROLLED' } },
                },
              },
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
      assignments.map((a) => ({
        offeringId: a.courseOffering.id,
        courseCode: a.courseOffering.course.code,
        courseTitleEn: a.courseOffering.course.titleEn,
        courseTitleAm: a.courseOffering.course.titleAm,
        semesterNameEn: a.courseOffering.semester.nameEn,
        semesterNameAm: a.courseOffering.semester.nameAm,
        classGroupNameEn: a.courseOffering.classGroup.nameEn,
        classGroupNameAm: a.courseOffering.classGroup.nameAm,
        sectionCode: a.courseOffering.sectionCode,
        assignmentRole: a.assignmentRole,
        enrolledCount: a.courseOffering._count.enrollments,
      })),
      total,
      query,
    );
  }

  async getDashboard(user: AuthenticatedUser): Promise<TeacherDashboardSummaryDto> {
    this.requireTeacherProfileId(user);
    const dashboardQuery = new PaginationQueryDto();
    dashboardQuery.page = 1;
    dashboardQuery.limit = 50;
    dashboardQuery.sortOrder = 'asc';
    const offeringsPage = await this.listAssignedCourses(user, dashboardQuery);
    const offeringIds = offeringsPage.data.map((o) => o.offeringId);

    const [attendanceSessionsCount, assessmentsCount] = offeringIds.length
      ? await Promise.all([
          this.prisma.attendanceSession.count({
            where: { courseOfferingId: { in: offeringIds } },
          }),
          this.prisma.assessment.count({
            where: { courseOfferingId: { in: offeringIds } },
          }),
        ])
      : [0, 0];

    const totalEnrolledStudents = offeringsPage.data.reduce(
      (sum, item) => sum + item.enrolledCount,
      0,
    );

    return {
      assignedOfferingsCount: offeringsPage.meta.total,
      totalEnrolledStudents,
      attendanceSessionsCount,
      assessmentsCount,
      offerings: offeringsPage.data,
    };
  }

  async listAssignedOfferingStudents(
    user: AuthenticatedUser,
    offeringId: string,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<OfferingStudentSummaryDto>> {
    const teacherId = this.requireTeacherProfileId(user);

    const offeringExists = await this.prisma.courseOffering.findUnique({
      where: { id: offeringId },
      select: { id: true },
    });
    if (!offeringExists) {
      throw new NotFoundException('Course offering not found.');
    }

    const assignment = await this.prisma.teacherAssignment.findFirst({
      where: {
        teacherId,
        courseOfferingId: offeringId,
        isActive: true,
      },
      select: { id: true },
    });

    if (!assignment) {
      throw new ForbiddenException('You are not assigned to this course offering.');
    }

    const { skip, take } = getPaginationParams(query);
    const where = {
      courseOfferingId: offeringId,
      status: 'ENROLLED' as const,
      ...(query.search
        ? {
            student: {
              OR: [
                { studentCode: { contains: query.search, mode: 'insensitive' as const } },
                { firstNameEn: { contains: query.search, mode: 'insensitive' as const } },
                { lastNameEn: { contains: query.search, mode: 'insensitive' as const } },
                { firstNameAm: { contains: query.search, mode: 'insensitive' as const } },
                { lastNameAm: { contains: query.search, mode: 'insensitive' as const } },
              ],
            },
          }
        : {}),
    };

    const [enrollments, total] = await Promise.all([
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
      enrollments.map((e) => ({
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
}

@ApiTags('Teacher Scoped Access')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('teacher')
export class TeacherAccessController {
  constructor(private readonly teacherAccessService: TeacherAccessService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Teacher overview dashboard KPIs and assigned offerings' })
  getDashboard(@CurrentUser() user: AuthenticatedUser): Promise<TeacherDashboardSummaryDto> {
    return this.teacherAccessService.getDashboard(user);
  }

  @Get('courses')
  @ApiOperation({ summary: 'List course offerings assigned to the authenticated teacher' })
  listMyCourses(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<TeacherCourseOfferingDto>> {
    return this.teacherAccessService.listAssignedCourses(user, query);
  }

  @Get('courses/:offeringId/students')
  @ApiOperation({ summary: 'List students enrolled in an assigned course offering' })
  listOfferingStudents(
    @CurrentUser() user: AuthenticatedUser,
    @Param('offeringId', ParseUUIDPipe) offeringId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<PaginatedResponse<OfferingStudentSummaryDto>> {
    return this.teacherAccessService.listAssignedOfferingStudents(user, offeringId, query);
  }
}

@Module({
  controllers: [TeacherAccessController],
  providers: [TeacherAccessService],
  exports: [TeacherAccessService],
})
export class TeacherAccessModule {}
