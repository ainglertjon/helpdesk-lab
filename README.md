# Helpdesk Lab

A service desk for clinical microbiology instruments, built to work out how one should be structured. Tickets, CRM, complaint and reportability handling, field dispatch, and SLA reporting. All data is synthetic.

![Dispatch board and ticket view](docs/screenshot.png)

## The idea: clocks are derived, never stored

Most service desks store SLA clocks as rows and keep them moving with background jobs. Change a policy and yesterday's tickets keep their old timings, or someone writes a migration.

Here every clock is computed from the ticket's own history on each read. There are no stored clock rows and no background jobs. Change a target, a pause state or the business calendar, and every ticket in the system re-times at once — including closed ones, which is what you want when you are asking whether last quarter would have met a policy you are thinking of adopting.

The cost is computation on read. The benefit is that policy and history stay separate, and the history is append-only, so any number on a report can be traced back to the events that produced it.

## What's in it

**Tickets** with types, priorities, states and an append-only history.

**SLA clocks** defined in Settings: what starts each clock, what stops it, the target, business or wall-clock time, which states pause it, and warning thresholds. A business calendar with time zone, working hours and holidays, DST-safe.

**CRM**: accounts with tier and CLIA number, contacts, and installed instruments with serial, UDI-DI, warranty and status.

**Complaints and reportability**: complaint decision, patient impact, and FDA Medical Device Reporting and EU In Vitro Diagnostic Regulation decisions, each with a deadline clock running from awareness and recorded submissions. Every decision and its rationale is an event.

**Regulatory reference popups** beside the fields that need them, from an editable library of paraphrased summaries linking to the official texts. A reading aid, not regulatory advice.

**Field service**: technicians with product-line skills, work orders raised from tickets, a status path, scheduling with double-booking checks, an on-site SLA and a day-view dispatch board.

**Reports**: SLA attainment by milestone, volume, response and resolution times, complaint and reporting KPIs, field service KPIs (on-site SLA, first-time fix, utilization), instruments and accounts.

## Scope

This is a learning project, not a product. It was built to understand how service desk systems hang together — what a complaint record actually needs, where SLA definitions get ambiguous, how reportability deadlines interact with business calendars — by building one rather than reading about it.

The regulatory time points encoded here come from the published regulations. The operational targets (first reply, resolution, complaint and reportability decisions, on-site response) are invented defaults for the demo and are editable on the Settings page.

## Run it

Needs Node 22 and Docker Desktop.

```
npm install
cp .env.example .env      # PowerShell: Copy-Item .env.example .env
npm run db:up             # Postgres on localhost:5433
npm run db:migrate -- --name init
npm run db:seed           # sample tickets (synthetic)
npm run dev               # web http://localhost:3100 · api http://localhost:4100
```

`npm run check` runs the type check and tests.

### Sign-in and the API token

Both are off locally unless you set them, and both are required when hosted.

- `APP_PASSWORD` and `SESSION_SECRET` turn on a sign-in page for the web app (one shared password, cookie lasts 30 days). Changing either signs everyone out. In production sign-in is always on, so a missing password locks the site rather than opening it.
- `API_TOKEN` makes the API reject every call except `/health` without `Authorization: Bearer <token>`. The web app sends it server-side, so the browser never sees it. In production the API refuses to start without it.

## Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md) for the Railway setup.

## Layout

```
apps/api/src       index.ts (routes) · tickets.ts (the one place clocks are attached) · settings.ts
apps/web/src       app/ pages and actions.ts · components/clock.tsx · lib/api.ts (all API calls)
packages/shared    types.ts · calendar.ts · clocks.ts · defaults.ts · settings-schema.ts (+ tests)
prisma             schema.prisma · seed.ts
```

## Ideas to try

- Per-state pauses versus per-kind pauses; a clock that starts at awareness instead of creation.
- Escalation rules and timed automations (follow-up reminders, auto-close).
- Email intake, a customer portal, a settings form instead of raw JSON.
- An "SOP versus config" checker that compares a written procedure's time points against these settings.

## License

MIT
