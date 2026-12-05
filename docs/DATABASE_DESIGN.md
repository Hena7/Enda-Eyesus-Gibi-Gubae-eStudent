# PostgreSQL Database Design — eStudent

**Document Status:** Phase 1 Schema Specification (Pending Review & Approval)  
**Target Engine:** PostgreSQL 16+ (Local Docker Compose & Neon PostgreSQL)  
**ORM & Migrations:** Prisma ORM (`prisma migrate` exclusively; manual production DDL prohibited)

---

## 1. Core Schema Engineering Principles **[APPROVED / PROPOSED]**

1. **UUID Primary Keys:** All domain tables use UUIDv4/UUIDv7 primary keys (`@id @default(uuid())`) to prevent sequential enumeration of user/student/result IDs in URLs and API contracts. Human-readable institutional identifiers (`studentCode`, `teacherCode`, `courseCode`, `certificateNumber`) are separate unique columns.
2. **Strict Financial/Academic Precision:** Marks, weights, percentages, grade boundaries, and GPAs use PostgreSQL `NUMERIC` (`Decimal` in Prisma), **never binary floating-point (`FLOAT`/`DOUBLE`)**, avoiding rounding drift.
3. **5-Year Historical Preservation (`ON DELETE RESTRICT` + Archiving):**
   - Referenced academic records (`AcademicYear`, `Semester`, `Program`, `AcademicLevel`, `ClassGroup`, `Course`, `Student`, `Teacher`, `GradingPolicyVersion`, `Enrollment`, `CourseResult`) **must not** be hard-deleted.
   - Foreign keys default to `ON DELETE RESTRICT` to prevent accidental cascade data loss; soft archiving (`isArchived`, `archivedAt`, `status = 'ARCHIVED'`) preserves referential integrity for ≥ 5 years.
4. **Immutable Historical Snapshots:**
   - `StudentAcademicHistory` tracks placement per academic year/level separately from mutable `Student` profile fields.
   - `GradingPolicyVersion` freezes upon activation (`isImmutable = true`).
   - `ResultSubmissionItem` and `ResultRevision` preserve frozen submission snapshots and post-publication audit trails.
   - `Certificate.snapshotPayloadJson` freezes issued award metadata independently of later profile/course edits.
5. **Relational Same-Offering Enforcement (Composite FK Pattern):**
   - `StudentAssessmentMark` and `AttendanceRecord` carry `courseOfferingId` alongside `enrollmentId` and `assessmentId`/`attendanceSessionId`, with composite FKs referencing `(id, courseOfferingId)` on `Enrollment`, `Assessment`, and `AttendanceSession`. PostgreSQL itself guarantees a student's mark or attendance can **never** attach to a different course offering.
6. **Optimistic Concurrency:** `StudentAssessmentMark`, `CourseResult`, and `ResultSubmission` include an integer `version` column checked during updates to prevent silent lost updates when concurrent edits occur.

---

## 2. Phase Rollout Mapping

| Phase | Tables Introduced |
| :--- | :--- |
| **Phase 2 (Foundation Migration)** | `Role`, `Permission`, `RolePermission`, `User`, `Department`, `Program`, `AcademicYear`, `Semester`, `AcademicLevel`, `ClassGroup`, `Student`, `Teacher`, `StudentAcademicHistory`, `Course`, `CourseOffering`, `TeacherAssignment`, `Enrollment` |
| **Phase 3 (Auth & Sessions)** | `ActivationCode`, `RefreshSession`, `PasswordResetToken`, `AuditLog`, `SystemSetting` |
| **Phase 5 (Teacher Operations)** | `AssessmentCategory`, `Assessment`, `StudentAssessmentMark`, `AttendanceSession`, `AttendanceRecord` |
| **Phase 6 (Grading Engine)** | `GradingPolicy`, `GradingPolicyVersion`, `AssessmentWeight`, `GradeScale` |
| **Phase 7 (Result Workflow)** | `ResultSubmission`, `ResultSubmissionItem`, `CourseResult`, `ResultRevision` |
| **Phase 9 (Reports, Certs, Notices, Ops)** | `CertificateTemplate`, `Certificate`, `Announcement`, `Notification`, `BackupRecord` |

