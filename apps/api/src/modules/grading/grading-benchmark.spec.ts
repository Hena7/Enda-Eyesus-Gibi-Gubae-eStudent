import type { ReportResponseDto } from '@estudent/contracts';

import { buildCsvReportBuffer, buildXlsxReportBuffer } from '../../common/utils/export.util';

import {
  calculateStudentCourseScore,
  type PolicyConfigInput,
  type StudentAssessmentInput,
  type StudentAttendanceInput,
} from './grading-calculator';

describe('Phase 11 Benchmark — 1,000-student grading & export workloads', () => {
  const benchmarkPolicy: PolicyConfigInput = {
    policyVersionId: 'bench-pol-v1',
    versionNumber: 1,
    requireWeightsSumTo100: true,
    roundingMode: 'HALF_UP',
    roundingPrecision: 2,
    missingMarkRule: 'ZERO',
    passThresholdPercentage: '60.00',
    attendanceEnabled: true,
    attendanceWeightPercentage: '10.00',
    attendanceMinRequiredPercentage: '75.00',
    attendanceExcusedAsPresent: true,
    attendanceLateWeight: '0.50',
    gpaScaleEnabled: true,
    gpaScaleMax: '4.00',
    assessmentWeights: [
      {
        categoryId: 'cat-quiz',
        categoryCode: 'QUIZ',
        categoryNameEn: 'Quizzes',
        categoryNameAm: 'ፈተናዎች',
        weightPercentage: '30.00',
        minAssessmentsCount: 3,
        dropLowestCount: 1,
      },
      {
        categoryId: 'cat-mid',
        categoryCode: 'MID',
        categoryNameEn: 'Midterm Exam',
        categoryNameAm: 'የግማሽ ሴሚስተር ፈተና',
        weightPercentage: '25.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
      {
        categoryId: 'cat-final',
        categoryCode: 'FINAL',
        categoryNameEn: 'Final Exam',
        categoryNameAm: 'የመጨረሻ ፈተና',
        weightPercentage: '35.00',
        minAssessmentsCount: 1,
        dropLowestCount: 0,
      },
    ],
    gradeScales: [
      {
        letterGrade: 'A',
        labelEn: 'Excellent',
        labelAm: 'እጅግ በጣም ጥሩ',
        minPercentage: '90.00',
        maxPercentage: '100.00',
        gradePoints: '4.00',
        isPassing: true,
        sequenceOrder: 1,
      },
      {
        letterGrade: 'B',
        labelEn: 'Very Good',
        labelAm: 'በጣም ጥሩ',
        minPercentage: '75.00',
        maxPercentage: '89.99',
        gradePoints: '3.00',
        isPassing: true,
        sequenceOrder: 2,
      },
      {
        letterGrade: 'C',
        labelEn: 'Satisfactory',
        labelAm: 'ጥሩ',
        minPercentage: '60.00',
        maxPercentage: '74.99',
        gradePoints: '2.00',
        isPassing: true,
        sequenceOrder: 3,
      },
      {
        letterGrade: 'F',
        labelEn: 'Fail',
        labelAm: 'ያላለፈ',
        minPercentage: '0.00',
        maxPercentage: '59.99',
        gradePoints: '0.00',
        isPassing: false,
        sequenceOrder: 4,
      },
    ],
  };

  it('computes deterministic course scores for 1,000 students × 6 assessments × 30 sessions within budget', () => {
    const startMs = Date.now();
    const results: Array<{ finalNumericScore: string; letterGrade: string }> = [];

    for (let i = 0; i < 1000; i += 1) {
      const assessments: StudentAssessmentInput[] = [
        {
          assessmentId: `q1-${String(i)}`,
          categoryId: 'cat-quiz',
          maxScore: '10.00',
          status: 'GRADED',
          rawScore: String(5 + (i % 5)),
        },
        {
          assessmentId: `q2-${String(i)}`,
          categoryId: 'cat-quiz',
          maxScore: '10.00',
          status: 'GRADED',
          rawScore: String(7 + (i % 4)),
        },
        {
          assessmentId: `q3-${String(i)}`,
          categoryId: 'cat-quiz',
          maxScore: '10.00',
          status: 'GRADED',
          rawScore: String(8 + (i % 3)),
        },
        {
          assessmentId: `q4-${String(i)}`,
          categoryId: 'cat-quiz',
          maxScore: '10.00',
          status: 'GRADED',
          rawScore: String(6 + (i % 5)),
        },
        {
          assessmentId: `mid-${String(i)}`,
          categoryId: 'cat-mid',
          maxScore: '50.00',
          status: 'GRADED',
          rawScore: String(25 + (i % 25)),
        },
        {
          assessmentId: `fin-${String(i)}`,
          categoryId: 'cat-final',
          maxScore: '100.00',
          status: 'GRADED',
          rawScore: String(55 + (i % 45)),
        },
      ];

      // 30 attendance sessions distributed across present/late/excused/absent
      const lateCount = i % 4;
      const excusedCount = i % 3;
      const absentCount = i % 5;
      const presentCount = 30 - lateCount - excusedCount - absentCount;
      const attendance: StudentAttendanceInput = {
        presentCount,
        lateCount,
        excusedCount,
        absentCount,
      };

      const breakdown = calculateStudentCourseScore(benchmarkPolicy, assessments, attendance);
      results.push({
        finalNumericScore: breakdown.finalNumericScore,
        letterGrade: breakdown.letterGrade,
      });
    }

    const elapsedMs = Date.now() - startMs;
    expect(results).toHaveLength(1000);
    expect(results[0]?.letterGrade).toMatch(/^[ABCF]$/);
    // Deterministic verification for student index 0:
    // Quizzes sorted ratios: 0.5(dropped), 0.6, 0.7, 0.8 => earned 21 / max 30 = 70% * 30% = 21.00
    // Midterm: 25/50 = 50% * 25% = 12.50
    // Final: 55/100 = 55% * 35% = 19.25
    // Attendance: 30 present / 30 = 100% * 10% = 10.00 => Total = 62.75% (C)
    expect(results[0]).toEqual({ finalNumericScore: '62.75', letterGrade: 'C' });
    expect(elapsedMs).toBeLessThan(2500);
  });

  it('exports 1,000-row course-grades CSV and XLSX buffers with Ge’ez & formula neutralization within budget', async () => {
    const rows: ReportResponseDto['rows'] = Array.from({ length: 1000 }, (_, i) => ({
      studentCode: `EEGG-2019-${String(i + 1).padStart(4, '0')}`,
      fullName: i === 0 ? '=SUM(A1:A2)' : `ተማሪ ሰላም ${String(i + 1)}`,
      finalPercentage: `${String(60 + (i % 40))}.00`,
      letterGrade: i % 3 === 0 ? 'A' : 'B',
      attendancePercentage: '96.67',
    }));

    const report: ReportResponseDto = {
      type: 'course-grades',
      titleEn: 'Benchmark Course Grade Sheet',
      titleAm: 'የኮርስ ውጤት ሪፖርት',
      generatedAt: new Date('2026-12-06T00:00:00.000Z').toISOString(),
      columns: [
        { key: 'studentCode', labelEn: 'Student Code', labelAm: 'የተማሪ መለያ' },
        { key: 'fullName', labelEn: 'Full Name', labelAm: 'ሙሉ ስም' },
        { key: 'finalPercentage', labelEn: 'Final %', labelAm: 'ጠቅላላ %' },
        { key: 'letterGrade', labelEn: 'Grade', labelAm: 'ደረጃ' },
        { key: 'attendancePercentage', labelEn: 'Attendance %', labelAm: 'ክትትል %' },
      ],
      rows,
      total: rows.length,
    };

    const startMs = Date.now();
    const csvBuffer = buildCsvReportBuffer(report, 'am');
    const xlsxBuffer = await buildXlsxReportBuffer(report, 'en');
    const elapsedMs = Date.now() - startMs;

    const csvText = csvBuffer.toString('utf8');
    expect(csvText.startsWith('\uFEFF')).toBe(true);
    expect(csvText).toContain('"\'=SUM(A1:A2)"');
    expect(csvText).toContain('ተማሪ ሰላም 1000');
    expect(xlsxBuffer.subarray(0, 2).toString('ascii')).toBe('PK');
    expect(xlsxBuffer.length).toBeGreaterThan(10000);
    expect(elapsedMs).toBeLessThan(3000);
  });
});
