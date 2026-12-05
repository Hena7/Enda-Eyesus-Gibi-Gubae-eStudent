import type {
  GradingPolicyDto,
  GradingPolicyVersionDto,
  PaginatedResponse,
  PolicySimulationResponseDto,
  SimulationStudentResultDto,
} from '@estudent/contracts';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AttendanceStatus,
  GradingScopeType,
  MarkStatus,
  PolicyVersionStatus,
  Prisma,
} from '@prisma/client';
import Decimal from 'decimal.js';

import { buildPaginatedResponse, getPaginationParams } from '../../common/dto/pagination-query.dto';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.type';
import { rethrowPrismaConstraintError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  calculateStudentCourseScore,
  type PolicyConfigInput,
  type StudentAssessmentInput,
  type StudentAttendanceInput,
  validatePolicyRules,
} from './grading-calculator';
import type {
  CreateGradingPolicyDto,
  GradingPolicyListQueryDto,
  SimulatePolicyVersionDto,
  UpdatePolicyVersionDto,
} from './grading.dto';

const POLICY_INCLUDE = {
  program: { select: { nameEn: true, nameAm: true } },
  course: { select: { code: true, titleEn: true, titleAm: true } },
  versions: {
    orderBy: { version: 'desc' as const },
    select: {
      id: true,
      version: true,
      status: true,
      isImmutable: true,
      activatedAt: true,
      createdAt: true,
    },
  },
} as const;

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

type PolicyWithRelations = Prisma.GradingPolicyGetPayload<{ include: typeof POLICY_INCLUDE }>;
export type VersionWithRelations = Prisma.GradingPolicyVersionGetPayload<{
  include: typeof VERSION_INCLUDE;
}>;