---

## 3. Entity Catalog & Table Specifications

### 3.1 Identity & Access Control Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`roles`** | `id` (UUID PK), `code` (Enum: `SUPER_ADMIN`, `TEACHER`, `STUDENT`), `name_en` (VarChar 80), `name_am` (VarChar 80), `description` (Text?), `is_system` (Boolean) | `UNIQUE(code)` |
| **`permissions`** | `id` (UUID PK), `code` (VarChar 80), `module` (VarChar 40), `description` (Text?) | `UNIQUE(code)`, `INDEX(module)` |
| **`role_permissions`** | `id` (UUID PK), `role_id` (FK → `roles`), `permission_id` (FK → `permissions`) | `UNIQUE(role_id, permission_id)` |
| **`users`** | `id` (UUID PK), `role_id` (FK → `roles`), `phone` (VarChar 32?), `email` (VarChar 255?), `username` (VarChar 64?), `password_hash` (Text?), `status` (Enum: `PENDING_ACTIVATION`, `ACTIVE`, `INACTIVE`, `SUSPENDED`), `preferred_locale` (Enum: `am`, `en`, default `am`), `token_version` (Int, default 1), `last_login_at` (Timestamptz?), `activated_at` (Timestamptz?), `deactivated_at` (Timestamptz?), `created_at`, `updated_at` | Partial `UNIQUE(phone) WHERE phone IS NOT NULL`; Partial `UNIQUE(LOWER(email)) WHERE email IS NOT NULL`; Partial `UNIQUE(LOWER(username)) WHERE username IS NOT NULL`; `CHECK (phone IS NOT NULL OR email IS NOT NULL OR username IS NOT NULL)`; `INDEX(status, role_id)` |
| **`activation_codes`** | `id` (UUID PK), `user_id` (FK → `users`), `code_hash` (Char 64), `expires_at` (Timestamptz), `used_at` (Timestamptz?), `attempts` (Int, default 0), `max_attempts` (Int, default 5), `created_by_id` (FK → `users`), `created_at` | `INDEX(user_id, expires_at)` |
| **`refresh_sessions`** | `id` (UUID PK), `user_id` (FK → `users`), `token_family_id` (UUID), `token_hash` (Char 64), `user_agent` (VarChar 512?), `ip_hash` (Char 64?), `expires_at` (Timestamptz), `revoked_at` (Timestamptz?), `revoked_reason` (VarChar 80?), `replaced_by_session_id` (UUID?), `created_at` | `UNIQUE(token_hash)`, `INDEX(user_id, revoked_at)`, `INDEX(token_family_id)`, `INDEX(expires_at)` |
| **`password_reset_tokens`** | `id` (UUID PK), `user_id` (FK → `users`), `token_hash` (Char 64), `issued_by_admin_id` (FK → `users`?), `expires_at` (Timestamptz), `used_at` (Timestamptz?), `created_at` | `UNIQUE(token_hash)`, `INDEX(user_id, expires_at)` |

> **Column Naming Note:** To avoid ambiguity with foreign keys named `student_id` (UUID), the institutional student identifier on `students` is named `student_code` (displayed in UI/API docs as *Student ID*, e.g. `EEGG-2019-0001`).

---

