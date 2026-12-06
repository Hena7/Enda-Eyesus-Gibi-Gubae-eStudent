# Phase 12 Pilot Release & Operations Runbook — እንዳ ኢየሱስ ግቢ ጉባኤ eStudent

**Target Architecture:** Cloudflare Pages (`apps/web/out`) + Render Web Service (`apps/api`) + Neon PostgreSQL 16 (`DATABASE_URL` pooled + `DIRECT_URL` direct).

---

## 1. Free-Tier & Pilot Operational Caveats (Required Disclosure)

1. **Render Free Cold-Start Latency (`30–60s`):** Free web services sleep after ~15 minutes of inactivity. The landing page and login screen display a friendly wakeup message (`"Connecting (Render may be waking up)..."`) until `/api/v1/health/live` responds. Upgrade to an always-on Render Starter tier or institutional VPS when instant dashboard responsiveness is required.
2. **Neon Free Storage & Compute Quotas (`0.5 GB` limit):** Never store generated transcripts or certificate binaries in PostgreSQL—PDFs, CSVs, and XLSX reports are streamed dynamically from row snapshots. Archive semester backups externally and prune expired session tokens periodically.
3. **Institution-Owned Accounts:** Before entering real student PII, ensure Neon, Render, Cloudflare, GitHub, and off-site backup storage accounts are transferred to official **Enda Eyesus Gibi Gubae** custodian accounts with 2FA enabled.
4. **Refresh Cookie Cross-Origin Setting (`SameSite=None` + `Secure`):** When frontend (`*.pages.dev`) and backend (`*.onrender.com`) run on different domains, Render **must** keep `COOKIE_SECURE=true` and `COOKIE_SAME_SITE=none`, and `CORS_ALLOWED_ORIGINS` must list the exact Cloudflare Pages URL(s) without trailing slashes.

---

## 2. Automated Database Backups & Restore Verification Drills

- **Daily Encrypted Backups:** [backup-and-restore-drill.yml](../.github/workflows/backup-and-restore-drill.yml) runs `infrastructure/scripts/backup.sh` daily at `23:00 UTC` (`02:00 EAT`) against Neon `DIRECT_URL`, encrypts asymmetrically with `age` (`BACKUP_AGE_PUBLIC_KEY`), generates a `.sha256` manifest, and uploads only to private institutional object storage (`BACKUP_S3_URI`).
- **Strict PII Rule:** Database dumps (even encrypted) are **never** committed to Git and **never** uploaded as GitHub Actions downloadable artifacts.
- **Monthly Isolated Restore Drill:** Runs automatically on the 1st of every month against an **ephemeral isolated PostgreSQL 16 container** (never production) via `infrastructure/scripts/restore.sh` and verifies row counts across `users`, `students`, `courses`, `enrollments`, `course_results`, `certificates`, and `_prisma_migrations`.

---

## 3. Post-Deployment Verification Smoke Checks

After running [deploy.yml](../.github/workflows/deploy.yml) on `main`, confirm each endpoint returns expected output:

1. `GET https://<render-api>/api/v1/health/live` → `200 OK` (`{"status":"ok","service":"estudent-api"}`) with `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`.
2. `GET https://<render-api>/api/v1/health/ready` → `200 OK` (`{"status":"ok","database":"up"}`).
3. `GET https://<pages-domain>/am/` and `GET https://<pages-domain>/en/` → loads `እንዳ ኢየሱስ ግቢ ጉባኤ eStudent`, turns the API Health indicator green, and resolves `/am/login`, `/en/login`, and `/en/verify`.
4. **PWA & Service Worker Check:** Confirm `/sw.js` serves with `Cache-Control: no-cache, no-store, must-revalidate` via `apps/web/public/_headers` and never caches `/api/v1/*` responses.
5. **Initial Bootstrap:** Rotate the Super Admin password immediately after first login and confirm `SWAGGER_ENABLED=false` in production.

---

## 4. Institutional Go-Live Sign-Off Checklist

- [ ] Institutional accounts active for GitHub, Neon, Render, Cloudflare Pages, and private backup bucket
- [ ] Asymmetric `age` public key stored in `BACKUP_AGE_PUBLIC_KEY` and private key stored offline by custodian
- [ ] `SEED_ADMIN_TEMP_PASSWORD` rotated on initial login and seed disabled on real production data
- [ ] `DEC-01` through `DEC-10` grading scales, pass thresholds, and certificate templates reviewed in Super Admin Grading / Certificates workspaces
- [ ] Isolated restore drill verified (`backup-and-restore-drill.yml` green)
