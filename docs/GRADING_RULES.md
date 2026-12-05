# Configurable Grading Engine & Result Approval Workflow — eStudent

**Document Status:** Phase 1 Domain Specification (Pending Institutional Confirmation of Official Rules)  
**Critical Governance Rule:** **Do NOT invent or hardcode Enda Eyesus Gibi Gubae's official grading rules.** Every weight, grade boundary, rounding rule, missing-mark behavior, attendance weighting, and GPA setting is stored as configurable, versioned data managed by authorized Super Admins.

---

## 1. Grading Policy Configuration Model

### 1.1 Policy & Versioning Structure **[APPROVED]**

- **`GradingPolicy`** defines the logical rule container (`scopeType`: `INSTITUTION` default, or `PROGRAM` / `COURSE` override).
- **`GradingPolicyVersion`** holds the concrete, executable parameters.
  - While `status === 'DRAFT'`, Super Admin can edit weights, scales, rounding, and run simulations.
  - Before activation, the backend runs strict **Policy Validation**.
  - Upon activation (`status = 'ACTIVE'`, `isImmutable = true`), the version is permanently frozen. Editing rules later clones a new `version + 1` draft.
  - Every `CourseResult` and `ResultSubmission` permanently links to the `gradingPolicyVersionId` used at calculation time. **Published results are never silently recalculated** when a newer policy version is activated.

### 1.2 Configurable Parameters (`GradingPolicyVersion`)

| Parameter                         | Type / Options                                                                                    | Purpose                                                                                                                                     |
| :-------------------------------- | :------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------ |
| `assessmentWeights[]`             | `categoryId` + `weightPercentage` (`0..100`) + `dropLowestCount`                                  | Defines percentage weight per Assessment Category                                                                                           |
| `requireWeightsSumTo100`          | `Boolean` (default `true`)                                                                        | Enforces total weight (assessments + attendance if enabled) = `100.00%`; overrideable only if institution explicitly approves another model |
| `roundingMode`                    | `HALF_UP` \| `HALF_EVEN` \| `FLOOR` \| `CEILING`                                                  | Explicit decimal rounding rule applied at final percentage (or configured step)                                                             |
| `roundingPrecision`               | `Int` (`0`, `1`, or `2`, default `2`)                                                             | Decimal places retained                                                                                                                     |
| `missingMarkRule`                 | `ZERO` \| `PRORATE` \| `INCOMPLETE_FAIL`                                                          | Behavior when a student has `MISSING` marks (excused marks can be prorated cleanly)                                                         |
| `passThresholdPercentage`         | `Decimal(5,2)`                                                                                    | Minimum final percentage required to pass                                                                                                   |
| `attendanceEnabled`               | `Boolean` (default `false`)                                                                       | Whether attendance contributes points to final numeric score                                                                                |
| `attendanceWeightPercentage`      | `Decimal(5,2)` (default `0.00`)                                                                   | Weight of attendance when `attendanceEnabled = true`                                                                                        |
| `attendanceLateWeight`            | `Decimal(3,2)` (e.g. `0.50` or `1.00`)                                                            | Credit fraction assigned to `LATE` attendance status                                                                                        |
| `attendanceExcusedAsPresent`      | `Boolean` (default `true`)                                                                        | Whether `EXCUSED` counts positively or is excluded from denominator                                                                         |
| `attendanceMinRequiredPercentage` | `Decimal(5,2)` nullable                                                                           | Optional eligibility gate; if student falls below threshold, marks fail/ineligible flag                                                     |
| `gpaScaleEnabled`                 | `Boolean` (default `false`)                                                                       | Enables grade points (`gradePoints`) and GPA/CGPA computation                                                                               |
| `gradeScales[]`                   | `letterGrade`, `labelEn`, `labelAm`, `minPercentage`, `maxPercentage`, `gradePoints`, `isPassing` | Ordered grade boundaries                                                                                                                    |

---

## 2. Policy Validation Rules (Enforced Before Activation) **[APPROVED]**

1. **Weight Sum Check:** If `requireWeightsSumTo100 = true`, then:
   $$\sum \text{assessmentWeights.weightPercentage} + (\text{attendanceEnabled} \ ? \ \text{attendanceWeightPercentage} : 0) = 100.00$$
   using exact decimal arithmetic (tolerance `0`).
2. **Non-Negative Weights & Unique Categories:** Each `AssessmentCategory` appears at most once per `GradingPolicyVersion`, with `weightPercentage >= 0`.
3. **Complete, Non-Overlapping Grade Scale:**
   - Sorted `GradeScale` ranges `[minPercentage, maxPercentage]` must cover `0.00` through `100.00` without gaps and without overlapping intervals.
   - Example boundary convention: continuous intervals using half-open or explicit inclusive bounds evaluated deterministically in descending order (`score >= minPercentage && score <= maxPercentage`, e.g., `90.00–100.00`, `85.00–89.99` when precision = `2`, or exact threshold comparison against sorted `minPercentage` thresholds). _Exact boundary inclusiveness (`[min, nextMin)`) is stored cleanly by rounding `finalNumericScore` to `roundingPrecision` BEFORE matching against `minPercentage <= finalScore <= maxPercentage`._
