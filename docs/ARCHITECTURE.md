# System Architecture & UI Blueprint — eStudent

**Document Status:** Phase 1 Architecture Baseline (Pending Review & Approval)  
**Architectural Style:** Feature-Oriented Modular Monolith (Separate Next.js Web Client + NestJS REST API + PostgreSQL)

---

## 1. Architecture Goals & Decision Summary

| Decision                                                         | Status                    | Rationale                                                                                                                                                                 |
| :--------------------------------------------------------------- | :------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Modular Monolith (Next.js + NestJS + PostgreSQL)**             | **[APPROVED / PROPOSED]** | Enforces clear domain boundaries for 10+ academic modules while keeping operations simple, zero-cost friendly, and maintainable by a small team for 500–1,000 students.   |
| **No Microservices, Redis, Kafka, GraphQL, or WebSockets in v1** | **[PROPOSED]**            | Avoids operational overhead and paid infrastructure; PostgreSQL handles indexed queries/search/sessions, and polling handles notifications.                               |
| **Cloudflare Pages (Web) + Render (API) + Neon (PostgreSQL)**    | **[APPROVED]**            | Meets fixed free-first pilot deployment requirements; cleanly decoupled via REST/OpenAPI and Docker for full portability.                                                 |
| **Provider-Agnostic Object Storage Adapter**                     | **[PROPOSED]**            | Abstracts private student photos and temporary/generated exports behind an interface (local disk in dev; S3-compatible/R2/Supabase in cloud) so hosting remains portable. |

---

## 2. High-Level System Context

```mermaid
flowchart LR
    subgraph ClientLayer["Client Browsers & Installable PWA"]
        StudentUI["Student Portal"]
        TeacherUI["Teacher Portal"]
        AdminUI["Super Admin Portal"]
        PublicUI["Public & Cert Verification Pages"]
    end

    subgraph WebEdge["Frontend Hosting (Cloudflare Pages)"]
        NextApp["Next.js App Router (Static/Compatible Build)"]
        EdgeProxy["Optional Cloudflare Pages Function (/api proxy)"]
    end

    subgraph APIServer["Backend Hosting (Render / Portable Container)"]
        NestAPI["NestJS Modular Monolith (/api/v1)"]
        PDFEngine["PDF & Excel Export Engine (Ethiopic Fonts)"]
    end

    subgraph DataLayer["Data & File Persistence"]
        Postgres[("Neon PostgreSQL (Prisma ORM)")]
        ObjStorage[("Private Object Storage (Photos / Archives)")]
    end

    StudentUI --> NextApp
    TeacherUI --> NextApp
    AdminUI --> NextApp
    PublicUI --> NextApp

    NextApp -->|"HTTPS REST + JSON"| EdgeProxy
    EdgeProxy -->|"Forwarded Auth & Cookies"| NestAPI
    NextApp -.->|"Direct API option (Strict CORS)"| NestAPI

    NestAPI -->|"Prisma Transactions & Queries"| Postgres
    NestAPI --> PDFEngine
    NestAPI -->|"Signed URLs / Private Put-Get"| ObjStorage
```

### Critical Architectural Alignment: Cloudflare Pages Static Frontend vs. API Proxying

The fixed stack specifies **Cloudflare Pages for a compatible static frontend** alongside **NestJS on Render**. Note this important boundary:

- **[CONSEQUENCE]** A pure Next.js static export (`output: 'export'`) cannot execute Next.js Node.js `app/api/*` Route Handlers on the server.
- **[PROPOSED RESOLUTION]** Build `apps/web` to be static-export compatible (`output: 'export'` with `next-intl` static locale generation for `/am/*` and `/en/*`). For same-origin cookie/CSRF ergonomics without a Next.js server:
  1. **Primary Option:** Use a tiny **Cloudflare Pages Function** (`functions/api/[[path]].ts`) deployed on the same Cloudflare Pages origin to forward `/api/v1/*` to the Render NestJS backend, enabling **first-party `SameSite=Lax; Secure; HttpOnly` cookies**!
  2. **Fallback / Portable Option:** Direct cross-origin HTTPS calls to `https://api.<domain>` with strict CORS allowlisting and `SameSite=None; Secure; HttpOnly` refresh cookies (or custom subdomains under the institution domain so cookies share eTLD+1).
  3. Avoid Next.js server-only features (`cookies()` inside Server Components, dynamic server SSR) unless explicitly deploying with `@cloudflare/next-on-pages` / OpenNext, which would break static-export portability.

