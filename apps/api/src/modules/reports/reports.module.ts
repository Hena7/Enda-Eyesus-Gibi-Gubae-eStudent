import {
  REPORT_FORMATS,
  REPORT_TYPES,
  type ReportColumnDto,
  type ReportFormat,
  type ReportResponseDto,
  type ReportType,
} from '@estudent/contracts';
import {
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  Param,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { AttendanceStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import type { Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { buildCsvReportBuffer, buildXlsxReportBuffer } from '../../common/utils/export.util';
import { renderReportPdfBuffer } from '../../common/utils/pdf-document.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { OfferingScopeService } from '../teacher-operations/offering-scope.service';
import { TeacherOperationsModule } from '../teacher-operations/teacher-operations.module';

export class ReportQueryDto {
  @ApiPropertyOptional({ enum: REPORT_FORMATS, default: 'json' })
  @IsOptional()
  @IsIn(REPORT_FORMATS)
  format: ReportFormat = 'json';

  @ApiPropertyOptional({ enum: ['en', 'am'], default: 'en' })
  @IsOptional()
  @IsIn(['en', 'am'])
  locale: 'en' | 'am' = 'en';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseOfferingId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  semesterId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  programId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  search?: string;

  @ApiPropertyOptional({ default: 250, maximum: 1000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit: number = 250;
}

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: OfferingScopeService,
  ) {}

  async generateReport(
    actor: AuthenticatedUser,
    reportTypeRaw: string,
    query: ReportQueryDto,
  ): Promise<ReportResponseDto> {
    if (!REPORT_TYPES.includes(reportTypeRaw as ReportType)) {
      throw new BadRequestException(`Unsupported report type: ${reportTypeRaw}`);
    }
    const reportType = reportTypeRaw as ReportType;

    if (actor.roleCode === 'TEACHER') {
      if (reportType !== 'attendance' && reportType !== 'course-grades') {
        throw new ForbiddenException(
          'Teachers can only export attendance or course-grades reports for assigned offerings.',
        );
      }
      if (!query.courseOfferingId) {
        throw new ForbiddenException('Teachers must specify courseOfferingId for course reports.');
      }
      await this.scopeService.verifyOfferingAccess(actor, query.courseOfferingId);
    }

    const generatedAt = new Date().toISOString();
    const search = query.search?.trim();

    switch (reportType) {
      case 'students':
        return this.buildStudentsReport(generatedAt, query, search);
      case 'teachers':
        return this.buildTeachersReport(generatedAt, query, search);
      case 'enrollments':
        return this.buildEnrollmentsReport(generatedAt, query);
      case 'attendance':
        return this.buildAttendanceReport(generatedAt, query);
      case 'course-grades':
        return this.buildCourseGradesReport(generatedAt, query);
      case 'performance':
        return this.buildPerformanceReport(generatedAt, query);
    }
  }

  private async buildStudentsReport(
    generatedAt: string,
    query: ReportQueryDto,
    search?: string,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'studentCode', labelEn: 'Student ID', labelAm: 'የተማሪ መለያ' },
      { key: 'fullNameEn', labelEn: 'Full Name (EN)', labelAm: 'ሙሉ ስም (EN)' },
      { key: 'fullNameAm', labelEn: 'Full Name (AM)', labelAm: 'ሙሉ ስም (አማ)' },
      { key: 'gender', labelEn: 'Gender', labelAm: 'ጾታ' },
      { key: 'program', labelEn: 'Program', labelAm: 'መርሐግብር' },
      { key: 'level', labelEn: 'Level', labelAm: 'ደረጃ' },
      { key: 'status', labelEn: 'Status', labelAm: 'ሁኔታ' },
    ];

    const students = await this.prisma.student.findMany({
      where: {
        isArchived: false,
        ...(query.programId ? { currentProgramId: query.programId } : {}),
        ...(search
          ? {
              OR: [
                { studentCode: { contains: search, mode: 'insensitive' } },
                { firstNameEn: { contains: search, mode: 'insensitive' } },
                { lastNameEn: { contains: search, mode: 'insensitive' } },
                { firstNameAm: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        currentProgram: { select: { nameEn: true } },
        currentAcademicLevel: { select: { nameEn: true } },
      },
      orderBy: { studentCode: 'asc' },
      take: query.limit,
    });

    const rows = students.map((s) => ({
      studentCode: s.studentCode,
      fullNameEn: `${s.firstNameEn} ${s.lastNameEn}`,
      fullNameAm: `${s.firstNameAm} ${s.lastNameAm}`,
      gender: s.gender,
      program: s.currentProgram?.nameEn ?? null,
      level: s.currentAcademicLevel?.nameEn ?? null,
      status: s.enrollmentStatus,
    }));

    return {
      type: 'students',
      titleEn: 'Institutional Student Directory Report',
      titleAm: 'የተማሪዎች መዝገብ ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }

  private async buildTeachersReport(
    generatedAt: string,
    query: ReportQueryDto,
    search?: string,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'teacherCode', labelEn: 'Teacher ID', labelAm: 'የመምህር መለያ' },
      { key: 'fullNameEn', labelEn: 'Full Name (EN)', labelAm: 'ሙሉ ስም (EN)' },
      { key: 'fullNameAm', labelEn: 'Full Name (AM)', labelAm: 'ሙሉ ስም (አማ)' },
      { key: 'department', labelEn: 'Department', labelAm: 'ክፍል' },
      { key: 'activeOfferings', labelEn: 'Assigned Offerings', labelAm: 'የተመደቡ ኮርሶች' },
      { key: 'status', labelEn: 'Employment Status', labelAm: 'ሁኔታ' },
    ];

    const teachers = await this.prisma.teacher.findMany({
      where: {
        isArchived: false,
        ...(search
          ? {
              OR: [
                { teacherCode: { contains: search, mode: 'insensitive' } },
                { firstNameEn: { contains: search, mode: 'insensitive' } },
                { lastNameEn: { contains: search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      include: {
        department: { select: { nameEn: true } },
        _count: { select: { teacherAssignments: true } },
      },
      orderBy: { teacherCode: 'asc' },
      take: query.limit,
    });

    const rows = teachers.map((t) => ({
      teacherCode: t.teacherCode,
      fullNameEn: `${t.titleEn ? `${t.titleEn} ` : ''}${t.firstNameEn} ${t.lastNameEn}`,
      fullNameAm: `${t.titleAm ? `${t.titleAm} ` : ''}${t.firstNameAm} ${t.lastNameAm}`,
      department: t.department?.nameEn ?? null,
      activeOfferings: t._count.teacherAssignments,
      status: t.employmentStatus,
    }));

    return {
      type: 'teachers',
      titleEn: 'Institutional Teachers Report',
      titleAm: 'የመምህራን ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }

  private async buildEnrollmentsReport(
    generatedAt: string,
    query: ReportQueryDto,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'studentCode', labelEn: 'Student ID', labelAm: 'የተማሪ መለያ' },
      { key: 'studentNameEn', labelEn: 'Student (EN)', labelAm: 'ተማሪ (EN)' },
      { key: 'courseCode', labelEn: 'Course Code', labelAm: 'የኮርስ መለያ' },
      { key: 'courseTitleEn', labelEn: 'Course Title', labelAm: 'የኮርስ ርዕስ' },
      { key: 'semester', labelEn: 'Semester', labelAm: 'መንፈቀ ዓመት' },
      { key: 'sectionCode', labelEn: 'Section', labelAm: 'ክፍል' },
      { key: 'status', labelEn: 'Status', labelAm: 'ሁኔታ' },
    ];

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
        ...(query.semesterId ? { courseOffering: { semesterId: query.semesterId } } : {}),
      },
      include: {
        student: { select: { studentCode: true, firstNameEn: true, lastNameEn: true } },
        courseOffering: {
          select: {
            sectionCode: true,
            course: { select: { code: true, titleEn: true } },
            semester: { select: { nameEn: true } },
          },
        },
      },
      orderBy: { enrolledAt: 'desc' },
      take: query.limit,
    });

    const rows = enrollments.map((e) => ({
      studentCode: e.student.studentCode,
      studentNameEn: `${e.student.firstNameEn} ${e.student.lastNameEn}`,
      courseCode: e.courseOffering.course.code,
      courseTitleEn: e.courseOffering.course.titleEn,
      semester: e.courseOffering.semester.nameEn,
      sectionCode: e.courseOffering.sectionCode,
      status: e.status,
    }));

    return {
      type: 'enrollments',
      titleEn: 'Course Enrollments Report',
      titleAm: 'የኮርስ ምዝገባ ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }

  private async buildAttendanceReport(
    generatedAt: string,
    query: ReportQueryDto,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'studentCode', labelEn: 'Student ID', labelAm: 'የተማሪ መለያ' },
      { key: 'studentNameEn', labelEn: 'Student (EN)', labelAm: 'ተማሪ (EN)' },
      { key: 'courseCode', labelEn: 'Course', labelAm: 'ኮርስ' },
      { key: 'presentCount', labelEn: 'Present', labelAm: 'ተገኝቷል' },
      { key: 'lateCount', labelEn: 'Late', labelAm: 'ዘግይቷል' },
      { key: 'excusedCount', labelEn: 'Excused', labelAm: 'በፍቃድ' },
      { key: 'absentCount', labelEn: 'Absent', labelAm: 'ቀርቷል' },
      { key: 'ratePercent', labelEn: 'Rate %', labelAm: 'መጠን %' },
    ];

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        status: 'ENROLLED',
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
        ...(query.semesterId ? { courseOffering: { semesterId: query.semesterId } } : {}),
      },
      include: {
        student: { select: { studentCode: true, firstNameEn: true, lastNameEn: true } },
        courseOffering: {
          select: {
            course: { select: { code: true } },
            _count: { select: { attendanceSessions: true } },
          },
        },
        attendanceRecords: { select: { status: true } },
      },
      orderBy: [{ student: { studentCode: 'asc' } }],
      take: query.limit,
    });

    const rows = enrollments.map((e) => {
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      for (const r of e.attendanceRecords) {
        if (r.status === AttendanceStatus.PRESENT) presentCount++;
        else if (r.status === AttendanceStatus.ABSENT) absentCount++;
        else if (r.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;
      }
      const total = Math.max(
        e.attendanceRecords.length,
        e.courseOffering._count.attendanceSessions,
      );
      const ratePercent = total > 0 ? Math.round((presentCount / total) * 1000) / 10 : 0;

      return {
        studentCode: e.student.studentCode,
        studentNameEn: `${e.student.firstNameEn} ${e.student.lastNameEn}`,
        courseCode: e.courseOffering.course.code,
        presentCount,
        lateCount,
        excusedCount,
        absentCount,
        ratePercent,
      };
    });

    return {
      type: 'attendance',
      titleEn: 'Attendance Summary Report',
      titleAm: 'የክትትል ማጠቃለያ ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }

  private async buildCourseGradesReport(
    generatedAt: string,
    query: ReportQueryDto,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'studentCode', labelEn: 'Student ID', labelAm: 'የተማሪ መለያ' },
      { key: 'studentNameEn', labelEn: 'Student (EN)', labelAm: 'ተማሪ (EN)' },
      { key: 'courseCode', labelEn: 'Course', labelAm: 'ኮርስ' },
      { key: 'status', labelEn: 'Workflow Status', labelAm: 'የውጤት ሁኔታ' },
      { key: 'finalNumericScore', labelEn: 'Final Score', labelAm: 'ጠቅላላ ነጥብ' },
      { key: 'letterGrade', labelEn: 'Letter Grade', labelAm: 'ደረጃ' },
      { key: 'isPassed', labelEn: 'Passed', labelAm: 'አልፏል' },
      { key: 'revisionNumber', labelEn: 'Rev #', labelAm: 'እርማት #' },
    ];

    const results = await this.prisma.courseResult.findMany({
      where: {
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
        ...(query.semesterId ? { courseOffering: { semesterId: query.semesterId } } : {}),
      },
      include: {
        enrollment: {
          select: {
            student: { select: { studentCode: true, firstNameEn: true, lastNameEn: true } },
          },
        },
        courseOffering: { select: { course: { select: { code: true } } } },
      },
      orderBy: [{ courseOffering: { course: { code: 'asc' } } }],
      take: query.limit,
    });

    const rows = results.map((r) => ({
      studentCode: r.enrollment.student.studentCode,
      studentNameEn: `${r.enrollment.student.firstNameEn} ${r.enrollment.student.lastNameEn}`,
      courseCode: r.courseOffering.course.code,
      status: r.status,
      finalNumericScore: r.finalNumericScore.toString(),
      letterGrade: r.letterGrade,
      isPassed: r.isPassed,
      revisionNumber: r.revisionNumber,
    }));

    return {
      type: 'course-grades',
      titleEn: 'Course Grades Report',
      titleAm: 'የኮርስ ውጤት ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }

  private async buildPerformanceReport(
    generatedAt: string,
    query: ReportQueryDto,
  ): Promise<ReportResponseDto> {
    const columns: ReportColumnDto[] = [
      { key: 'courseCode', labelEn: 'Course Code', labelAm: 'የኮርስ መለያ' },
      { key: 'courseTitleEn', labelEn: 'Course Title', labelAm: 'የኮርስ ርዕስ' },
      { key: 'publishedStudents', labelEn: 'Published Results', labelAm: 'የታተሙ ውጤቶች' },
      { key: 'passedCount', labelEn: 'Passed', labelAm: 'ያለፉ' },
      { key: 'passRatePercent', labelEn: 'Pass Rate %', labelAm: 'የማለፍ መጠን %' },
      { key: 'averageScore', labelEn: 'Average Score', labelAm: 'አማካይ ነጥብ' },
    ];

    const published = await this.prisma.courseResult.findMany({
      where: {
        status: 'PUBLISHED',
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
        ...(query.semesterId ? { courseOffering: { semesterId: query.semesterId } } : {}),
      },
      include: {
        courseOffering: { select: { course: { select: { code: true, titleEn: true } } } },
      },
    });

    const grouped = new Map<
      string,
      { courseCode: string; courseTitleEn: string; scores: number[]; passed: number }
    >();
    for (const r of published) {
      const code = r.courseOffering.course.code;
      const existing = grouped.get(code) ?? {
        courseCode: code,
        courseTitleEn: r.courseOffering.course.titleEn,
        scores: [],
        passed: 0,
      };
      existing.scores.push(Number(r.finalNumericScore.toString()));
      if (r.isPassed) existing.passed++;
      grouped.set(code, existing);
    }

    const rows = Array.from(grouped.values()).map((g) => {
      const total = g.scores.length;
      const sum = g.scores.reduce((a, b) => a + b, 0);
      return {
        courseCode: g.courseCode,
        courseTitleEn: g.courseTitleEn,
        publishedStudents: total,
        passedCount: g.passed,
        passRatePercent: total > 0 ? Math.round((g.passed / total) * 1000) / 10 : 0,
        averageScore: total > 0 ? (sum / total).toFixed(2) : '0.00',
      };
    });

    return {
      type: 'performance',
      titleEn: 'Institutional Academic Performance Summary',
      titleAm: 'የአካዳሚክ አፈጻጸም ማጠቃለያ ሪፖርት',
      generatedAt,
      columns,
      rows,
      total: rows.length,
    };
  }
}

@ApiTags('Reports & Exports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Roles('SUPER_ADMIN', 'TEACHER')
  @Get(':type')
  @ApiOperation({ summary: 'Generate JSON, CSV, XLSX, or PDF report' })
  async getReport(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('type') type: string,
    @Query() query: ReportQueryDto,
    @Res() res: Response,
  ): Promise<void> {
    const report = await this.reportsService.generateReport(actor, type, query);

    if (query.format === 'csv') {
      const buf = buildCsvReportBuffer(report, query.locale);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${report.type}-report.csv"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
      return;
    }

    if (query.format === 'xlsx') {
      const buf = await buildXlsxReportBuffer(report, query.locale);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${report.type}-report.xlsx"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
      return;
    }

    if (query.format === 'pdf') {
      const buf = await renderReportPdfBuffer(report, query.locale);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${report.type}-report.pdf"`);
      res.setHeader('Cache-Control', 'no-store');
      res.send(buf);
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.json(report);
  }
}

@Module({
  imports: [TeacherOperationsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
  exports: [ReportsService],
})
export class ReportsModule {}
