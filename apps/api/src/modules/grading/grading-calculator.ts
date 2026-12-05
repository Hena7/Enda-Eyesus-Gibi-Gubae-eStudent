import type {
  CalculationBreakdownDto,
  CategoryBreakdownDto,
  MissingMarkRule,
  PolicyValidationResultDto,
  RoundingMode,
} from '@estudent/contracts';
import Decimal from 'decimal.js';

const CalcDecimal = Decimal.clone({ precision: 28 });

export interface WeightRuleInput {
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAm: string;
  weightPercentage: string | number;
  minAssessmentsCount: number;
  dropLowestCount: number;
}

export interface GradeScaleRuleInput {
  letterGrade: string;
  labelEn: string | null;
  labelAm: string | null;
  minPercentage: string | number;
  maxPercentage: string | number;
  gradePoints: string | number | null;
  isPassing: boolean;
  sequenceOrder: number;
}

export interface PolicyConfigInput {
  policyVersionId: string;
  versionNumber: number;
  requireWeightsSumTo100: boolean;
  roundingMode: RoundingMode;
  roundingPrecision: number;
  missingMarkRule: MissingMarkRule;
  passThresholdPercentage: string | number;
  attendanceEnabled: boolean;
  attendanceWeightPercentage: string | number;
  attendanceMinRequiredPercentage: string | number | null;
  attendanceExcusedAsPresent: boolean;
  attendanceLateWeight: string | number;
  gpaScaleEnabled: boolean;
  gpaScaleMax: string | number | null;
  assessmentWeights: WeightRuleInput[];
  gradeScales: GradeScaleRuleInput[];
}

export interface StudentAssessmentInput {
  assessmentId: string;
  categoryId: string;
  maxScore: string | number;
  status: 'GRADED' | 'MISSING' | 'EXCUSED';
  rawScore: string | number | null;
}

export interface StudentAttendanceInput {
  presentCount: number;
  absentCount: number;
  lateCount: number;
  excusedCount: number;
}

function getDecimalRoundingMode(mode: RoundingMode): Decimal.Rounding {
  switch (mode) {
    case 'HALF_UP':
      return CalcDecimal.ROUND_HALF_UP;
    case 'HALF_EVEN':
      return CalcDecimal.ROUND_HALF_EVEN;
    case 'FLOOR':
      return CalcDecimal.ROUND_FLOOR;
    case 'CEILING':
      return CalcDecimal.ROUND_CEIL;
  }
}