---

## 3. Monorepo Structure **[PROPOSED]**

Managed with **pnpm workspaces** (`pnpm-workspace.yaml`):

```text
estudent/
├── apps/
│   ├── web/                       # Next.js App Router frontend (PWA, Amharic/English)
│   └── api/                       # NestJS REST API & Prisma schema/migrations
├── packages/
│   ├── contracts/                 # OpenAPI-generated TypeScript client types & shared enums
│   ├── eslint-config/             # Shared strict ESLint rules
│   └── typescript-config/         # Shared tsconfig bases (strict: true)
├── infrastructure/
│   ├── docker/                    # Dockerfiles (api, backup tools)
│   └── scripts/                   # backup.sh, restore.sh, verify-ethiopic-pdf.ts
├── docs/                          # Phase 1 architecture, requirements, ERD, runbooks
├── .github/
│   └── workflows/                 # CI (lint, typecheck, test, build) & scheduled encrypted backup
├── docker-compose.yml             # Local PostgreSQL (+ optional Mailpit/MinIO dev only if needed)
├── pnpm-workspace.yaml
├── package.json
├── .env.example
└── README.md
```

---

## 4. Backend Modular Monolith Architecture (`apps/api`)

### 4.1 Directory Layout

```text
apps/api/src/
├── main.ts                        # Bootstrap, Helmet, CORS, global ValidationPipe, Swagger
├── app.module.ts
├── config/                        # Validated Zod/class-validator env config (DB, JWT, Storage)
├── common/
│   ├── decorators/                # @CurrentUser(), @Roles(), @RequirePermissions()
│   ├── guards/                    # JwtAuthGuard, RolesGuard, PermissionsGuard
│   ├── filters/                   # Global HTTP + Prisma exception mapper (redacted)
│   ├── interceptors/              # RequestIdInterceptor, AuditContextInterceptor
│   ├── pipes/                     # Global validation & sanitization pipes
│   └── dto/                       # PaginationQueryDto, PaginatedResponseDto
├── infrastructure/
│   ├── prisma/                    # PrismaService, transaction helpers
│   ├── storage/                   # StoragePort + Local/S3-R2 adapters
│   ├── logger/                    # Pino logger with PII/secret redaction
│   └── documents/                 # PDF (Noto Sans Ethiopic) & ExcelJS generators
└── modules/                       # Domain-bounded feature modules
```

### 4.2 Domain Modules & Boundaries

| Domain                 | NestJS Feature Modules                                                                      | Primary Responsibilities                                                                                            |
| :--------------------- | :------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------ |
| **Identity**           | `auth`, `users`, `access-control`                                                           | Login, activation codes, Argon2id, JWT + refresh session rotation, password reset, account status, RBAC permissions |
| **People**             | `students`, `teachers`                                                                      | Profiles, transactional student ID generation, CSV/Excel bulk import, promotion, immutable academic history         |
| **Academic Structure** | `departments`, `programs`, `academic-years`, `semesters`, `academic-levels`, `class-groups` | Configurable institutional hierarchy and term lifecycle                                                             |
| **Course Delivery**    | `courses`, `course-offerings`, `teacher-assignments`, `enrollments`                         | Course catalog, offering creation, teacher scoping, student enrollments                                             |
| **Assessment**         | `assessment-categories`, `assessments`, `marks`                                             | Category config, offering assessments, max-mark validation, bulk mark entry                                         |
| **Attendance**         | `attendance`                                                                                | Attendance sessions, `PRESENT/ABSENT/LATE/EXCUSED` batch entry, enrollment checks                                   |
| **Grading & Results**  | `grading-policies`, `grading-engine`, `results`                                             | Versioned policy CRUD/simulation, decimal calculation engine, `DRAFT → SUBMITTED → APPROVED → PUBLISHED`, revisions |
| **Presentation**       | `dashboards`, `reports`, `transcripts`, `certificates`                                      | Role dashboards, Excel/CSV/PDF exports, certificate issuance & minimal public verification                          |
| **Communication**      | `announcements`, `notifications`                                                            | Targeted institutional notices and in-app notification polling                                                      |
| **Operations**         | `settings`, `audit`, `backups`, `health`                                                    | System configuration, immutable audit logs, backup metadata, readiness/liveness probes                              |

