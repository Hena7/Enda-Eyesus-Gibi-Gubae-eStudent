import type {
  CalculationBreakdownDto,
  CourseResultDto,
  FrozenMarkItemDto,
  OfferingResultsOverviewDto,
  PaginatedResponse,
  ResultRevisionDto,
  ResultSubmissionDetailDto,
  ResultSubmissionItemDto,
  ResultSubmissionSummaryDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  CourseResultStatus,
  GradingScopeType,
  MarkStatus,
  NotificationType,
  PolicyVersionStatus,
  Prisma,
  SubmissionStatus,
} from '@prisma/client';
import Decimal from 'decimal.js';
import { createHash } from 'node:crypto';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { calculateStudentCourseScore } from '../grading/grading-calculator';
import { GradingService, type VersionWithRelations } from '../grading/grading.service';
import { OfferingScopeService } from '../teacher-operations/offering-scope.service';
import type {
  CreateResultRevisionDto,
  ListSubmissionsQueryDto,
  RejectSubmissionDto,
} from './results.dto';

const VERSION_INCLUDE = {
  policy: {
    select: {
      id: true,
      code: true,
      nameEn: true,
      nameAm: true,
    },
  },
  assessmentWeights: {
    include: {
      category: { select: { code: true, nameEn: true, nameAm: true } },
    },
    orderBy: { category: { code: 'asc' as const } },
  },
  gradeScales: {
    orderBy: { sequenceOrder: 'asc' as const },
  },
} as const;

const SUBMISSION_SUMMARY_INCLUDE = {
  courseOffering: {
    select: {
      sectionCode: true,
      course: { select: { code: true, titleEn: true, titleAm: true } },
      semester: { select: { nameEn: true, nameAm: true } },
    },
  },
  gradingPolicyVersion: {
    select: {
      version: true,
      policy: { select: { code: true } },
    },
  },
  submittedByTeacher: {
    select: {
      firstNameEn: true,
      lastNameEn: true,
      firstNameAm: true,
      lastNameAm: true,
    },
  },
  _count: {
    select: { items: true },
  },
} as const;

type CourseResultWithStudent = Prisma.CourseResultGetPayload<{
  include: {
    enrollment: {
      select: {
        studentId: true;
        student: {
          select: {
            studentCode: true;
            firstNameEn: true;
            lastNameEn: true;
            firstNameAm: true;
            lastNameAm: true;
          };
        };
      };
    };
  };
}>;

type SubmissionWithSummary = Prisma.ResultSubmissionGetPayload<{
  include: typeof SUBMISSION_SUMMARY_INCLUDE;
}>;

interface SnapshotHashEntry {
  enrollmentId: string;
  finalNumericScore: string;
  letterGrade: string;
  isPassed: boolean;
  frozenAssessmentMarks: Array<{
    assessmentId: string;
    status: MarkStatus;
    rawScore: string | null;
    maxScore: string;
    version: number;
  }>;
}

