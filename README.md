# Helpdesk Lab

A small help desk for experimenting with ticket workflows and SLA clocks.

- Tickets with types, priorities, states and an append-only history.
- SLA clocks set in Settings: what starts each clock, what stops it, the target, business or wall-clock time, pause states and warning levels.
- Business calendar with time zone, working hours and holidays (DST-safe).
- **Clocks are computed from the ticket's history on every read.** Change a policy and every ticket re-times at once. There are no stored clock rows and no background jobs.

## Stack

Turbo monorepo · `apps/web` Next.js 15 (App Router, server components and Server Actions) · `apps/api` Express 5 · `packages/shared` types, calendar and clock logic · Prisma 6 on Postgres 16 (Docker).

## Run it

Needs Node 22 and Docker Desktop.

```sh
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run db:up             # Postgres on localhost:5433
npm run db:migrate -- --name init
npm run db:seed           # sample tickets (synthetic)
npm run dev               # web http://localhost:3100 · api http://localhost:4100
```

`npm run check` runs the type check and tests.

## Sign-in and the API token

Both are off locally unless you set them, and both are required when hosted.

- `APP_PASSWORD` + `SESSION_SECRET` turn on a sign-in page for the web app (one shared password; the cookie lasts 30 days). Changing either signs everyone out.
- `API_TOKEN` makes the API reject every call except `/health` that doesn't send `Authorization: Bearer <token>`. The web app sends it from the server, so the browser never sees it. In production the API refuses to start without it.

## Deploy to Railway

The repo has a config file per service: `apps/api/railway.json` and `apps/web/railway.json` (build, start, health check, and for the API a pre-deploy `prisma migrate deploy`). Leave each service's root directory empty so npm workspaces resolve.

Make secrets with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

1. **Project:** railway.com → New Project → Deploy from GitHub repo → `helpdesk-lab`. This creates the first service; rename it `api`.
2. **Database:** in the project, + Create → Database → PostgreSQL.
3. **api service**
   - Settings → Config-as-code → `/apps/api/railway.json`
   - Variables: `DATABASE_URL=${{Postgres.DATABASE_URL}}`, `PORT=4100`, `API_TOKEN=<secret>`
   - No public domain: only the web app talks to it, over Railway's private network.
4. **web service:** + Create → GitHub repo → `helpdesk-lab` again; name it `web`.
   - Settings → Config-as-code → `/apps/web/railway.json`
   - Variables: `API_URL=http://${{api.RAILWAY_PRIVATE_DOMAIN}}:${{api.PORT}}`, `API_TOKEN=${{api.API_TOKEN}}`, `APP_PASSWORD=<your password>`, `SESSION_SECRET=<secret>`
   - Settings → Networking → Generate Domain. That's the URL you open.
5. Deploy. Pushes to `main` redeploy whichever service's files changed.

The hosted database starts empty and uses the default SLA settings. `npm run db:seed` refuses to run against a non-local database (it deletes all tickets) unless you add `-- --force`.

## Layout

```
apps/api/src       index.ts (routes) · tickets.ts (the one place clocks are attached) · settings.ts
apps/web/src       app/ pages and actions.ts · components/clock.tsx · lib/api.ts (all API calls)
packages/shared    types.ts · calendar.ts · clocks.ts · defaults.ts · settings-schema.ts (+ tests)
prisma             schema.prisma · seed.ts
```

## Ideas to try

- Per-state pauses vs per-kind pauses; a clock that starts at awareness instead of creation.
- Escalation rules and timed automations (follow-up reminders, auto-close).
- Email intake, a customer portal, a proper settings form instead of raw JSON.
- An "SOP vs config" checker that compares a written procedure's time points with these settings.
