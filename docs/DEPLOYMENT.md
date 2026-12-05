# Deployment, Environments, Backup & Recovery Guide — eStudent

**Document Status:** Phase 1 Operations Specification (Pending Review & Approval)  
**Target Stack:** Cloudflare Pages (Web) + Render (API Pilot) + Neon (PostgreSQL) + Portable Containers

> **Institutional Warning on Free-Tier Hosting [APPROVED DISCLOSURE]:**  
> Free-tier hosting plans (Cloudflare Pages Free, Render Free, Neon Free) **do not guarantee institutional-grade uptime SLAs, zero cold-start latency, unlimited compute/storage, or automated long-term backup retention**. Production records **must** run under **institution-owned accounts** (never personal developer accounts), and Enda Eyesus Gibi Gubae must verify plan terms, quotas, and independent backups prior to go-live.

---

## 1. Hosting Architecture & Portability

| Component                 | Pilot Hosting **[APPROVED]**                                                       | Key Constraints & Portability Strategy                                                                                                                                                                                                                                                                                                                                                                           |
| :------------------------ | :--------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frontend (`apps/web`)** | **Cloudflare Pages** (free subdomain `*.pages.dev` initially, custom domain later) | Built as a portable static-compatible Next.js build (`output: 'export'` + static `/am` & `/en` locales). Optional thin Cloudflare Pages Function (`functions/api/[[path]].ts`) proxies `/api/v1/*` to Render so auth cookies remain first-party (`SameSite=Lax`). Portable to any static CDN / Nginx.                                                                                                            |
| **Backend (`apps/api`)**  | **Render** Web Service (Free tier for dev/pilot)                                   | Packaged via standard multi-stage `Dockerfile` (`node:20-alpine` or LTS) so it migrates cleanly to Railway, Fly.io, DigitalOcean, or an institutional VPS with zero code changes. **Cold-start caveat:** Render free services spin down after ~15 min of inactivity, causing **30–60+ second wakeup latency** on the first request—breaking the ~3s dashboard target until upgraded to an always-on tier or VPS. |
| **Database**              | **Neon PostgreSQL**                                                                | Uses two URLs: `DATABASE_URL` (pooled PgBouncer connection for NestJS runtime) and `DIRECT_URL` (non-pooled direct connection required by `prisma migrate deploy`). Monitor Neon storage (e.g., 0.5 GB free tier limit vs 5-year ~300–500 MB projection) and compute-hour quotas monthly.                                                                                                                        |
| **Private File Storage**  | Provider-agnostic `StorageAdapter` **[UNRESOLVED DEC-10]**                         | Local filesystem in Docker dev; S3-compatible private bucket (e.g. Cloudflare R2 free tier or Supabase Storage private bucket) in cloud for optional student photos. PDFs/CSVs/Excels are generated on-demand from DB records to minimize storage consumption!                                                                                                                                                   |

---

## 2. Local Development Infrastructure (`docker-compose.yml`)

Local development requires only Node.js LTS, `pnpm`, and Docker Compose:

- `postgres`: PostgreSQL 16 Alpine container on port `5432`, persisted via named Docker volume.
- `apps/api`: Runs locally via `pnpm --filter api dev` (`http://localhost:4000/api/v1`).
- `apps/web`: Runs locally via `pnpm --filter web dev` (`http://localhost:3000`).
- Optional `pgadmin` or Prisma Studio for local schema inspection.

---

## 3. Environment Variables Blueprint (`.env.example`)

All secrets are validated at NestJS boot using Zod/Joi; missing or weak secrets fail startup immediately.

### Backend (`apps/api/.env.example`)

```dotenv
NODE_ENV=development
PORT=4000
APP_NAME=eStudent
CORS_ALLOWED_ORIGINS=http://localhost:3000

# Neon / PostgreSQL
DATABASE_URL=postgresql://estudent:estudent_dev@localhost:5432/estudent?schema=public
DIRECT_URL=postgresql://estudent:estudent_dev@localhost:5432/estudent?schema=public

# Auth & Cryptography (generate >= 32 random bytes in prod)
JWT_ACCESS_SECRET=replace-with-secure-64-char-random-secret
JWT_ACCESS_TTL=15m
REFRESH_TOKEN_TTL_DAYS=14
TOKEN_HASH_PEPPER=replace-with-secure-64-char-random-pepper
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
COOKIE_DOMAIN=

# Bootstrap Super Admin (dev/initial setup only; force password change immediately)
SEED_ADMIN_IDENTIFIER=admin@estudent.local
SEED_ADMIN_TEMP_PASSWORD=

# Storage Adapter ('local' | 's3')
STORAGE_DRIVER=local
STORAGE_LOCAL_DIR=./uploads
S3_ENDPOINT=
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_REGION=auto
```

### Frontend (`apps/web/.env.example`)