### 4.3 Standard Module Template & Request Pipeline

```text
HTTP Request
  → Rate Limiter (ThrottlerGuard)
  → Authentication (JwtAuthGuard)
  → RBAC & Permission Check (RolesGuard / PermissionsGuard)
  → Input Validation (ValidationPipe + DTO whitelist/forbidNonWhitelisted)
  → Controller (thin routing & OpenAPI decorators only)
  → Policy / Ownership Guardrail (verifies TeacherAssignment or Student self-access)
  → Service (domain rules & Prisma $transaction coordination)
  → Repository / Prisma (indexed SQL queries & optimistic concurrency)
  → Response Mapper (strips sensitive fields, returns strict Response DTO)
```

**Cross-Module Communication Rule:** Modules must call another domain's exported `Service` (or pure domain engine) rather than mutating another module's database tables directly inside controllers.

---

## 5. Frontend Architecture (`apps/web`)

### 5.1 Directory Structure

```text
apps/web/src/
├── app/
│   ├── [locale]/                  # 'am' and 'en' static/dynamic locale segment
│   │   ├── (public)/              # Landing page, institution info, public certificate verification
│   │   ├── (auth)/                # Login, account activation, admin-assisted password reset
│   │   └── (portal)/
│   │       ├── student/           # Student layout + role guard + bottom mobile nav
│   │       ├── teacher/           # Teacher layout + role guard + compact mobile drawer
│   │       └── admin/             # Super Admin layout + role guard + grouped sidebar
│   ├── layout.tsx                 # Root fonts (Noto Sans Ethiopic, Inter), metadata
│   └── manifest.ts                # PWA Web App Manifest
├── features/                      # Self-contained feature folders (auth, students, attendance, marks, grading, results, etc.)
│   └── <feature>/
│       ├── components/            # Feature UI components
│       ├── screens/               # Page composition components
│       ├── api/                   # Typed fetchers + TanStack Query key factories
│       ├── hooks/                 # useFeatureQuery, useFeatureMutation
│       ├── schemas/               # Zod schemas for React Hook Form
│       └── types.ts
├── components/
│   ├── ui/                        # shadcn/ui primitives (Button, Input, Select, Dialog, Table, Badge, Card, Skeleton)
│   ├── layout/                    # AppShell, RoleSidebar, MobileBottomNav, CompactDrawer, Header, LocaleSwitcher
│   └── shared/                    # DataTable, Pagination, EmptyState, ErrorState, ConfirmDialog, StatusBadge
├── lib/                           # API HTTP client (token refresh interceptor), auth state, formatters
├── providers/                     # QueryClientProvider, NextIntlClientProvider
├── messages/                      # am.json, en.json
└── styles/                        # Design tokens (CSS variables) and Tailwind config
```

### 5.2 Frontend State & Boundary Rules

- **Server State:** Managed exclusively via **TanStack Query** with structured query keys (`['courses', offeringId, 'marks']`), pagination params preserved in URL search parameters, bounded retries (`retry: 1` for safe `GET`s, `retry: 0` for mutations), and **complete cache clear (`queryClient.clear()`) on logout or session expiry**.
- **Forms:** **React Hook Form + Zod** with inline accessible validation messages (`aria-invalid`, `aria-describedby`), disabled submit states during pending mutations, and `beforeunload`/router guards for unsaved marks or attendance edits.
- **Zero Business Logic Leakage:** Grade calculation, policy validation, and permission checks run authoritatively on NestJS. Frontend validation mirrors UX constraints only.

