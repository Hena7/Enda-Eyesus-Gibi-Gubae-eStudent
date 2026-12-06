import type {
  CalculationBreakdownDto,
  PaginatedResponse,
  StudentAcademicHistoryResponseDto,
  StudentAssessmentItemDto,
  StudentAttendanceOverviewDto,
  StudentAttendanceRecordDto,
  StudentCertificateDto,
  StudentCourseAttendanceSummaryDto,
  StudentDashboardSummaryDto,
  StudentEnrolledCourseDto,
  StudentPublishedResultDto,
  StudentTranscriptCourseDto,
  StudentTranscriptResponseDto,
  StudentTranscriptTermDto,
} from '@estudent/contracts';
import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AttendanceStatus } from '@prisma/client';
import Decimal from 'decimal.js';
import type { Response } from 'express';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import {
  buildPaginatedResponse,
  getPaginationParams,
  PaginationQueryDto,
} from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { renderTranscriptPdfBuffer } from '../../common/utils/pdf-document.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CertificatesModule, CertificatesService } from '../certificates/certificates.module';
import { StudentOfferingFilterQueryDto, UpdateMyStudentProfileDto } from './student-access.dto';

function formatTeacherDisplayName(
  title: string | null,
  firstName: string,
  lastName: string,
): string {
  return title ? `${title} ${firstName} ${lastName}` : `${firstName} ${lastName}`;
}