```dotenv
NEXT_PUBLIC_APP_NAME=eStudent
NEXT_PUBLIC_DEFAULT_LOCALE=am
# Use '/api/v1' when proxied via Cloudflare Pages Function / same-origin,
# or 'http://localhost:4000/api/v1' in local dev
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000/api/v1
```

> **Security Rule:** Frontend env vars prefixed with `NEXT_PUBLIC_` are embedded into client JS bundles. **Never** place database URLs, JWT secrets, or storage keys in `apps/web`.

---

## 4. CI/CD & Production Migration Workflow

### 4.1 GitHub Actions CI Pipeline (`.github/workflows/ci.yml`)

Triggered on every Pull Request and push to `main`:

1. `pnpm install --frozen-lockfile`
2. Lint (`pnpm lint`)
3. TypeScript strict check (`pnpm typecheck`)
4. Prisma schema validate (`prisma validate`)
5. Unit & integration tests (`pnpm test`, spinning up ephemeral PostgreSQL service container for DB constraint & authorization tests)
6. Production build check (`pnpm build` for both `apps/api` and `apps/web`)
7. Playwright E2E smoke suite (on release/PR schedule)

### 4.2 Safe Production Migration Procedure **[APPROVED]**

1. Run `pre-migration` encrypted `pg_dump` backup and verify checksum before touching production schema.
2. Put API in maintenance notice (optional for breaking migrations) or ensure backward-compatible expand-and-contract SQL migrations.
3. Run `pnpm --filter api prisma migrate deploy` using `DIRECT_URL` (never `prisma db push` in production).
4. Verify `/api/v1/health/ready` and critical read paths immediately after deploy.
5. Retain rollback plan (restore from pre-migration backup if data migration fails).

---

## 5. Backup, Retention & Recovery Procedures **[APPROVED]**

Because historical academic records must remain intact for **≥ 5 years** and free tiers have limited snapshot retention:

| Backup Tier                               | Schedule                                        | Mechanism & Destination                                                                                                                                                                                                                                                                                                                                                                      |
| :---------------------------------------- | :---------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Daily Automated Encrypted Dump**     | Daily (`02:00 EAT` / `23:00 UTC`)               | Scheduled GitHub Actions workflow (or trusted institutional runner) runs `pg_dump --format=custom --no-owner` against Neon `DIRECT_URL`, verifies integrity, encrypts with strong asymmetric/symmetric key (`age` or AES-256 GPG) using GitHub Secret public key, and uploads **only to private encrypted institution cloud storage** (e.g., private institution R2/Drive/Backblaze bucket). |
| **2. Weekly Independent Copy**            | Weekly (Sunday)                                 | Automated or scheduled institutional sync copies the latest encrypted dump to an **independent storage account / offline institutional drive** outside the primary cloud vendor.                                                                                                                                                                                                             |
| **3. Semester Academic Archive**          | End of each Semester (after result publication) | Immutable cold archive containing encrypted `pg_dump` + exported PDF transcripts/result registers + checksum manifest (`SHA-256`), retained for **≥ 5 years**.                                                                                                                                                                                                                               |
| **4. Pre-Migration Backup**               | Before every schema migration                   | Mandatory manual/CI trigger of `infrastructure/scripts/backup.sh` prior to `prisma migrate deploy`.                                                                                                                                                                                                                                                                                          |
| **5. Monthly Restore Verification Drill** | Monthly (1st week)                              | Executes `infrastructure/scripts/restore.sh` into an **isolated local/ephemeral PostgreSQL database** (never production!), runs row-count & checksum checks + sample query validation, and logs `BackupRecord` (`status = VERIFIED_RESTORE`, `restoreTestedAt`).                                                                                                                             |

### Critical Backup Prohibitions **[APPROVED]**

- **NEVER** commit database dumps (encrypted or unencrypted) to GitHub repositories.
- **NEVER** upload database dumps as GitHub Actions downloadable workflow artifacts (`actions/upload-artifact`), as repository collaborators/logs could expose sensitive student PII.
- **NEVER** store backup encryption decryption passphrases inside CI variables used solely to encrypt backups (use **asymmetric public-key encryption** like `age` so the CI runner only holds the _public_ encryption key, while the institution custodian holds the offline _private_ decryption key!).

### Restoration Runbook Summary (`infrastructure/scripts/restore.sh`)

1. Retrieve encrypted archive (`estudent-YYYY-MM-DD.dump.age`) and its `.sha256` manifest from private storage.
2. Verify SHA-256 checksum (`sha256sum -c`).
3. Decrypt locally using institutional custodian private key (`age -d -i custodian.key ...`).
4. Create a clean isolated target database (`createdb estudent_restore_verify`).
5. Restore using `pg_restore --no-owner --role=... --dbname=estudent_restore_verify ...`.
6. Execute validation SQL (`SELECT COUNT(*) FROM students; SELECT COUNT(*) FROM course_results WHERE status = 'PUBLISHED';`) and verify Prisma migration history (`prisma migrate status`).
7. Record restoration test outcome in `backup_records` (with non-secret metadata only).