function computeCanonicalSnapshotHash(entries: SnapshotHashEntry[]): string {
  const canonical = [...entries]
    .sort((a, b) => a.enrollmentId.localeCompare(b.enrollmentId))
    .map((item) => ({
      enrollmentId: item.enrollmentId,
      finalNumericScore: new Decimal(item.finalNumericScore).toFixed(2),
      letterGrade: item.letterGrade,
      isPassed: item.isPassed,
      frozenAssessmentMarks: [...item.frozenAssessmentMarks]
        .sort((x, y) => x.assessmentId.localeCompare(y.assessmentId))
        .map((m) => ({
          assessmentId: m.assessmentId,
          status: m.status,
          rawScore: m.rawScore !== null ? new Decimal(m.rawScore).toFixed(2) : null,
          maxScore: new Decimal(m.maxScore).toFixed(2),
          version: m.version,
        })),
    }));

  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

@Injectable()
export class ResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly scopeService: OfferingScopeService,
    private readonly gradingService: GradingService,
  ) {}

  private toCourseResultDto(row: CourseResultWithStudent): CourseResultDto {
    const st = row.enrollment.student;
    return {
      id: row.id,
      enrollmentId: row.enrollmentId,
      studentId: row.enrollment.studentId,
      studentCode: st.studentCode,
      studentNameEn: `${st.firstNameEn} ${st.lastNameEn}`,
      studentNameAm: `${st.firstNameAm} ${st.lastNameAm}`,
      courseOfferingId: row.courseOfferingId,
      gradingPolicyVersionId: row.gradingPolicyVersionId,
      latestSubmissionId: row.latestSubmissionId,
      status: row.status,
      attendancePercentage: row.attendancePercentage ? row.attendancePercentage.toString() : null,
      attendanceScore: row.attendanceScore ? row.attendanceScore.toString() : null,
      weightedAssessmentScore: row.weightedAssessmentScore.toString(),
      finalNumericScore: row.finalNumericScore.toString(),
      letterGrade: row.letterGrade,
      gradePoints: row.gradePoints ? row.gradePoints.toString() : null,
      isPassed: row.isPassed,
      calculationBreakdownJson: row.calculationBreakdownJson as unknown as CalculationBreakdownDto,
      isLocked: row.isLocked,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      revisionNumber: row.revisionNumber,
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toSubmissionSummaryDto(row: SubmissionWithSummary): ResultSubmissionSummaryDto {
    return {
      id: row.id,
      courseOfferingId: row.courseOfferingId,
      courseCode: row.courseOffering.course.code,
      courseTitleEn: row.courseOffering.course.titleEn,
      courseTitleAm: row.courseOffering.course.titleAm,
      semesterNameEn: row.courseOffering.semester.nameEn,
      semesterNameAm: row.courseOffering.semester.nameAm,
      sectionCode: row.courseOffering.sectionCode,
      gradingPolicyVersionId: row.gradingPolicyVersionId,
      policyCode: row.gradingPolicyVersion.policy.code,
      policyVersionNumber: row.gradingPolicyVersion.version,
      submissionNumber: row.submissionNumber,
      status: row.status,
      submittedByTeacherId: row.submittedByTeacherId,
      submittedByTeacherNameEn: row.submittedByTeacher
        ? `${row.submittedByTeacher.firstNameEn} ${row.submittedByTeacher.lastNameEn}`
        : null,
      submittedByTeacherNameAm: row.submittedByTeacher
        ? `${row.submittedByTeacher.firstNameAm} ${row.submittedByTeacher.lastNameAm}`
        : null,
      submittedAt: row.submittedAt ? row.submittedAt.toISOString() : null,
      reviewedByAdminId: row.reviewedByAdminId,
      reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
      rejectionReason: row.rejectionReason,
      approvedAt: row.approvedAt ? row.approvedAt.toISOString() : null,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      snapshotHash: row.snapshotHash,
      itemsCount: row._count.items,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private toRevisionDto(
    row: Prisma.ResultRevisionGetPayload<Record<string, never>>,
  ): ResultRevisionDto {
    return {
      id: row.id,
      courseResultId: row.courseResultId,
      enrollmentId: row.enrollmentId,
      revisionNumber: row.revisionNumber,
      gradingPolicyVersionId: row.gradingPolicyVersionId,
      previousScore: row.previousScore ? row.previousScore.toString() : null,
      newScore: row.newScore.toString(),
      previousLetterGrade: row.previousLetterGrade,
      newLetterGrade: row.newLetterGrade,
      previousIsPassed: row.previousIsPassed,
      newIsPassed: row.newIsPassed,
      reason: row.reason,
      requestedById: row.requestedById,
      approvedById: row.approvedById,
      createdAt: row.createdAt.toISOString(),
    };
  }

  private async resolvePolicyVersionForOffering(
    tx: Prisma.TransactionClient | PrismaService,
    offeringId: string,
  ): Promise<VersionWithRelations | null> {
    const offering = await tx.courseOffering.findUnique({
      where: { id: offeringId },
      select: {
        id: true,
        courseId: true,
        gradingPolicyVersionId: true,
        classGroup: { select: { programId: true } },
      },
    });
    if (!offering) throw new NotFoundException('Course offering not found.');

    if (offering.gradingPolicyVersionId) {
      const pinned = await tx.gradingPolicyVersion.findUnique({
        where: { id: offering.gradingPolicyVersionId },
        include: VERSION_INCLUDE,
      });
      if (pinned) return pinned;
    }

    const candidates = await tx.gradingPolicyVersion.findMany({
      where: {
        status: PolicyVersionStatus.ACTIVE,
        policy: { isActive: true },
      },
      include: {
        ...VERSION_INCLUDE,
        policy: {
          select: {
            id: true,
            code: true,
            nameEn: true,
            nameAm: true,
            scopeType: true,
            courseId: true,
            programId: true,
          },
        },
      },
      orderBy: { activatedAt: 'desc' },
    });

    const courseMatch = candidates.find(
      (v) =>
        v.policy.scopeType === GradingScopeType.COURSE && v.policy.courseId === offering.courseId,
    );
    if (courseMatch) return courseMatch;

    const programMatch = candidates.find(
      (v) =>
        v.policy.scopeType === GradingScopeType.PROGRAM &&
        v.policy.programId === offering.classGroup.programId,
    );
    if (programMatch) return programMatch;

    return candidates.find((v) => v.policy.scopeType === GradingScopeType.INSTITUTION) ?? null;
  }

  private async buildOfferingCalculations(
    tx: Prisma.TransactionClient | PrismaService,
    offeringId: string,
    policyVersion: VersionWithRelations,
  ) {
    const policyConfig = this.gradingService.toPolicyConfigInput(policyVersion);

    const [enrollments, assessments] = await Promise.all([
      tx.enrollment.findMany({
        where: { courseOfferingId: offeringId, status: 'ENROLLED' },
        include: {
          student: {
            select: {
              id: true,
              userId: true,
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
            select: { assessmentId: true, status: true, rawScore: true, version: true },
          },
        },
        orderBy: [{ student: { studentCode: 'asc' } }],
      }),
      tx.assessment.findMany({
        where: { courseOfferingId: offeringId },
        include: { category: { select: { code: true } } },
        orderBy: [{ sequenceOrder: 'asc' }, { id: 'asc' }],
      }),
    ]);

    return enrollments.map((enr) => {
      const markMap = new Map(enr.assessmentMarks.map((m) => [m.assessmentId, m]));

      const studentAssessments = assessments.map((a) => {
        const m = markMap.get(a.id);
        return {
          assessmentId: a.id,
          categoryId: a.categoryId,
          maxScore: a.maxScore.toString(),
          status: m?.status ?? MarkStatus.MISSING,
          rawScore:
            m?.rawScore !== null && m?.rawScore !== undefined ? m.rawScore.toString() : null,
        };
      });

      const frozenMarks: FrozenMarkItemDto[] = [...assessments]
        .sort((x, y) => x.id.localeCompare(y.id))
        .map((a) => {
          const m = markMap.get(a.id);
          return {
            assessmentId: a.id,
            titleEn: a.titleEn,
            titleAm: a.titleAm,
            categoryCode: a.category.code,
            maxScore: a.maxScore.toString(),
            rawScore:
              m?.rawScore !== null && m?.rawScore !== undefined ? m.rawScore.toString() : null,
            status: m?.status ?? MarkStatus.MISSING,
            version: m?.version ?? 0,
          };
        });

      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      for (const rec of enr.attendanceRecords) {
        if (rec.status === AttendanceStatus.PRESENT) presentCount++;
        else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
        else if (rec.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;
      }

      const breakdown = calculateStudentCourseScore(policyConfig, studentAssessments, {
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
      });

      return {
        enrollment: enr,
        frozenMarks,
        breakdown,
      };
    });
  }

  async getOfferingOverview(
    actor: AuthenticatedUser,
    offeringId: string,
  ): Promise<OfferingResultsOverviewDto> {
    const { offering } = await this.scopeService.verifyOfferingAccess(actor, offeringId);
    const resolvedPolicy = await this.resolvePolicyVersionForOffering(this.prisma, offeringId);

    const [submissions, results, revisions] = await Promise.all([
      this.prisma.resultSubmission.findMany({
        where: { courseOfferingId: offeringId },
        include: SUBMISSION_SUMMARY_INCLUDE,
        orderBy: { submissionNumber: 'desc' },
      }),
      this.prisma.courseResult.findMany({
        where: { courseOfferingId: offeringId },
        include: {
          enrollment: {
            select: {
              studentId: true,
              student: {
                select: {
                  studentCode: true,
                  firstNameEn: true,
                  lastNameEn: true,
                  firstNameAm: true,
                  lastNameAm: true,
                },
              },
            },
          },
        },
        orderBy: [{ enrollment: { student: { studentCode: 'asc' } } }],
      }),
      this.prisma.resultRevision.findMany({
        where: { courseResult: { courseOfferingId: offeringId } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const submissionDtos = submissions.map((s) => this.toSubmissionSummaryDto(s));

    return {
      offeringId: offering.id,
      courseCode: offering.course.code,
      courseTitleEn: offering.course.titleEn,
      courseTitleAm: offering.course.titleAm,
      resolvedPolicyVersionId: resolvedPolicy?.id ?? null,
      resolvedPolicyCode: resolvedPolicy?.policy.code ?? null,
      resolvedPolicyVersionNumber: resolvedPolicy?.version ?? null,
      latestSubmission: submissionDtos[0] ?? null,
      submissions: submissionDtos,
      results: results.map((r) => this.toCourseResultDto(r)),
      revisions: revisions.map((rev) => this.toRevisionDto(rev)),
    };
  }

  async calculatePreview(
    actor: AuthenticatedUser,
    offeringId: string,
  ): Promise<OfferingResultsOverviewDto> {
    await this.scopeService.verifyOfferingAccess(actor, offeringId);

    const activeLock = await this.prisma.resultSubmission.findFirst({
      where: {
        courseOfferingId: offeringId,
        status: {
          in: [SubmissionStatus.SUBMITTED, SubmissionStatus.APPROVED, SubmissionStatus.PUBLISHED],
        },
      },
      select: { status: true },
    });
    if (activeLock) {
      throw new ConflictException(
        `Cannot calculate draft preview while offering submission status is ${activeLock.status}.`,
      );
    }

    const policyVersion = await this.resolvePolicyVersionForOffering(this.prisma, offeringId);
    if (!policyVersion) {
      throw new BadRequestException(
        'No ACTIVE grading policy version found for this offering, program, or institution.',
      );
    }

    const calculations = await this.buildOfferingCalculations(
      this.prisma,
      offeringId,
      policyVersion,
    );
    if (calculations.length === 0) {
      throw new BadRequestException('Course offering has no active enrolled students.');
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of calculations) {
        const b = item.breakdown;
        const existing = await tx.courseResult.findUnique({
          where: { enrollmentId: item.enrollment.id },
        });
        const commonData = {
          gradingPolicyVersionId: policyVersion.id,
          status: CourseResultStatus.DRAFT,
          attendancePercentage:
            b.attendancePercentage !== null ? new Prisma.Decimal(b.attendancePercentage) : null,
          attendanceScore:
            b.attendanceScore !== null ? new Prisma.Decimal(b.attendanceScore) : null,
          weightedAssessmentScore: new Prisma.Decimal(b.weightedAssessmentScore),
          finalNumericScore: new Prisma.Decimal(b.finalNumericScore),
          letterGrade: b.letterGrade,
          gradePoints: b.gradePoints !== null ? new Prisma.Decimal(b.gradePoints) : null,
          isPassed: b.isPassed,
          calculationBreakdownJson: b as unknown as Prisma.InputJsonValue,
          isLocked: false,
        };

        if (existing) {
          await tx.courseResult.update({
            where: { id: existing.id },
            data: { ...commonData, version: existing.version + 1 },
          });
        } else {
          await tx.courseResult.create({
            data: {
              ...commonData,
              enrollmentId: item.enrollment.id,
              courseOfferingId: offeringId,
            },
          });
        }
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'RESULTS_PREVIEW_CALCULATED',
          entityType: 'CourseOffering',
          entityId: offeringId,
          afterJson: {
            gradingPolicyVersionId: policyVersion.id,
            studentsCount: calculations.length,
          },
        },
        tx,
      );
    });

    return this.getOfferingOverview(actor, offeringId);
  }

  async submitOfferingResults(
    actor: AuthenticatedUser,
    offeringId: string,
  ): Promise<ResultSubmissionDetailDto> {
    const { actingTeacherId } = await this.scopeService.verifyOfferingAccess(actor, offeringId, {
      requireTeacherActorId: true,
    });

    try {
      const createdSubmissionId = await this.prisma.$transaction(async (tx) => {
        const activeSubmission = await tx.resultSubmission.findFirst({
          where: {
            courseOfferingId: offeringId,
            status: {
              in: [
                SubmissionStatus.SUBMITTED,
                SubmissionStatus.APPROVED,
                SubmissionStatus.PUBLISHED,
              ],
            },
          },
          select: { status: true },
        });
        if (activeSubmission) {
          throw new ConflictException(
            `Offering already has a ${activeSubmission.status} submission.`,
          );
        }

        const policyVersion = await this.resolvePolicyVersionForOffering(tx, offeringId);
        if (!policyVersion) {
          throw new BadRequestException(
            'No ACTIVE grading policy version found for this offering, program, or institution.',
          );
        }

        const calculations = await this.buildOfferingCalculations(tx, offeringId, policyVersion);
        if (calculations.length === 0) {
          throw new BadRequestException(
            'Cannot submit results for an offering with 0 enrolled students.',
          );
        }

        const incompleteEntry = calculations.find((c) => !c.breakdown.isComplete);
        if (incompleteEntry) {
          throw new BadRequestException(
            `Offering results are incomplete (${incompleteEntry.breakdown.warnings.join('; ') || 'missing required category assessments'}).`,
          );
        }

        // Freeze all assessments in this offering
        await tx.assessment.updateMany({
          where: { courseOfferingId: offeringId },
          data: { isLocked: true },
        });

        // Supersede any prior rejected or draft submissions
        await tx.resultSubmission.updateMany({
          where: {
            courseOfferingId: offeringId,
            status: { in: [SubmissionStatus.DRAFT, SubmissionStatus.REJECTED] },
          },
          data: { status: SubmissionStatus.SUPERSEDED },
        });

        const existingSubs = await tx.resultSubmission.findMany({
          where: { courseOfferingId: offeringId },
          select: { submissionNumber: true },
        });
        const maxSubNum = existingSubs.reduce((max, s) => Math.max(max, s.submissionNumber), 0);

        const snapshotHash = computeCanonicalSnapshotHash(
          calculations.map((c) => ({
            enrollmentId: c.enrollment.id,
            finalNumericScore: c.breakdown.finalNumericScore,
            letterGrade: c.breakdown.letterGrade,
            isPassed: c.breakdown.isPassed,
            frozenAssessmentMarks: c.frozenMarks.map((m) => ({
              assessmentId: m.assessmentId,
              status: m.status,
              rawScore: m.rawScore,
              maxScore: m.maxScore,
              version: m.version,
            })),
          })),
        );

        const submission = await tx.resultSubmission.create({
          data: {
            courseOfferingId: offeringId,
            gradingPolicyVersionId: policyVersion.id,
            submissionNumber: maxSubNum + 1,
            status: SubmissionStatus.SUBMITTED,
            submittedByTeacherId: actingTeacherId || null,
            submittedAt: new Date(),
            snapshotHash,
          },
        });

        for (const item of calculations) {
          const b = item.breakdown;
          const existingResult = await tx.courseResult.findUnique({
            where: { enrollmentId: item.enrollment.id },
          });

          const resultFields = {
            gradingPolicyVersionId: policyVersion.id,
            latestSubmissionId: submission.id,
            status: CourseResultStatus.SUBMITTED,
            attendancePercentage:
              b.attendancePercentage !== null ? new Prisma.Decimal(b.attendancePercentage) : null,
            attendanceScore:
              b.attendanceScore !== null ? new Prisma.Decimal(b.attendanceScore) : null,
            weightedAssessmentScore: new Prisma.Decimal(b.weightedAssessmentScore),
            finalNumericScore: new Prisma.Decimal(b.finalNumericScore),
            letterGrade: b.letterGrade,
            gradePoints: b.gradePoints !== null ? new Prisma.Decimal(b.gradePoints) : null,
            isPassed: b.isPassed,
            calculationBreakdownJson: b as unknown as Prisma.InputJsonValue,
            isLocked: true,
          };

          const courseResult = existingResult
            ? await tx.courseResult.update({
                where: { id: existingResult.id },
                data: { ...resultFields, version: existingResult.version + 1 },
              })
            : await tx.courseResult.create({
                data: {
                  ...resultFields,
                  enrollmentId: item.enrollment.id,
                  courseOfferingId: offeringId,
                },
              });

          await tx.resultSubmissionItem.create({
            data: {
              resultSubmissionId: submission.id,
              enrollmentId: item.enrollment.id,
              courseResultId: courseResult.id,
              frozenAssessmentMarksJson: item.frozenMarks as unknown as Prisma.InputJsonValue,
              attendancePercentage:
                b.attendancePercentage !== null ? new Prisma.Decimal(b.attendancePercentage) : null,
              finalNumericScore: new Prisma.Decimal(b.finalNumericScore),
              letterGrade: b.letterGrade,
              gradePoints: b.gradePoints !== null ? new Prisma.Decimal(b.gradePoints) : null,
              isPassed: b.isPassed,
              calculationBreakdownJson: b as unknown as Prisma.InputJsonValue,
            },
          });
        }

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'RESULT_SUBMISSION_SUBMITTED',
            entityType: 'ResultSubmission',
            entityId: submission.id,
            afterJson: {
              courseOfferingId: offeringId,
              submissionNumber: submission.submissionNumber,
              snapshotHash,
              itemsCount: calculations.length,
            },
          },
          tx,
        );

        return submission.id;
      });

      return await this.getSubmissionDetail(actor, createdSubmissionId);
    } catch (error) {
      rethrowPrismaConstraintError(
        error,
        'An active SUBMITTED or APPROVED submission already exists for this course offering.',
      );
    }
  }

  async listSubmissions(
    actor: AuthenticatedUser,
    query: ListSubmissionsQueryDto,
  ): Promise<PaginatedResponse<ResultSubmissionSummaryDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.ResultSubmissionWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.courseOfferingId ? { courseOfferingId: query.courseOfferingId } : {}),
      ...(actor.roleCode === 'TEACHER'
        ? {
            courseOffering: {
              teacherAssignments: {
                some: {
                  teacherId: actor.teacherProfile?.id ?? '00000000-0000-0000-0000-000000000000',
                  isActive: true,
                },
              },
            },
          }
        : {}),
      ...(query.search
        ? {
            courseOffering: {
              course: {
                OR: [
                  { code: { contains: query.search, mode: 'insensitive' } },
                  { titleEn: { contains: query.search, mode: 'insensitive' } },
                  { titleAm: { contains: query.search, mode: 'insensitive' } },
                ],
              },
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.resultSubmission.findMany({
        where,
        include: SUBMISSION_SUMMARY_INCLUDE,
        orderBy: [{ submittedAt: 'desc' }, { createdAt: 'desc' }],
        skip,
        take,
      }),
      this.prisma.resultSubmission.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toSubmissionSummaryDto(r)),
      total,
      query,
    );
  }

  async getSubmissionDetail(
    actor: AuthenticatedUser,
    submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    const submission = await this.prisma.resultSubmission.findUnique({
      where: { id: submissionId },
      include: {
        ...SUBMISSION_SUMMARY_INCLUDE,
        items: {
          include: {
            enrollment: {
              select: {
                student: {
                  select: {
                    studentCode: true,
                    firstNameEn: true,
                    lastNameEn: true,
                    firstNameAm: true,
                    lastNameAm: true,
                  },
                },
              },
            },
            courseResult: {
              select: {
                revisions: {
                  orderBy: { revisionNumber: 'desc' },
                },
              },
            },
          },
          orderBy: [{ enrollment: { student: { studentCode: 'asc' } } }],
        },
      },
    });
    if (!submission) throw new NotFoundException('Result submission not found.');

    await this.scopeService.verifyOfferingAccess(actor, submission.courseOfferingId);

    const items: ResultSubmissionItemDto[] = submission.items.map((item) => {
      const st = item.enrollment.student;
      return {
        id: item.id,
        resultSubmissionId: item.resultSubmissionId,
        enrollmentId: item.enrollmentId,
        courseResultId: item.courseResultId,
        studentCode: st.studentCode,
        studentNameEn: `${st.firstNameEn} ${st.lastNameEn}`,
        studentNameAm: `${st.firstNameAm} ${st.lastNameAm}`,
        frozenAssessmentMarks: item.frozenAssessmentMarksJson as unknown as FrozenMarkItemDto[],
        attendancePercentage: item.attendancePercentage
          ? item.attendancePercentage.toString()
          : null,
        finalNumericScore: item.finalNumericScore.toString(),
        letterGrade: item.letterGrade,
        gradePoints: item.gradePoints ? item.gradePoints.toString() : null,
        isPassed: item.isPassed,
        calculationBreakdownJson:
          item.calculationBreakdownJson as unknown as CalculationBreakdownDto,
        revisions: item.courseResult.revisions.map((r) => this.toRevisionDto(r)),
      };
    });

    return {
      submission: this.toSubmissionSummaryDto(submission),
      items,
    };
  }

  private async verifyStoredSnapshotIntegrity(
    tx: Prisma.TransactionClient,
    submissionId: string,
    expectedHash: string | null,
  ): Promise<void> {
    if (!expectedHash) {
      throw new ConflictException('Submission is missing integrity snapshotHash.');
    }
    const items = await tx.resultSubmissionItem.findMany({
      where: { resultSubmissionId: submissionId },
      orderBy: { enrollmentId: 'asc' },
    });
    const recomputed = computeCanonicalSnapshotHash(
      items.map((item) => ({
        enrollmentId: item.enrollmentId,
        finalNumericScore: item.finalNumericScore.toString(),
        letterGrade: item.letterGrade,
        isPassed: item.isPassed,
        frozenAssessmentMarks: item.frozenAssessmentMarksJson as unknown as FrozenMarkItemDto[],
      })),
    );
    if (recomputed !== expectedHash) {
      throw new ConflictException(
        'Submission snapshotHash integrity mismatch detected; review aborted.',
      );
    }
  }

  async approveSubmission(
    actor: AuthenticatedUser,
    submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    await this.prisma.$transaction(async (tx) => {
      const submission = await tx.resultSubmission.findUnique({ where: { id: submissionId } });
      if (!submission) throw new NotFoundException('Result submission not found.');
      if (submission.status !== SubmissionStatus.SUBMITTED) {
        throw new ConflictException(
          `Only SUBMITTED submissions can be approved (current status: ${submission.status}).`,
        );
      }

      await this.verifyStoredSnapshotIntegrity(tx, submission.id, submission.snapshotHash);

      const now = new Date();
      await tx.resultSubmission.update({
        where: { id: submission.id },
        data: {
          status: SubmissionStatus.APPROVED,
          reviewedByAdminId: actor.id,
          reviewedAt: now,
          approvedAt: now,
          version: submission.version + 1,
        },
      });

      await tx.courseResult.updateMany({
        where: { latestSubmissionId: submission.id },
        data: { status: CourseResultStatus.APPROVED },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'RESULT_SUBMISSION_APPROVED',
          entityType: 'ResultSubmission',
          entityId: submission.id,
          afterJson: { courseOfferingId: submission.courseOfferingId },
        },
        tx,
      );
    });

    return this.getSubmissionDetail(actor, submissionId);
  }

  async rejectSubmission(
    actor: AuthenticatedUser,
    submissionId: string,
    dto: RejectSubmissionDto,
  ): Promise<ResultSubmissionDetailDto> {
    await this.prisma.$transaction(async (tx) => {
      const submission = await tx.resultSubmission.findUnique({ where: { id: submissionId } });
      if (!submission) throw new NotFoundException('Result submission not found.');
      if (submission.status !== SubmissionStatus.SUBMITTED) {
        throw new ConflictException(
          `Only SUBMITTED submissions can be rejected (current status: ${submission.status}).`,
        );
      }

      const reason = dto.rejectionReason.trim();
      await tx.resultSubmission.update({
        where: { id: submission.id },
        data: {
          status: SubmissionStatus.REJECTED,
          rejectionReason: reason,
          reviewedByAdminId: actor.id,
          reviewedAt: new Date(),
          version: submission.version + 1,
        },
      });

      // Unlock assessments so assigned teacher can fix marks and resubmit
      await tx.assessment.updateMany({
        where: { courseOfferingId: submission.courseOfferingId },
        data: { isLocked: false },
      });

      await tx.courseResult.updateMany({
        where: { latestSubmissionId: submission.id },
        data: { status: CourseResultStatus.REJECTED, isLocked: false },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'RESULT_SUBMISSION_REJECTED',
          entityType: 'ResultSubmission',
          entityId: submission.id,
          reason,
        },
        tx,
      );
    });

    return this.getSubmissionDetail(actor, submissionId);
  }

  async publishSubmission(
    actor: AuthenticatedUser,
    submissionId: string,
  ): Promise<ResultSubmissionDetailDto> {
    await this.prisma.$transaction(async (tx) => {
      const submission = await tx.resultSubmission.findUnique({
        where: { id: submissionId },
        include: {
          courseOffering: {
            select: {
              course: { select: { code: true, titleEn: true, titleAm: true } },
            },
          },
        },
      });
      if (!submission) throw new NotFoundException('Result submission not found.');
      if (submission.status !== SubmissionStatus.APPROVED) {
        throw new ConflictException(
          `Only APPROVED submissions can be published (current status: ${submission.status}).`,
        );
      }

      await this.verifyStoredSnapshotIntegrity(tx, submission.id, submission.snapshotHash);

      const now = new Date();
      await tx.resultSubmission.update({
        where: { id: submission.id },
        data: {
          status: SubmissionStatus.PUBLISHED,
          publishedByAdminId: actor.id,
          publishedAt: now,
          version: submission.version + 1,
        },
      });

      await tx.assessment.updateMany({
        where: { courseOfferingId: submission.courseOfferingId },
        data: { isLocked: true },
      });

      const items = await tx.resultSubmissionItem.findMany({
        where: { resultSubmissionId: submission.id },
        include: {
          enrollment: {
            select: {
              student: { select: { userId: true } },
            },
          },
        },
      });

      for (const item of items) {
        const existingResult = await tx.courseResult.findUnique({
          where: { id: item.courseResultId },
        });
        if (!existingResult) continue;

        await tx.courseResult.update({
          where: { id: existingResult.id },
          data: {
            status: CourseResultStatus.PUBLISHED,
            isLocked: true,
            publishedAt: now,
            version: existingResult.version + 1,
          },
        });

        // Baseline immutable ResultRevision v1 on initial publication
        const existingRev1 = await tx.resultRevision.findFirst({
          where: { courseResultId: existingResult.id, revisionNumber: 1 },
        });
        if (!existingRev1) {
          await tx.resultRevision.create({
            data: {
              courseResultId: existingResult.id,
              enrollmentId: item.enrollmentId,
              revisionNumber: 1,
              gradingPolicyVersionId: submission.gradingPolicyVersionId,
              previousScore: null,
              newScore: item.finalNumericScore,
              previousLetterGrade: null,
              newLetterGrade: item.letterGrade,
              previousIsPassed: null,
              newIsPassed: item.isPassed,
              previousBreakdownJson: Prisma.JsonNull,
              newBreakdownJson: item.calculationBreakdownJson as unknown as Prisma.InputJsonValue,
              reason: 'Initial official result publication',
              requestedById: actor.id,
              approvedById: actor.id,
            },
          });
        }

        await tx.notification.create({
          data: {
            userId: item.enrollment.student.userId,
            type: NotificationType.RESULT_PUBLISHED,
            titleEn: `Official Result Published: ${submission.courseOffering.course.code}`,
            titleAm: `የኮርስ ውጤት ይፋ ሆኗል: ${submission.courseOffering.course.titleAm}`,
            messageEn: `Your final result for ${submission.courseOffering.course.titleEn} (${submission.courseOffering.course.code}) has been published: ${item.letterGrade} (${item.finalNumericScore.toString()}%).`,
            messageAm: `የ${submission.courseOffering.course.titleAm} (${submission.courseOffering.course.code}) Official የመጨረሻ ውጤትዎ ${item.letterGrade} (${item.finalNumericScore.toString()}%) ይፋ ሆኗል።`,
            referenceType: 'CourseResult',
            referenceId: existingResult.id,
          },
        });
      }

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'RESULT_SUBMISSION_PUBLISHED',
          entityType: 'ResultSubmission',
          entityId: submission.id,
          afterJson: {
            courseOfferingId: submission.courseOfferingId,
            publishedCount: items.length,
          },
        },
        tx,
      );
    });

    return this.getSubmissionDetail(actor, submissionId);
  }

  async createRevision(
    actor: AuthenticatedUser,
    courseResultId: string,
    dto: CreateResultRevisionDto,
  ): Promise<CourseResultDto> {
    const updatedResultId = await this.prisma.$transaction(async (tx) => {
      const courseResult = await tx.courseResult.findUnique({
        where: { id: courseResultId },
        include: {
          enrollment: {
            select: {
              id: true,
              student: { select: { userId: true } },
              attendanceRecords: { select: { status: true } },
            },
          },
          courseOffering: {
            select: {
              id: true,
              course: { select: { code: true, titleEn: true, titleAm: true } },
            },
          },
        },
      });
      if (!courseResult) throw new NotFoundException('CourseResult not found.');
      if (courseResult.status !== CourseResultStatus.PUBLISHED) {
        throw new ConflictException('Revisions can only be issued on PUBLISHED course results.');
      }

      const policyVersion = await tx.gradingPolicyVersion.findUnique({
        where: { id: courseResult.gradingPolicyVersionId },
        include: VERSION_INCLUDE,
      });
      if (!policyVersion) {
        throw new NotFoundException('Pinned grading policy version could not be loaded.');
      }

      const offeringAssessments = await tx.assessment.findMany({
        where: { courseOfferingId: courseResult.courseOfferingId },
        orderBy: [{ sequenceOrder: 'asc' }],
      });
      const assessmentMap = new Map(offeringAssessments.map((a) => [a.id, a]));

      // Apply admin-authorized mark corrections on locked assessments if supplied
      for (const corr of dto.markCorrections ?? []) {
        const assess = assessmentMap.get(corr.assessmentId);
        if (!assess) {
          throw new BadRequestException(
            `Assessment ${corr.assessmentId} does not belong to this course offering.`,
          );
        }
        const maxNum = Number(assess.maxScore.toString());
        if (corr.status === MarkStatus.GRADED) {
          if (
            corr.rawScore === null ||
            corr.rawScore === undefined ||
            corr.rawScore < 0 ||
            corr.rawScore > maxNum
          ) {
            throw new BadRequestException(
              `Corrected score for "${assess.titleEn}" must be between 0 and ${String(maxNum)}.`,
            );
          }
        }

        const existingMark = await tx.studentAssessmentMark.findFirst({
          where: {
            enrollmentId: courseResult.enrollmentId,
            assessmentId: assess.id,
          },
        });
        const scoreDec =
          corr.status === MarkStatus.GRADED && corr.rawScore !== null && corr.rawScore !== undefined
            ? new Prisma.Decimal(corr.rawScore)
            : null;

        if (existingMark) {
          await tx.studentAssessmentMark.update({
            where: { id: existingMark.id },
            data: {
              status: corr.status,
              rawScore: scoreDec,
              remarks: corr.remarks?.trim() || existingMark.remarks,
              updatedById: actor.id,
              version: existingMark.version + 1,
            },
          });
        } else {
          await tx.studentAssessmentMark.create({
            data: {
              courseOfferingId: courseResult.courseOfferingId,
              enrollmentId: courseResult.enrollmentId,
              assessmentId: assess.id,
              status: corr.status,
              rawScore: scoreDec,
              remarks: corr.remarks?.trim() || null,
              enteredById: actor.id,
              updatedById: actor.id,
              version: 1,
            },
          });
        }
      }

      const freshMarks = await tx.studentAssessmentMark.findMany({
        where: {
          enrollmentId: courseResult.enrollmentId,
          courseOfferingId: courseResult.courseOfferingId,
        },
      });
      const freshMarkMap = new Map(freshMarks.map((m) => [m.assessmentId, m]));

      const studentAssessments = offeringAssessments.map((a) => {
        const m = freshMarkMap.get(a.id);
        return {
          assessmentId: a.id,
          categoryId: a.categoryId,
          maxScore: a.maxScore.toString(),
          status: m?.status ?? MarkStatus.MISSING,
          rawScore:
            m?.rawScore !== null && m?.rawScore !== undefined ? m.rawScore.toString() : null,
        };
      });

      let presentCount = 0;
      let absentCount = 0;
      let lateCount = 0;
      let excusedCount = 0;
      for (const rec of courseResult.enrollment.attendanceRecords) {
        if (rec.status === AttendanceStatus.PRESENT) presentCount++;
        else if (rec.status === AttendanceStatus.ABSENT) absentCount++;
        else if (rec.status === AttendanceStatus.LATE) lateCount++;
        else excusedCount++;
      }

      const policyConfig = this.gradingService.toPolicyConfigInput(policyVersion);
      const newBreakdown = calculateStudentCourseScore(policyConfig, studentAssessments, {
        presentCount,
        absentCount,
        lateCount,
        excusedCount,
      });

      const existingRevisions = await tx.resultRevision.findMany({
        where: { courseResultId: courseResult.id },
        select: { revisionNumber: true },
      });
      const maxRev = existingRevisions.reduce((m, r) => Math.max(m, r.revisionNumber), 0);
      const nextRev = Math.max(maxRev + 1, courseResult.revisionNumber + 1);
      const reason = dto.reason.trim();

      await tx.resultRevision.create({
        data: {
          courseResultId: courseResult.id,
          enrollmentId: courseResult.enrollmentId,
          revisionNumber: nextRev,
          gradingPolicyVersionId: courseResult.gradingPolicyVersionId,
          previousScore: courseResult.finalNumericScore,
          newScore: new Prisma.Decimal(newBreakdown.finalNumericScore),
          previousLetterGrade: courseResult.letterGrade,
          newLetterGrade: newBreakdown.letterGrade,
          previousIsPassed: courseResult.isPassed,
          newIsPassed: newBreakdown.isPassed,
          previousBreakdownJson:
            courseResult.calculationBreakdownJson as unknown as Prisma.InputJsonValue,
          newBreakdownJson: newBreakdown as unknown as Prisma.InputJsonValue,
          reason,
          requestedById: actor.id,
          approvedById: actor.id,
        },
      });

      await tx.courseResult.update({
        where: { id: courseResult.id },
        data: {
          attendancePercentage:
            newBreakdown.attendancePercentage !== null
              ? new Prisma.Decimal(newBreakdown.attendancePercentage)
              : null,
          attendanceScore:
            newBreakdown.attendanceScore !== null
              ? new Prisma.Decimal(newBreakdown.attendanceScore)
              : null,
          weightedAssessmentScore: new Prisma.Decimal(newBreakdown.weightedAssessmentScore),
          finalNumericScore: new Prisma.Decimal(newBreakdown.finalNumericScore),
          letterGrade: newBreakdown.letterGrade,
          gradePoints:
            newBreakdown.gradePoints !== null ? new Prisma.Decimal(newBreakdown.gradePoints) : null,
          isPassed: newBreakdown.isPassed,
          calculationBreakdownJson: newBreakdown as unknown as Prisma.InputJsonValue,
          revisionNumber: nextRev,
          version: courseResult.version + 1,
        },
      });

      await tx.notification.create({
        data: {
          userId: courseResult.enrollment.student.userId,
          type: NotificationType.RESULT_PUBLISHED,
          titleEn: `Official Result Revised: ${courseResult.courseOffering.course.code}`,
          titleAm: `የኮርስ ውጤት ተሻሽሏል: ${courseResult.courseOffering.course.titleAm}`,
          messageEn: `Your published result for ${courseResult.courseOffering.course.code} has been officially revised to ${newBreakdown.letterGrade} (${newBreakdown.finalNumericScore}%).`,
          messageAm: `የ${courseResult.courseOffering.course.code} ይፋዊ ውጤትዎ ወደ ${newBreakdown.letterGrade} (${newBreakdown.finalNumericScore}%) በይፋ ተሻሽሏል።`,
          referenceType: 'CourseResult',
          referenceId: courseResult.id,
        },
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'COURSE_RESULT_REVISED',
          entityType: 'CourseResult',
          entityId: courseResult.id,
          reason,
          beforeJson: {
            score: courseResult.finalNumericScore.toString(),
            letterGrade: courseResult.letterGrade,
          },
          afterJson: {
            revisionNumber: nextRev,
            score: newBreakdown.finalNumericScore,
            letterGrade: newBreakdown.letterGrade,
          },
        },
        tx,
      );

      return courseResult.id;
    });

    const refreshed = await this.prisma.courseResult.findUnique({
      where: { id: updatedResultId },
      include: {
        enrollment: {
          select: {
            studentId: true,
            student: {
              select: {
                studentCode: true,
                firstNameEn: true,
                lastNameEn: true,
                firstNameAm: true,
                lastNameAm: true,
              },
            },
          },
        },
      },
    });
    if (!refreshed) throw new NotFoundException('CourseResult not found after revision.');
    return this.toCourseResultDto(refreshed);
  }
}