---

## 6. Role-Based Frontend Navigation **[PROPOSED]**

Each role receives a distinct portal shell tailored to its daily tasks so students never confront administrative complexity.

### 6.1 Super Admin Navigation (Grouped Collapsible Sidebar + Mobile Compact Drawer)

Breadcrumbs displayed for nested academic/entity details; active filters synced to URL query parameters.

| Navigation Group  | Pages / Routes (`/admin/...`)                                                                                                                                                                                                                                                                                                                                                          |
| :---------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Overview**      | Institution Dashboard (`/admin`) — active students, teachers, current term, **Pending Result Review Queue** prioritized above summary charts                                                                                                                                                                                                                                           |
| **People**        | Students (`/admin/students`), Teachers (`/admin/teachers`), Users & Accounts (`/admin/users`), Bulk Import (`/admin/students/import`)                                                                                                                                                                                                                                                  |
| **Academics**     | Departments (`/admin/academics/departments`), Programs (`/admin/academics/programs`), Academic Years & Semesters (`/admin/academics/years`), Academic Levels (`/admin/academics/levels`), Class Groups (`/admin/academics/classes`), Courses (`/admin/academics/courses`), Course Offerings & Assignments (`/admin/academics/offerings`), Enrollments (`/admin/academics/enrollments`) |
| **Operations**    | Grading Policies (`/admin/grading`), Pending Results & Approvals (`/admin/results`), Attendance Overview (`/admin/attendance`), Assessment Monitoring (`/admin/assessments`)                                                                                                                                                                                                           |
| **Reports**       | Academic Reports (`/admin/reports`), Transcripts (`/admin/transcripts`), Certificates & Templates (`/admin/certificates`)                                                                                                                                                                                                                                                              |
| **Communication** | Announcements (`/admin/announcements`), Notifications (`/admin/notifications`)                                                                                                                                                                                                                                                                                                         |
| **Settings**      | Institution & Academic Settings (`/admin/settings`), Audit Logs (`/admin/audit`), Backup Status (`/admin/backups`)                                                                                                                                                                                                                                                                     |

### 6.2 Teacher Navigation (Task-Oriented Sidebar + Mobile Compact Drawer)

| Menu Item                 | Route (`/teacher/...`)   | Purpose                                                                                      |
| :------------------------ | :----------------------- | :------------------------------------------------------------------------------------------- |
| **Overview**              | `/teacher`               | Assigned offerings summary, upcoming sessions, draft/rejected submissions needing action     |
| **My Courses & Students** | `/teacher/courses`       | Assigned course offerings and enrolled student rosters                                       |
| **Attendance**            | `/teacher/attendance`    | Create sessions and batch-mark `Present / Absent / Late / Excused`                           |
| **Assessments & Marks**   | `/teacher/assessments`   | Create assessments, configure max marks, bulk grade entry with unsaved-edit guard            |
| **Result Submission**     | `/teacher/results`       | Trigger grade calculation preview, inspect calculation breakdown, freeze & submit for review |
| **Course Reports**        | `/teacher/reports`       | Course-level attendance and grade summaries (scoped to assigned courses)                     |
| **Announcements**         | `/teacher/announcements` | Institutional & course notices                                                               |
| **Profile & Settings**    | `/teacher/settings`      | Profile view, password change, language toggle (`AM`/`EN`)                                   |

### 6.3 Student Navigation (Simple Sidebar on Desktop; 4-Tab Bottom Navigation on Mobile)

