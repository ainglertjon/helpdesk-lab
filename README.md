# Helpdesk Lab

A service desk for clinical microbiology instruments, built to work out how one should be structured. Tickets, CRM, complaint and reportability handling, field dispatch, and SLA reporting. All data is synthetic.

**Live demo: https://web-production-d948220b.up.railway.app** (no sign-in). Open a ticket and ask the assistant, or play a demo call under Calls; voice works in Chrome and Edge. Anyone can change the tickets, and the data is reset every night.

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

**Assistant, by voice or typing**: on a ticket, tell it what to do ("send the power loss macro and set it to pending customer"). Claude searches the product documents and standard responses, then proposes replies, notes, workarounds, status or priority changes and work orders, with the document sections it used. You review, edit and apply; history records that the assistant drafted it. It never makes complaint or reportability decisions. The **call assistant** listens to a call transcript (microphone or a demo call read aloud) and suggests the next questions, the manual sections to open, the matching lab, contact and instrument, and whether the call may be a complaint, then creates the ticket on your click. Voice uses the browser's speech recognition (Chrome or Edge).

**Product documents** (`knowledge/`): a fictional instructions for use, operator manual, field safety notice, blood culture manual and support handbook that the assistant grounds its answers in. How it's tested: [docs/assistant-testing.md](docs/assistant-testing.md).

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

`npm run check` runs the type check and tests (no API key or database needed). `npm run test:int` runs the API routes against a separate local test database (`helpdesk_test`, created on first run; needs Docker Desktop).

The assistant needs `ANTHROPIC_API_KEY` in `.env` (the API reads it; the browser never sees it). Without it the rest of the app works and the assistant says it isn't set up. The model eval: `npm run eval:command` and `npm run eval:call`, see [docs/assistant-testing.md](docs/assistant-testing.md).

### Sign-in and the API token

Both are off locally unless you set them, and both are required when hosted.

- `APP_PASSWORD` and `SESSION_SECRET` turn on a sign-in page for the web app (one shared password, cookie lasts 30 days). Changing either signs everyone out. In production sign-in is always on, so a missing password locks the site rather than opening it.
- `API_TOKEN` makes the API reject every call except `/health` without `Authorization: Bearer <token>`. The web app sends it server-side, so the browser never sees it. In production the API refuses to start without it.

## Deploying

See [docs/DEPLOY.md](docs/DEPLOY.md) for the Railway setup.

## Layout

```
apps/api/src       index.ts (routes) · tickets.ts (the one place clocks are attached) · settings.ts
                   assist.ts (ticket assistant) · call-assist.ts (call assistant) · model.ts (the one Claude client)
apps/web/src       app/ pages and actions.ts · components/clock.tsx · components/dictation.tsx · lib/api.ts (all API calls)
packages/shared    types.ts · calendar.ts · clocks.ts · defaults.ts · settings-schema.ts · knowledge.ts · macros.ts · assist.ts (+ tests)
knowledge          fictional product documents the assistant cites
evals/assistant    test conditions, eval harness and grader tests
prisma             schema.prisma · seed.ts
```

## Ideas to try

- Per-state pauses versus per-kind pauses; a clock that starts at awareness instead of creation.
- Escalation rules and timed automations (follow-up reminders, auto-close).
- Email intake, a customer portal, a settings form instead of raw JSON.
- An "SOP versus config" checker that compares a written procedure's time points against these settings.

## License

MIT
