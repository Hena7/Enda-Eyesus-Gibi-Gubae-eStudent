# Implementation Roadmap & Decision Gate — eStudent

**Document Status:** Phase 1 Execution Plan (Pending Review & Approval Before Starting Phase 2)

---

## 1. Phase-by-Phase Execution Plan (Phases 1–12) **[APPROVED]**

Each phase follows a strict gate: **Inspect repository → Summarize intent → Implement phase → Run lint, typecheck, tests & builds → Fix errors → Report files & remaining issues → Wait for approval**.

```mermaid
flowchart TD
    P1["Phase 1: Requirements & Architecture"] --> Gate{"Institutional & Tech Gate Review"}
    Gate --> P2["Phase 2: Foundation, Monorepo & Initial DB"]
    P2 --> P3["Phase 3: Auth & RBAC Security"]
    P3 --> P4["Phase 4: Super Admin Academic Management"]
    P4 --> P5["Phase 5: Teacher Portal & Attendance/Marks"]
    P5 --> P6["Phase 6: Configurable Grading Engine"]
    P6 --> P7["Phase 7: Result Approval & Publication"]
    P7 --> P8["Phase 8: Student Portal"]
    P8 --> P9["Phase 9: Reports, PDFs, Certs & Notifications"]
    P9 --> P10["Phase 10: Modern Bilingual UI/UX & PWA"]
    P10 --> P11["Phase 11: Security, Load & E2E Hardening"]
    P11 --> P12["Phase 12: Pilot Deployment & Backup Drills"]
```

_(Note: In the accompanying Architecture & UI/UX Blueprint PDF, these 12 engineering phases correspond to 6 broader 2-week release milestones over an estimated ~12-week single-developer + AI-assisted pilot timeline, subject to institutional review speed and official policy sign-off.)_

---

## 2. Detailed Phase Breakdown & Exit Gates

| Phase                 | Scope & Core Deliverables                                                                                                                                                                                                                                                 | Mandatory Exit Verification                                                                                                      |
| :-------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------- |
| **Phase 1 (Current)** | Complete specifications (`PROJECT_REQUIREMENTS`, `ARCHITECTURE`, `DATABASE_DESIGN`, `ERD`, `API_DESIGN`, `ROLE_PERMISSIONS`, `GRADING_RULES`, `SECURITY`, `DEPLOYMENT`, `IMPLEMENTATION_ROADMAP`).                                                                        | All 10 docs cross-consistent; unresolved institutional decisions flagged; **explicit user approval to begin Phase 2**.           |
| **Phase 2**           | pnpm monorepo, `apps/web` (Next.js App Router + Tailwind + shadcn base + `next-intl` scaffold), `apps/api` (NestJS + Prisma + Swagger), strict TS & ESLint, Docker Compose PostgreSQL, initial 14+ tables migration, fictional seed data, GitHub Actions CI, `README.md`. | `pnpm lint`, `pnpm typecheck`, `pnpm build`, Prisma migrate & seed succeed cleanly on Docker PostgreSQL.                         |
| **Phase 3**           | Argon2id hashing, login, activation codes, admin-assisted password reset, rotating refresh sessions, logout, account activation/deactivation, rate limiting, RBAC + ownership guards.                                                                                     | Integration tests proving cross-student `403`, cross-teacher `403`, deactivated user `401`, refresh token reuse revocation.      |
| **Phase 4**           | Super Admin CRUD for Departments, Programs, Years, Semesters, Levels, Class Groups, Courses, Offerings, Teacher Assignments, Enrollments, Students, Teachers, CSV/Excel bulk import, ID generation, promotion + history.                                                  | Search/pagination tests, duplicate prevention (`409`), archive-over-delete protection, CSV import validation tests.              |
| **Phase 5**           | Teacher dashboard, assigned offerings, rosters, attendance sessions/records (`PRESENT/ABSENT/LATE/EXCUSED`), assessments & categories, max marks, bulk mark entry, unsaved-change warnings, course reports.                                                               | Same-offering constraint tests, max-mark validation tests, unassigned-teacher `403` tests.                                       |
| **Phase 6**           | Super Admin configurable grading policy UI & versioned engine: weights, scales, rounding, missing-mark rules, optional attendance/GPA, simulation preview, immutability on activation.                                                                                    | Unit tests covering rounding modes, boundaries, mark normalization, missing marks, invalid weight rejection, decimal precision.  |
| **Phase 7**           | `DRAFT → SUBMITTED → APPROVED → PUBLISHED` workflow, frozen `ResultSubmissionItem` snapshot, rejection loop, atomic publication + notifications, audited post-publication `ResultRevision`.                                                                               | Transaction & concurrency tests, unpublished-grade isolation tests, revision audit trail verification.                           |
| **Phase 8**           | Student Portal (Overview, Profile, Courses, Attendance, Assessments, Released Results, Academic History, Transcript view, Certificates, Announcements, Notifications, Settings).                                                                                          | E2E verification that students see only own released results, clear empty states, working AM/EN switch, mobile layout.           |
| **Phase 9**           | Institutional & course reports, CSV/Excel exports (formula-safe), PDF transcripts & certificates with **Noto Sans Ethiopic**, certificate template builder, public minimal verification, in-app notifications.                                                            | **Verified Amharic + English PDF glyph rendering check**, CSV formula injection test, public verification PII minimization test. |
| **Phase 10**          | Full design system polish (`#702C36`, `#B08D48`, `#F8F6F0`), desktop collapsible sidebars, student mobile bottom nav, teacher/admin compact drawers, full `am.json`/`en.json` parity, PWA manifest & public-only service worker.                                          | Mobile (320px/375px), tablet, desktop responsive checks; Lighthouse/PWA install test; verify zero private API responses cached.  |
| **Phase 11**          | Full security audit, DB index/EXPLAIN review, 500–1,000 student benchmark workload tests, accessibility audit (WCAG 2.2 AA), full 20-step Playwright E2E suite.                                                                                                           | All unit, integration, authorization, E2E, mobile, accessibility, and measured performance benchmarks pass.                      |
| **Phase 12**          | Cloudflare Pages frontend deploy, Render API pilot deploy, Neon pooled+direct config, encrypted daily backup CI + weekly copy plan, monthly restore drill in isolated DB, operational runbooks.                                                                           | Isolated backup restoration passes; cold-start & free-tier caveats documented; institutional sign-off checklist completed.       |