| Desktop Sidebar Item              | Mobile Bottom Tab                | Route (`/student/...`)                             |
| :-------------------------------- | :------------------------------- | :------------------------------------------------- |
| **Overview**                      | **Home**                         | `/student`                                         |
| **My Courses**                    | **Courses**                      | `/student/courses`                                 |
| **Results** (Released only)       | **Results**                      | `/student/results`                                 |
| **Attendance**                    | _In "More" drawer_               | `/student/attendance`                              |
| **Assessments**                   | _In "More" drawer_               | `/student/assessments`                             |
| **Academic History**              | _In "More" drawer_               | `/student/history`                                 |
| **Transcript**                    | _In "More" drawer_               | `/student/transcript`                              |
| **Certificates**                  | _In "More" drawer_               | `/student/certificates`                            |
| **Announcements & Notifications** | _In "More" drawer + Header Bell_ | `/student/announcements`, `/student/notifications` |
| **My Profile & Settings**         | _In "More" drawer_               | `/student/profile`, `/student/settings`            |

---

## 7. Visual Design System & PWA Boundaries

### 7.1 Orthodox Academic Visual Identity **[APPROVED]**

| Token               | Hex       | Usage Rule                                                                                                                                           |
| :------------------ | :-------- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Deep Burgundy**   | `#702C36` | Primary buttons, active navigation states, top institution accents                                                                                   |
| **Liturgical Gold** | `#B08D48` | Decorative borders, subtle badges/dividers **only** — never small body text due to WCAG contrast                                                     |
| **Warm Ivory**      | `#F8F6F0` | Primary page canvas background                                                                                                                       |
| **Pure White**      | `#FFFFFF` | Cards, tables, modals, form containers                                                                                                               |
| **Charcoal**        | `#242424` | Primary headings and body text                                                                                                                       |
| **Muted Grey**      | `#706D66` | Secondary metadata/captions (verify `≥ 4.5:1` contrast against `#FFFFFF` and `#F8F6F0`; darken to `#59564F` on Ivory if required by WCAG AA checks!) |

**Typography:** `Noto Sans Ethiopic` (Amharic) + `Inter` (English), loaded cleanly via `next/font` / self-hosted static font subsets to avoid external CDN latency and ensure offline PWA shell rendering. Ethiopic line-height set generously (`1.6–1.75` for body) so Ge'ez ascenders/descenders never clip.

### 7.2 PWA Caching Policy **[APPROVED]**

- **Installable Web App:** `manifest.ts` with institutional icons (`192x192`, `512x512`, maskable icon), theme color `#702C36`, background `#F8F6F0`.
- **Cache Allowlist (Public Static Shell Only):** Next.js JS/CSS chunks, self-hosted fonts, icons, public landing images, offline fallback page (`/offline`).
- **Strict Network-Only Denylist:** All `/api/v1/*` routes, user profiles, marks, transcripts, certificates, and auth endpoints must use `Cache-Control: no-store` and `NetworkOnly` service worker routing. **Private student data must never persist in Cache Storage or IndexedDB.**

---

## 8. Architecture Decision Records (Summary)

| ADR         | Decision                                                                     | Status         | Consequence                                                                                                                                                             |
| :---------- | :--------------------------------------------------------------------------- | :------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ADR-001** | Modular Monolith over Microservices                                          | **[PROPOSED]** | Fast local dev, atomic SQL transactions across grading/notifications, simple Render deployment.                                                                         |
| **ADR-002** | Static-Compatible Next.js + Cloudflare Pages Function Proxy (or strict CORS) | **[PROPOSED]** | Satisfies Cloudflare Pages static compatibility while enabling secure HttpOnly cookie auth.                                                                             |
| **ADR-003** | Immutable Versioned Grading Policies + Frozen Result Snapshots               | **[APPROVED]** | Guarantees 5-year historical accuracy; published grades never mutate when policies change.                                                                              |
| **ADR-004** | Server-Side On-Demand PDF Generation with Embedded Noto Sans Ethiopic        | **[PROPOSED]** | Avoids large object storage costs while ensuring consistent Amharic/English transcript/certificate rendering; must be tested in Phase 9 (and prototype-verified early). |
| **ADR-005** | Separate `StudentAcademicHistory` from Mutable `Student` Profile             | **[APPROVED]** | Allows promotion and cohort tracking across years without corrupting past enrollment context.                                                                           |
