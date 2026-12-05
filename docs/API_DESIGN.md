# REST API Design & Module Contracts — eStudent

**Document Status:** Phase 1 API Specification (Pending Review & Approval)  
**Base Prefix:** `/api/v1`  
**Contract Generation:** NestJS Swagger / OpenAPI 3.1 → generated TypeScript types in `packages/contracts`

---

## 1. API Conventions & Cross-Cutting Contracts

### 1.1 Standard Query & Pagination Parameters

All list endpoints enforce bounded pagination (`limit` capped at `100`, default `20`):

- Query: `?page=1&limit=20&search=...&sortBy=createdAt&sortOrder=desc` (+ domain filters such as `programId`, `semesterId`, `status`, `isArchived`).
- Response envelope:

```json
{
  "data": [],
  "meta": {
    "page": 1,
    "limit": 20,
    "total": 420,
    "totalPages": 21
  }
}
```

### 1.2 Standard Error Response Contract

Every error returns a deterministic structure containing a machine-readable `errorCode` (mapped to Amharic/English UI messages via `next-intl`) and `requestId` for log correlation—never stack traces or sensitive SQL details:

```json
{
  "statusCode": 409,
  "errorCode": "RESULT_SUBMISSION_LOCKED",
  "message": "Marks cannot be edited while results are submitted or published.",
  "details": [],
  "requestId": "req_01J...",
  "timestamp": "2026-12-05T06:00:00.000Z",
  "path": "/api/v1/assessments/uuid/marks/bulk"
}
```

### 1.3 Concurrency & Idempotency Rules

- Mutable grading entities (`StudentAssessmentMark`, `CourseResult`, `ResultSubmission`) include a `version` integer. Bulk mark updates and state transitions verify `version` to prevent stale overwrites (`409 Conflict` with `errorCode: STALE_VERSION`).
- Result submissions prevent duplicates via server-side status guard + partial unique DB index.

---

## 2. Endpoint Catalog by Backend Module

> **Notation:** `Role` indicates the minimum permitted role (`Public`, `Authenticated`, `SUPER_ADMIN`, `TEACHER`, `STUDENT`). Resource ownership is always checked server-side (see [ROLE_PERMISSIONS.md](./ROLE_PERMISSIONS.md)).

### 2.1 Auth & Account Lifecycle (`auth`)

| Method  | Path                            | Access                     | Summary & Key Rules                                                                                                                                                                                                                  |
| :------ | :------------------------------ | :------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST`  | `/auth/login`                   | Public (Strict Rate Limit) | Authenticates via identifier (phone/email/username) + Argon2id password. Returns short-lived access token + sets `HttpOnly` refresh cookie (or JSON refresh fallback if configured). Generic failure message on invalid credentials. |
| `POST`  | `/auth/refresh`                 | Refresh Cookie / Token     | Rotates refresh token within `tokenFamilyId`. Reuse of an already-rotated token revokes the entire session family (`401`).                                                                                                           |
| `POST`  | `/auth/logout`                  | Authenticated              | Revokes current `RefreshSession` and clears cookie.                                                                                                                                                                                  |
| `POST`  | `/auth/activate`                | Public (Strict Rate Limit) | Consumes one-time activation code + identifier + new strong password; sets Argon2id hash, marks account `ACTIVE`.                                                                                                                    |
| `POST`  | `/auth/password/change`         | Authenticated              | Verifies current password, updates hash, revokes other active sessions.                                                                                                                                                              |
| `POST`  | `/auth/password/reset-complete` | Public (Strict Rate Limit) | Completes admin-assisted reset using one-time `PasswordResetToken` + new password.                                                                                                                                                   |
| `GET`   | `/auth/me`                      | Authenticated              | Returns active user profile, role, permissions, `preferredLocale`, and linked student/teacher summary.                                                                                                                               |
| `PATCH` | `/auth/me/preferences`          | Authenticated              | Updates `preferredLocale` (`am` \| `en`).                                                                                                                                                                                            |

### 2.2 User & Session Administration (`users`)

| Method  | Path                              | Access        | Summary & Key Rules                                                                                                            |
| :------ | :-------------------------------- | :------------ | :----------------------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/users`                          | `SUPER_ADMIN` | Paginated search/filter by `role`, `status`, query string.                                                                     |
| `POST`  | `/users`                          | `SUPER_ADMIN` | Creates user (`PENDING_ACTIVATION`) and issues one-time activation code (displayed once to admin for secure handoff).          |
| `PATCH` | `/users/:id/status`               | `SUPER_ADMIN` | Activates or deactivates/suspends user; deactivation revokes all `RefreshSession` rows + increments `tokenVersion` atomically. |
| `POST`  | `/users/:id/activation-code`      | `SUPER_ADMIN` | Re-issues fresh one-time activation code for unactivated account (invalidates prior code).                                     |
| `POST`  | `/users/:id/password-reset-token` | `SUPER_ADMIN` | Issues admin-assisted one-time password reset token (no paid SMS/email required).                                              |
| `POST`  | `/users/:id/revoke-sessions`      | `SUPER_ADMIN` | Forces logout across all devices for the target user.                                                                          |

