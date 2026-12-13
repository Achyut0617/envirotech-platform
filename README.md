# Envirotech Platform

Operations platform for **Envirotech Consultants & Engineers** (Thane): effluent/sewage treatment plants, air monitoring and environmental compliance.

| Module | What it does |
|---|---|
| **Dashboard** | What needs attention today: overdue compliance, plants out of limit, open tasks, budget, follow-ups |
| **Projects & tasks** | Projects, paper/on-site tasks with checklists, assignees, budget vs expenses, files, Excel export |
| **Compliance & renewals** | Consent / return / statement due dates per client, one-click yearly renewal, automatic reminders (in-app + email) |
| **Plant O&M logbook** | Daily ETP/STP readings, trend charts, automatic out-of-limit flags with per-plant discharge limits |
| **Enquiries** | Leads from IndiaMART / Justdial / calls through quote → won/lost, win rate, convert won enquiry to project |
| **Clients** | One place for client details, linked to their projects, plants and compliance |
| **Admin** | Users and roles, module on/off switches, audit log of every change |

Roles: **Admin** (everything) · **Manager** (all business data) · **Staff** (field work: tick tasks, add readings, upload files) · **Client** (read-only view of their own company).

## Quick start (local)

Requirements: Node 20+, Docker.

```bash
cp .env.example .env
npm install
npm run db:up          # Postgres in Docker on port 5433
npm run db:migrate     # create tables
npm run db:seed        # admin user + demo data
npm run dev            # API on :4000, web on http://localhost:5173
```
Sign in with `admin@envirotech.local` / `ChangeMe@123` (from `.env`).

Full production-like stack on your machine (nginx + 2 API replicas + Postgres):
```bash
docker compose up -d --build     # → http://localhost:8080
docker compose up -d --scale api=4
```

## Project layout

```
apps/
  api/                 Express + TypeScript + Prisma (PostgreSQL)
    src/modules/       one folder per feature: routes + rules
    src/modules/catalog.ts   ← list of switchable modules
    src/lib/permissions.ts   ← what each role may do
    prisma/schema.prisma     ← data model
    tests/             API tests (real database)
  web/                 React + Vite + Tailwind (installable PWA)
    src/modules.tsx    ← menu + pages per module
    src/pages/         one file per screen
    src/components/    shared UI, form system, file upload
deploy/
  nginx/               reverse proxy: load balancing, caching, rate limits, security headers
  vm/                  one-time VM setup, free HTTPS, zero-downtime deploy script
docs/                  ENVIRONMENT.md · DEPLOY.md · AI-ROADMAP.md
.github/workflows/     CI/CD
render.yaml            Render blueprint
docker-compose*.yml    local stack / VM production
```

## Adding or removing a feature

A module is self-contained. To **add** one:
1. `apps/api/src/modules/<name>/routes.ts`: the endpoints
2. one line in `apps/api/src/modules/catalog.ts` and `apps/api/src/modules/index.ts`
3. one entry in `apps/web/src/modules.tsx` + its page in `apps/web/src/pages/`

To **remove** one without a deploy: *Settings → Modules* → switch it off. Its menu item disappears and its API answers `FEATURE_DISABLED`; data is kept.

Adding a field to a form is one line in that page's `fields` list.

## Reliability built in
- **Errors:** every API error has the same JSON shape with a request id that also appears in nginx and API logs; validation errors name the exact field; the web app shows friendly messages, retries when the server is waking up, and a crash on one page never blanks the app.
- **Security:** short-lived JWT + rotating httpOnly refresh cookie (stolen-token reuse signs the user out everywhere), role permissions on every endpoint, client users limited to their own company, bcrypt passwords, rate limits at nginx and API, strict security headers, signed short-lived file links.
- **Scaling:** stateless API (horizontal), cluster workers per container (vertical), nginx least-connections load balancing with automatic retry on another replica, background jobs safe with many replicas. Details in [docs/DEPLOY.md](docs/DEPLOY.md#scaling).
- **Operations:** health (`/api/health`) and readiness (`/api/ready`) checks, graceful shutdown, JSON logs, audit log, nightly backups (VM), CI-gated deploys, one-command rollback.

## Commands
| | |
|---|---|
| `npm test` | API tests against a real Postgres + web unit tests |
| `npm run typecheck` | TypeScript, both apps |
| `npm run build` | production builds |
| `npm run db:migrate -- --name <change>` | after editing `schema.prisma` |

See [docs/ENVIRONMENT.md](docs/ENVIRONMENT.md) for every setting and [docs/AI-ROADMAP.md](docs/AI-ROADMAP.md) for planned AI features.

## Known dependency advisories
- `exceljs` depends on `unzipper`, which has a path-traversal advisory when *reading* zip files. The platform only *writes* Excel files.
- The Prisma 6 CLI pulls in `effect`/`deepmerge-ts` advisories; the CLI only runs migrations, never handles requests. Upgrading to Prisma 7 removes them (planned).
CI fails the build on any *critical* advisory in production dependencies.