@Injectable()
export class GradingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  private toPolicyDto(row: PolicyWithRelations): GradingPolicyDto {
    return {
      id: row.id,
      code: row.code,
      nameEn: row.nameEn,
      nameAm: row.nameAm,
      description: row.description,
      scopeType: row.scopeType,
      programId: row.programId,
      programNameEn: row.program?.nameEn ?? null,
      programNameAm: row.program?.nameAm ?? null,
      courseId: row.courseId,
      courseCode: row.course?.code ?? null,
      courseTitleEn: row.course?.titleEn ?? null,
      courseTitleAm: row.course?.titleAm ?? null,
      isActive: row.isActive,
      createdAt: row.createdAt.toISOString(),
      versions: row.versions.map((v) => ({
        id: v.id,
        version: v.version,
        status: v.status,
        isImmutable: v.isImmutable,
        activatedAt: v.activatedAt ? v.activatedAt.toISOString() : null,
        createdAt: v.createdAt.toISOString(),
      })),
    };
  }

  toPolicyConfigInput(row: VersionWithRelations): PolicyConfigInput {
    return {
      policyVersionId: row.id,
      versionNumber: row.version,
      requireWeightsSumTo100: row.requireWeightsSumTo100,
      roundingMode: row.roundingMode,
      roundingPrecision: row.roundingPrecision,
      missingMarkRule: row.missingMarkRule,
      passThresholdPercentage: row.passThresholdPercentage.toString(),
      attendanceEnabled: row.attendanceEnabled,
      attendanceWeightPercentage: row.attendanceWeightPercentage.toString(),
      attendanceMinRequiredPercentage: row.attendanceMinRequiredPercentage
        ? row.attendanceMinRequiredPercentage.toString()
        : null,
      attendanceExcusedAsPresent: row.attendanceExcusedAsPresent,
      attendanceLateWeight: row.attendanceLateWeight.toString(),
      gpaScaleEnabled: row.gpaScaleEnabled,
      gpaScaleMax: row.gpaScaleMax ? row.gpaScaleMax.toString() : null,
      assessmentWeights: row.assessmentWeights.map((w) => ({
        categoryId: w.categoryId,
        categoryCode: w.category.code,
        categoryNameEn: w.category.nameEn,
        categoryNameAm: w.category.nameAm,
        weightPercentage: w.weightPercentage.toString(),
        minAssessmentsCount: w.minAssessmentsCount,
        dropLowestCount: w.dropLowestCount,
      })),
      gradeScales: row.gradeScales.map((s) => ({
        letterGrade: s.letterGrade,
        labelEn: s.labelEn,
        labelAm: s.labelAm,
        minPercentage: s.minPercentage.toString(),
        maxPercentage: s.maxPercentage.toString(),
        gradePoints: s.gradePoints ? s.gradePoints.toString() : null,
        isPassing: s.isPassing,
        sequenceOrder: s.sequenceOrder,
      })),
    };
  }

  private toVersionDto(row: VersionWithRelations): GradingPolicyVersionDto {
    const config = this.toPolicyConfigInput(row);
    const validation = validatePolicyRules(config);

    return {
      id: row.id,
      policyId: row.policyId,
      policyCode: row.policy.code,
      policyNameEn: row.policy.nameEn,
      policyNameAm: row.policy.nameAm,
      version: row.version,
      status: row.status,
      requireWeightsSumTo100: row.requireWeightsSumTo100,
      roundingMode: row.roundingMode,
      roundingPrecision: row.roundingPrecision,
      missingMarkRule: row.missingMarkRule,
      passThresholdPercentage: row.passThresholdPercentage.toString(),
      attendanceEnabled: row.attendanceEnabled,
      attendanceWeightPercentage: row.attendanceWeightPercentage.toString(),
      attendanceMinRequiredPercentage: row.attendanceMinRequiredPercentage
        ? row.attendanceMinRequiredPercentage.toString()
        : null,
      attendanceExcusedAsPresent: row.attendanceExcusedAsPresent,
      attendanceLateWeight: row.attendanceLateWeight.toString(),
      gpaScaleEnabled: row.gpaScaleEnabled,
      gpaScaleMax: row.gpaScaleMax ? row.gpaScaleMax.toString() : null,
      isImmutable: row.isImmutable,
      activatedById: row.activatedById,
      activatedAt: row.activatedAt ? row.activatedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      assessmentWeights: row.assessmentWeights.map((w) => ({
        id: w.id,
        categoryId: w.categoryId,
        categoryCode: w.category.code,
        categoryNameEn: w.category.nameEn,
        categoryNameAm: w.category.nameAm,
        weightPercentage: w.weightPercentage.toString(),
        minAssessmentsCount: w.minAssessmentsCount,
        dropLowestCount: w.dropLowestCount,
      })),
      gradeScales: row.gradeScales.map((s) => ({
        id: s.id,
        letterGrade: s.letterGrade,
        labelEn: s.labelEn,
        labelAm: s.labelAm,
        minPercentage: s.minPercentage.toString(),
        maxPercentage: s.maxPercentage.toString(),
        gradePoints: s.gradePoints ? s.gradePoints.toString() : null,
        isPassing: s.isPassing,
        sequenceOrder: s.sequenceOrder,
      })),
      validation,
    };
  }

  async listPolicies(
    actor: AuthenticatedUser,
    query: GradingPolicyListQueryDto,
  ): Promise<PaginatedResponse<GradingPolicyDto>> {
    const { skip, take } = getPaginationParams(query);
    const where: Prisma.GradingPolicyWhereInput = {
      ...(actor.roleCode === 'TEACHER'
        ? {
            isActive: true,
            versions: { some: { status: PolicyVersionStatus.ACTIVE } },
          }
        : {}),
      ...(query.scopeType ? { scopeType: query.scopeType } : {}),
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
      this.prisma.gradingPolicy.findMany({
        where,
        include: POLICY_INCLUDE,
        orderBy: { createdAt: query.sortOrder },
        skip,
        take,
      }),
      this.prisma.gradingPolicy.count({ where }),
    ]);

    return buildPaginatedResponse(
      rows.map((r) => this.toPolicyDto(r)),
      total,
      query,
    );
  }

  async createPolicy(
    dto: CreateGradingPolicyDto,
    actor: AuthenticatedUser,
  ): Promise<GradingPolicyDto> {
    const scopeType = dto.scopeType ?? GradingScopeType.INSTITUTION;
    if (scopeType === GradingScopeType.PROGRAM && !dto.programId) {
      throw new BadRequestException('programId is required when scopeType is PROGRAM.');
    }
    if (scopeType === GradingScopeType.COURSE && !dto.courseId) {
      throw new BadRequestException('courseId is required when scopeType is COURSE.');
    }

    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const policy = await tx.gradingPolicy.create({
          data: {
            code: dto.code.trim().toUpperCase(),
            nameEn: dto.nameEn.trim(),
            nameAm: dto.nameAm.trim(),
            description: dto.description?.trim() || null,
            scopeType,
            programId: scopeType === GradingScopeType.PROGRAM ? (dto.programId ?? null) : null,
            courseId: scopeType === GradingScopeType.COURSE ? (dto.courseId ?? null) : null,
            createdById: actor.id,
            versions: {
              create: {
                version: 1,
                status: PolicyVersionStatus.DRAFT,
                passThresholdPercentage: new Prisma.Decimal(dto.passThresholdPercentage ?? 50),
                isImmutable: false,
              },
            },
          },
          include: POLICY_INCLUDE,
        });

        await this.auditService.record(
          {
            actorUserId: actor.id,
            actorRole: actor.roleCode,
            action: 'GRADING_POLICY_CREATED',
            entityType: 'GradingPolicy',
            entityId: policy.id,
            afterJson: { code: policy.code, scopeType: policy.scopeType },
          },
          tx,
        );
        return policy;
      });

      return this.toPolicyDto(created);
    } catch (error) {
      rethrowPrismaConstraintError(error, 'A grading policy with this code already exists.');
    }
  }

  async getPolicyVersion(
    actor: AuthenticatedUser,
    versionId: string,
  ): Promise<GradingPolicyVersionDto> {
    const row = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      include: VERSION_INCLUDE,
    });
    if (!row) {
      throw new NotFoundException('Grading policy version not found.');
    }
    if (actor.roleCode === 'TEACHER' && row.status !== PolicyVersionStatus.ACTIVE) {
      throw new ForbiddenException('Teachers can only inspect ACTIVE grading policy versions.');
    }
    return this.toVersionDto(row);
  }

  async updateDraftVersion(
    versionId: string,
    dto: UpdatePolicyVersionDto,
    actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    const existing = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      include: VERSION_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Grading policy version not found.');
    }
    if (existing.isImmutable || existing.status !== PolicyVersionStatus.DRAFT) {
      throw new ConflictException(
        'Activated or retired policy versions are immutable. Clone a new draft version instead.',
      );
    }

    if (dto.assessmentWeights !== undefined) {
      const catIds = dto.assessmentWeights.map((w) => w.categoryId);
      if (new Set(catIds).size !== catIds.length) {
        throw new BadRequestException('Duplicate categoryId entries in assessmentWeights.');
      }
      if (catIds.length > 0) {
        const cats = await this.prisma.assessmentCategory.findMany({
          where: { id: { in: catIds }, isArchived: false },
          select: { id: true },
        });
        if (cats.length !== catIds.length) {
          throw new BadRequestException(
            'One or more assessment categories do not exist or are archived.',
          );
        }
      }
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.assessmentWeights !== undefined) {
        await tx.assessmentWeight.deleteMany({ where: { policyVersionId: versionId } });
        for (const w of dto.assessmentWeights) {
          await tx.assessmentWeight.create({
            data: {
              policyVersionId: versionId,
              categoryId: w.categoryId,
              weightPercentage: new Prisma.Decimal(w.weightPercentage),
              minAssessmentsCount: w.minAssessmentsCount ?? 0,
              dropLowestCount: w.dropLowestCount ?? 0,
            },
          });
        }
      }

      if (dto.gradeScales !== undefined) {
        await tx.gradeScale.deleteMany({ where: { policyVersionId: versionId } });
        for (const s of dto.gradeScales) {
          await tx.gradeScale.create({
            data: {
              policyVersionId: versionId,
              letterGrade: s.letterGrade.trim().toUpperCase(),
              labelEn: s.labelEn?.trim() || null,
              labelAm: s.labelAm?.trim() || null,
              minPercentage: new Prisma.Decimal(s.minPercentage),
              maxPercentage: new Prisma.Decimal(s.maxPercentage),
              gradePoints:
                s.gradePoints !== null && s.gradePoints !== undefined
                  ? new Prisma.Decimal(s.gradePoints)
                  : null,
              isPassing: s.isPassing,
              sequenceOrder: s.sequenceOrder,
            },
          });
        }
      }

      const saved = await tx.gradingPolicyVersion.update({
        where: { id: versionId },
        data: {
          ...(dto.requireWeightsSumTo100 !== undefined
            ? { requireWeightsSumTo100: dto.requireWeightsSumTo100 }
            : {}),
          ...(dto.roundingMode !== undefined ? { roundingMode: dto.roundingMode } : {}),
          ...(dto.roundingPrecision !== undefined
            ? { roundingPrecision: dto.roundingPrecision }
            : {}),
          ...(dto.missingMarkRule !== undefined ? { missingMarkRule: dto.missingMarkRule } : {}),
          ...(dto.passThresholdPercentage !== undefined
            ? { passThresholdPercentage: new Prisma.Decimal(dto.passThresholdPercentage) }
            : {}),
          ...(dto.attendanceEnabled !== undefined
            ? { attendanceEnabled: dto.attendanceEnabled }
            : {}),
          ...(dto.attendanceWeightPercentage !== undefined
            ? { attendanceWeightPercentage: new Prisma.Decimal(dto.attendanceWeightPercentage) }
            : {}),
          ...(dto.attendanceMinRequiredPercentage !== undefined
            ? {
                attendanceMinRequiredPercentage:
                  dto.attendanceMinRequiredPercentage !== null
                    ? new Prisma.Decimal(dto.attendanceMinRequiredPercentage)
                    : null,
              }
            : {}),
          ...(dto.attendanceExcusedAsPresent !== undefined
            ? { attendanceExcusedAsPresent: dto.attendanceExcusedAsPresent }
            : {}),
          ...(dto.attendanceLateWeight !== undefined
            ? { attendanceLateWeight: new Prisma.Decimal(dto.attendanceLateWeight) }
            : {}),
          ...(dto.gpaScaleEnabled !== undefined ? { gpaScaleEnabled: dto.gpaScaleEnabled } : {}),
          ...(dto.gpaScaleMax !== undefined
            ? { gpaScaleMax: dto.gpaScaleMax !== null ? new Prisma.Decimal(dto.gpaScaleMax) : null }
            : {}),
        },
        include: VERSION_INCLUDE,
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'GRADING_POLICY_VERSION_UPDATED',
          entityType: 'GradingPolicyVersion',
          entityId: versionId,
          afterJson: {
            roundingMode: saved.roundingMode,
            missingMarkRule: saved.missingMarkRule,
          },
        },
        tx,
      );

      return saved;
    });

    return this.toVersionDto(updated);
  }

  async cloneVersionToDraft(
    versionId: string,
    actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    const source = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      include: VERSION_INCLUDE,
    });
    if (!source) {
      throw new NotFoundException('Source grading policy version not found.');
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const siblingVersions = await tx.gradingPolicyVersion.findMany({
        where: { policyId: source.policyId },
        select: { version: true },
      });
      const maxVersion = siblingVersions.reduce((acc, v) => Math.max(acc, v.version), 0);

      const cloned = await tx.gradingPolicyVersion.create({
        data: {
          policyId: source.policyId,
          version: maxVersion + 1,
          status: PolicyVersionStatus.DRAFT,
          requireWeightsSumTo100: source.requireWeightsSumTo100,
          roundingMode: source.roundingMode,
          roundingPrecision: source.roundingPrecision,
          missingMarkRule: source.missingMarkRule,
          passThresholdPercentage: source.passThresholdPercentage,
          attendanceEnabled: source.attendanceEnabled,
          attendanceWeightPercentage: source.attendanceWeightPercentage,
          attendanceMinRequiredPercentage: source.attendanceMinRequiredPercentage,
          attendanceExcusedAsPresent: source.attendanceExcusedAsPresent,
          attendanceLateWeight: source.attendanceLateWeight,
          gpaScaleEnabled: source.gpaScaleEnabled,
          gpaScaleMax: source.gpaScaleMax,
          isImmutable: false,
          assessmentWeights: {
            create: source.assessmentWeights.map((w) => ({
              categoryId: w.categoryId,
              weightPercentage: w.weightPercentage,
              minAssessmentsCount: w.minAssessmentsCount,
              dropLowestCount: w.dropLowestCount,
            })),
          },
          gradeScales: {
            create: source.gradeScales.map((s) => ({
              letterGrade: s.letterGrade,
              labelEn: s.labelEn,
              labelAm: s.labelAm,
              minPercentage: s.minPercentage,
              maxPercentage: s.maxPercentage,
              gradePoints: s.gradePoints,
              isPassing: s.isPassing,
              sequenceOrder: s.sequenceOrder,
            })),
          },
        },
        include: VERSION_INCLUDE,
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'GRADING_POLICY_VERSION_CLONED',
          entityType: 'GradingPolicyVersion',
          entityId: cloned.id,
          afterJson: {
            sourceVersionId: source.id,
            newVersionNumber: cloned.version,
          },
        },
        tx,
      );

      return cloned;
    });

    return this.toVersionDto(created);
  }

  async activatePolicyVersion(
    versionId: string,
    actor: AuthenticatedUser,
  ): Promise<GradingPolicyVersionDto> {
    const existing = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      include: VERSION_INCLUDE,
    });
    if (!existing) {
      throw new NotFoundException('Grading policy version not found.');
    }
    if (existing.status === PolicyVersionStatus.ACTIVE) {
      throw new ConflictException('This policy version is already ACTIVE.');
    }
    if (existing.isImmutable || existing.status !== PolicyVersionStatus.DRAFT) {
      throw new ConflictException('Only DRAFT policy versions can be activated.');
    }

    const validation = validatePolicyRules(this.toPolicyConfigInput(existing));
    if (!validation.isValid) {
      throw new BadRequestException(validation.errors.join(' | '));
    }

    const activated = await this.prisma.$transaction(async (tx) => {
      await tx.gradingPolicyVersion.updateMany({
        where: {
          policyId: existing.policyId,
          status: PolicyVersionStatus.ACTIVE,
        },
        data: { status: PolicyVersionStatus.RETIRED },
      });

      const version = await tx.gradingPolicyVersion.update({
        where: { id: versionId },
        data: {
          status: PolicyVersionStatus.ACTIVE,
          isImmutable: true,
          activatedById: actor.id,
          activatedAt: new Date(),
        },
        include: VERSION_INCLUDE,
      });

      await this.auditService.record(
        {
          actorUserId: actor.id,
          actorRole: actor.roleCode,
          action: 'GRADING_POLICY_VERSION_ACTIVATED',
          entityType: 'GradingPolicyVersion',
          entityId: versionId,
          afterJson: {
            policyId: existing.policyId,
            version: existing.version,
          },
        },
        tx,
      );

      return version;
    });

    return this.toVersionDto(activated);
  }

  async simulatePolicyVersion(
    versionId: string,
    dto: SimulatePolicyVersionDto,
  ): Promise<PolicySimulationResponseDto> {
    if (!dto.courseOfferingId && !dto.syntheticStudents?.length) {
      throw new BadRequestException(
        'Provide either courseOfferingId or syntheticStudents for simulation.',
      );
    }

    const version = await this.prisma.gradingPolicyVersion.findUnique({
      where: { id: versionId },
      include: VERSION_INCLUDE,
    });
    if (!version) {
      throw new NotFoundException('Grading policy version not found.');
    }

    const policyConfig = this.toPolicyConfigInput(version);
    if (policyConfig.gradeScales.length === 0) {
      throw new BadRequestException(
        'Configure at least one grade scale row before running simulation.',
      );
    }

    const results: SimulationStudentResultDto[] = [];
    const globalWarnings = new Set<string>();

    if (dto.courseOfferingId) {
      const offering = await this.prisma.courseOffering.findUnique({
        where: { id: dto.courseOfferingId },
        select: { id: true },
      });
      if (!offering) {
        throw new NotFoundException('Course offering not found.');
      }

      const [enrollments, assessments] = await Promise.all([
        this.prisma.enrollment.findMany({
          where: { courseOfferingId: dto.courseOfferingId, status: 'ENROLLED' },
          include: {
            student: {
              select: {
                studentCode: true,
                firstNameEn: true,
                lastNameEn: true,
              },
            },
            attendanceRecords: {
              where: { courseOfferingId: dto.courseOfferingId },
              select: { status: true },
            },
            assessmentMarks: {
              where: { courseOfferingId: dto.courseOfferingId },
              select: { assessmentId: true, status: true, rawScore: true },
            },
          },
          orderBy: [{ student: { firstNameEn: 'asc' } }],
        }),
        this.prisma.assessment.findMany({
          where: { courseOfferingId: dto.courseOfferingId },
          orderBy: [{ sequenceOrder: 'asc' }],
        }),
      ]);

      for (const enr of enrollments) {
        const markByAssessment = new Map(enr.assessmentMarks.map((m) => [m.assessmentId, m]));
        const studentAssessments: StudentAssessmentInput[] = assessments.map((a) => {
          const m = markByAssessment.get(a.id);
          return {
            assessmentId: a.id,
            categoryId: a.categoryId,
            maxScore: a.maxScore.toString(),
            status: m?.status ?? MarkStatus.MISSING,
            rawScore:
              m?.rawScore !== null && m?.rawScore !== undefined ? m.rawScore.toString() : null,
          };
        });

        const attendance: StudentAttendanceInput = {
          presentCount: 0,
          absentCount: 0,
          lateCount: 0,
          excusedCount: 0,
        };
        for (const rec of enr.attendanceRecords) {
          if (rec.status === AttendanceStatus.PRESENT) attendance.presentCount++;
          else if (rec.status === AttendanceStatus.ABSENT) attendance.absentCount++;
          else if (rec.status === AttendanceStatus.LATE) attendance.lateCount++;
          else attendance.excusedCount++;
        }

        const breakdown = calculateStudentCourseScore(policyConfig, studentAssessments, attendance);
        breakdown.warnings.forEach((w) => globalWarnings.add(w));

        results.push({
          studentLabel: `${enr.student.studentCode} — ${enr.student.firstNameEn} ${enr.student.lastNameEn}`,
          enrollmentId: enr.id,
          breakdown,
        });
      }
    } else if (dto.syntheticStudents) {
      for (const s of dto.syntheticStudents) {
        const studentAssessments: StudentAssessmentInput[] = s.scores.map((item, idx) => ({
          assessmentId: `synthetic-${String(idx + 1)}`,
          categoryId: item.categoryId,
          maxScore: item.maxScore,
          status: item.status ?? MarkStatus.GRADED,
          rawScore: item.rawScore ?? null,
        }));

        const breakdown = calculateStudentCourseScore(
          policyConfig,
          studentAssessments,
          s.attendance,
        );
        breakdown.warnings.forEach((w) => globalWarnings.add(w));

        results.push({
          studentLabel: s.studentLabel,
          enrollmentId: null,
          breakdown,
        });
      }
    }

    const totalStudents = results.length;
    const passedCount = results.filter((r) => r.breakdown.isPassed).length;
    const failedCount = totalStudents - passedCount;
    const passRatePercent =
      totalStudents > 0 ? Math.round((passedCount / totalStudents) * 1000) / 10 : 0;

    let sumScores = new Decimal(0);
    const gradeDistribution: Record<string, number> = {};
    for (const r of results) {
      sumScores = sumScores.plus(r.breakdown.finalNumericScore);
      const letter = r.breakdown.letterGrade;
      gradeDistribution[letter] = (gradeDistribution[letter] ?? 0) + 1;
    }

    const averageScore =
      totalStudents > 0
        ? sumScores.div(totalStudents).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)
        : '0.00';

    return {
      policyVersionId: version.id,
      source: dto.courseOfferingId ? 'OFFERING' : 'SYNTHETIC',
      courseOfferingId: dto.courseOfferingId ?? null,
      totalStudents,
      passedCount,
      failedCount,
      passRatePercent,
      averageScore,
      gradeDistribution,
      warnings: Array.from(globalWarnings),
      results,
    };
  }
}
