# eStudent — Enda Eyesus Gibi Gubae Course Management System (መደበኛ ሥርዓተ ትምህርት)

A maintainable, secure, bilingual (Amharic & English) academic course management system designed for **Enda Eyesus Gibi Gubae** (500–1,000 students, ≥ 5-year historical record retention).

---

## Architecture & Tech Stack

- **Monorepo:** `pnpm` workspaces (`apps/*`, `packages/*`)
- **Frontend (`apps/web`):** Next.js (App Router, static-export compatible for Cloudflare Pages), React, TypeScript (strict), Tailwind CSS, `next-intl` (`am` / `en`), TanStack Query, React Hook Form + Zod, Lucide React, self-hosted `Noto Sans Ethiopic` & `Inter`
- **Backend (`apps/api`):** NestJS, Node.js LTS, TypeScript (strict), Prisma ORM, PostgreSQL, Swagger/OpenAPI, Helmet, Zod env validation
- **Shared Packages (`packages/*`):**
  - `@estudent/contracts` — shared enums and API payload contracts
  - `@estudent/eslint-config` — strict ESLint flat configs
  - `@estudent/typescript-config` — strict TypeScript base presets
- **Infrastructure:** Docker Compose (local PostgreSQL 16), GitHub Actions CI, designed for Cloudflare Pages (Web), Render (API pilot), and Neon (PostgreSQL)

---

## Repository Structure

```text
├── apps/
│   ├── api/                 # NestJS REST API, Prisma schema, migrations, seed
│   └── web/                 # Next.js App Router frontend (Amharic & English)
├── packages/
│   ├── contracts/           # Shared TypeScript API contracts and enums
│   ├── eslint-config/       # Shared ESLint configurations
│   └── typescript-config/   # Shared strict tsconfig presets
├── docs/                    # Phase 1 architecture, requirements, ERD, security & deployment docs
├── .github/workflows/       # CI checks (lint, typecheck, migrations, tests, builds)
├── docker-compose.yml       # Local PostgreSQL 16 container
├── pnpm-workspace.yaml
└── package.json
```

---

## Cloud CI/CD Deployment (No Local Database Needed)

GitHub Actions automates CI verification (`.github/workflows/ci.yml`) and cloud deployment (`.github/workflows/deploy.yml`) to **Neon PostgreSQL**, **Render** (`render.yaml` / `apps/api/Dockerfile`), and **Cloudflare Pages** (`apps/web/out`).

See the step-by-step guide in [docs/CICD_SETUP.md](./docs/CICD_SETUP.md) to connect your GitHub Secrets and test directly from the deployed URL and database.

---

## Quick Start (Local Development)

### 1. Prerequisites

- **Node.js** ≥ 20 LTS
- **pnpm** ≥ 9
- **Docker** & **Docker Compose** (for local PostgreSQL 16)

### 2. Configure Environment Variables

```bash
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

### 3. Start Local PostgreSQL & Initialize Database

```bash
docker compose up -d postgres
pnpm install
pnpm db:generate
pnpm db:migrate:deploy
pnpm db:seed
```

> **Note on Seed Data:** `apps/api/prisma/seed.ts` populates strictly fictional development records (`PENDING_ACTIVATION` accounts with no plaintext passwords). Never insert real student PII into development fixtures.

### 4. Start Development Servers

```bash
# Run API (http://localhost:4000/api/v1 & Swagger at /api/docs) and Web (http://localhost:3000)
pnpm dev
```

---

## Common Workspace Commands

| Command                                | Purpose                                                  |
| :------------------------------------- | :------------------------------------------------------- |
| `pnpm lint`                            | Run ESLint across all workspaces                         |
| `pnpm typecheck`                       | Run TypeScript strict type checking                      |
| `pnpm format:check`                    | Check Prettier formatting                                |
| `pnpm test`                            | Run unit tests across API and Web                        |
| `pnpm --filter @estudent/api test:e2e` | Run NestJS Supertest HTTP smoke tests                    |
| `pnpm build`                           | Build contracts, NestJS API, and Next.js static frontend |
| `pnpm db:validate`                     | Validate Prisma schema                                   |
| `pnpm db:migrate`                      | Create/apply local development Prisma migration          |
| `pnpm db:seed`                         | Populate safe fictional development dataset              |

---

## Documentation

Full Phase 1 architecture and design documentation lives in [`docs/`](./docs/):

- [PROJECT_REQUIREMENTS.md](./docs/PROJECT_REQUIREMENTS.md)
- [ARCHITECTURE.md](./docs/ARCHITECTURE.md)
- [DATABASE_DESIGN.md](./docs/DATABASE_DESIGN.md)
- [ERD.md](./docs/ERD.md)
- [API_DESIGN.md](./docs/API_DESIGN.md)
- [ROLE_PERMISSIONS.md](./docs/ROLE_PERMISSIONS.md)
- [GRADING_RULES.md](./docs/GRADING_RULES.md)
- [SECURITY.md](./docs/SECURITY.md)
- [DEPLOYMENT.md](./docs/DEPLOYMENT.md)
- [CICD_SETUP.md](./docs/CICD_SETUP.md)
- [RELEASE_CHECKLIST.md](./docs/RELEASE_CHECKLIST.md)
- [IMPLEMENTATION_ROADMAP.md](./docs/IMPLEMENTATION_ROADMAP.md)