### 3.2 People & Historical Placement Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`students`** | `id` (UUID PK), `user_id` (UUID unique FK → `users`), `student_code` (VarChar 40), `first_name_en`, `middle_name_en`?, `last_name_en`, `first_name_am`, `middle_name_am`?, `last_name_am`, `gender` (Enum: `MALE`, `FEMALE`), `date_of_birth` (Date?), `phone` (VarChar 32?), `email` (VarChar 255?), `emergency_contact_name` (VarChar 150?), `emergency_contact_phone` (VarChar 32?), `photo_object_key` (VarChar 255?), `admission_date` (Date), `enrollment_status` (Enum: `ACTIVE`, `ON_LEAVE`, `GRADUATED`, `WITHDRAWN`, `SUSPENDED`, `ARCHIVED`), `current_program_id` (FK → `programs`?), `current_academic_level_id` (FK → `academic_levels`?), `current_class_group_id` (FK → `class_groups`?), `is_archived` (Boolean, default false), `archived_at` (Timestamptz?), `created_at`, `updated_at` | `UNIQUE(user_id)`, `UNIQUE(student_code)`, `INDEX(enrollment_status, is_archived)`, `INDEX(current_program_id, current_academic_level_id)`, `INDEX(last_name_en, first_name_en)`, `INDEX(first_name_am, last_name_am)` |
| **`teachers`** | `id` (UUID PK), `user_id` (UUID unique FK → `users`), `teacher_code` (VarChar 40), `title_en` (VarChar 40?), `title_am` (VarChar 40?), `first_name_en`, `middle_name_en`?, `last_name_en`, `first_name_am`, `middle_name_am`?, `last_name_am`, `department_id` (FK → `departments`?), `specialization` (VarChar 150?), `phone` (VarChar 32?), `email` (VarChar 255?), `hire_date` (Date?), `employment_status` (Enum: `ACTIVE`, `ON_LEAVE`, `INACTIVE`, `ARCHIVED`), `is_archived` (Boolean, default false), `archived_at` (Timestamptz?), `created_at`, `updated_at` | `UNIQUE(user_id)`, `UNIQUE(teacher_code)`, `INDEX(department_id, employment_status)` |
| **`student_academic_histories`** | `id` (UUID PK), `student_id` (FK → `students`), `academic_year_id` (FK → `academic_years`), `semester_id` (FK → `semesters`?), `program_id` (FK → `programs`), `academic_level_id` (FK → `academic_levels`), `class_group_id` (FK → `class_groups`?), `action_type` (Enum: `ADMITTED`, `PROMOTED`, `REPEATED`, `TRANSFERRED`, `GRADUATED`, `WITHDRAWN`), `status` (Enum: `IN_PROGRESS`, `COMPLETED`, `PROMOTED`, `RETAINED`), `promoted_by_id` (FK → `users`?), `effective_date` (Date), `remarks` (Text?), `created_at` | `INDEX(student_id, effective_date DESC)`, `INDEX(academic_year_id, program_id, academic_level_id)` |

---