/** Validates a grading policy version configuration before activation or preview. */
export function validatePolicyRules(config: PolicyConfigInput): PolicyValidationResultDto {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (
    !Number.isInteger(config.roundingPrecision) ||
    config.roundingPrecision < 0 ||
    config.roundingPrecision > 2
  ) {
    errors.push('roundingPrecision must be 0, 1, or 2 decimal places.');
  }

  const passThreshold = new CalcDecimal(config.passThresholdPercentage);
  if (passThreshold.lt(0) || passThreshold.gt(100)) {
    errors.push('passThresholdPercentage must be between 0 and 100.');
  }

  const attendanceWeight = new CalcDecimal(config.attendanceWeightPercentage);
  if (attendanceWeight.lt(0) || attendanceWeight.gt(100)) {
    errors.push('attendanceWeightPercentage must be between 0 and 100.');
  }

  const lateWeight = new CalcDecimal(config.attendanceLateWeight);
  if (lateWeight.lt(0) || lateWeight.gt(1)) {
    errors.push('attendanceLateWeight must be between 0 and 1.');
  }

  if (config.attendanceMinRequiredPercentage !== null) {
    const minAtt = new CalcDecimal(config.attendanceMinRequiredPercentage);
    if (minAtt.lt(0) || minAtt.gt(100)) {
      errors.push('attendanceMinRequiredPercentage must be between 0 and 100.');
    }
  }

  if (!config.attendanceEnabled && attendanceWeight.gt(0)) {
    warnings.push('Attendance weighting is disabled; attendanceWeightPercentage will be ignored.');
  }

  // Assessment Weights checks
  if (
    config.assessmentWeights.length === 0 &&
    (!config.attendanceEnabled || attendanceWeight.eq(0))
  ) {
    errors.push('Configure at least one assessment category weight or attendance weight.');
  }

  const seenCategories = new Set<string>();
  let totalWeight = new CalcDecimal(0);

  for (const w of config.assessmentWeights) {
    if (seenCategories.has(w.categoryId)) {
      errors.push(`Duplicate assessment category weight detected (${w.categoryNameEn}).`);
    }
    seenCategories.add(w.categoryId);

    const wp = new CalcDecimal(w.weightPercentage);
    if (wp.lt(0) || wp.gt(100)) {
      errors.push(`Weight for ${w.categoryNameEn} must be between 0 and 100.`);
    }
    if (w.dropLowestCount < 0 || w.minAssessmentsCount < 0) {
      errors.push(`Assessment counts for ${w.categoryNameEn} must be non-negative.`);
    }
    if (w.minAssessmentsCount > 0 && w.dropLowestCount >= w.minAssessmentsCount) {
      warnings.push(
        `${w.categoryNameEn}: dropLowestCount (${String(w.dropLowestCount)}) is >= minAssessmentsCount (${String(w.minAssessmentsCount)}); at least 1 assessment is always retained.`,
      );
    }
    totalWeight = totalWeight.plus(wp);
  }

  if (config.attendanceEnabled) {
    totalWeight = totalWeight.plus(attendanceWeight);
  }

  if (config.requireWeightsSumTo100 && !totalWeight.eq(100)) {
    errors.push(
      `Total configured weight is ${totalWeight.toFixed(2)}%, which must equal 100.00% when requireWeightsSumTo100 is enabled.`,
    );
  }

  // Grade Scale checks
  if (config.gradeScales.length === 0) {
    errors.push('At least one grade scale band covering 0 to 100 is required.');
  } else {
    const seenLetters = new Set<string>();
    const parsedScales = config.gradeScales.map((s) => {
      const normalizedLetter = s.letterGrade.trim().toUpperCase();
      if (!normalizedLetter) {
        errors.push('Every grade scale row must specify a non-empty letterGrade.');
      } else if (seenLetters.has(normalizedLetter)) {
        errors.push(`Duplicate letterGrade in scale: ${normalizedLetter}.`);
      }
      seenLetters.add(normalizedLetter);

      return {
        ...s,
        min: new CalcDecimal(s.minPercentage),
        max: new CalcDecimal(s.maxPercentage),
        points: s.gradePoints !== null ? new CalcDecimal(s.gradePoints) : null,
      };
    });

    parsedScales.sort((a, b) => a.min.comparedTo(b.min));

    const precisionStep =
      config.roundingPrecision >= 0 && config.roundingPrecision <= 2
        ? new CalcDecimal(10).pow(-config.roundingPrecision)
        : new CalcDecimal('0.01');

    const lowest = parsedScales[0];
    const highest = parsedScales[parsedScales.length - 1];
    if (lowest && !lowest.min.eq(0)) {
      errors.push(
        `Grade scale must start at 0.00% (currently starts at ${lowest.min.toFixed(2)}%).`,
      );
    }
    if (highest && !highest.max.eq(100)) {
      errors.push(
        `Grade scale must end at 100.00% (currently ends at ${highest.max.toFixed(2)}%).`,
      );
    }

    const gpaMax = config.gpaScaleMax !== null ? new CalcDecimal(config.gpaScaleMax) : null;
    if (config.gpaScaleEnabled && (!gpaMax || gpaMax.lte(0))) {
      errors.push('gpaScaleMax must be > 0 when GPA scale is enabled.');
    }

    for (let i = 0; i < parsedScales.length; i++) {
      const band = parsedScales[i];
      if (!band) continue;

      if (band.min.lt(0) || band.max.gt(100) || band.max.lt(band.min)) {
        errors.push(
          `Grade scale ${band.letterGrade} has an invalid range [${band.min.toFixed(2)}, ${band.max.toFixed(2)}].`,
        );
      }

      if (band.isPassing && band.min.lt(passThreshold)) {
        errors.push(
          `Passing grade ${band.letterGrade} minPercentage (${band.min.toFixed(2)}%) cannot be lower than passThresholdPercentage (${passThreshold.toFixed(2)}%).`,
        );
      }
      if (!band.isPassing && band.max.gte(passThreshold)) {
        errors.push(
          `Failing grade ${band.letterGrade} maxPercentage (${band.max.toFixed(2)}%) cannot reach or exceed passThresholdPercentage (${passThreshold.toFixed(2)}%).`,
        );
      }

      if (config.gpaScaleEnabled) {
        if (!band.points) {
          errors.push(
            `Grade points are required for ${band.letterGrade} when GPA scale is enabled.`,
          );
        } else if (band.points.lt(0) || (gpaMax && band.points.gt(gpaMax))) {
          errors.push(`Grade points for ${band.letterGrade} exceed configured GPA bounds.`);
        }
      }

      if (i > 0) {
        const prev = parsedScales[i - 1];
        if (!prev) continue;
        if (band.min.lte(prev.max)) {
          errors.push(
            `Grade scale overlap between ${prev.letterGrade} (up to ${prev.max.toFixed(2)}%) and ${band.letterGrade} (from ${band.min.toFixed(2)}%).`,
          );
        } else {
          const gap = band.min.minus(prev.max);
          if (gap.gt(precisionStep)) {
            errors.push(
              `Grade scale gap between ${prev.letterGrade} (${prev.max.toFixed(2)}%) and ${band.letterGrade} (${band.min.toFixed(2)}%) exceeds step ${precisionStep.toFixed(config.roundingPrecision)}.`,
            );
          }
        }
      }
    }
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
}

/** Deterministic exact-decimal grading calculation pipeline for a single enrollment/student. */
export function calculateStudentCourseScore(
  policy: PolicyConfigInput,
  studentAssessments: StudentAssessmentInput[],
  attendance?: StudentAttendanceInput,
): CalculationBreakdownDto {
  const warnings: string[] = [];
  let isComplete = true;
  let hasMissingIncomplete = false;

  const groupedByCategory = new Map<string, StudentAssessmentInput[]>();
  for (const item of studentAssessments) {
    const bucket = groupedByCategory.get(item.categoryId) ?? [];
    bucket.push(item);
    groupedByCategory.set(item.categoryId, bucket);
  }

  interface ComputedCategoryIntermediate {
    rule: WeightRuleInput;
    configuredWeight: Decimal;
    assessmentsCount: number;
    countedAssessmentsCount: number;
    droppedCount: number;
    excusedCount: number;
    missingCount: number;
    earnedPoints: Decimal;
    maxPoints: Decimal;
    normalizedPct: Decimal;
    hasDenominator: boolean;
    wasMissingAssessments: boolean;
  }

  const intermediates: ComputedCategoryIntermediate[] = [];

  for (const rule of policy.assessmentWeights) {
    const items = groupedByCategory.get(rule.categoryId) ?? [];
    const configuredWeight = new CalcDecimal(rule.weightPercentage);

    let excusedCount = 0;
    let missingCount = 0;

    interface CountableAssessment {
      earned: Decimal;
      max: Decimal;
      ratio: Decimal;
    }

    const countable: CountableAssessment[] = [];

    for (const a of items) {
      const max = new CalcDecimal(a.maxScore);
      if (max.lte(0)) {
        throw new Error(`Assessment ${a.assessmentId} has non-positive maxScore.`);
      }

      if (a.status === 'EXCUSED') {
        excusedCount++;
        continue;
      }

      if (a.status === 'MISSING') {
        missingCount++;
        if (policy.missingMarkRule === 'ZERO') {
          countable.push({ earned: new CalcDecimal(0), max, ratio: new CalcDecimal(0) });
        } else if (policy.missingMarkRule === 'INCOMPLETE_FAIL') {
          hasMissingIncomplete = true;
          countable.push({ earned: new CalcDecimal(0), max, ratio: new CalcDecimal(0) });
        }
        // PRORATE simply excludes this missing item from countable denominator
        continue;
      }

      if (a.rawScore === null || a.rawScore === '') {
        missingCount++;
        if (policy.missingMarkRule === 'ZERO') {
          countable.push({ earned: new CalcDecimal(0), max, ratio: new CalcDecimal(0) });
        } else if (policy.missingMarkRule === 'INCOMPLETE_FAIL') {
          hasMissingIncomplete = true;
          countable.push({ earned: new CalcDecimal(0), max, ratio: new CalcDecimal(0) });
        }
        continue;
      }

      const raw = new CalcDecimal(a.rawScore);
      if (raw.lt(0) || raw.gt(max)) {
        throw new Error(
          `Score ${raw.toString()} in category ${rule.categoryNameEn} must be between 0 and ${max.toString()}.`,
        );
      }
      countable.push({ earned: raw, max, ratio: raw.div(max) });
    }

    if (items.length < rule.minAssessmentsCount) {
      isComplete = false;
      warnings.push(
        `${rule.categoryNameEn} has ${String(items.length)}/${String(rule.minAssessmentsCount)} minimum assessments.`,
      );
    }

    let droppedCount = 0;
    let activeCountable = countable;
    if (rule.dropLowestCount > 0 && countable.length > 1) {
      const toDrop = Math.min(rule.dropLowestCount, countable.length - 1);
      const sorted = [...countable].sort((a, b) => a.ratio.comparedTo(b.ratio));
      activeCountable = sorted.slice(toDrop);
      droppedCount = toDrop;
    }

    let earnedPoints = new CalcDecimal(0);
    let maxPoints = new CalcDecimal(0);
    for (const c of activeCountable) {
      earnedPoints = earnedPoints.plus(c.earned);
      maxPoints = maxPoints.plus(c.max);
    }

    const hasDenominator = maxPoints.gt(0);
    const normalizedPct = hasDenominator
      ? earnedPoints.div(maxPoints).mul(100)
      : new CalcDecimal(0);

    const wasMissingAssessments = items.length === 0 || !hasDenominator;
    if (wasMissingAssessments && configuredWeight.gt(0)) {
      isComplete = false;
      warnings.push(
        `No scored assessments in ${rule.categoryNameEn}; weight (${configuredWeight.toFixed(2)}%) prorated for preview.`,
      );
    }

    intermediates.push({
      rule,
      configuredWeight,
      assessmentsCount: items.length,
      countedAssessmentsCount: activeCountable.length,
      droppedCount,
      excusedCount,
      missingCount,
      earnedPoints,
      maxPoints,
      normalizedPct,
      hasDenominator,
      wasMissingAssessments,
    });
  }

  // Prorate active assessment weights cleanly if one or more configured categories lack assessments
  const configuredAssessmentWeightSum = intermediates.reduce(
    (sum, item) => sum.plus(item.configuredWeight),
    new CalcDecimal(0),
  );
  const activeAssessmentWeightSum = intermediates
    .filter((i) => i.hasDenominator)
    .reduce((sum, item) => sum.plus(item.configuredWeight), new CalcDecimal(0));

  let weightedAssessmentScore = new CalcDecimal(0);
  const categories: CategoryBreakdownDto[] = intermediates.map((item) => {
    let effectiveWeight = item.configuredWeight;
    if (
      activeAssessmentWeightSum.gt(0) &&
      !activeAssessmentWeightSum.eq(configuredAssessmentWeightSum)
    ) {
      effectiveWeight = item.hasDenominator
        ? item.configuredWeight.mul(configuredAssessmentWeightSum).div(activeAssessmentWeightSum)
        : new CalcDecimal(0);
    } else if (!item.hasDenominator) {
      effectiveWeight = new CalcDecimal(0);
    }

    const weightedContribution = item.hasDenominator
      ? item.normalizedPct.mul(effectiveWeight).div(100)
      : new CalcDecimal(0);
    weightedAssessmentScore = weightedAssessmentScore.plus(weightedContribution);

    return {
      categoryId: item.rule.categoryId,
      categoryCode: item.rule.categoryCode,
      categoryNameEn: item.rule.categoryNameEn,
      categoryNameAm: item.rule.categoryNameAm,
      configuredWeightPercentage: item.configuredWeight.toFixed(2),
      effectiveWeightPercentage: effectiveWeight
        .toDecimalPlaces(2, CalcDecimal.ROUND_HALF_UP)
        .toFixed(2),
      assessmentsCount: item.assessmentsCount,
      countedAssessmentsCount: item.countedAssessmentsCount,
      droppedCount: item.droppedCount,
      excusedCount: item.excusedCount,
      missingCount: item.missingCount,
      earnedPoints: item.earnedPoints.toDecimalPlaces(2, CalcDecimal.ROUND_HALF_UP).toString(),
      maxPoints: item.maxPoints.toDecimalPlaces(2, CalcDecimal.ROUND_HALF_UP).toString(),
      normalizedPercentage: item.normalizedPct
        .toDecimalPlaces(2, CalcDecimal.ROUND_HALF_UP)
        .toFixed(2),
      weightedContribution: weightedContribution
        .toDecimalPlaces(4, CalcDecimal.ROUND_HALF_UP)
        .toFixed(4),
      wasMissingAssessments: item.wasMissingAssessments,
    };
  });

  // Attendance calculation
  let attendancePercentage: Decimal | null = null;
  let attendanceScore: Decimal | null = null;
  let attendanceEligibilityFailed = false;

  if (attendance || policy.attendanceEnabled) {
    const present = new CalcDecimal(attendance?.presentCount ?? 0);
    const absent = new CalcDecimal(attendance?.absentCount ?? 0);
    const late = new CalcDecimal(attendance?.lateCount ?? 0);
    const excused = new CalcDecimal(attendance?.excusedCount ?? 0);
    const lateWt = new CalcDecimal(policy.attendanceLateWeight);

    const totalSessions = present
      .plus(absent)
      .plus(late)
      .plus(policy.attendanceExcusedAsPresent ? excused : 0);

    if (totalSessions.gt(0)) {
      const earnedUnits = present
        .plus(late.mul(lateWt))
        .plus(policy.attendanceExcusedAsPresent ? excused : 0);
      attendancePercentage = earnedUnits.div(totalSessions).mul(100);

      if (policy.attendanceEnabled) {
        const attWt = new CalcDecimal(policy.attendanceWeightPercentage);
        attendanceScore = attendancePercentage.mul(attWt).div(100);
      } else {
        attendanceScore = new CalcDecimal(0);
      }

      if (policy.attendanceMinRequiredPercentage !== null) {
        const minReq = new CalcDecimal(policy.attendanceMinRequiredPercentage);
        if (attendancePercentage.lt(minReq)) {
          attendanceEligibilityFailed = true;
          warnings.push(
            `Attendance (${attendancePercentage.toFixed(2)}%) is below required minimum (${minReq.toFixed(2)}%).`,
          );
        }
      }
    } else if (policy.attendanceEnabled) {
      isComplete = false;
      attendanceScore = new CalcDecimal(0);
      warnings.push('Attendance weighting is enabled but 0 counted attendance sessions exist.');
    }
  }

  const rawUnrounded = weightedAssessmentScore.plus(attendanceScore ?? new CalcDecimal(0));
  const roundConst = getDecimalRoundingMode(policy.roundingMode);
  const precision = Math.max(0, Math.min(2, policy.roundingPrecision));
  const finalNumericScore = rawUnrounded.toDecimalPlaces(precision, roundConst);

  // Grade scale lookup
  const scales = policy.gradeScales
    .map((s) => ({
      ...s,
      min: new CalcDecimal(s.minPercentage),
      max: new CalcDecimal(s.maxPercentage),
    }))
    .sort((a, b) => a.min.comparedTo(b.min));

  const matchedScale = scales.find(
    (s) => finalNumericScore.gte(s.min) && finalNumericScore.lte(s.max),
  );

  const passThreshold = new CalcDecimal(policy.passThresholdPercentage);
  let isPassed =
    !hasMissingIncomplete &&
    !attendanceEligibilityFailed &&
    Boolean(matchedScale?.isPassing) &&
    finalNumericScore.gte(passThreshold);

  if (hasMissingIncomplete) {
    warnings.push('Incomplete missing mark triggered automatic fail under INCOMPLETE_FAIL rule.');
    isPassed = false;
  }

  const letterGrade = hasMissingIncomplete ? 'I' : (matchedScale?.letterGrade ?? 'N/A');
  const gradePoints =
    policy.gpaScaleEnabled &&
    matchedScale?.gradePoints !== null &&
    matchedScale?.gradePoints !== undefined
      ? new CalcDecimal(matchedScale.gradePoints).toFixed(2)
      : null;

  return {
    policyVersionId: policy.policyVersionId,
    policyVersionNumber: policy.versionNumber,
    roundingMode: policy.roundingMode,
    roundingPrecision: precision,
    missingMarkRule: policy.missingMarkRule,
    isComplete,
    hasMissingIncomplete,
    attendanceEligibilityFailed,
    weightedAssessmentScore: weightedAssessmentScore
      .toDecimalPlaces(4, CalcDecimal.ROUND_HALF_UP)
      .toFixed(4),
    attendancePercentage: attendancePercentage
      ? attendancePercentage.toDecimalPlaces(2, CalcDecimal.ROUND_HALF_UP).toFixed(2)
      : null,
    attendanceScore: attendanceScore
      ? attendanceScore.toDecimalPlaces(4, CalcDecimal.ROUND_HALF_UP).toFixed(4)
      : null,
    rawUnroundedScore: rawUnrounded.toDecimalPlaces(4, CalcDecimal.ROUND_HALF_UP).toFixed(4),
    finalNumericScore: finalNumericScore.toFixed(precision),
    letterGrade,
    gradePoints,
    isPassed,
    warnings,
    categories,
  };
}