4. **Pass Consistency:** Grade bands marked `isPassing = true` must align with `passThresholdPercentage` (no passing grade below threshold unless explicitly flagged).
5. **Non-Empty Policy:** At least one assessment weight or attendance rule and at least one grade scale must exist.

---

## 3. Deterministic Decimal Calculation Pipeline

All calculations run on the NestJS backend using arbitrary-precision decimal arithmetic (e.g., `decimal.js`)—never native JS IEEE-754 floating point—to guarantee identical results across environments.

### Step-by-Step Algorithm

1. **Collect Offering Assessments & Marks** for an `Enrollment`:
   - Group `Assessment`s in the `CourseOffering` by `categoryId`.
   - For each mark: verify `0 <= rawScore <= assessment.maxScore` and `courseOfferingId` match.
2. **Handle Missing & Excused Marks per Category:**
   - **Excused (`status = EXCUSED`):** Excluded from that student's category denominator (prorated across remaining assessments in the same category; if all assessments in a category are excused, prorated across remaining categories or flagged per policy).
   - **Missing (`status = MISSING` or unentered):**
     - `ZERO`: treats `rawScore = 0`.
     - `PRORATE`: excludes the missing assessment from the category denominator (only if allowed by policy).
     - `INCOMPLETE_FAIL`: flags result as Incomplete (`I` / fail) until marks are entered or explicitly excused.
   - **Drop Lowest (`dropLowestCount > 0`):** Drops lowest normalized scores within the category when assessment count exceeds `dropLowestCount`.
3. **Normalize Assessment Scores to Percentage (`0–100`):**
   - For multiple assessments in one category: sum earned points vs sum possible `maxScore` (or average normalized percentages—configurable, defaulting to weighted-by-maxScore sum: $\frac{\sum \text{rawScore}}{\sum \text{maxScore}} \times 100$).
4. **Compute Weighted Assessment Score:**
   $$\text{WeightedAssessment} = \sum_{c} \left( \text{CategoryPct}_c \times \frac{\text{Weight}_c}{100} \right)$$
   - If a configured category has **zero** assessments created in the offering yet (mid-semester preview), prorate active weights for preview only and flag `isComplete = false` so incomplete offerings cannot be finalized unintentionally!
5. **Compute Attendance Contribution (if `attendanceEnabled = true`):**
   - Count `PRESENT` (`1.0`), `LATE` (`attendanceLateWeight`), `EXCUSED` (counted as present or excluded per `attendanceExcusedAsPresent`), `ABSENT` (`0.0`).
   - $\text{AttendancePct} = \frac{\text{EarnedUnits}}{\text{TotalCountedSessions}} \times 100$
   - $\text{AttendanceScore} = \text{AttendancePct} \times \frac{\text{attendanceWeightPercentage}}{100}$
   - If `attendanceMinRequiredPercentage` is set and $\text{AttendancePct} < \text{MinRequired}$, mark `isPassed = false` and record `attendanceEligibilityFailed = true` in breakdown.
6. **Sum & Explicit Rounding:**
   - $\text{RawFinal} = \text{WeightedAssessment} + \text{AttendanceScore}$
   - Round $\text{RawFinal}$ using `policyVersion.roundingMode` and `policyVersion.roundingPrecision` → `finalNumericScore`.
7. **Map Grade Scale & Pass/Fail:**
   - Match `finalNumericScore` to `GradeScale` → `letterGrade`, `gradePoints`, `isPassing`.
   - Set `isPassed = gradeScale.isPassing && (finalNumericScore >= passThresholdPercentage) && !incompleteFail && !attendanceIneligible`.
8. **Persist Full Breakdown (`calculationBreakdownJson`):**
   - Store exact inputs (`assessmentId`, `rawScore`, `maxScore`, `normalizedPct`), weights, attendance summary, unrounded raw score, rounding mode, and policy version ID for 100% transparent teacher/admin review and auditability.

---

## 4. Illustrative Calculation Example (**NOT OFFICIAL INSTITUTIONAL RULES**)

> **Disclaimer:** The weights and scale below are **strictly illustrative** to demonstrate arithmetic precision and normalization. Enda Eyesus Gibi Gubae must configure and approve its actual rules in the Admin Grading Policy interface.

**Illustrative Policy Settings:**

