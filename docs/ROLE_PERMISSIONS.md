# Roles, Permissions & Authorization Specification — eStudent

**Document Status:** Phase 1 Authorization Model (Pending Review & Approval)  
**Enforcement Principle:** **Deny by default.** Every protected endpoint validates **Authentication + Role/Permission + Resource Ownership** on the backend (NestJS). UI hiding is strictly cosmetic.

---

## 1. Role Definitions **[APPROVED]**

| Role Code     | Display Name (EN / AM)  | Intended Actors                                                    | Account Provisioning                                                                                                                   |
| :------------ | :---------------------- | :----------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- |
| `SUPER_ADMIN` | Super Admin (ዋና አስተዳዳሪ) | Gibi Gubae Academic Coordinator / Registrar / System Administrator | Seeded bootstrap admin (rotated on setup) + Super Admin creation                                                                       |
| `TEACHER`     | Teacher (መምህር)          | Course instructors / Gibi Gubae teachers                           | Created by Super Admin + one-time activation code                                                                                      |
| `STUDENT`     | Student (ተማሪ)           | Enrolled Gibi Gubae students                                       | Created individually or via bulk CSV/Excel import by Super Admin + one-time activation code _(self-registration if enabled by DEC-01)_ |

> **[PROPOSED]** Initially, each `User` holds a single authoritative `roleId` (`SUPER_ADMIN`, `TEACHER`, or `STUDENT`) to guarantee strict portal isolation and prevent accidental privilege escalation. If an administrator also teaches courses, they receive a dedicated Teacher account or we later evaluate dual-role context switching as a post-v1 enhancement.

---

## 2. Two-Layer Authorization Architecture

Every request to a protected NestJS endpoint passes two mandatory authorization checks:

1. **Layer 1 — RBAC Permission Guard (`RolesGuard` + `PermissionsGuard`):**
   - Verifies active `User.status === 'ACTIVE'` (deactivated/suspended users are rejected immediately, even if an old JWT has not yet expired, via lightweight user-status/tokenVersion check).
   - Verifies that the user's `Role` possesses the required permission string (e.g., `marks:write`, `results:approve`).
2. **Layer 2 — Resource Ownership & Workflow Policy (`*Policy` / Service Guardrails):**
   - **Teacher Scope Rule:** A Teacher may ONLY read or mutate `CourseOffering`, `Enrollment`, `AttendanceSession`, `AttendanceRecord`, `Assessment`, `StudentAssessmentMark`, `CourseResult`, or `ResultSubmission` records where an active `TeacherAssignment` links `currentUser.teacherProfile.id` to that exact `courseOfferingId`.
   - **Student Scope Rule:** A Student may ONLY read their own `Student` record (`student.userId === currentUser.id`), their own `Enrollment`s, their own `AttendanceRecord`s, published `Assessment`s in their enrolled offerings, **only `PUBLISHED` `CourseResult` records**, their own `StudentAcademicHistory`, and their own `Certificate`s.
   - **Workflow Immutability Rule:** Teachers cannot modify marks, assessments, or submit results while a `ResultSubmission` for that offering is in `SUBMITTED`, `APPROVED`, or `PUBLISHED` state. Only `SUPER_ADMIN` can review/approve/reject/publish or issue an audited post-publication `ResultRevision`.

---

## 3. Granular Permission Matrix **[APPROVED / PROPOSED]**

Legend: **Allow** = Full access | **Assigned** = Assigned `CourseOffering` only | **Self** = Own records only | **Published** = Own `PUBLISHED` records only | **Deny** = Forbidden (`403`)