### 3.3 Academic Structure & Course Delivery Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`departments`** | `id` (UUID PK), `code` (VarChar 30), `name_en` (VarChar 150), `name_am` (VarChar 150), `description` (Text?), `is_active` (Boolean), `is_archived` (Boolean), `archived_at` (Timestamptz?), `created_at`, `updated_at` | `UNIQUE(code)`, `INDEX(is_active, is_archived)` |
| **`programs`** | `id` (UUID PK), `department_id` (FK → `departments`), `code` (VarChar 30), `name_en` (VarChar 150), `name_am` (VarChar 150), `duration_years` (Int?), `description` (Text?), `is_active`, `is_archived`, `archived_at`, `created_at`, `updated_at` | `UNIQUE(code)`, `INDEX(department_id, is_active)` |
| **`academic_years`** | `id` (UUID PK), `code` (VarChar 30), `name_en` (VarChar 100), `name_am` (VarChar 100), `start_date` (Date), `end_date` (Date), `is_current` (Boolean, default false), `status` (Enum: `PLANNED`, `ACTIVE`, `CLOSED`, `ARCHIVED`), `created_at`, `updated_at` | `UNIQUE(code)`, `CHECK(end_date > start_date)`, Partial `UNIQUE(is_current) WHERE is_current = true`, `INDEX(status)` |
| **`semesters`** | `id` (UUID PK), `academic_year_id` (FK → `academic_years`), `code` (VarChar 30), `name_en` (VarChar 100), `name_am` (VarChar 100), `sequence_order` (Int), `start_date` (Date), `end_date` (Date), `is_current` (Boolean, default false), `status` (Enum: `PLANNED`, `ACTIVE`, `GRADING_OPEN`, `CLOSED`, `ARCHIVED`), `created_at`, `updated_at` | `UNIQUE(academic_year_id, code)`, `UNIQUE(academic_year_id, sequence_order)`, `CHECK(end_date > start_date)`, Partial `UNIQUE(is_current) WHERE is_current = true` |
| **`academic_levels`** | `id` (UUID PK), `program_id` (FK → `programs`), `code` (VarChar 30), `name_en` (VarChar 100), `name_am` (VarChar 100), `sequence_order` (Int), `is_active`, `is_archived`, `archived_at`, `created_at`, `updated_at` | `UNIQUE(program_id, code)`, `UNIQUE(program_id, sequence_order)` |
| **`class_groups`** | `id` (UUID PK), `academic_year_id` (FK → `academic_years`), `program_id` (FK → `programs`), `academic_level_id` (FK → `academic_levels`), `code` (VarChar 40), `name_en` (VarChar 120), `name_am` (VarChar 120), `capacity` (Int?), `is_active`, `is_archived`, `archived_at`, `created_at`, `updated_at` | `UNIQUE(academic_year_id, program_id, academic_level_id, code)`, `INDEX(academic_year_id, academic_level_id)` |
| **`courses`** | `id` (UUID PK), `department_id` (FK → `departments`?), `program_id` (FK → `programs`?), `code` (VarChar 30), `title_en` (VarChar 180), `title_am` (VarChar 180), `credit_hours` (Numeric(4,2)?), `description_en` (Text?), `description_am` (Text?), `is_active`, `is_archived`, `archived_at`, `created_at`, `updated_at` | `UNIQUE(code)`, `INDEX(department_id, is_active)`, `INDEX(program_id)` |
| **`course_offerings`** | `id` (UUID PK), `course_id` (FK → `courses`), `semester_id` (FK → `semesters`), `class_group_id` (FK → `class_groups`), `section_code` (VarChar 16, default `'A'`), `grading_policy_version_id` (FK → `grading_policy_versions`?), `max_capacity` (Int?), `status` (Enum: `PLANNED`, `ACTIVE`, `COMPLETED`, `ARCHIVED`), `created_at`, `updated_at` | `UNIQUE(course_id, semester_id, class_group_id, section_code)`, `INDEX(semester_id, status)`, `INDEX(class_group_id)` |
| **`teacher_assignments`** | `id` (UUID PK), `teacher_id` (FK → `teachers`), `course_offering_id` (FK → `course_offerings`), `assignment_role` (Enum: `PRIMARY`, `CO_TEACHER`), `is_active` (Boolean, default true), `assigned_by_id` (FK → `users`), `assigned_at` (Timestamptz), `unassigned_at` (Timestamptz?) | Partial `UNIQUE(teacher_id, course_offering_id) WHERE is_active = true`, `INDEX(teacher_id, is_active)`, `INDEX(course_offering_id, is_active)` |
| **`enrollments`** | `id` (UUID PK), `student_id` (FK → `students`), `course_offering_id` (FK → `course_offerings`), `status` (Enum: `ENROLLED`, `DROPPED`, `COMPLETED`, `WITHDRAWN`), `enrolled_by_id` (FK → `users`?), `enrolled_at` (Timestamptz), `dropped_at` (Timestamptz?), `created_at`, `updated_at` | `UNIQUE(student_id, course_offering_id)`, `UNIQUE(id, course_offering_id)` *(for composite FK integrity)*, `INDEX(course_offering_id, status)`, `INDEX(student_id, status)` |

---

