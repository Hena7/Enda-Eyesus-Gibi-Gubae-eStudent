# Security Architecture & Threat Controls — eStudent

**Document Status:** Phase 1 Security Specification (Pending Review & Approval)  
**Compliance Target:** Secure academic data protection for 500–1,000 students, defense-in-depth, zero secret leakage.

---

## 1. Security Threat Model & Core Guarantees **[APPROVED]**

| Threat / Risk                              | Mitigation Strategy                                                                                                                                                       |
| :----------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Credential Theft / Brute Force**         | Argon2id password hashing, strict IP + identifier rate limiting on login/activation/reset, account enumeration resistance.                                                |
| **Refresh Token Theft / Replay**           | Opaque 256-bit refresh tokens stored as SHA-256 hashes in `refresh_sessions`, rotated on every refresh; reuse of a rotated token revokes the entire `tokenFamilyId`.      |
| **Horizontal Privilege Escalation (IDOR)** | Backend-enforced ownership checks (`TeacherAssignment` for teachers, `student.userId === currentUser.id` for students) on every query and mutation.                       |
| **Vertical Privilege Escalation**          | Strict role & permission guards (`SUPER_ADMIN` / `TEACHER` / `STUDENT`), server-enforced state machine transitions, zero client trust.                                    |
| **Unpublished Grade Leakage**              | Student endpoints filter strictly on `CourseResult.status = 'PUBLISHED'`; drafts/submissions never returned in `/me/*` payloads.                                          |
| **Silent Grade Tampering**                 | Frozen `ResultSubmissionItem` snapshots with `snapshotHash`, locked `Assessment`s on submit, immutable `GradingPolicyVersion`, append-only `ResultRevision` + `AuditLog`. |
| **SQL Injection & Mass Assignment**        | Prisma parameterized queries exclusively (no string-interpolated raw SQL); NestJS `ValidationPipe` with `whitelist: true, forbidNonWhitelisted: true`.                    |
| **XSS & CSV Formula Injection**            | React automatic escaping, CSP headers via Helmet, sanitized CSV/Excel export cell neutralization.                                                                         |
| **Private Data Cached in Browser/PWA**     | Service worker caches static public assets only; private API responses strictly `Cache-Control: no-store` + `NetworkOnly`; TanStack Query cleared on logout.              |

---

## 2. Authentication & Session Design (No Paid SMS/Email Dependency)

### 2.1 Password Hashing (`Argon2id`)

- Library: `argon2` (Node native bindings) configured with `type: argon2.argon2id`.
- Baseline parameters **[PROPOSED]**: `memoryCost: 65536` (64 MiB — tune/benchmark against Render free-tier 512 MiB RAM budget during Phase 3 so concurrent logins do not OOM!), `timeCost: 3`, `parallelism: 1`. _(Important operational insight: on a 512 MiB Render free instance, capping Argon2 concurrency or tuning memory to 19–32 MiB if needed avoids memory exhaustion during class-wide simultaneous student logins; benchmark in Phase 11!)_
- Password policy **[PROPOSED]**: Minimum 10 characters (or 8+ with complexity per institutional usability confirmation), checked against common weak passwords; max length capped (e.g. 128 chars) to prevent hashing DoS.

### 2.2 One-Time Account Activation & Admin-Assisted Password Reset

Because Enda Eyesus Gibi Gubae requires **zero dependency on paid SMS or email APIs**:

1. Super Admin creates an account (`PENDING_ACTIVATION`) and receives a single-use, time-limited activation code (e.g., 8–10 alphanumeric characters avoiding ambiguous `0/O`, `1/I/l`, valid for 72 hours, max 5 failed attempts).
2. Only `SHA-256(code + pepper)` is stored in `activation_codes`. The plaintext code is shown **once** to the Super Admin for physical/verbal/direct institutional delivery and never logged.
3. Forgot-password flows are **admin-assisted**: Student/Teacher requests reset from an authorized Super Admin, who verifies identity offline/in person and issues a time-limited one-time `PasswordResetToken` (e.g. valid 24 hours, single use), immediately invalidating prior sessions once redeemed.

### 2.3 Access Tokens, Refresh Rotation & Cookie Strategy

- **Access Token:** Signed JWT (`HS256` or `EdDSA`/`RS256` via 256-bit+ secret), short lifetime (`15 minutes`), carrying minimal claims (`sub`, `role`, `tokenVersion`, `jti`). Never stores PII beyond role/ID.
- **Refresh Session:** Cryptographically random token stored in an **`HttpOnly`, `Secure`, `Path=/api/v1/auth` cookie**, backed by `refresh_sessions` in PostgreSQL (`expiresAt` e.g. 7 or 14 days).
- **Same-Origin vs Cross-Origin Cookie Posture:**
  - **Preferred:** Route API calls through same-origin Cloudflare Pages Function `/api/v1/*` proxy (or share parent domain `app.<inst>` & `api.<inst>`) so cookie uses `SameSite=Lax` + `Origin`/`Referer` CSRF verification + double-submit CSRF header token on state-changing routes.
  - **Cross-Origin Fallback (if separate `.pages.dev` & `.onrender.com` domains during early pilot):** Cookie uses `SameSite=None; Secure; HttpOnly` with strict `CORS_ALLOWED_ORIGINS` exact origin matching (no wildcard `*` with `credentials: true`) plus mandatory custom `X-CSRF-Token` / `Origin` check on `/auth/refresh` and `/auth/logout` and Bearer JWT in memory for regular API calls.