- Assessment Weights: Assignment `10%`, Quiz `15%`, Midterm `25%`, Final Exam `50%` (Sum = `100%`)
- Attendance Weight: `0%` (`attendanceEnabled = false`)
- Missing Mark Rule: `ZERO` | Rounding: `HALF_UP`, precision `2` | Pass Threshold: `50.00%`
- Illustrative Raw Marks for Student X:
  - Assignment (Max `20`): scored `17` → Normalized: $\frac{17}{20} \times 100 = 85.00\%$ → Contribution: $85.00 \times 0.10 = 8.5000$
  - Quiz (Max `15`): scored `11.25` → Normalized: $\frac{11.25}{15} \times 100 = 75.00\%$ → Contribution: $75.00 \times 0.15 = 11.2500$
  - Midterm (Max `25`): scored `20` → Normalized: $\frac{20}{25} \times 100 = 80.00\%$ → Contribution: $80.00 \times 0.25 = 20.0000$
  - Final Exam (Max `50`): scored `45` → Normalized: $\frac{45}{50} \times 100 = 90.00\%$ → Contribution: $90.00 \times 0.50 = 45.0000$
- **Final Score:** $8.5000 + 11.2500 + 20.0000 + 45.0000 = 84.75\%$

---

## 5. Policy Simulation Mode (Phase 6) **[APPROVED]**

Before activating a `DRAFT` `GradingPolicyVersion`, Super Admin can run `POST /api/v1/grading-policies/:versionId/simulate`:

- Accepts either synthetic test mark inputs OR a read-only replay against an existing `CourseOffering`.
- Returns computed score distribution, grade counts (`A`, `B`, etc.), pass/fail rate, and edge-case warnings **without writing to `CourseResult`**.

---

## 6. Result Approval, Publication & Revision Workflow (Phase 7) **[APPROVED]**

```mermaid
stateDiagram-v2
    [*] --> DRAFT : Teacher enters marks & calculates preview
    DRAFT --> SUBMITTED : Teacher submits and freezes snapshot
    SUBMITTED --> REJECTED : Super Admin rejects with reason
    REJECTED --> DRAFT : Teacher unlocks & corrects marks
    SUBMITTED --> APPROVED : Super Admin approves submission
    APPROVED --> PUBLISHED : Super Admin publishes atomically
    PUBLISHED --> PUBLISHED : Authorized correction creates ResultRevision
```

### Workflow Invariants

1. **Draft Isolation:** In `DRAFT`, `SUBMITTED`, `REJECTED`, and `APPROVED` states, `CourseResult` is **never visible** to students.
2. **Freeze on Submit:** When Teacher calls `POST /course-offerings/:id/results/submit`:
   - All assessments and marks in that offering are locked (`Assessment.isLocked = true`).
   - System calculates results inside a transaction, writes `ResultSubmission` + frozen `ResultSubmissionItem` rows, and computes `snapshotHash = SHA-256(canonical sorted items)`.
   - Duplicate concurrent submissions are blocked by the partial unique index `WHERE status IN ('SUBMITTED', 'APPROVED')`.
3. **Review & Rejection Loop:**
   - Super Admin inspects frozen `ResultSubmissionItem`s vs marks.
   - If rejected (`POST /result-submissions/:id/reject`), `rejectionReason` is required; `Assessment.isLocked` unlocks back to `false` and `CourseResult.status` returns to `DRAFT` (linking `latestSubmissionId` with status `REJECTED`) so the Teacher can fix marks and resubmit (`submissionNumber + 1`).
4. **Atomic Publication:**
   - `POST /result-submissions/:id/publish` runs inside `prisma.$transaction`:
     1. Verifies `status === 'APPROVED'` and `snapshotHash` integrity.
     2. Marks `ResultSubmission.status = 'PUBLISHED'`, `publishedAt = now()`.
     3. Sets `CourseResult.status = 'PUBLISHED'`, `isLocked = true`, `publishedAt = now()`.
     4. Creates initial `ResultRevision` (`revisionNumber = 1`, baseline record).
     5. Creates `Notification` records for every affected enrolled student.
     6. Appends an `AuditLog` entry.
5. **Post-Publication Corrections:**
   - Direct mark mutation APIs reject edits on published offerings (`409 Conflict`).
   - Only `SUPER_ADMIN` can execute `POST /results/:courseResultId/revisions` with a mandatory `reason` (and optional corrected mark adjustments).
   - Executes inside a transaction: recalculates using the **original `gradingPolicyVersionId`** (unless explicitly migrated with documented audit decision), updates `CourseResult` (`revisionNumber + 1`, `version + 1`), inserts an immutable `ResultRevision` (`previousScore`, `newScore`, `previousLetterGrade`, `newLetterGrade`, `reason`, `requestedById`, `approvedById`), and logs `AuditLog`.

---

## 7. Unresolved Grading Decisions Required Before Production **[UNRESOLVED]**

- **DEC-05:** Official list of assessment categories (AM/EN), default institutional weights, letter grade scale boundaries, passing threshold, rounding mode, missing mark rule, and whether GPA/CGPA applies.
- **DEC-06:** Whether attendance contributes points to final course grades and whether minimum attendance percentage enforces automatic failure/exam ineligibility.
- **DEC-08:** Whether a student receives an automatic notification when an authorized post-publication `ResultRevision` modifies their released grade.
