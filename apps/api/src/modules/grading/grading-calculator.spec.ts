import {
  calculateStudentCourseScore,
  type PolicyConfigInput,
  validatePolicyRules,
} from './grading-calculator';

const SCALE_A = {
  letterGrade: 'A',
  labelEn: 'Excellent',
  labelAm: 'እጅግ በጣም ጥሩ',
  minPercentage: '90.00',
  maxPercentage: '100.00',
  gradePoints: '4.00',
  isPassing: true,
  sequenceOrder: 1,
};

const SCALE_B = {
  letterGrade: 'B',
  labelEn: 'Very Good',
  labelAm: 'በጣም ጥሩ',
  minPercentage: '75.00',
  maxPercentage: '89.99',
  gradePoints: '3.00',
  isPassing: true,
  sequenceOrder: 2,
};

const SCALE_C = {
  letterGrade: 'C',
  labelEn: 'Satisfactory',
  labelAm: 'ጥሩ',
  minPercentage: '50.00',
  maxPercentage: '74.99',
  gradePoints: '2.00',
  isPassing: true,
  sequenceOrder: 3,
};

const SCALE_F = {
  letterGrade: 'F',
  labelEn: 'Fail',
  labelAm: 'ያላለፈ',
  minPercentage: '0.00',
  maxPercentage: '49.99',
  gradePoints: '0.00',
  isPassing: false,
  sequenceOrder: 4,
};

const BASE_SCALES = [SCALE_A, SCALE_B, SCALE_C, SCALE_F];