### 3.4 Assessment & Attendance Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`assessment_categories`** | `id` (UUID PK), `code` (VarChar 40), `name_en` (VarChar 100), `name_am` (VarChar 100), `description` (Text?), `is_active` (Boolean), `is_archived` (Boolean), `created_at`, `updated_at` | `UNIQUE(code)` |
| **`assessments`** | `id` (UUID PK), `course_offering_id` (FK → `course_offerings`), `category_id` (FK → `assessment_categories`), `title_en` (VarChar 150), `title_am` (VarChar 150?), `max_score` (Numeric(7,2)), `assessment_date` (Date?), `due_date` (Date?), `sequence_order` (Int), `is_published_to_students` (Boolean, default false), `is_locked` (Boolean, default false), `created_by_teacher_id` (FK → `teachers`), `created_at`, `updated_at` | `CHECK(max_score > 0)`, `UNIQUE(id, course_offering_id)` *(for composite FK)*, `INDEX(course_offering_id, category_id)` |
| **`student_assessment_marks`** | `id` (UUID PK), `course_offering_id` (UUID), `enrollment_id` (UUID), `assessment_id` (UUID), `raw_score` (Numeric(7,2)?), `status` (Enum: `GRADED`, `MISSING`, `EXCUSED`), `remarks` (Text?), `entered_by_id` (FK → `users`), `updated_by_id` (FK → `users`), `version` (Int, default 1), `entered_at`, `updated_at` | `UNIQUE(enrollment_id, assessment_id)`, Composite FK `(enrollment_id, course_offering_id)` → `enrollments(id, course_offering_id)`, Composite FK `(assessment_id, course_offering_id)` → `assessments(id, course_offering_id)`, `CHECK(raw_score IS NULL OR raw_score >= 0)`, `INDEX(assessment_id)`, `INDEX(enrollment_id)` |
| **`attendance_sessions`** | `id` (UUID PK), `course_offering_id` (FK → `course_offerings`), `session_date` (Date), `session_number` (Int, default 1), `start_time` (VarChar 8?), `end_time` (VarChar 8?), `topic_en` (VarChar 180?), `topic_am` (VarChar 180?), `conducted_by_teacher_id` (FK → `teachers`), `status` (Enum: `OPEN`, `FINALIZED`), `created_at`, `updated_at` | `UNIQUE(course_offering_id, session_date, session_number)`, `UNIQUE(id, course_offering_id)` *(for composite FK)*, `INDEX(course_offering_id, session_date DESC)` |
| **`attendance_records`** | `id` (UUID PK), `course_offering_id` (UUID), `attendance_session_id` (UUID), `enrollment_id` (UUID), `status` (Enum: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`), `remarks` (Text?), `recorded_by_id` (FK → `users`), `updated_by_id` (FK → `users`?), `recorded_at`, `updated_at` | `UNIQUE(enrollment_id, attendance_session_id)`, Composite FK `(enrollment_id, course_offering_id)` → `enrollments(id, course_offering_id)`, Composite FK `(attendance_session_id, course_offering_id)` → `attendance_sessions(id, course_offering_id)`, `INDEX(attendance_session_id)`, `INDEX(enrollment_id, status)` |

---

### 3.5 Configurable Grading & Result Workflow Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`grading_policies`** | `id` (UUID PK), `code` (VarChar 40), `name_en` (VarChar 150), `name_am` (VarChar 150), `description` (Text?), `scope_type` (Enum: `INSTITUTION`, `PROGRAM`, `COURSE`), `program_id` (FK → `programs`?), `course_id` (FK → `courses`?), `is_active` (Boolean), `created_by_id` (FK → `users`), `created_at`, `updated_at` | `UNIQUE(code)`, `INDEX(scope_type, is_active)` |
| **`grading_policy_versions`** | `id` (UUID PK), `policy_id` (FK → `grading_policies`), `version` (Int), `status` (Enum: `DRAFT`, `ACTIVE`, `RETIRED`), `require_weights_sum_100` (Boolean, default true), `rounding_mode` (Enum: `HALF_UP`, `HALF_EVEN`, `FLOOR`, `CEILING`), `rounding_precision` (Int, default 2), `missing_mark_rule` (Enum: `ZERO`, `PRORATE`, `INCOMPLETE_FAIL`), `pass_threshold_percentage` (Numeric(5,2)), `attendance_enabled` (Boolean, default false), `attendance_weight_percentage` (Numeric(5,2), default 0), `attendance_min_required_percentage` (Numeric(5,2)?), `attendance_excused_as_present` (Boolean, default true), `attendance_late_weight` (Numeric(3,2), default 0.50), `gpa_scale_enabled` (Boolean, default false), `gpa_scale_max` (Numeric(4,2)?), `is_immutable` (Boolean, default false), `activated_by_id` (FK → `users`?), `activated_at` (Timestamptz?), `created_at`, `updated_at` | `UNIQUE(policy_id, version)`, Partial `UNIQUE(policy_id) WHERE status = 'ACTIVE'`, `CHECK(pass_threshold_percentage >= 0 AND pass_threshold_percentage <= 100)` |
| **`assessment_weights`** | `id` (UUID PK), `policy_version_id` (FK → `grading_policy_versions`), `category_id` (FK → `assessment_categories`), `weight_percentage` (Numeric(5,2)), `min_assessments_count` (Int, default 0), `drop_lowest_count` (Int, default 0) | `UNIQUE(policy_version_id, category_id)`, `CHECK(weight_percentage >= 0 AND weight_percentage <= 100)` |
| **`grade_scales`** | `id` (UUID PK), `policy_version_id` (FK → `grading_policy_versions`), `letter_grade` (VarChar 16), `label_en` (VarChar 60?), `label_am` (VarChar 60?), `min_percentage` (Numeric(5,2)), `max_percentage` (Numeric(5,2)), `grade_points` (Numeric(4,2)?), `is_passing` (Boolean), `sequence_order` (Int) | `UNIQUE(policy_version_id, letter_grade)`, `CHECK(max_percentage >= min_percentage)` |
| **`result_submissions`** | `id` (UUID PK), `course_offering_id` (FK → `course_offerings`), `grading_policy_version_id` (FK → `grading_policy_versions`), `submission_number` (Int), `status` (Enum: `DRAFT`, `SUBMITTED`, `REJECTED`, `APPROVED`, `PUBLISHED`, `SUPERSEDED`), `submitted_by_teacher_id` (FK → `teachers`?), `submitted_at` (Timestamptz?), `reviewed_by_admin_id` (FK → `users`?), `reviewed_at` (Timestamptz?), `rejection_reason` (Text?), `approved_at` (Timestamptz?), `published_by_admin_id` (FK → `users`?), `published_at` (Timestamptz?), `snapshot_hash` (Char 64?), `version` (Int, default 1), `created_at`, `updated_at` | `UNIQUE(course_offering_id, submission_number)`, Partial `UNIQUE(course_offering_id) WHERE status IN ('SUBMITTED', 'APPROVED')`, `INDEX(status, submitted_at DESC)` |
| **`course_results`** | `id` (UUID PK), `enrollment_id` (UUID unique FK → `enrollments`), `course_offering_id` (FK → `course_offerings`), `grading_policy_version_id` (FK → `grading_policy_versions`), `latest_submission_id` (FK → `result_submissions`), `status` (Enum: `DRAFT`, `SUBMITTED`, `REJECTED`, `APPROVED`, `PUBLISHED`), `attendance_percentage` (Numeric(5,2)?), `attendance_score` (Numeric(6,2)?), `weighted_assessment_score` (Numeric(6,2)), `final_numeric_score` (Numeric(6,2)), `letter_grade` (VarChar 16), `grade_points` (Numeric(4,2)?), `is_passed` (Boolean), `calculation_breakdown_json` (Jsonb), `is_locked` (Boolean, default false), `published_at` (Timestamptz?), `revision_number` (Int, default 1), `version` (Int, default 1), `created_at`, `updated_at` | `UNIQUE(enrollment_id)`, `INDEX(course_offering_id, status)`, `INDEX(status, published_at)` |
| **`result_submission_items`** | `id` (UUID PK), `result_submission_id` (FK → `result_submissions`), `enrollment_id` (FK → `enrollments`), `course_result_id` (FK → `course_results`), `frozen_assessment_marks_json` (Jsonb), `attendance_percentage` (Numeric(5,2)?), `final_numeric_score` (Numeric(6,2)), `letter_grade` (VarChar 16), `grade_points` (Numeric(4,2)?), `is_passed` (Boolean), `calculation_breakdown_json` (Jsonb), `created_at` | `UNIQUE(result_submission_id, enrollment_id)` |
| **`result_revisions`** | `id` (UUID PK), `course_result_id` (FK → `course_results`), `enrollment_id` (FK → `enrollments`), `revision_number` (Int), `grading_policy_version_id` (FK → `grading_policy_versions`), `previous_score` (Numeric(6,2)?), `new_score` (Numeric(6,2)), `previous_letter_grade` (VarChar 16?), `new_letter_grade` (VarChar 16), `previous_is_passed` (Boolean?), `new_is_passed` (Boolean), `previous_breakdown_json` (Jsonb?), `new_breakdown_json` (Jsonb), `reason` (Text), `requested_by_id` (FK → `users`), `approved_by_id` (FK → `users`?), `created_at` | `UNIQUE(course_result_id, revision_number)`, `INDEX(enrollment_id, created_at DESC)` |

---

### 3.6 Certificates, Communication & Operations Domain

| Table | Key Columns & Types | Constraints & Indexes |
| :--- | :--- | :--- |
| **`certificate_templates`** | `id` (UUID PK), `code` (VarChar 40), `name_en`, `name_am`, `template_type` (Enum: `COURSE_COMPLETION`, `LEVEL_COMPLETION`, `PROGRAM_GRADUATION`, `TRANSCRIPT`), `layout_config_json` (Jsonb), `header_text_am` (Text), `header_text_en` (Text), `body_template_am` (Text), `body_template_en` (Text), `signatory_title_am` (VarChar 120), `signatory_title_en` (VarChar 120), `is_active` (Boolean), `created_by_id` (FK → `users`), `created_at`, `updated_at` | `UNIQUE(code)` |
| **`certificates`** | `id` (UUID PK), `certificate_number` (VarChar 60), `verification_token` (VarChar 64), `student_id` (FK → `students`), `template_id` (FK → `certificate_templates`), `program_id` (FK → `programs`?), `academic_level_id` (FK → `academic_levels`?), `course_offering_id` (FK → `course_offerings`?), `issue_date` (Date), `status` (Enum: `ISSUED`, `REVOKED`), `revoked_at` (Timestamptz?), `revoked_reason` (Text?), `issued_by_id` (FK → `users`), `snapshot_payload_json` (Jsonb), `pdf_object_key` (VarChar 255?), `created_at` | `UNIQUE(certificate_number)`, `UNIQUE(verification_token)`, `INDEX(student_id, status)` |
| **`announcements`** | `id` (UUID PK), `title_en` (VarChar 200), `title_am` (VarChar 200), `body_en` (Text), `body_am` (Text), `audience_type` (Enum: `ALL`, `SUPER_ADMIN`, `TEACHER`, `STUDENT`, `PROGRAM`, `CLASS_GROUP`, `COURSE_OFFERING`), `target_id` (UUID?), `priority` (Enum: `NORMAL`, `IMPORTANT`, `URGENT`), `status` (Enum: `DRAFT`, `PUBLISHED`, `ARCHIVED`), `published_by_id` (FK → `users`), `published_at` (Timestamptz?), `expires_at` (Timestamptz?), `created_at`, `updated_at` | `INDEX(status, audience_type, published_at DESC)` |
| **`notifications`** | `id` (UUID PK), `user_id` (FK → `users`), `type` (Enum: `RESULT_PUBLISHED`, `RESULT_SUBMITTED`, `RESULT_REJECTED`, `ANNOUNCEMENT`, `ACCOUNT_SECURITY`, `SYSTEM`), `title_en`, `title_am`, `message_en`, `message_am`, `reference_type` (VarChar 40?), `reference_id` (UUID?), `is_read` (Boolean, default false), `read_at` (Timestamptz?), `created_at` | `INDEX(user_id, is_read, created_at DESC)` |
| **`system_settings`** | `id` (UUID PK), `key` (VarChar 80), `value_json` (Jsonb), `category` (Enum: `INSTITUTION`, `AUTH`, `ACADEMIC`, `GRADING`, `BRANDING`, `BACKUP`), `description` (Text?), `updated_by_id` (FK → `users`?), `updated_at` | `UNIQUE(key)`, `INDEX(category)` |
| **`audit_logs`** | `id` (UUID PK), `actor_user_id` (FK → `users`?), `actor_role` (VarChar 30?), `action` (VarChar 80), `entity_type` (VarChar 60), `entity_id` (VarChar 80?), `before_json` (Jsonb?), `after_json` (Jsonb?), `reason` (Text?), `request_id` (VarChar 64?), `ip_hash` (Char 64?), `user_agent` (VarChar 300?), `created_at` (Timestamptz) | Append-only (no `UPDATE`/`DELETE` endpoints); `INDEX(entity_type, entity_id, created_at DESC)`, `INDEX(actor_user_id, created_at DESC)`, `INDEX(action, created_at DESC)` |
| **`backup_records`** | `id` (UUID PK), `backup_type` (Enum: `DAILY_ENCRYPTED`, `WEEKLY_INDEPENDENT`, `SEMESTER_ARCHIVE`, `PRE_MIGRATION`), `storage_location` (VarChar 255), `checksum_sha256` (Char 64), `size_bytes` (BigInt), `status` (Enum: `STARTED`, `SUCCEEDED`, `FAILED`, `VERIFIED_RESTORE`), `restore_tested_at` (Timestamptz?), `notes` (Text?), `triggered_by` (VarChar 40), `created_at` | `INDEX(backup_type, created_at DESC)` |

---

## 4. Capacity & Query Performance Sizing (500–1,000 Students, 5+ Years)

| Table | 5-Year Projected Rows (Est.) | Primary Query Pattern & Indexing Strategy |
| :--- | :---: | :--- |
| `students` | ~1,500–2,500 (active + graduated/archived) | Indexed on `student_code`, `enrollment_status`, `current_program_id`; paginated lists (`limit <= 50`) |
| `enrollments` | ~10,000–25,000 (1,000 students × 4–5 courses × 5 yrs) | Composite indexes on `(course_offering_id, status)` and `(student_id, status)` |
| `attendance_records` | ~250,000–500,000 | Composite index on `(attendance_session_id)` and `(enrollment_id, status)` for fast student attendance % summaries |
| `student_assessment_marks` | ~100,000–200,000 | Composite index on `(assessment_id)` and `(enrollment_id)` |
| `course_results` | ~10,000–25,000 | Unique `(enrollment_id)` + `(course_offering_id, status)` + `(status, published_at)` |
| `audit_logs` | ~50,000–150,000 | Time-ordered B-tree indexes `(created_at DESC)`, `(entity_type, entity_id)` |

Total active relational database size over 5 years is estimated well under **300–500 MB** (excluding binary photos stored in private object storage), comfortably fitting within Neon starter storage limits once monitored regularly (see [DEPLOYMENT.md](./DEPLOYMENT.md)).

---

## 5. Transaction & Concurrency Boundaries **[APPROVED]**

The following operations **must** execute inside a single `prisma.$transaction(...)`:
1. **Student Registration + User Creation + Student ID Sequence Allocation + Initial `StudentAcademicHistory`:** prevents orphaned users or duplicate `studentCode` under concurrent registration.
2. **Student Promotion:** updates `Student.current*` pointers and inserts `StudentAcademicHistory` + new `Enrollment`s atomically.
3. **Batch Attendance / Bulk Marks Save:** validates same-offering integrity and optimistic `version` for every row; rejects entire batch on invalid bounds or locked submission.
4. **Result Submission (`DRAFT → SUBMITTED`):** locks assessments, computes `snapshotHash`, inserts `ResultSubmission` + `ResultSubmissionItem` snapshot rows, and updates `CourseResult.status`.
5. **Result Publication (`APPROVED → PUBLISHED`):** updates `ResultSubmission`, publishes `CourseResult` rows, inserts student `Notification` rows, and logs `AuditLog` in one atomic commit.
6. **Authorized Post-Publication Correction:** updates `CourseResult` (bumping `revisionNumber` & `version`), inserts immutable `ResultRevision`, and writes `AuditLog`.