| Domain                     | Capability / Permission Code                                                                |      Super Admin       |          Teacher          |           Student           | Ownership / State Constraint                                                                    |
| :------------------------- | :------------------------------------------------------------------------------------------ | :--------------------: | :-----------------------: | :-------------------------: | :---------------------------------------------------------------------------------------------- |
| **System & Audit**         | `settings:manage` (Institutional config)                                                    |         Allow          |           Deny            |            Deny             | Super Admin only                                                                                |
|                            | `audit:read` (Audit logs & backup records)                                                  |         Allow          |           Deny            |            Deny             | Read-only append-only audit logs                                                                |
| **Users & Auth**           | `users:manage` (Create, activate, deactivate, reset password, revoke sessions)              |         Allow          |           Deny            |            Deny             | Cannot deactivate own sole Super Admin account                                                  |
|                            | `auth:self` (Change own password, logout, switch locale)                                    |         Allow          |           Allow           |            Allow            | Own user account only                                                                           |
| **People**                 | `students:manage` (CRUD, CSV import, ID gen, promote, archive)                              |         Allow          |           Deny            |            Deny             | No destructive delete if referenced                                                             |
|                            | `students:read_enrolled` (View basic roster of enrolled students)                           |         Allow          |         Assigned          |            Deny             | Teacher sees only students enrolled in assigned offerings; sensitive admin-only fields excluded |
|                            | `student_profile:read_self`                                                                 |       Deny/Admin       |           Deny            |            Self             | Student views own profile                                                                       |
|                            | `teachers:manage` (CRUD, archive)                                                           |         Allow          |           Deny            |            Deny             | Admin manages all teachers                                                                      |
| **Academic Structure**     | `academics:manage` (Departments, Programs, Years, Semesters, Levels, Class Groups, Courses) |         Allow          |           Deny            |            Deny             | Configurable through Admin UI; archive instead of delete                                        |
|                            | `academics:read` (Reference catalog & assigned/enrolled structures)                         |         Allow          |     Assigned/Catalog      |      Enrolled/Catalog       | Public/authenticated lookup filtered appropriately                                              |
| **Course Delivery**        | `offerings:manage` & `assignments:manage`                                                   |         Allow          |           Deny            |            Deny             | Super Admin creates offerings & assigns teachers                                                |
|                            | `enrollments:manage` (Enroll/drop students)                                                 |         Allow          |           Deny            |       Deny _[DEC-07]_       | Self-enrollment disabled by default unless DEC-07 approves eligible self-enrollment             |
|                            | `offerings:read_assigned` / `enrollments:read_self`                                         |         Allow          |         Assigned          |            Self             | Strict scoping                                                                                  |
| **Attendance**             | `attendance:write` (Create session, record/update statuses)                                 | Allow (override/audit) |         Assigned          |            Deny             | Must belong to valid enrollment in same offering                                                |
|                            | `attendance:read`                                                                           |         Allow          |         Assigned          |            Self             | Student sees own attendance summary & records                                                   |
| **Assessments & Marks**    | `assessments:manage` (Create/edit/lock assessments & max marks)                             |         Allow          |         Assigned          |            Deny             | Locked once offering submission is `SUBMITTED`/`PUBLISHED`                                      |
|                            | `marks:write` (Enter/bulk edit marks prior to submission)                                   |    Allow (audited)     |         Assigned          |            Deny             | `0 <= rawScore <= maxScore`; forbidden when offering locked                                     |
|                            | `marks:read`                                                                                |         Allow          |         Assigned          | Self (if published/allowed) | Assessment metadata & own marks; draft final results hidden                                     |
| **Grading Engine**         | `grading_policies:manage` (Create, edit draft, simulate, activate)                          |         Allow          |           Deny            |            Deny             | Activated policy version becomes immutable                                                      |
|                            | `grading_policies:read`                                                                     |         Allow          |      Allow (Active)       |        Read summary         | Teachers see policy rules governing their offering                                              |
| **Results Workflow**       | `results:calculate_preview`                                                                 |         Allow          |         Assigned          |            Deny             | Does not expose preview to students                                                             |
|                            | `results:submit` (`DRAFT → SUBMITTED`)                                                      |         Allow          |         Assigned          |            Deny             | Freezes snapshot; blocks concurrent duplicate submission                                        |
|                            | `results:review` (`SUBMITTED → APPROVED` or `REJECTED`)                                     |         Allow          |           Deny            |            Deny             | Super Admin only; rejection requires reason                                                     |
|                            | `results:publish` (`APPROVED → PUBLISHED`)                                                  |         Allow          |           Deny            |            Deny             | Transactional publication + student notifications                                               |
|                            | `results:correct_published` (Create `ResultRevision`)                                       |         Allow          |           Deny            |            Deny             | Requires mandatory `reason`; immutable audit trail                                              |
|                            | `results:read`                                                                              |         Allow          |         Assigned          |        **Published**        | **Students never see `DRAFT`, `SUBMITTED`, `REJECTED`, or `APPROVED` (unpublished) results**    |
| **Reports & Certificates** | `reports:institution` (All reports, transcripts, CSV/Excel/PDF)                             |         Allow          |           Deny            |            Deny             | Paginated & streamed                                                                            |
|                            | `reports:course` (Course attendance & grade reports)                                        |         Allow          |         Assigned          |            Deny             | Scoped to assigned course offering                                                              |
|                            | `transcript:read_self`                                                                      |         Allow          |           Deny            |    Self (Published only)    | Derived strictly from `PUBLISHED` `CourseResult`                                                |
|                            | `certificates:manage` (Templates, issue, revoke)                                            |         Allow          |           Deny            |            Deny             | Snapshot locked at issue                                                                        |
|                            | `certificates:read_self`                                                                    |         Allow          |           Deny            |            Self             | Own issued certificates                                                                         |
|                            | `certificates:verify_public`                                                                |         Public         |          Public           |           Public            | Exposes minimal verification fields only (valid/revoked, holder name, award title, issue date)  |
| **Communication**          | `announcements:manage`                                                                      |         Allow          | Course/Admin _[PROPOSED]_ |            Deny             | Initially Super Admin; Teacher course notices optional                                          |
|                            | `notifications:read_self`                                                                   |          Self          |           Self            |            Self             | Own notifications only                                                                          |