function makeBasePolicy(overrides: Partial<PolicyConfigInput> = {}): PolicyConfigInput {
  return {
    policyVersionId: 'ver-1',
    versionNumber: 1,
    requireWeightsSumTo100: true,
    roundingMode: 'HALF_UP',
    roundingPrecision: 2,
    missingMarkRule: 'ZERO',
    passThresholdPercentage: '50.00',
    attendanceEnabled: false,
    attendanceWeightPercentage: '0.00',
    attendanceMinRequiredPercentage: null,
    attendanceExcusedAsPresent: true,
    attendanceLateWeight: '0.50',
    gpaScaleEnabled: true,
    gpaScaleMax: '4.00',
    assessmentWeights: [
      {
        categoryId: 'cat-assign',
        categoryCode: 'ASSIGNMENT',
        categoryNameEn: 'Assignment',
        categoryNameAm: 'የቤት ሥራ',
        weightPercentage: '10.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
      {
        categoryId: 'cat-quiz',
        categoryCode: 'QUIZ',
        categoryNameEn: 'Quiz',
        categoryNameAm: 'አጭር ፈተና',
        weightPercentage: '15.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
      {
        categoryId: 'cat-mid',
        categoryCode: 'MIDTERM',
        categoryNameEn: 'Midterm',
        categoryNameAm: 'የመካከለኛ ወቅት ፈተና',
        weightPercentage: '25.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
      {
        categoryId: 'cat-final',
        categoryCode: 'FINAL_EXAM',
        categoryNameEn: 'Final Exam',
        categoryNameAm: 'የመጨረሻ ፈተና',
        weightPercentage: '50.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
    ],
    gradeScales: BASE_SCALES,
    ...overrides,
  };
}

describe('grading-calculator', () => {
  it('validates complete policies and rejects invalid weight sums, scale gaps/overlaps, and pass inconsistencies', () => {
    expect(validatePolicyRules(makeBasePolicy()).isValid).toBe(true);

    // Weights not summing to 100
    const badWeights = makeBasePolicy({
      assessmentWeights: [
        {
          categoryId: 'cat-quiz',
          categoryCode: 'QUIZ',
          categoryNameEn: 'Quiz',
          categoryNameAm: 'አጭር ፈተና',
          weightPercentage: '40.00',
          minAssessmentsCount: 0,
          dropLowestCount: 0,
        },
      ],
    });
    const badWeightResult = validatePolicyRules(badWeights);
    expect(badWeightResult.isValid).toBe(false);
    expect(badWeightResult.errors.some((e) => e.includes('100.00%'))).toBe(true);

    // Grade scale gap (49.00 .. 50.00 gap when precision=2)
    const gapScale = makeBasePolicy({
      gradeScales: [
        { ...SCALE_A, minPercentage: '50.00', maxPercentage: '100.00' },
        { ...SCALE_F, minPercentage: '0.00', maxPercentage: '49.00' },
      ],
    });
    expect(validatePolicyRules(gapScale).isValid).toBe(false);

    // Grade scale overlap (0..50 and 50..100)
    const overlapScale = makeBasePolicy({
      gradeScales: [
        { ...SCALE_A, minPercentage: '50.00', maxPercentage: '100.00' },
        { ...SCALE_F, minPercentage: '0.00', maxPercentage: '50.00' },
      ],
    });
    expect(validatePolicyRules(overlapScale).isValid).toBe(false);

    // Passing band below passThresholdPercentage
    const badThreshold = makeBasePolicy({
      passThresholdPercentage: '60.00',
    });
    expect(validatePolicyRules(badThreshold).isValid).toBe(false);
  });

  it('computes exact multi-category weighted percentage without floating-point drift', () => {
    const policy = makeBasePolicy();
    const res = calculateStudentCourseScore(policy, [
      {
        assessmentId: 'a1',
        categoryId: 'cat-assign',
        maxScore: 20,
        status: 'GRADED',
        rawScore: 17,
      },
      {
        assessmentId: 'a2',
        categoryId: 'cat-quiz',
        maxScore: 15,
        status: 'GRADED',
        rawScore: 11.25,
      },
      { assessmentId: 'a3', categoryId: 'cat-mid', maxScore: 25, status: 'GRADED', rawScore: 20 },
      { assessmentId: 'a4', categoryId: 'cat-final', maxScore: 50, status: 'GRADED', rawScore: 45 },
    ]);

    expect(res.finalNumericScore).toBe('84.75');
    expect(res.letterGrade).toBe('B');
    expect(res.gradePoints).toBe('3.00');
    expect(res.isPassed).toBe(true);
    expect(res.isComplete).toBe(true);
  });

  it('applies HALF_UP, HALF_EVEN, FLOOR, and CEILING rounding modes accurately', () => {
    const scaleInt = [
      { ...SCALE_A, minPercentage: '90', maxPercentage: '100' },
      { ...SCALE_B, minPercentage: '75', maxPercentage: '89' },
      { ...SCALE_C, minPercentage: '50', maxPercentage: '74' },
      { ...SCALE_F, minPercentage: '0', maxPercentage: '49' },
    ];
    const weights = [
      {
        categoryId: 'cat-quiz',
        categoryCode: 'QUIZ',
        categoryNameEn: 'Quiz',
        categoryNameAm: 'ፈተና',
        weightPercentage: '100',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
    ];

    // Score = 89.5 / 100 = 89.5 exactly
    const halfUp = calculateStudentCourseScore(
      makeBasePolicy({
        roundingMode: 'HALF_UP',
        roundingPrecision: 0,
        assessmentWeights: weights,
        gradeScales: scaleInt,
      }),
      [
        {
          assessmentId: 'q1',
          categoryId: 'cat-quiz',
          maxScore: 200,
          status: 'GRADED',
          rawScore: 179,
        },
      ],
    );
    expect(halfUp.finalNumericScore).toBe('90');
    expect(halfUp.letterGrade).toBe('A');

    // HALF_EVEN: 88.5 -> 88 (even), 89.5 -> 90 (even)
    const halfEvenLower = calculateStudentCourseScore(
      makeBasePolicy({
        roundingMode: 'HALF_EVEN',
        roundingPrecision: 0,
        assessmentWeights: weights,
        gradeScales: scaleInt,
      }),
      [
        {
          assessmentId: 'q1',
          categoryId: 'cat-quiz',
          maxScore: 200,
          status: 'GRADED',
          rawScore: 177,
        },
      ],
    );
    expect(halfEvenLower.finalNumericScore).toBe('88');

    const floorRes = calculateStudentCourseScore(
      makeBasePolicy({
        roundingMode: 'FLOOR',
        roundingPrecision: 0,
        assessmentWeights: weights,
        gradeScales: scaleInt,
      }),
      [
        {
          assessmentId: 'q1',
          categoryId: 'cat-quiz',
          maxScore: 200,
          status: 'GRADED',
          rawScore: 179,
        },
      ],
    );
    expect(floorRes.finalNumericScore).toBe('89');
    expect(floorRes.letterGrade).toBe('B');

    const ceilRes = calculateStudentCourseScore(
      makeBasePolicy({
        roundingMode: 'CEILING',
        roundingPrecision: 1,
        assessmentWeights: weights,
        gradeScales: [
          { ...SCALE_A, minPercentage: '90', maxPercentage: '100' },
          { ...SCALE_B, minPercentage: '75', maxPercentage: '89.9' },
          { ...SCALE_C, minPercentage: '50', maxPercentage: '74.9' },
          { ...SCALE_F, minPercentage: '0', maxPercentage: '49.9' },
        ],
      }),
      // 1 / 3 * 100 = 33.3333... -> CEILING(1) = 33.4
      [{ assessmentId: 'q1', categoryId: 'cat-quiz', maxScore: 3, status: 'GRADED', rawScore: 1 }],
    );
    expect(ceilRes.finalNumericScore).toBe('33.4');
  });

  it('handles MISSING (ZERO, PRORATE, INCOMPLETE_FAIL), EXCUSED, and dropLowestCount properly', () => {
    const baseQuizWeight = {
      categoryId: 'cat-quiz',
      categoryCode: 'QUIZ',
      categoryNameEn: 'Quiz',
      categoryNameAm: 'ፈተና',
      weightPercentage: '100',
      minAssessmentsCount: 2,
      dropLowestCount: 1,
    };
    const weights = [baseQuizWeight];

    // dropLowestCount = 1 drops 5/10, keeping 9/10 and 8/10 -> 17/20 = 85.00%
    const dropped = calculateStudentCourseScore(makeBasePolicy({ assessmentWeights: weights }), [
      { assessmentId: 'q1', categoryId: 'cat-quiz', maxScore: 10, status: 'GRADED', rawScore: 5 },
      { assessmentId: 'q2', categoryId: 'cat-quiz', maxScore: 10, status: 'GRADED', rawScore: 9 },
      { assessmentId: 'q3', categoryId: 'cat-quiz', maxScore: 10, status: 'GRADED', rawScore: 8 },
    ]);
    expect(dropped.finalNumericScore).toBe('85.00');
    expect(dropped.categories[0]?.droppedCount).toBe(1);

    // PRORATE excludes MISSING assessment and EXCUSED assessment -> 80/100 = 80.00%
    const prorated = calculateStudentCourseScore(
      makeBasePolicy({
        missingMarkRule: 'PRORATE',
        assessmentWeights: [{ ...baseQuizWeight, dropLowestCount: 0 }],
      }),
      [
        { assessmentId: 'q1', categoryId: 'cat-quiz', maxScore: 10, status: 'GRADED', rawScore: 8 },
        {
          assessmentId: 'q2',
          categoryId: 'cat-quiz',
          maxScore: 10,
          status: 'MISSING',
          rawScore: null,
        },
        {
          assessmentId: 'q3',
          categoryId: 'cat-quiz',
          maxScore: 10,
          status: 'EXCUSED',
          rawScore: null,
        },
      ],
    );
    expect(prorated.finalNumericScore).toBe('80.00');

    // INCOMPLETE_FAIL forces letter 'I' and isPassed = false even when earned marks >= 50
    const incomplete = calculateStudentCourseScore(
      makeBasePolicy({
        missingMarkRule: 'INCOMPLETE_FAIL',
        assessmentWeights: [{ ...baseQuizWeight, dropLowestCount: 0 }],
      }),
      [
        {
          assessmentId: 'q1',
          categoryId: 'cat-quiz',
          maxScore: 10,
          status: 'GRADED',
          rawScore: 10,
        },
        {
          assessmentId: 'q2',
          categoryId: 'cat-quiz',
          maxScore: 10,
          status: 'MISSING',
          rawScore: null,
        },
      ],
    );
    expect(incomplete.hasMissingIncomplete).toBe(true);
    expect(incomplete.letterGrade).toBe('I');
    expect(incomplete.isPassed).toBe(false);
  });

  it('computes attendance weight and minimum attendance eligibility gate accurately', () => {
    const policy = makeBasePolicy({
      attendanceEnabled: true,
      attendanceWeightPercentage: '20.00',
      attendanceMinRequiredPercentage: '75.00',
      attendanceLateWeight: '0.50',
      attendanceExcusedAsPresent: false,
      assessmentWeights: [
        {
          categoryId: 'cat-final',
          categoryCode: 'FINAL_EXAM',
          categoryNameEn: 'Final Exam',
          categoryNameAm: 'ፈተና',
          weightPercentage: '80.00',
          minAssessmentsCount: 1,
          dropLowestCount: 0,
        },
      ],
    });

    // Assessments: 100% * 0.80 = 80.00
    // Attendance: 6 Present, 4 Absent, 0 Excused counted -> 60.00% * 0.20 = 12.00
    // Total score = 92.00%, yet attendance 60% < 75% min required -> fails!
    const failedAtt = calculateStudentCourseScore(
      policy,
      [
        {
          assessmentId: 'f1',
          categoryId: 'cat-final',
          maxScore: 100,
          status: 'GRADED',
          rawScore: 100,
        },
      ],
      { presentCount: 6, absentCount: 4, lateCount: 0, excusedCount: 2 },
    );

    expect(failedAtt.finalNumericScore).toBe('92.00');
    expect(failedAtt.attendancePercentage).toBe('60.00');
    expect(failedAtt.attendanceEligibilityFailed).toBe(true);
    expect(failedAtt.isPassed).toBe(false);
  });
});
