# Envirotech Platform

[![CI](https://github.com/Achyut0617/envirotech-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Achyut0617/envirotech-platform/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-web%20%2B%20API-3178c6?logo=typescript&logoColor=white)](apps)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169e1?logo=postgresql&logoColor=white)](apps/api/prisma/schema.prisma)

**Run treatment plant projects, log field readings and track environmental deadlines in one workspace.**

Built for **Envirotech Consultants & Engineers** in Thane, India. A manager can turn a won quotation into a project, assign site work and compare expenses with the budget. A site engineer can record a reading against the same client's plant. The dashboard brings upcoming renewals, flagged readings and follow-up calls together.

[Quick start](#quick-start) · [Demo walkthrough](#demo-walkthrough) · [Architecture](#architecture) · [Deployment](#deployment) · [Design pilot](docs/operations-pilot/README.md)

[![Design concept for a manager's daily work list and a field engineer's mobile site log](docs/operations-pilot/concept.png)](docs/operations-pilot/README.md)

*Design preview with fictional data.* [Try the interactive prototype](docs/operations-pilot/envirotech-pilot.html) by downloading the raw HTML file and opening it in a browser. Its offline drafts, collections screen and business calculator are simulations. The current web app requires a connection to read and save records.

## What the team can do

| Workspace | Typical action |
| --- | --- |
| **Dashboard** | Start the day with assigned tasks, overdue deadlines, plant alerts and upcoming sales calls. |
| **Enquiries** | Record leads from IndiaMART, Justdial, calls or referrals. Track quotes and win rate, then convert a won enquiry into a linked project. |
| **Projects** | Assign office and site work, track checklists, attach files, record expenses and export an Excel workbook. |
| **Plant operations** | Log flow, pH, BOD, COD, suspended solids and other readings for effluent and sewage treatment plants (ETPs and STPs). Review trends over 7, 30, 90 or 365 days. |
| **Compliance** | Track consents, returns and statements by client. Mark submissions and create next year's renewal. Managers and admins receive in-app reminders, with optional email through SMTP. |
| **Clients and administration** | Maintain client records, manage user access, review the audit log and switch individual modules on or off. |

## Quick start

For development, use **Node.js 22.12+**, npm and Docker with Compose v2. The commands below assume a fresh clone.

```sh
git clone https://github.com/Achyut0617/envirotech-platform.git
cd envirotech-platform
cp .env.example .env
npm ci
docker compose up -d --wait db
npm run db:migrate
npm run db:seed
npm run dev
```

On Windows PowerShell, use `Copy-Item .env.example .env` for the copy step. Keep an existing `.env` if you already have one.

Open **[localhost:5173](http://localhost:5173)**. The development server forwards `/api` requests to port `4000`. PostgreSQL listens on host port `5433` by default.

| Local account | Email | Password |
| --- | --- | --- |
| Administrator | `admin@envirotech.local` | Value of `SEED_ADMIN_PASSWORD` in `.env` |
| Site engineer | `engineer@envirotech.local` | Same seed password, with demo data enabled |

> [!IMPORTANT]
> The example credentials are public. Use them only in an isolated local demo. Before any shared deployment, set private credentials and distinct JWT secrets, disable demo seeding and review the [environment guide](docs/ENVIRONMENT.md). Rerunning the seed preserves an existing admin's password.

<details>
<summary><strong>Run the whole stack in Docker</strong></summary>

After cloning and preparing `.env`, start PostgreSQL, the API replicas and the nginx web server together. The API container runs migrations and seeding on startup by default. Use a single replica for the first demo seed.

```sh
docker compose up -d --build --scale api=1
docker compose ps
```

Visit [localhost:8080](http://localhost:8080). Inspect startup with `docker compose logs api`. Stop the stack with `docker compose down` to retain the named volumes.

</details>

## Demo walkthrough

The [seed script](apps/api/src/seed.ts) adds the sample records when `SEED_DEMO_DATA=true` and the database has no clients. Sign in as the administrator on a fresh local setup.

1. **Follow a sale into delivery.** In **Enquiries**, find **35 KLD ETP – Karad** and select **Open project**. The ₹24,00,000 project has ₹6,05,000 in recorded expenses for blowers and civil work. Open the civil work checklist to see which tasks remain.
2. **Review a plant trend.** Open **Plant O&M → Green Valley STP**. Select **30 days** to see the 14 seeded readings, then switch between BOD and pH. Sign in as the site engineer to add another reading.
3. **Find an overdue return.** Open **Compliance → Overdue** and look for **Hazardous waste annual return (Form 4)**. Compare its due date with the upcoming Consent to Operate renewal for the same client.

## Access and operating limits

| Role | Access |
| --- | --- |
| Admin | All business modules, users, module switches and audit history |
| Manager | Business records, enquiries, project budgets, expenses, plant settings and renewals |
| Staff | Read operational records, update task completion and notes, add readings and upload files |
| Client | Read projects, compliance records and plants associated with the linked company |

Review [role permissions](apps/api/src/lib/permissions.ts) and the [project export](apps/api/src/modules/projects/routes.ts) before inviting clients. Project read access currently includes expense details and Excel exports for the client's own projects.

- **Plant data.** The dashboard uses a rolling 36-hour window for missing readings. Flags compare supplied values with the current plant limits or defaults. A record with no flags can still be incomplete. Verify required measurements against the applicable site documentation.
- **Renewals.** The reminder job checks pending items daily by default and limits repeat reminders to about once a week. The **Due Soon** list checks a 90-day horizon even when an item's reminder window is longer. Verify the next date before using the annual renewal shortcut.
- **Costs.** Converting a won enquiry initializes the project budget from the quote. Review that budget before tracking costs. The remaining budget does not measure profit or payments received.

## Architecture

```mermaid
flowchart LR
    UI["React web app"] -->|"/api"| API["Express API"]
    API -->|Prisma| DB[(PostgreSQL)]
    API --> Files["Local files or S3-compatible storage"]
    Jobs["Scheduled reminders"] -->|"Deadlines and notifications"| DB
    Jobs --> Mail["Optional SMTP email"]
```

| Area | Start here |
| --- | --- |
| Web | [Routes and modules](apps/web/src/modules.tsx) · [Pages](apps/web/src/pages) · [Shared components](apps/web/src/components) · [PWA settings](apps/web/vite.config.ts) |
| API | [Express app](apps/api/src/app.ts) · [Business modules](apps/api/src/modules) · [Reminder job](apps/api/src/jobs/reminders.ts) |
| Data | [Prisma schema](apps/api/prisma/schema.prisma) · [Migrations](apps/api/prisma/migrations) · [Demo seed](apps/api/src/seed.ts) |
| Operations | [Compose](docker-compose.yml) · [nginx](deploy/nginx) · [GitHub Actions](.github/workflows/ci.yml) |

The web app uses React, TypeScript, Vite, Tailwind CSS, TanStack Query and Recharts. Its service worker caches the application shell and sends API calls to the network. The Express API validates input with Zod and uses PostgreSQL advisory locks to coordinate scheduled reminders across replicas.

### Add a module

1. Implement its routes in `apps/api/src/modules/<name>/routes.ts` and define the required [permissions](apps/api/src/lib/permissions.ts).
2. Register the switch in the [module catalog](apps/api/src/modules/catalog.ts) and mount the router in [the API registry](apps/api/src/modules/index.ts).
3. Add a page and register it in the [web module list](apps/web/src/modules.tsx). Test both authorized and denied access.

Admins can disable a module under **Settings → Modules**. Its navigation item disappears and its API returns `FEATURE_DISABLED`. Existing records remain in the database.

## Development and testing

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the API and web development servers |
| `npm run typecheck` | Generate the Prisma client and check both TypeScript workspaces |
| `npm test` | Run API integration tests against PostgreSQL and the web unit tests |
| `npm run build` | Build the API and web app for deployment |
| `npm run db:migrate -- --name <change>` | Create a development migration after editing the schema |
| `npm audit --omit=dev` | Review current production dependency advisories |

> [!WARNING]
> [API test setup](apps/api/tests/global-setup.ts) clears application tables in the test database. Use a disposable database whose name ends in `_test`. The [local default](apps/api/tests/env.ts) is `envirotech_test` on port `5433`. Override `TEST_DATABASE_URL` in the shell when using another test instance.

The [CI workflow](.github/workflows/ci.yml) checks migrations against the schema, type-checks both apps, runs tests, builds the workspaces, audits production dependencies at the critical threshold and builds both Docker images.

<details>
<summary>Dependency review notes</summary>

The project uses ExcelJS to write workbooks and the Prisma 6 CLI for database tooling. When reviewing audit output, check the dependency paths through `exceljs` and `unzipper`, as well as Prisma CLI dependencies such as `effect` and `deepmerge-ts`. Reassess exposure before adding workbook imports or changing deployment tooling.

</details>

## Deployment

| Option | Configuration |
| --- | --- |
| Single web service | [Render blueprint](render.yaml) and [root Dockerfile](Dockerfile) serve the web build and API from one origin. |
| Virtual machine | [Production Compose](docker-compose.prod.yml) runs nginx, API replicas and PostgreSQL. See the [VM scripts](deploy/vm) for setup and HTTPS. |

Use `GET /api/health` for liveness and `GET /api/ready` to check database and file storage connectivity. See the [deployment guide](docs/DEPLOY.md) for scaling and rollback.

## Product direction

The [operations pilot](docs/operations-pilot/README.md) describes proposed changes for field teams, renewals, billing and collections. The [AI roadmap](docs/AI-ROADMAP.md) covers ideas for anomaly detection, quotation assistance and document drafting. Both are planning resources.
