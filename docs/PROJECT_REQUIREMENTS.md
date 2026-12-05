# Project Requirements Specification — eStudent (መደበኛ ሥርዓተ ትምህርት)

**Institution:** Enda Eyesus Gibi Gubae  
**System Name:** eStudent  
**Document Status:** Phase 1 Baseline Specification (Pending Institutional Review & Approval)  
**Target Scale:** 500–1,000 active students, ≥ 5 years of historical academic record retention

---

## 1. Document Purpose and Requirement Classification

This specification defines the functional, non-functional, operational, and governance requirements for **eStudent**, the academic course management portal for Enda Eyesus Gibi Gubae.

To prevent premature assumptions—especially around official institutional rules and hosting constraints—every statement in this document is categorized into one of three classes:

| Classification   | Meaning                                                                                                                                                                              |
| :--------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **[APPROVED]**   | Explicitly mandated by the Enda Eyesus Gibi Gubae project specification and fixed technology/engineering rules.                                                                      |
| **[PROPOSED]**   | Recommended engineering or UX baseline derived from the accompanying _eStudent Architecture & UI/UX Blueprint (Proposed v1)_ and industry best practices; subject to Phase 1 review. |
| **[UNRESOLVED]** | Institutional policy, academic rule, or operational ownership choice that **must not** be hardcoded and requires explicit administrative sign-off before production freeze.          |