### 2.3 People: Students & Teachers (`students`, `teachers`)

| Method          | Path                    | Access        | Summary & Key Rules                                                                                                                        |
| :-------------- | :---------------------- | :------------ | :----------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`           | `/students`             | `SUPER_ADMIN` | Paginated search by `studentCode`, AM/EN name, `programId`, `academicLevelId`, `classGroupId`, `enrollmentStatus`, `isArchived`.           |
| `POST`          | `/students`             | `SUPER_ADMIN` | Transactional creation of `User` + `Student` + unique `studentCode` + initial `StudentAcademicHistory` + one-time activation code.         |
| `POST`          | `/students/import`      | `SUPER_ADMIN` | Validates uploaded CSV/Excel file, reports row errors, commits valid batch transactionally (dry-run preview supported via `?dryRun=true`). |
| `GET`           | `/students/:id`         | `SUPER_ADMIN` | Full student record + current placement summary.                                                                                           |
| `PATCH`         | `/students/:id`         | `SUPER_ADMIN` | Updates profile fields; does not overwrite historical `StudentAcademicHistory`.                                                            |
| `POST`          | `/students/:id/photo`   | `SUPER_ADMIN` | Validates image MIME/magic bytes/size, stores in private object storage (`photoObjectKey`).                                                |
| `POST`          | `/students/:id/promote` | `SUPER_ADMIN` | Promotes/transfers student to target `AcademicYear`, `AcademicLevel`, `ClassGroup`, appending `StudentAcademicHistory`.                    |
| `GET`           | `/students/:id/history` | `SUPER_ADMIN` | Returns chronological `StudentAcademicHistory` + published `CourseResult` history.                                                         |
| `POST`          | `/students/:id/archive` | `SUPER_ADMIN` | Archives student without deleting referenced academic history.                                                                             |
| `GET` / `POST`  | `/teachers`             | `SUPER_ADMIN` | Paginated teacher list & transactional teacher account creation.                                                                           |
| `GET` / `PATCH` | `/teachers/:id`         | `SUPER_ADMIN` | Teacher details, profile updates, and archiving (`POST /teachers/:id/archive`).                                                            |

### 2.4 Configurable Academic Structure (`academics`)

All seven structural resources follow consistent paginated REST conventions (archive via `POST .../:id/archive`, never hard delete if referenced):

- `/departments` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/archive`) — `SUPER_ADMIN` write; `Authenticated` filtered read.
- `/programs` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/archive`)
- `/academic-years` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/set-current`, `POST /:id/archive`)
- `/semesters` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/set-current`, `POST /:id/close`)
- `/academic-levels` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/archive`)
- `/class-groups` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/archive`)
- `/courses` (`GET`, `POST`, `GET /:id`, `PATCH /:id`, `POST /:id/archive`)

### 2.5 Course Delivery (`course-offerings`, `teacher-assignments`, `enrollments`)

| Method           | Path                                         | Access                              | Summary & Key Rules                                                                                         |
| :--------------- | :------------------------------------------- | :---------------------------------- | :---------------------------------------------------------------------------------------------------------- |
| `GET`            | `/course-offerings`                          | `SUPER_ADMIN` \| `TEACHER`          | Admins see all; Teachers see **only offerings with active `TeacherAssignment`**.                            |
| `POST` / `PATCH` | `/course-offerings`, `/course-offerings/:id` | `SUPER_ADMIN`                       | Create/update offering (`courseId`, `semesterId`, `classGroupId`, `sectionCode`, `gradingPolicyVersionId`). |
| `GET`            | `/course-offerings/:id/roster`               | `SUPER_ADMIN` \| Assigned `TEACHER` | Paginated list of enrolled students in the offering (`403` for unassigned teachers).                        |
| `POST`           | `/teacher-assignments`                       | `SUPER_ADMIN`                       | Assign teacher (`PRIMARY` \| `CO_TEACHER`) to offering.                                                     |
| `POST`           | `/teacher-assignments/:id/unassign`          | `SUPER_ADMIN`                       | Marks assignment inactive (`unassignedAt = now()`).                                                         |
| `GET`            | `/enrollments`                               | `SUPER_ADMIN`                       | Filter by `studentId`, `courseOfferingId`, `status`.                                                        |
| `POST`           | `/enrollments` & `/enrollments/bulk`         | `SUPER_ADMIN`                       | Enrolls student(s) in offering (or class group batch enrollment); prevents duplicates (`409`).              |
| `PATCH`          | `/enrollments/:id/status`                    | `SUPER_ADMIN`                       | Updates status (`DROPPED` / `WITHDRAWN`), preserving audit record.                                          |

### 2.6 Attendance (`attendance`)

| Method | Path                                                | Access                              | Summary & Key Rules                                                                            |
| :----- | :-------------------------------------------------- | :---------------------------------- | :--------------------------------------------------------------------------------------------- |
| `GET`  | `/course-offerings/:offeringId/attendance-sessions` | `SUPER_ADMIN` \| Assigned `TEACHER` | Lists attendance sessions for the offering.                                                    |
| `POST` | `/course-offerings/:offeringId/attendance-sessions` | `SUPER_ADMIN` \| Assigned `TEACHER` | Creates new `AttendanceSession` (`sessionDate`, `topicEn/Am`).                                 |
| `GET`  | `/attendance-sessions/:sessionId/records`           | `SUPER_ADMIN` \| Assigned `TEACHER` | Returns roster paired with existing attendance status for editing.                             |
| `PUT`  | `/attendance-sessions/:sessionId/records/bulk`      | `SUPER_ADMIN` \| Assigned `TEACHER` | Batch upsert of `{ enrollmentId, status, remarks }`; rejects enrollments from other offerings. |

### 2.7 Assessments & Marks (`assessment-categories`, `assessments`, `marks`)

| Method                   | Path                                        | Access                              | Summary & Key Rules                                                                                                                   |
| :----------------------- | :------------------------------------------ | :---------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------ |
| `GET` / `POST` / `PATCH` | `/assessment-categories`                    | `SUPER_ADMIN` write; `TEACHER` read | Configurable categories (`Quiz`, `Assignment`, etc.).                                                                                 |
| `GET` / `POST`           | `/course-offerings/:offeringId/assessments` | `SUPER_ADMIN` \| Assigned `TEACHER` | Lists or creates assessments (`categoryId`, `titleEn/Am`, `maxScore > 0`). Blocked if offering results are locked/submitted.          |
| `PATCH` / `DELETE`       | `/assessments/:assessmentId`                | `SUPER_ADMIN` \| Assigned `TEACHER` | Edits or deletes unsubmitted/ungraded assessment (`409` if marks exist or locked).                                                    |
| `GET`                    | `/assessments/:assessmentId/marks`          | `SUPER_ADMIN` \| Assigned `TEACHER` | Returns enrolled students with existing marks + `version`.                                                                            |
| `PUT`                    | `/assessments/:assessmentId/marks/bulk`     | `SUPER_ADMIN` \| Assigned `TEACHER` | Transactional batch save; validates `0 <= rawScore <= maxScore`, same-offering match, optimistic `version`, and `isLocked === false`. |

### 2.8 Configurable Grading Policies (`grading-policies`)

| Method          | Path                                                | Access                                            | Summary & Key Rules                                                                                                                                                  |
| :-------------- | :-------------------------------------------------- | :------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET` / `POST`  | `/grading-policies`                                 | `SUPER_ADMIN` (read active allowed for `TEACHER`) | Lists policies or creates policy + initial `DRAFT` version.                                                                                                          |
| `GET` / `PATCH` | `/grading-policies/versions/:versionId`             | `SUPER_ADMIN`                                     | Inspect or edit a `DRAFT` version (`409` if `isImmutable === true`).                                                                                                 |
| `POST`          | `/grading-policies/versions/:versionId/clone-draft` | `SUPER_ADMIN`                                     | Clones an active/retired version into `version + 1` `DRAFT`.                                                                                                         |
| `POST`          | `/grading-policies/versions/:versionId/simulate`    | `SUPER_ADMIN`                                     | Dry-run calculation on synthetic marks or an offering; writes zero DB rows.                                                                                          |
| `POST`          | `/grading-policies/versions/:versionId/activate`    | `SUPER_ADMIN`                                     | Validates weights sum (100% default), scale coverage (`0–100`), pass thresholds; sets `ACTIVE` + `isImmutable = true`, retiring prior active version of same policy. |

