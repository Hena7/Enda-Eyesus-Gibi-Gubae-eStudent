# Zero-Local-Setup CI/CD Deployment Guide (Neon + Render + Cloudflare Pages)

This guide enables full cloud testing and deployment via GitHub Actions without installing PostgreSQL, Docker, or Node.js locally.

> **Important Free-Tier Notice:** Free plans on Neon, Render, and Cloudflare Pages are intended for pilot testing. Render free instances sleep after inactivity (~30–60s cold start on first request). Production deployments must use institution-owned accounts.

---

## Step 1 — Provision Neon PostgreSQL (Database)

1. Sign in to [Neon](https://neon.tech) (institution/admin account) and create a new PostgreSQL project (e.g., `estudent-pilot`, PostgreSQL 16).
2. In the Neon Dashboard → **Connection Details**, copy **both** connection strings:
   - **Pooled connection string** (contains `-pooler` in hostname) → save as **`NEON_DATABASE_URL`**
   - **Direct connection string** (uncheck _Pooled connection_) → save as **`NEON_DIRECT_URL`**

---

## Step 2 — Provision Cloudflare Pages (Frontend)

1. Sign in to [Cloudflare Dashboard](https://dash.cloudflare.com).
2. Copy your **Account ID** from the right sidebar (or URL) → save as **`CLOUDFLARE_ACCOUNT_ID`**.
3. Go to **My Profile → API Tokens → Create Token → Custom Token**:
   - **Permissions:** `Account` → `Cloudflare Pages` → `Edit`
   - **Account Resources:** Include your account
   - Create and copy the token → save as **`CLOUDFLARE_API_TOKEN`**.
4. Choose a project name (default: `estudent-web`). The GitHub deploy workflow will automatically create the Pages project on first run and publish to `https://<project-name>.pages.dev`.

---

## Step 3 — Provision Render Web Service (NestJS API)

1. Sign in to [Render](https://render.com) and connect your GitHub repository (`Hena7/Enda-Eyesus-Gibi-Gubae-eStudent`).
2. Choose **New → Blueprint** (select `render.yaml` in this repository) **or** **New → Web Service** with:
   - **Runtime:** `Node` (or `Docker` using `apps/api/Dockerfile`)
   - **Build Command:** `corepack enable && corepack prepare pnpm@12.24.0 --activate && pnpm install --frozen-lockfile && pnpm --filter @estudent/contracts build && pnpm --filter @estudent/api prisma:generate && pnpm --filter @estudent/api build`
   - **Start Command:** `pnpm --filter @estudent/api start`
   - **Health Check Path:** `/api/v1/health/live`
3. In Render **Environment Variables**, set:
   - `NODE_VERSION` = `22`
   - `NODE_ENV` = `production`
   - `APP_NAME` = `eStudent API`
   - `DATABASE_URL` = _(your Neon pooled connection string from Step 1)_
   - `DIRECT_URL` = _(your Neon direct connection string from Step 1)_
   - `JWT_ACCESS_SECRET` = _(generate a random ≥ 32-character secret)_
   - `TOKEN_HASH_PEPPER` = _(generate a separate random ≥ 32-character secret)_
   - `COOKIE_SECURE` = `true`
   - `COOKIE_SAME_SITE` = `none` _(required for cross-origin Vercel/Cloudflare Pages ↔ Render refresh cookies)_
   - `CORS_ALLOWED_ORIGINS` = `https://estudent-web.pages.dev` _(replace with your exact Cloudflare Pages or Vercel URL; comma-separate multiple origins without trailing slash)_
4. Once created, copy:
   - Your Render public URL, e.g. `https://estudent-api.onrender.com`
   - Optional: Render **Settings → Deploy Hook URL** → save as **`RENDER_DEPLOY_HOOK_URL`** (if you want GitHub Actions to trigger API deploys only after DB migrations succeed; disable Render Auto-Deploy if using the hook).

---

## Step 4 — Configure GitHub Repository Secrets & Variables

In your GitHub repository → **Settings → Secrets and variables → Actions**:

### Repository Secrets (`Secrets` tab)

| Secret Name              | Value                                           |
| :----------------------- | :---------------------------------------------- |
| `NEON_DATABASE_URL`      | Neon **pooled** PostgreSQL connection string    |
| `NEON_DIRECT_URL`        | Neon **direct** PostgreSQL connection string    |
| `CLOUDFLARE_API_TOKEN`   | Cloudflare API token (`Cloudflare Pages: Edit`) |
| `CLOUDFLARE_ACCOUNT_ID`  | Cloudflare Account ID                           |
| `RENDER_DEPLOY_HOOK_URL` | _(Optional)_ Render Deploy Hook URL             |

### Repository Variables (`Variables` tab)

| Variable Name                   | Value                                                |
| :------------------------------ | :--------------------------------------------------- |
| `NEXT_PUBLIC_API_BASE_URL`      | `https://<your-render-service>.onrender.com/api/v1`  |
| `CLOUDFLARE_PAGES_PROJECT_NAME` | `estudent-web` _(or your custom Pages project name)_ |

---

## Step 5 — Run the Initial Pilot Deployment & Verify

1. Open GitHub → **Actions → Deploy Pilot (Neon + Render + Cloudflare Pages)**.
2. Click **Run workflow** on `main` and check **`seed_pilot_db: true`** _(first run only, to populate fictional sample departments, programs, courses, teachers, and students)_.
3. Wait for all jobs (`verify`, `migrate-database`, `deploy-api`, `deploy-web`) to turn green.
4. Test the deployed system directly in your browser:
   - **API Liveness:** `https://<your-render-service>.onrender.com/api/v1/health/live` → `{"status":"ok","service":"estudent-api",...}`
   - **API + Neon DB Readiness:** `https://<your-render-service>.onrender.com/api/v1/health/ready` → `{"status":"ok","database":"up",...}` _(Note: first request after sleep may take ~30–60s on Render free tier)_
   - **Frontend Web App (Amharic & English):** `https://<project-name>.pages.dev/am/` and `/en/` — verify the **API Health: Connected** badge turns green once the Render API is awake.
5. Future pushes to `main` automatically run `CI` tests, apply new Prisma migrations to Neon, deploy `apps/web` to Cloudflare Pages, and update Render—**without seeding production/pilot data again**.