---

## 4. State-Transition Authorization Matrix

| Workflow Transition                      | Actor Allowed                                                   | Preconditions Enforced Server-Side                                                                   |
| :--------------------------------------- | :-------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------- |
| `ResultSubmission: DRAFT → SUBMITTED`    | Assigned `TEACHER` (or `SUPER_ADMIN`)                           | Active `TeacherAssignment`, all assessments valid, no pending `SUBMITTED` lock, policy version bound |
| `ResultSubmission: SUBMITTED → REJECTED` | `SUPER_ADMIN`                                                   | Mandatory non-empty `rejectionReason`; unlocks offering back to `DRAFT` for correction               |
| `ResultSubmission: SUBMITTED → APPROVED` | `SUPER_ADMIN`                                                   | Submission snapshot verified intact (`snapshotHash`)                                                 |
| `ResultSubmission: APPROVED → PUBLISHED` | `SUPER_ADMIN`                                                   | Atomic transaction publishes `CourseResult` rows & inserts student `Notification`s                   |
| `CourseResult: PUBLISHED → Revision`     | `SUPER_ADMIN`                                                   | Creates `ResultRevision` + `AuditLog`; mandatory `reason`; never mutates silently                    |
| `User: PENDING_ACTIVATION → ACTIVE`      | Unauthenticated user w/ valid `ActivationCode` OR `SUPER_ADMIN` | Valid non-expired hashed one-time activation code; sets Argon2id password                            |
| `User: ACTIVE → INACTIVE / SUSPENDED`    | `SUPER_ADMIN`                                                   | Immediate revocation of all `RefreshSession` rows + `tokenVersion` bump                              |

---

## 5. Mandatory Authorization Test Cases (Phase 3 & Phase 11) **[APPROVED]**

Before any auth or academic phase is accepted, automated Supertest integration tests must prove all of the following fail with `401 Unauthorized` or `403 Forbidden`:

1. **Cross-Student Access:** Student A requests `/students/{studentB_id}`, `/me/results` forged with query overrides, `/students/{studentB_id}/transcript`, or Student B's certificate download URL → **`403`**.
2. **Unpublished Result Leak:** Teacher calculates and submits results (`DRAFT`, `SUBMITTED`, `APPROVED` but not `PUBLISHED`); Student A queries `/me/results`, `/me/dashboard`, `/me/transcript` → **draft/unapproved scores never appear**.
3. **Cross-Teacher Access:** Teacher A attempts to read roster, record attendance, create assessments, enter marks, preview calculation, or submit results for Teacher B's unassigned `CourseOffering` → **`403`**.
4. **Post-Submission Edit Tampering:** Teacher A attempts `PUT /assessments/:id/marks/bulk` after results are `SUBMITTED` or `PUBLISHED` → **`409 Conflict` / `403 Forbidden`**.
5. **Privilege Escalation:** Student or Teacher attempts `POST /grading-policies`, `POST /result-submissions/:id/approve`, `POST /result-submissions/:id/publish`, or `PATCH /users/:id/status` → **`403`**.
6. **Deactivated / Revoked Account:** Admin deactivates Teacher A or Student A; subsequent calls with existing access or refresh tokens fail immediately → **`401`**.
7. **Admin-Only Enrollment/Promotion:** Teacher or Student calls `POST /students/:id/promote` → **`403`**.