@Injectable()
export class StudentAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private requireStudentProfile(actor: AuthenticatedUser) {
    if (!actor.studentProfile) {
      throw new ForbiddenException('No student profile linked to this account.');
    }
    return actor.studentProfile;
  }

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
    const profile = this.requireStudentProfile(actor);
    return this.getStudentById(actor, profile.id);
  }

  async updateMyProfile(actor: AuthenticatedUser, dto: UpdateMyStudentProfileDto) {
    const profile = this.requireStudentProfile(actor);

    const normalizeOptional = (val: string | null | undefined): string | null | undefined => {
      if (val === undefined) return undefined;
      if (val === null) return null;
      const trimmed = val.trim();
      return trimmed.length > 0 ? trimmed : null;
    };

    const data = {
      ...(dto.serviceDepartment !== undefined
        ? { serviceDepartment: normalizeOptional(dto.serviceDepartment) }
        : {}),
      ...(dto.universityDepartment !== undefined
        ? { universityDepartment: normalizeOptional(dto.universityDepartment) }
        : {}),
      ...(dto.studyYear !== undefined ? { studyYear: normalizeOptional(dto.studyYear) } : {}),
      ...(dto.dormBlock !== undefined ? { dormBlock: normalizeOptional(dto.dormBlock) } : {}),
      ...(dto.dormRoom !== undefined ? { dormRoom: normalizeOptional(dto.dormRoom) } : {}),
      ...(dto.emergencyContactName !== undefined
        ? { emergencyContactName: normalizeOptional(dto.emergencyContactName) }
        : {}),
      ...(dto.emergencyContactPhone !== undefined
        ? { emergencyContactPhone: normalizeOptional(dto.emergencyContactPhone) }
        : {}),
    };

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.student.update({
        where: { id: profile.id },
        data,
        include: {
          currentProgram: { select: { id: true, code: true, nameEn: true, nameAm: true } },
          currentAcademicLevel: { select: { id: true, code: true, nameEn: true, nameAm: true } },
          currentClassGroup: { select: { id: true, code: true, nameEn: true, nameAm: true } },
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'STUDENT_SELF_PROFILE_UPDATED',
          entityType: 'Student',
          entityId: profile.id,
          afterJson: data,
        },
        tx,
      );

      return updated;
    });
  }

  async getMyDashboard(actor: AuthenticatedUser): Promise<StudentDashboardSummaryDto> {
    const profile = this.requireStudentProfile(actor);

    const [
      student,
      enrollments,
      publishedAssessmentsCount,
      publishedResultsCount,
      unreadNotificationsCount,
      issuedCertificatesCount,
      attendanceOverview,
      activeAnnouncementsCount,
    ] = await Promise.all([
      this.prisma.student.findUnique({
        where: { id: profile.id },
        include: {
          currentProgram: { select: { nameEn: true, nameAm: true } },
          currentAcademicLevel: { select: { nameEn: true, nameAm: true } },
          currentClassGroup: { select: { nameEn: true, nameAm: true } },
        },
      }),
      this.prisma.enrollment.count({
        where: { studentId: profile.id, status: 'ENROLLED' },
      }),
      this.prisma.assessment.count({
        where: {
          isPublishedToStudents: true,
          courseOffering: { enrollments: { some: { studentId: profile.id, status: 'ENROLLED' } } },
        },
      }),
      this.prisma.courseResult.count({
        where: { status: 'PUBLISHED', enrollment: { studentId: profile.id } },
      }),
      this.prisma.notification.count({
        where: { userId: actor.id, isRead: false },
      }),
      this.prisma.certificate.count({
        where: { studentId: profile.id, status: 'ISSUED' },
      }),
      this.getMyAttendance(actor, {}),
      this.prisma.announcement.count({
        where: {
          status: 'PUBLISHED',
          audienceType: { in: ['ALL', 'STUDENT'] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
      }),
    ]);

    return {
      enrolledCoursesCount: enrollments,
      overallAttendanceRatePercent: attendanceOverview.overallRatePercent,
      publishedAssessmentsCount,
      publishedResultsCount,
      unreadNotificationsCount,
      activeAnnouncementsCount,
      issuedCertificatesCount,
      currentProgramNameEn: student?.currentProgram?.nameEn ?? null,
      currentProgramNameAm: student?.currentProgram?.nameAm ?? null,
      currentLevelNameEn: student?.currentAcademicLevel?.nameEn ?? null,
      currentLevelNameAm: student?.currentAcademicLevel?.nameAm ?? null,
      currentClassGroupNameEn: student?.currentClassGroup?.nameEn ?? null,
      currentClassGroupNameAm: student?.currentClassGroup?.nameAm ?? null,
    };
  }

  async getMyCourses(
    actor: AuthenticatedUser,
    query: PaginationQueryDto,
  ): Promise<PaginatedResponse<StudentEnrolledCourseDto>> {
    const profile = this.requireStudentProfile(actor);

    const { skip, take } = getPaginationParams(query);
    const where = { studentId: profile.id };

    const [enrollments, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where,
        include: {
          courseOffering: {
            include: {
              course: true,
              semester: { include: { academicYear: { select: { nameEn: true, nameAm: true } } } },
              classGroup: { select: { nameEn: true, nameAm: true } },
              teacherAssignments: {
                where: { isActive: true },
                include: {
                  teacher: {
                    select: {
                      titleEn: true,
                      titleAm: true,
                      firstNameEn: true,
                      lastNameEn: true,
                      firstNameAm: true,
                      lastNameAm: true,
                    },
                  },
                },
              },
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
      enrollments.map((e) => {
        const off = e.courseOffering;
        const semMaybe = off.semester as {
          nameEn: string;
          nameAm: string;
          academicYear?: { nameEn: string; nameAm: string };
        };
        const classGroupMaybe = off.classGroup as { nameEn: string; nameAm: string } | undefined;
        const assignmentsMaybe = off.teacherAssignments as
          | Array<{
              teacher: {
                titleEn: string | null;
                titleAm: string | null;
                firstNameEn: string;
                lastNameEn: string;
                firstNameAm: string;
                lastNameAm: string;
              };
            }>
          | undefined;
        const assignments = assignmentsMaybe ?? [];
        return {
          enrollmentId: e.id,
          offeringId: off.id,
          courseCode: off.course.code,
          courseTitleEn: off.course.titleEn,
          courseTitleAm: off.course.titleAm,
          creditHours: off.course.creditHours ? off.course.creditHours.toString() : null,
          academicYearNameEn: semMaybe.academicYear?.nameEn,
          academicYearNameAm: semMaybe.academicYear?.nameAm,
          semesterNameEn: semMaybe.nameEn,
          semesterNameAm: semMaybe.nameAm,
          classGroupNameEn: classGroupMaybe?.nameEn,
          classGroupNameAm: classGroupMaybe?.nameAm,
          sectionCode: off.sectionCode,
          teacherNamesEn: assignments.map((a) =>
            formatTeacherDisplayName(
              a.teacher.titleEn,
              a.teacher.firstNameEn,
              a.teacher.lastNameEn,
            ),
          ),
          teacherNamesAm: assignments.map((a) =>
            formatTeacherDisplayName(
              a.teacher.titleAm,
              a.teacher.firstNameAm,
              a.teacher.lastNameAm,
            ),
          ),
          status: e.status,
        };
      }),
      total,
      query,
    );
  }

  async getMyAttendance(
    actor: AuthenticatedUser,
    query: { courseOfferingId?: string },
  ): Promise<StudentAttendanceOverviewDto> {
    const profile = this.requireStudentProfile(actor);

    const enrollments = await this.prisma.enrollment.findMany({
      where: {
        studentId: profile.id,
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
      },
      include: {
        courseOffering: {
          include: {
            course: { select: { code: true, titleEn: true, titleAm: true } },
            _count: { select: { attendanceSessions: true } },
          },
        },
        attendanceRecords: {
          include: {
            attendanceSession: {
              select: { sessionDate: true, sessionNumber: true, topicEn: true, topicAm: true },
            },
          },
          orderBy: [
            { attendanceSession: { sessionDate: 'desc' } },
            { attendanceSession: { sessionNumber: 'desc' } },
          ],
        },
      },
      orderBy: { enrolledAt: 'desc' },
    });

    let totalSessionsAcrossAll = 0;
    let totalPresentAcrossAll = 0;
    const records: StudentAttendanceRecordDto[] = [];

    const courseSummaries: StudentCourseAttendanceSummaryDto[] = enrollments.map((e) => {
      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;

      for (const rec of e.attendanceRecords) {
        if (rec.status === AttendanceStatus.PRESENT) presentCount++;
        else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
        else if (rec.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;

        records.push({
          id: rec.id,
          courseOfferingId: e.courseOfferingId,
          courseCode: e.courseOffering.course.code,
          courseTitleEn: e.courseOffering.course.titleEn,
          courseTitleAm: e.courseOffering.course.titleAm,
          sessionDate: rec.attendanceSession.sessionDate.toISOString(),
          sessionNumber: rec.attendanceSession.sessionNumber,
          topicEn: rec.attendanceSession.topicEn,
          topicAm: rec.attendanceSession.topicAm,
          status: rec.status,
          remarks: rec.remarks,
        });
      }

      const totalSessions = Math.max(
        e.attendanceRecords.length,
        e.courseOffering._count.attendanceSessions,
      );
      totalSessionsAcrossAll += totalSessions;
      totalPresentAcrossAll += presentCount;

      const attendanceRatePercent =
        totalSessions > 0 ? Math.round((presentCount / totalSessions) * 1000) / 10 : 0;

      return {
        enrollmentId: e.id,
        courseOfferingId: e.courseOfferingId,
        courseCode: e.courseOffering.course.code,
        courseTitleEn: e.courseOffering.course.titleEn,
        courseTitleAm: e.courseOffering.course.titleAm,
        sectionCode: e.courseOffering.sectionCode,
        totalSessions,
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
        attendanceRatePercent,
      };
    });

    records.sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));

    return {
      overallRatePercent:
        totalSessionsAcrossAll > 0
          ? Math.round((totalPresentAcrossAll / totalSessionsAcrossAll) * 1000) / 10
          : null,
      courseSummaries,
      records,
    };
  }

  async getMyAssessments(
    actor: AuthenticatedUser,
    query: StudentOfferingFilterQueryDto,
  ): Promise<StudentAssessmentItemDto[]> {
    const profile = this.requireStudentProfile(actor);

    const assessments = await this.prisma.assessment.findMany({
      where: {
        isPublishedToStudents: true,
        ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
        courseOffering: {
          enrollments: {
            some: {
              studentId: profile.id,
              status: { in: ['ENROLLED', 'COMPLETED'] },
            },
          },
        },
      },
      include: {
        courseOffering: {
          select: {
            id: true,
            course: { select: { code: true, titleEn: true, titleAm: true } },
          },
        },
        category: { select: { code: true, nameEn: true, nameAm: true } },
        marks: {
          where: { enrollment: { studentId: profile.id } },
          select: { status: true, rawScore: true, remarks: true },
          take: 1,
        },
      },
      orderBy: [{ assessmentDate: 'desc' }, { sequenceOrder: 'asc' }, { createdAt: 'desc' }],
    });

    return assessments.map((a) => {
      const ownMark = a.marks[0] ?? null;
      return {
        assessmentId: a.id,
        courseOfferingId: a.courseOfferingId,
        courseCode: a.courseOffering.course.code,
        courseTitleEn: a.courseOffering.course.titleEn,
        courseTitleAm: a.courseOffering.course.titleAm,
        categoryCode: a.category.code,
        categoryNameEn: a.category.nameEn,
        categoryNameAm: a.category.nameAm,
        titleEn: a.titleEn,
        titleAm: a.titleAm,
        maxScore: a.maxScore.toString(),
        assessmentDate: a.assessmentDate ? a.assessmentDate.toISOString() : null,
        dueDate: a.dueDate ? a.dueDate.toISOString() : null,
        markStatus: ownMark?.status ?? null,
        rawScore:
          ownMark?.rawScore !== null && ownMark?.rawScore !== undefined
            ? ownMark.rawScore.toString()
            : null,
        remarks: ownMark?.remarks ?? null,
      };
    });
  }

  async getMyResults(actor: AuthenticatedUser): Promise<StudentPublishedResultDto[]> {
    const profile = this.requireStudentProfile(actor);

    const published = await this.prisma.courseResult.findMany({
      where: {
        status: 'PUBLISHED',
        enrollment: { studentId: profile.id },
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

  async getMyAcademicHistory(actor: AuthenticatedUser): Promise<StudentAcademicHistoryResponseDto> {
    const profile = this.requireStudentProfile(actor);

    const [historyRows, publishedResults] = await Promise.all([
      this.prisma.studentAcademicHistory.findMany({
        where: { studentId: profile.id },
        include: {
          academicYear: { select: { code: true, nameEn: true, nameAm: true } },
          semester: { select: { nameEn: true, nameAm: true } },
          program: { select: { nameEn: true, nameAm: true } },
          academicLevel: { select: { nameEn: true, nameAm: true } },
          classGroup: { select: { nameEn: true, nameAm: true } },
        },
        orderBy: [{ effectiveDate: 'desc' }, { createdAt: 'desc' }],
      }),
      this.getMyResults(actor),
    ]);

    return {
      history: historyRows.map((h) => ({
        id: h.id,
        academicYearCode: h.academicYear.code,
        academicYearNameEn: h.academicYear.nameEn,
        academicYearNameAm: h.academicYear.nameAm,
        semesterNameEn: h.semester?.nameEn ?? null,
        semesterNameAm: h.semester?.nameAm ?? null,
        programNameEn: h.program.nameEn,
        programNameAm: h.program.nameAm,
        academicLevelNameEn: h.academicLevel.nameEn,
        academicLevelNameAm: h.academicLevel.nameAm,
        classGroupNameEn: h.classGroup?.nameEn ?? null,
        classGroupNameAm: h.classGroup?.nameAm ?? null,
        actionType: h.actionType,
        status: h.status,
        effectiveDate: h.effectiveDate.toISOString(),
        remarks: h.remarks,
      })),
      publishedResults,
    };
  }

  async getMyTranscript(actor: AuthenticatedUser): Promise<StudentTranscriptResponseDto> {
    const profile = this.requireStudentProfile(actor);

    const [student, published] = await Promise.all([
      this.getStudentById(actor, profile.id),
      this.prisma.courseResult.findMany({
        where: {
          status: 'PUBLISHED',
          enrollment: { studentId: profile.id },
        },
        include: {
          courseOffering: {
            select: {
              sectionCode: true,
              course: {
                select: { code: true, titleEn: true, titleAm: true, creditHours: true },
              },
              semester: {
                select: {
                  code: true,
                  nameEn: true,
                  nameAm: true,
                  sequenceOrder: true,
                  academicYear: {
                    select: { code: true, nameEn: true, nameAm: true, startDate: true },
                  },
                },
              },
            },
          },
        },
        orderBy: [
          { courseOffering: { semester: { academicYear: { startDate: 'asc' } } } },
          { courseOffering: { semester: { sequenceOrder: 'asc' } } },
          { courseOffering: { course: { code: 'asc' } } },
        ],
      }),
    ]);

    const termMap = new Map<
      string,
      {
        academicYearCode: string;
        academicYearNameEn: string;
        academicYearNameAm: string;
        semesterCode: string;
        semesterNameEn: string;
        semesterNameAm: string;
        courses: StudentTranscriptCourseDto[];
      }
    >();

    let cumulativeScoreSum = new Decimal(0);
    let cumulativeGpaSum = new Decimal(0);
    let cumulativeGpaCount = 0;
    let passedCount = 0;

    for (const r of published) {
      const sem = r.courseOffering.semester;
      const ay = sem.academicYear;
      const termKey = `${ay.code}::${sem.code}`;

      let term = termMap.get(termKey);
      if (!term) {
        term = {
          academicYearCode: ay.code,
          academicYearNameEn: ay.nameEn,
          academicYearNameAm: ay.nameAm,
          semesterCode: sem.code,
          semesterNameEn: sem.nameEn,
          semesterNameAm: sem.nameAm,
          courses: [],
        };
        termMap.set(termKey, term);
      }

      const courseItem: StudentTranscriptCourseDto = {
        courseResultId: r.id,
        courseCode: r.courseOffering.course.code,
        courseTitleEn: r.courseOffering.course.titleEn,
        courseTitleAm: r.courseOffering.course.titleAm,
        creditHours: r.courseOffering.course.creditHours
          ? r.courseOffering.course.creditHours.toString()
          : null,
        sectionCode: r.courseOffering.sectionCode,
        finalNumericScore: r.finalNumericScore.toString(),
        letterGrade: r.letterGrade,
        gradePoints: r.gradePoints ? r.gradePoints.toString() : null,
        isPassed: r.isPassed,
        publishedAt: r.publishedAt ? r.publishedAt.toISOString() : null,
        revisionNumber: r.revisionNumber,
      };
      term.courses.push(courseItem);

      cumulativeScoreSum = cumulativeScoreSum.plus(new Decimal(r.finalNumericScore.toString()));
      if (r.gradePoints !== null) {
        cumulativeGpaSum = cumulativeGpaSum.plus(new Decimal(r.gradePoints.toString()));
        cumulativeGpaCount++;
      }
      if (r.isPassed) passedCount++;
    }

    const terms: StudentTranscriptTermDto[] = Array.from(termMap.values()).map((term) => {
      let scoreSum = new Decimal(0);
      let gpaSum = new Decimal(0);
      let gpaCount = 0;
      for (const c of term.courses) {
        scoreSum = scoreSum.plus(new Decimal(c.finalNumericScore));
        if (c.gradePoints !== null) {
          gpaSum = gpaSum.plus(new Decimal(c.gradePoints));
          gpaCount++;
        }
      }
      return {
        ...term,
        termAverageScore:
          term.courses.length > 0 ? scoreSum.div(term.courses.length).toFixed(2) : '0.00',
        termGpa: gpaCount > 0 ? gpaSum.div(gpaCount).toFixed(2) : null,
      };
    });

    const middleEn = student.middleNameEn ? ` ${student.middleNameEn}` : '';
    const middleAm = student.middleNameAm ? ` ${student.middleNameAm}` : '';

    return {
      institutionNameEn: 'Enda Eyesus Gibi Gubae eStudent',
      institutionNameAm: 'እንዳ ኢየሱስ ግቢ ጉባኤ eStudent',
      generatedAt: new Date().toISOString(),
      student: {
        studentCode: student.studentCode,
        fullNameEn: `${student.firstNameEn}${middleEn} ${student.lastNameEn}`,
        fullNameAm: `${student.firstNameAm}${middleAm} ${student.lastNameAm}`,
        programNameEn: student.currentProgram?.nameEn ?? null,
        programNameAm: student.currentProgram?.nameAm ?? null,
        levelNameEn: student.currentAcademicLevel?.nameEn ?? null,
        levelNameAm: student.currentAcademicLevel?.nameAm ?? null,
        admissionDate: student.admissionDate.toISOString(),
        enrollmentStatus: student.enrollmentStatus,
      },
      terms,
      totalPublishedCourses: published.length,
      passedCoursesCount: passedCount,
      cumulativeAverageScore:
        published.length > 0 ? cumulativeScoreSum.div(published.length).toFixed(2) : null,
      cumulativeGpa:
        cumulativeGpaCount > 0 ? cumulativeGpaSum.div(cumulativeGpaCount).toFixed(2) : null,
    };
  }

  async getMyCertificates(actor: AuthenticatedUser): Promise<StudentCertificateDto[]> {
    const profile = this.requireStudentProfile(actor);

    const rows = await this.prisma.certificate.findMany({
      where: { studentId: profile.id },
      include: {
        template: {
          select: {
            code: true,
            nameEn: true,
            nameAm: true,
            templateType: true,
            headerTextEn: true,
            headerTextAm: true,
            bodyTemplateEn: true,
            bodyTemplateAm: true,
            signatoryTitleEn: true,
            signatoryTitleAm: true,
          },
        },
        program: { select: { nameEn: true, nameAm: true } },
        academicLevel: { select: { nameEn: true, nameAm: true } },
        courseOffering: {
          select: { course: { select: { titleEn: true, titleAm: true } } },
        },
      },
      orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
    });

    return rows.map((cert) => ({
      id: cert.id,
      certificateNumber: cert.certificateNumber,
      verificationToken: cert.verificationToken,
      templateCode: cert.template.code,
      templateNameEn: cert.template.nameEn,
      templateNameAm: cert.template.nameAm,
      templateType: cert.template.templateType,
      headerTextEn: cert.template.headerTextEn,
      headerTextAm: cert.template.headerTextAm,
      bodyTextEn: cert.template.bodyTemplateEn,
      bodyTextAm: cert.template.bodyTemplateAm,
      signatoryTitleEn: cert.template.signatoryTitleEn,
      signatoryTitleAm: cert.template.signatoryTitleAm,
      programNameEn: cert.program?.nameEn ?? null,
      programNameAm: cert.program?.nameAm ?? null,
      levelNameEn: cert.academicLevel?.nameEn ?? null,
      levelNameAm: cert.academicLevel?.nameAm ?? null,
      courseTitleEn: cert.courseOffering?.course.titleEn ?? null,
      courseTitleAm: cert.courseOffering?.course.titleAm ?? null,
      issueDate: cert.issueDate.toISOString(),
      status: cert.status,
      revokedAt: cert.revokedAt ? cert.revokedAt.toISOString() : null,
      revokedReason: cert.revokedReason,
    }));
  }
}

@ApiTags('Student Self-Service')
@ApiBearerAuth()
@Controller()
export class StudentAccessController {
  constructor(
    private readonly studentAccessService: StudentAccessService,
    private readonly certificatesService: CertificatesService,
  ) {}

  @Roles('STUDENT')
  @Get('me/dashboard')
  @ApiOperation({ summary: 'Get authenticated student portal dashboard summary' })
  getMyDashboard(@CurrentUser() user: AuthenticatedUser): Promise<StudentDashboardSummaryDto> {
    return this.studentAccessService.getMyDashboard(user);
  }

  @Roles('STUDENT')
  @Get('me/profile')
  @ApiOperation({ summary: 'Get authenticated student own profile' })
  getMyProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.studentAccessService.getMyProfile(user);
  }

  @Roles('STUDENT')
  @Patch('me/profile')
  @ApiOperation({
    summary: 'Update authenticated student campus, service division, and emergency contact details',
  })
  updateMyProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateMyStudentProfileDto) {
    return this.studentAccessService.updateMyProfile(user, dto);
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
  @Get('me/attendance')
  @ApiOperation({ summary: 'Get student own attendance summaries and chronological records' })
  getMyAttendance(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: StudentOfferingFilterQueryDto,
  ): Promise<StudentAttendanceOverviewDto> {
    return this.studentAccessService.getMyAttendance(user, query);
  }

  @Roles('STUDENT')
  @Get('me/assessments')
  @ApiOperation({
    summary: 'List published assessments and own marks for enrolled offerings',
  })
  getMyAssessments(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: StudentOfferingFilterQueryDto,
  ): Promise<StudentAssessmentItemDto[]> {
    return this.studentAccessService.getMyAssessments(user, query);
  }

  @Roles('STUDENT')
  @Get('me/results')
  @ApiOperation({ summary: 'List ONLY officially PUBLISHED course results for the student' })
  getMyResults(@CurrentUser() user: AuthenticatedUser): Promise<StudentPublishedResultDto[]> {
    return this.studentAccessService.getMyResults(user);
  }

  @Roles('STUDENT')
  @Get('me/academic-history')
  @ApiOperation({
    summary: 'Get student academic placement history alongside officially published results',
  })
  getMyAcademicHistory(
    @CurrentUser() user: AuthenticatedUser,
  ): Promise<StudentAcademicHistoryResponseDto> {
    return this.studentAccessService.getMyAcademicHistory(user);
  }

  @Roles('STUDENT')
  @Get('me/transcript')
  @ApiOperation({
    summary: 'Generate structured official transcript strictly from PUBLISHED results',
  })
  getMyTranscript(@CurrentUser() user: AuthenticatedUser): Promise<StudentTranscriptResponseDto> {
    return this.studentAccessService.getMyTranscript(user);
  }

  @Roles('STUDENT')
  @Get('me/transcript/pdf')
  @ApiOperation({ summary: 'Download official student transcript PDF from PUBLISHED results' })
  async getMyTranscriptPdf(
    @CurrentUser() user: AuthenticatedUser,
    @Res() res: Response,
  ): Promise<void> {
    const transcript = await this.studentAccessService.getMyTranscript(user);
    const pdfBuffer = await renderTranscriptPdfBuffer(transcript);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="transcript-${transcript.student.studentCode}.pdf"`,
    );
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdfBuffer);
  }

  @Roles('STUDENT')
  @Get('me/certificates')
  @ApiOperation({ summary: 'List certificates issued to the authenticated student' })
  getMyCertificates(@CurrentUser() user: AuthenticatedUser): Promise<StudentCertificateDto[]> {
    return this.studentAccessService.getMyCertificates(user);
  }

  @Roles('STUDENT')
  @Get('me/certificates/:id/pdf')
  @ApiOperation({ summary: 'Download own issued certificate PDF' })
  async getMyCertificatePdf(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ): Promise<void> {
    const { filename, buffer } = await this.certificatesService.renderCertificatePdfForActor(
      user,
      id,
    );
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  }
}

@Module({
  imports: [CertificatesModule],
  controllers: [StudentAccessController],
  providers: [StudentAccessService],
  exports: [StudentAccessService],
})
export class StudentAccessModule {}