### 2.9 Result Calculation, Approval, Publication & Revisions (`results`)

| Method | Path                                                      | Access                              | Summary & Key Rules                                                                                                                           |
| :----- | :-------------------------------------------------------- | :---------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------- |
| `POST` | `/course-offerings/:offeringId/results/calculate-preview` | `SUPER_ADMIN` \| Assigned `TEACHER` | Computes and saves/updates `DRAFT` `CourseResult` preview rows + breakdown JSON. Invisible to students.                                       |
| `POST` | `/course-offerings/:offeringId/results/submit`            | `SUPER_ADMIN` \| Assigned `TEACHER` | Freezes assessments, computes canonical `ResultSubmission` + `ResultSubmissionItem` snapshot + `snapshotHash`, sets `SUBMITTED`.              |
| `GET`  | `/result-submissions`                                     | `SUPER_ADMIN` \| Assigned `TEACHER` | Admin queue filtered by `status = SUBMITTED` etc.; Teacher sees own offering submissions.                                                     |
| `GET`  | `/result-submissions/:submissionId`                       | `SUPER_ADMIN` \| Assigned `TEACHER` | Inspects frozen student breakdown rows.                                                                                                       |
| `POST` | `/result-submissions/:submissionId/approve`               | `SUPER_ADMIN`                       | Transitions `SUBMITTED → APPROVED` (`409` on invalid state).                                                                                  |
| `POST` | `/result-submissions/:submissionId/reject`                | `SUPER_ADMIN`                       | Transitions `SUBMITTED → REJECTED` (mandatory `rejectionReason`), unlocks offering back to `DRAFT`.                                           |
| `POST` | `/result-submissions/:submissionId/publish`               | `SUPER_ADMIN`                       | Atomic transaction: `APPROVED → PUBLISHED`, publishes `CourseResult`, logs `ResultRevision` v1, inserts student `Notification`s & `AuditLog`. |
| `POST` | `/results/:courseResultId/revisions`                      | `SUPER_ADMIN`                       | Authorized post-publication correction with mandatory `reason`; recalculates under pinned policy version and records `ResultRevision`.        |