---

## 3. Traceability to the 20 Final Acceptance Criteria

| Acceptance Step                                                                           | Verified In Phase(s)       |
| :---------------------------------------------------------------------------------------- | :------------------------- |
| 1. Super Admin logs in                                                                    | Phase 3, Phase 11          |
| 2–4. Super Admin creates Academic Year, Program, Levels, Courses, Class Groups            | Phase 4, Phase 11          |
| 5–8. Super Admin registers Students, creates Teachers, assigns Teachers, enrolls Students | Phase 4, Phase 11          |
| 9–12. Teacher logs in, records Attendance, creates Assessments, enters Marks              | Phase 5, Phase 11          |
| 13–16. Grading engine calculates, Teacher submits, Super Admin approves & publishes       | Phase 6, Phase 7, Phase 11 |
| 17. Students log in and see only own released results                                     | Phase 7, Phase 8, Phase 11 |
| 18–19. Super Admin generates reports; Transcripts/Certificates render cleanly in AM & EN  | Phase 9, Phase 11          |
| 20. Database backup restored successfully in an isolated environment                      | Phase 12                   |

---

## 4. Technical & Operational Risk Register

| Risk                                                                 | Likelihood | Impact | Mitigation                                                                                                                                                                                                |
| :------------------------------------------------------------------- | :--------: | :----: | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Render Free Cold-Start Latency (30–60s)**                          |    High    |  High  | Document explicitly for pilot; keep bundles & DB warmup lean; plan low-cost always-on upgrade or VPS if institutional usage requires instant wakeup.                                                      |
| **Ethiopic PDF Rendering Defects (Broken Ligatures/Missing Glyphs)** |   Medium   |  High  | Embed `Noto Sans Ethiopic` TTF/OTF directly; prefer HTML-to-PDF (Chromium/Playwright) or HarfBuzz-backed renderer over naive PDFKit font shaping if Ge'ez glyph positioning fails; test early in Phase 9. |
| **Cloudflare Pages Static Export vs Cookie Auth**                    |   Medium   | Medium | Design API client to support Cloudflare Pages Function `/api/v1` proxy or custom subdomain sharing (`app.` + `api.`) so HttpOnly refresh cookies remain reliable.                                         |
| **Delayed Official Grading Rules**                                   |    High    | Medium | Keep grading engine 100% policy-driven with draft simulation; ship configurable templates without blocking development.                                                                                   |
| **Neon Free Storage / Compute Quotas**                               |   Medium   | Medium | Avoid storing generated PDFs in DB; paginate all endpoints; monitor DB size and archive backups externally.                                                                                               |
| **Argon2id Memory Pressure on 512 MiB Render Free Tier**             |   Medium   | Medium | Tune Argon2id memory cost and limit concurrent auth hashing queues cleanly during Phase 3 & Phase 11 load testing.                                                                                        |

---

## 5. Pre-Phase 2 Checklist & Unresolved Decisions Summary

Before proceeding from **Phase 1 → Phase 2**, please review the 10 architecture and requirement documents in `docs/` and confirm:

1. Approval of the Phase 1 technical architecture (monorepo layout, PostgreSQL schema design, REST API boundaries, role permissions, Cloudflare Pages + Render + Neon deployment posture).
2. Any immediate preferences on the unresolved institutional decisions (`DEC-01` through `DEC-10` in [PROJECT_REQUIREMENTS.md](./PROJECT_REQUIREMENTS.md))—noting that Phase 2 foundation work can proceed safely with configurable schemas even for items still awaiting final institutional policy sign-off.