- **Immediate Session Revocation:** Deactivating a user or changing a password increments `User.tokenVersion` and marks all `RefreshSession` rows `revokedAt = now()`. Protected routes verify active status cleanly.

---

## 3. Input Validation, Upload Security & Export Sanitization

1. **DTO Validation:** NestJS global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`. Reject unexpected fields (`400 Bad Request`).
2. **CSV / Excel Bulk Import Security:**
   - Check file extension AND MIME/magic bytes (`.csv` UTF-8 text or `.xlsx` ZIP PK header).
   - Hard limit file size (e.g., `2 MB`) and max rows per batch (e.g., `1,500` rows) to prevent DoS on free Render compute.
   - Parse inside memory/stream without executing formulas or external XML entity resolution (`XXE` disabled).
3. **CSV / Excel Export Formula Injection Prevention:**
   - Any exported string cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` MUST be prefixed with a single quote (`'`) or escaped so Excel/LibreOffice cannot execute embedded spreadsheet formulas when admins open exported student reports.
4. **Student Photo Upload Security:**
   - Allow `image/jpeg`, `image/png`, `image/webp` only; verify magic bytes; strip EXIF metadata (`sharp` or re-encode if enabled); max `2 MB`; store in private bucket with UUID object key (`photos/{uuid}.webp`)—never publicly enumerable; serve via short-lived signed URLs (`60–300s`).

---

## 4. Rate Limiting, HTTP Headers & Logging Hygiene

### 4.1 Rate Limiting Tiers (`@nestjs/throttler`) **[PROPOSED]**

| Endpoint Group                                                        | Limit Window          | Max Requests                                                                |
| :-------------------------------------------------------------------- | :-------------------- | :-------------------------------------------------------------------------- |
| `POST /auth/login`, `/auth/activate`, `/auth/password/reset-complete` | 1 minute / 15 minutes | 5 / min per IP+identifier; progressive lock/backoff after repeated failures |
| `GET /public/certificates/verify/*`                                   | 1 minute              | 20 / min per IP (prevents token brute-forcing)                              |
| Authenticated Write Endpoints (`PUT /marks/bulk`, `POST /students`)   | 1 minute              | 60 / min per user                                                           |
| General Authenticated Reads                                           | 1 minute              | 120 / min per user                                                          |

### 4.2 Security Headers (`Helmet` + Cloudflare)

- `Strict-Transport-Security` (HSTS), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and strict `Content-Security-Policy` blocking inline scripts (`'unsafe-eval'` prohibited in production).

### 4.3 Structured Logging & PII Redaction (Pino)

- Redact `req.headers.authorization`, `req.headers.cookie`, `password`, `newPassword`, `activationCode`, `refreshToken`, `tokenHash`, and student personal fields (`phone`, `email`, `emergencyContact*`) from logs.
- Retain `requestId`, `method`, `path`, `statusCode`, `durationMs`, and `actorUserId` (UUID only) for troubleshooting.

---

## 5. Audit Logging Policy

All security- and academically-critical actions write an append-only row to `audit_logs`:

- User creation, activation, deactivation, password reset, session revocation.
- Academic structure creation/archiving (`AcademicYear`, `Semester`, `Program`, `CourseOffering`).
- Student promotion, enrollment changes, teacher assignment/unassignment.
- Grading policy creation, activation, retirement.
- Result submission, rejection (with reason), approval, publication, and post-publication `ResultRevision` (recording `beforeJson`, `afterJson`, `reason`, `actorUserId`).
- Certificate issuance and revocation.

---

## 6. Secret Management & Development Fixture Hygiene **[APPROVED]**

- Never commit `.env`, database credentials, JWT secrets, backup encryption keys, or real student records to Git or AI prompts.
- Store production secrets exclusively in platform secret stores (Render Environment Variables, Cloudflare Pages Secrets, GitHub Actions Encrypted Secrets).
- Rotate `JWT_ACCESS_SECRET`, `REFRESH_TOKEN_PEPPER`, and `BACKUP_ENCRYPTION_KEY` independently using institutional secret custodianship.
- Seed scripts (`prisma/seed.ts`) use **100% synthetic fictional Ethiopian/international placeholder names and synthetic `555-01xx` phone numbers**, never real Enda Eyesus Gibi Gubae student data.