### 2.10 Student Self-Service Portal (`/me/*`)

All `/me/*` endpoints bind strictly to `currentUser.studentProfile.id`:

- `GET /me/dashboard` — active enrollments count, overall attendance summary, released results count, recent announcements, unread notification count.
- `GET /me/profile` — read-only student profile + signed temporary photo URL (if present).
- `GET /me/courses` — paginated enrolled courses (`Enrollment` + offering details + teacher name).
- `GET /me/attendance` — attendance summary and session records scoped to own enrollments.
- `GET /me/assessments` — published assessment schedules/scores for own enrollments (never final unapproved course grades).
- `GET /me/results` — **ONLY `CourseResult` rows where `status = 'PUBLISHED'`**.
- `GET /me/academic-history` — `StudentAcademicHistory` + published results grouped by academic year/semester.
- `GET /me/transcript` & `GET /me/transcript/pdf` — official transcript data / PDF generated strictly from `PUBLISHED` records.
- `GET /me/certificates` & `GET /me/certificates/:id/pdf` — own issued certificates & PDF download.

### 2.11 Reports, Certificates, Communication & Operations

| Method                   | Path                                                                                                   | Access                                                                   | Summary & Key Rules                                                                                                                      |
| :----------------------- | :----------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`                    | `/reports/:type` (`students`, `teachers`, `enrollments`, `attendance`, `course-grades`, `performance`) | `SUPER_ADMIN` (or Assigned `TEACHER` for `course-grades` / `attendance`) | Supports `?format=json\|csv\|xlsx\|pdf` with streaming/pagination and CSV formula neutralization.                                        |
| `GET` / `POST` / `PATCH` | `/certificate-templates`                                                                               | `SUPER_ADMIN`                                                            | Manage AM/EN certificate templates.                                                                                                      |
| `GET` / `POST`           | `/certificates`, `/certificates/:id/revoke`                                                            | `SUPER_ADMIN`                                                            | Issue immutable snapshot certificates & revoke with reason.                                                                              |
| `GET`                    | `/public/certificates/verify/:tokenOrNumber`                                                           | Public (Rate-limited)                                                    | Returns minimal verification record (`status`, `certificateNumber`, `holderName`, `awardTitle`, `issueDate`) — no phone/email/DOB/marks. |
| `GET` / `POST` / `PATCH` | `/announcements`                                                                                       | `SUPER_ADMIN` write; `Authenticated` filtered read                       | Role/cohort-scoped announcements.                                                                                                        |
| `GET` / `PATCH`          | `/notifications`, `/notifications/:id/read`, `/notifications/read-all`                                 | `Authenticated` (Self)                                                   | User's own notification inbox.                                                                                                           |
| `GET` / `PUT`            | `/settings`                                                                                            | `SUPER_ADMIN`                                                            | Manage `SystemSetting` entries (institution profile, ID format, backup config).                                                          |
| `GET`                    | `/audit-logs`                                                                                          | `SUPER_ADMIN`                                                            | Paginated, read-only audit trail filtered by actor, action, entity, date range.                                                          |
| `GET`                    | `/backups`                                                                                             | `SUPER_ADMIN`                                                            | Lists `BackupRecord` metadata & last restore test status.                                                                                |
| `GET`                    | `/health/live`, `/health/ready`                                                                        | Public (Minimal)                                                         | Liveness (`200 OK`) and DB connectivity readiness probe (no internal secrets exposed).                                                   |