> **Scope Note on Referenced External Documents:** The accompanying Architecture & UI/UX Blueprint PDF references an external "SRS v1.1 (100 functional requirements)" and "Mekelle University" context. Because the SRS v1.1 source document is not present in this repository, requirements below are traced strictly to the active project specification and the Architecture Blueprint PDF, with gaps explicitly flagged in [Section 8](#8-unresolved-institutional-decisions).

---

## 2. Executive Summary & Institutional Objectives

Enda Eyesus Gibi Gubae requires a maintainable, secure, bilingual (Amharic and English) academic management portal to digitize core academic operations for 500–1,000 students without recurring SaaS licensing fees or paid SMS/email dependencies.

### Core Objectives **[APPROVED]**

1. Support three strict operational roles: **Super Admin**, **Teacher**, and **Student**.
2. Provide configurable academic structures (departments, programs, academic years, semesters, academic levels, class groups, courses, offerings).
3. Provide a configurable grading engine without inventing or hardcoding official institutional grading formulas.
4. Enforce a formal, auditable result lifecycle (`DRAFT → SUBMITTED → APPROVED → PUBLISHED`, plus audited post-publication revisions).
5. Preserve historical academic records (enrollments, placements, published grades, transcripts, certificates) for at least **5 years** via archiving rather than destructive deletion.
6. Deliver an accessible, responsive, Amharic- and English-capable web application and installable PWA suitable for low-bandwidth mobile connections.
7. Maintain hosting portability on a free-first pilot stack (Cloudflare Pages + Render + Neon PostgreSQL) while documenting free-tier limitations.

### Explicit Non-Goals (Initial Release) **[APPROVED / PROPOSED]**

- **[APPROVED]** Offline data entry or offline academic transactions (all academic operations are online-only).
- **[APPROVED]** Paid SMS gateways, paid transactional email providers, or mandatory paid external APIs.
- **[PROPOSED]** Microservices, Kubernetes, message brokers (Kafka/RabbitMQ), Redis, Elasticsearch, GraphQL, native iOS/Android apps, WebSockets, or AI integrations (unjustified complexity for 500–1,000 users; see [ARCHITECTURE.md](./ARCHITECTURE.md)).

---

## 3. Stakeholders and User Roles

| Role            | Primary Responsibilities                                                                                                                                                                                                                                                                         | Portal Scope                                |
| :-------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------ |
| **Super Admin** | Institutional configuration, account lifecycle, academic structure CRUD, teacher assignments, student registration/promotion, grading policy configuration & activation, result review/approval/publication, authorized post-publication corrections, reports, certificate issuance, audit logs. | Full administrative portal (`/admin/*`)     |
| **Teacher**     | View assigned course offerings and enrolled students, conduct attendance sessions, configure course assessments (within active policy constraints), enter/edit marks prior to submission, preview grade calculations, submit course results for review, view course reports.                     | Task-oriented teacher portal (`/teacher/*`) |
| **Student**     | View personal profile, enrolled courses, attendance summary, published assessments, released (published) results only, academic history, eligible transcripts, verified certificates, announcements, notifications, and language/password settings.                                              | Simplified student portal (`/student/*`)    |

Detailed permission matrices and resource-ownership boundaries are specified in [ROLE_PERMISSIONS.md](./ROLE_PERMISSIONS.md).

---

## 4. Fixed Technology Stack **[APPROVED]**

| Layer                           | Mandatory Technology                                                                           |
| :------------------------------ | :--------------------------------------------------------------------------------------------- |
| **Frontend Framework**          | Next.js (App Router), React, TypeScript (strict mode)                                          |
| **Frontend Styling & UI**       | Tailwind CSS, shadcn/ui, Lucide React                                                          |
| **Frontend Data & Forms**       | TanStack Query, React Hook Form, Zod                                                           |
| **Internationalization & PWA**  | `next-intl` (Amharic & English), PWA manifest + safe service worker                            |
| **Backend Runtime & Framework** | NestJS, Node.js LTS, TypeScript (strict mode), REST API                                        |
| **Database & ORM**              | PostgreSQL (Neon for pilot, Docker Compose locally), Prisma ORM                                |
| **Authentication & Security**   | Argon2id password hashing, JWT short-lived access tokens + rotating revocable refresh sessions |
| **API Documentation**           | Swagger / OpenAPI                                                                              |
| **Testing**                     | Jest, Supertest, Playwright                                                                    |
| **Monorepo & CI/CD**            | pnpm workspaces, GitHub, GitHub Actions                                                        |
| **Pilot Hosting**               | Cloudflare Pages (compatible static frontend), Render (API pilot), Neon PostgreSQL             |

---

## 5. Functional Requirements

### 5.1 Identity, Authentication, and Account Lifecycle **[APPROVED]**

- **FR-AUTH-01:** Super Admin, Teacher, and Student users authenticate via a single-column login flow with rate limiting.
- **FR-AUTH-02:** Authorized Super Admins create user accounts and issue **one-time activation codes** (hashed at rest, expiring, attempt-limited) so users can set their initial password without requiring paid SMS/email delivery.
- **FR-AUTH-03:** Passwords are hashed exclusively with **Argon2id** and never stored or logged in plaintext.
- **FR-AUTH-04:** Authentication issues short-lived JWT access tokens and rotating, revocable refresh sessions stored server-side.
- **FR-AUTH-05:** Users can change their own password (revoking other sessions) and log out (revoking current refresh session).
- **FR-AUTH-06:** Super Admins can activate/deactivate accounts (immediately invalidating active sessions), revoke sessions manually, and issue admin-assisted one-time password reset tokens.
- **FR-AUTH-07:** Login and activation error responses must not leak account existence (account enumeration resistance).
- **FR-AUTH-08 [UNRESOLVED]:** Confirm primary login identifier policy (normalized Ethiopian phone number, optional email, or institutional student/teacher code) and whether student self-registration (3-step wizard from Blueprint p.19) is permitted alongside admin-created accounts.

### 5.2 Academic Structure & People Management (Super Admin) **[APPROVED]**

- **FR-ACAD-01:** Super Admin can create, read, update, deactivate, and archive (never destructively delete when referenced):
  - Departments
  - Programs
  - Academic Years (marking active/current year)
  - Semesters (scoped to Academic Years)
  - Academic Levels (ordered within Programs)
  - Class Groups (scoped to Academic Year, Program, and Level)
  - Courses (unique course codes)
  - Course Offerings (Course + Semester + Class Group + Section)
- **FR-ACAD-02:** Zero academic structures may be hardcoded in code or seeds required for runtime logic.
- **FR-PEOPLE-01:** Super Admin can create, search, filter, paginate, update, activate/deactivate, and archive Student and Teacher profiles.
- **FR-PEOPLE-02:** System generates unique Student IDs transactionally according to institutional format rules (configurable pattern).
- **FR-PEOPLE-03:** Super Admin can bulk-import students via validated CSV/Excel templates with row-level error reporting and duplicate checks.
- **FR-PEOPLE-04:** Super Admin can assign/unassign Teachers to Course Offerings (`TeacherAssignment`) and enroll/drop Students in Course Offerings (`Enrollment`), enforcing uniqueness.
- **FR-PEOPLE-05:** Super Admin can promote students across Academic Levels / Academic Years while recording immutable `StudentAcademicHistory` entries separate from mutable student profiles.
- **FR-PEOPLE-06:** All destructive actions (archiving, dropping enrollment, deactivating accounts) require explicit UI confirmation and backend reference checks.

### 5.3 Teacher Academic Operations **[APPROVED]**

- **FR-TEACH-01:** Teacher dashboard displays only Course Offerings actively assigned to that Teacher.
- **FR-TEACH-02:** Teacher can view enrolled students for an assigned Course Offering only.
- **FR-TEACH-03:** Teacher can create Attendance Sessions for assigned offerings and batch-record statuses: `PRESENT`, `ABSENT`, `LATE`, `EXCUSED`. Attendance records must reference valid enrollments in the same offering.
- **FR-TEACH-04:** Teacher can create Assessments under configured Assessment Categories with custom titles and positive maximum marks (`maxScore > 0`).
- **FR-TEACH-05:** Teacher can enter and edit marks in bulk before submission, with validation (`0 <= rawScore <= maxScore`), duplicate prevention per `(enrollmentId, assessmentId)`, batch saving, and unsaved-changes navigation warnings.
- **FR-TEACH-06:** Teacher can trigger grade calculation previews for an assigned offering and submit final results for Super Admin review.

### 5.4 Configurable Grading Engine **[APPROVED]**

- **FR-GRADE-01:** Super Admin can define and manage Grading Policies with versioned snapshots (`GradingPolicyVersion`).
- **FR-GRADE-02:** A Grading Policy Version supports configuration of:
  - Assessment categories and percentage weights (validated to sum to 100% by default unless an institution-approved override flag is enabled)
  - Grade scale boundaries (`letterGrade`, min/max percentage, pass/fail flag, optional grade points) with non-overlapping, gap-free boundary validation
  - Rounding mode (`HALF_UP`, `HALF_EVEN`, `FLOOR`, `CEILING`) and decimal precision
  - Missing assessment rule (`ZERO`, `PRORATE`, `INCOMPLETE_FAIL`)
  - Optional attendance contribution (weight, late weight, excused handling, minimum attendance threshold)
  - Optional GPA/CGPA rules
- **FR-GRADE-03:** Admin can simulate a draft policy on sample or historical marks before activating it.
- **FR-GRADE-04:** Activating a policy version marks it immutable; published results permanently retain the `gradingPolicyVersionId` used to compute them and are never silently recalculated.

### 5.5 Result Approval, Publication & Corrections **[APPROVED]**

- **FR-RES-01:** Course results strictly follow the state machine: `DRAFT → SUBMITTED → APPROVED → PUBLISHED`, with `SUBMITTED → REJECTED → DRAFT` for correction loops.
- **FR-RES-02:** Submitting results freezes a cryptographic/relational snapshot (`ResultSubmission` + `ResultSubmissionItem`) preventing teacher edits while under review.
- **FR-RES-03:** Super Admin reviews frozen submissions and either approves or rejects with a mandatory rejection reason.
- **FR-RES-04:** Publication runs inside an atomic database transaction that marks results `PUBLISHED` and generates in-app `Notification` records for affected students.
- **FR-RES-05:** Draft, submitted, rejected, and unapproved results must never be exposed via any student-accessible endpoint or UI state.
- **FR-RES-06:** Post-publication edits are forbidden via normal mark entry; authorized Super Admin corrections create a new audited `ResultRevision` storing original values, updated values, actor, timestamp, reason, and policy version.

### 5.6 Student Portal **[APPROVED]**

- **FR-STU-01:** Student dashboard shows personalized overview: student summary, active enrolled courses, attendance summary, released results count/highlights, recent announcements, and academic progress.
- **FR-STU-02:** Dedicated views for Overview, Profile, My Courses, Attendance, Assessments, Results, Academic History, Transcript, Certificates, Announcements, Notifications, and Settings.
- **FR-STU-03:** Clear empty states when no courses, announcements, attendance, or released grades exist.
- **FR-STU-04:** Strict self-access only; attempts to access another student's ID or records return `403 Forbidden` or `404 Not Found`.

### 5.7 Reports, Exports, Certificates & Notifications **[APPROVED]**

- **FR-REP-01:** Super Admin reports for student lists, teacher lists, enrollments, attendance, course grades, academic performance, and individual academic history; Teacher reports scoped to assigned courses.
- **FR-REP-02:** Export formats: CSV, Excel (`.xlsx`), PDF Transcripts, and PDF Certificates.
- **FR-REP-03:** PDF exports must embed and verify **Noto Sans Ethiopic** and **Inter** glyph rendering (combined Amharic + English text, diacritics/combining marks, punctuation) before acceptance.
- **FR-CERT-01:** Super Admin configures certificate templates; issued certificates receive unique numbers, issue dates, immutable JSON data snapshots, and a public verification lookup exposing minimal verification data (certificate validity, holder name/ID per policy, program/course, issue date—no sensitive PII).
- **FR-NOTIF-01:** In-app notifications (result publication, submission review outcomes, announcements, academic notices) updated via polling/fetch without paid SMS/email or WebSockets.

---

## 6. Non-Functional Requirements

### 6.1 Performance & Scalability

- **NFR-PERF-01 [APPROVED]:** Sized for **500–1,000 concurrent/total active students** and **5+ years** of accumulated data (estimated ~5,000–10,000 enrollments and ~150,000–300,000 mark/attendance rows over 5 years).
- **NFR-PERF-02 [PROPOSED]:** Target **≤ 3.0 seconds** Time-to-Interactive / dashboard render under normal mobile/desktop broadband conditions once the API is warm (with Render free-tier cold-start behavior explicitly documented as an exception during pilot; see [DEPLOYMENT.md](./DEPLOYMENT.md)).
- **NFR-PERF-03 [APPROVED]:** All list endpoints must enforce server-side pagination, indexed filtering, and bounded payload sizes; no unpaginated bulk student dumps to the UI.

### 6.2 Security & Privacy

- **NFR-SEC-01 [APPROVED]:** Backend-enforced RBAC + resource ownership ("deny by default"), Argon2id password hashing, rotating refresh sessions, DTO validation, rate limiting, SQLi/XSS/CSRF defenses, audit logging, and private storage with expiring signed URLs.
- **NFR-SEC-02 [APPROVED]:** Never store or seed real student PII in development repositories, fixtures, or AI tooling.
- **NFR-SEC-03 [APPROVED]:** Service workers must never cache authenticated API responses or private student records.

### 6.3 Localization, Accessibility & Visual Design

- **NFR-I18N-01 [APPROVED]:** Full **Amharic (`am`)** and **English (`en`)** interface support via `next-intl`, persisted language preference, and design extensible to additional languages.
- **NFR-A11Y-01 [PROPOSED]:** Target **WCAG 2.2 AA** contrast ratios, semantic headings, table captions, keyboard-only navigation, visible focus rings, `≥ 44px` touch targets on mobile controls, reduced-motion support, and icon+text status indicators (never color alone).
- **NFR-UI-01 [APPROVED]:** Orthodox academic visual identity: Burgundy (`#702C36`), Gold (`#B08D48`, decorative/accent only—not small body text), Ivory (`#F8F6F0`), White (`#FFFFFF`), Charcoal (`#242424`); **Noto Sans Ethiopic** + **Inter** typography with generous Ethiopic line-height; clean minimal surfaces without heavy gradients or decorative noise.

### 6.4 Maintainability, Reliability & Portability

- **NFR-ARCH-01 [APPROVED]:** TypeScript strict mode across frontend, backend, and shared contracts; zero duplicated business rules in frontend; Prisma migrations only; transactional integrity for critical state transitions.
- **NFR-OPS-01 [APPROVED]:** Portable across hosting providers via Dockerfiles, standard PostgreSQL connection strings, and abstracted object storage.
- **NFR-OPS-02 [APPROVED]:** Automated encrypted daily backups, weekly independent institutional copies, semester archives, pre-migration backups, and monthly restoration tests; zero backups in public repositories or CI artifacts.

---

## 7. System-Wide End-to-End Acceptance Criteria **[APPROVED]**

The system shall not be declared complete until all 20 end-to-end steps pass with verified automated and manual test evidence:

1. Super Admin logs in.
2. Super Admin creates an academic year.
3. Super Admin creates a program and academic levels.
4. Super Admin creates courses and class groups.
5. Super Admin registers students.
6. Super Admin creates teacher accounts.
7. Super Admin assigns teachers to course offerings.
8. Students are enrolled.
9. Teacher logs in.
10. Teacher records attendance.
11. Teacher creates assessments.
12. Teacher enters marks.
13. The grading engine calculates results.
14. Teacher submits results.
15. Super Admin reviews and approves results.
16. Super Admin publishes results.
17. Students log in and see only their own released results.
18. Super Admin generates academic reports.
19. Transcripts and certificates render correctly in Amharic and English.
20. The database backup is restored successfully in an isolated environment.

---

## 8. Unresolved Institutional Decisions

Implementation of configurable infrastructure proceeds in Phases 2–12 without blocking on these items, **but the following must be confirmed by Enda Eyesus Gibi Gubae leadership before production deployment**:

| ID         | Decision Area                                               | Options / Considerations                                                                                                                                                                               | Impacted Modules                |
| :--------- | :---------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------ |
| **DEC-01** | **Student & Teacher Login Identifier & Self-Registration**  | Phone-first vs Student ID + password vs optional email; whether students are exclusively admin-created with activation codes or may also submit a 3-step self-registration pending admin verification. | Auth, Onboarding, Users         |
| **DEC-02** | **Student ID Generation Pattern**                           | Prefix, calendar year format (Ethiopian Calendar `2019` vs Gregorian `2026`), zero-padding width, and reset cadence.                                                                                   | Students, Enrollment            |
| **DEC-03** | **Calendar System (Ethiopian vs Gregorian)**                | Internal DB timestamps use UTC ISO; clarify whether Academic Year codes, UI date pickers, transcripts, and certificates display Ethiopian Calendar (EC), Gregorian (GC), or dual dates.                | Academics, UI/i18n, Transcripts |
| **DEC-04** | **Official Academic Structure Taxonomy**                    | Exact list of departments, spiritual/academic programs, year/level names (AM/EN), and semester/term structure.                                                                                         | Academic Structure              |
| **DEC-05** | **Official Grading Policy & Scales**                        | Official assessment categories, default weights, letter grade boundaries, pass/fail thresholds, rounding mode, missing-mark policy, and whether GPA/CGPA applies.                                      | Grading Engine, Results         |
| **DEC-06** | **Attendance Weight & Eligibility Rules**                   | Whether attendance contributes points to final grades and whether a minimum attendance threshold blocks passing or exam eligibility.                                                                   | Attendance, Grading Engine      |
| **DEC-07** | **Course Enrollment Mode**                                  | Admin-only enrollment vs Teacher-assisted vs Student self-enrollment for eligible offerings.                                                                                                           | Enrollment                      |
| **DEC-08** | **Result Correction Governance**                            | Time window, escalation/approval sign-off, and whether students are notified upon post-publication result revision.                                                                                    | Result Workflow, Notifications  |
| **DEC-09** | **Transcript, Certificate & Public Verification Privacy**   | Official seal/emblem assets, signatory titles (AM/EN), exact fields exposed on public certificate verification QR pages.                                                                               | Reports, Certificates, Branding |
| **DEC-10** | **Production Hosting Accounts, Storage & Backup Custodian** | Institution-owned Cloudflare/Render/Neon/storage accounts, private object storage provider for student photos, and physical/institutional custodian for weekly independent backups.                    | Deployment, Backups, Security   |
