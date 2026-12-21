# CLAUDE.md — Helpdesk Lab

Personal experimental project. Synthetic data only: never copy code, config, documents or data from an employer's systems into this repo.

## Map
- `packages/shared`: domain types, business calendar, clock computation. Pure functions, no I/O; tests live next to the code (`*.test.ts`, vitest).
- `apps/api`: Express 5 + Prisma. Routes in `src/index.ts`, logic in `src/tickets.ts` and `src/settings.ts`.
- `apps/web`: Next.js 15 App Router. Pages are server components; changes go through Server Actions in `src/app/actions.ts`; every API call goes through `src/lib/api.ts`.

- `apps/api/src/assist.ts` (ticket assistant: tool loop, read tools run, write tools only record proposals) and `call-assist.ts` (call assistant: one structured-output call). `model.ts` is the only place that creates the Claude client; everything else takes a `CreateMessage` so tests use a scripted fake.
- `knowledge/`: fictional product documents (front matter + numbered `##` sections), cited as `DOC-ID §n`. `evals/assistant/`: test conditions (`cases/*.json`), harness, grader tests; method in `docs/assistant-testing.md`.

## Rules
- **The assistant proposes, a person applies.** Model output never writes to the database directly. Proposals go through the normal ticket/work order actions with an `assist` mark. Never add a tool, proposal kind or code path that lets the model make complaint or reportability decisions.
- **The model perceives, code judges.** Citations, quotes used as complaint evidence and CRM matches are checked in code. Keep those checks out of prompts-only.
- Product facts in prompts, macros and tests come from `knowledge/`. If you change a document, run `npm run check`: search and grader tests pin sections.
- **Settings, not constants.** Anything a support lead might change (targets, calendars, pause states, priorities in policies) lives in the `Setting` table and is edited in the UI.
- **Clocks are computed, never stored.** `computeClocks` in `packages/shared/src/clocks.ts` is the only clock logic, and `apps/api/src/tickets.ts` `present()` is the only place it's called.
- **History is append-only.** Write a `TicketEvent` for every change, in the same transaction as the ticket update. Never update or delete events.
- **Validate at the edge** with zod (`settings-schema.ts`, request schemas in `index.ts`).
- Before writing a helper, check `packages/shared` for one.
- **Hosted on Railway** (see README; settings live in the Railway UI, not in repo files). The web app is gated by `src/middleware.ts` + `src/lib/session.ts`; new public paths must be added to the middleware's matcher exclusions on purpose. The live site runs as a public demo (`PUBLIC_DEMO=1`, `apps/api/src/demo.ts`): anyone can use it, so every new settings or admin write route gets `readOnlyInDemo`, and every new route that calls the model goes through `spendAssist`. The API trusts only callers with `API_TOKEN`. Never commit real secrets.

## Process
Work follows `docs/project/working-agreement.md` (the `engineering-process` skill, adapted): branch per task, `bash scripts/dev/gates.sh` before every push (pre-push hook: `git config core.hooksPath scripts/githooks`), review chain against `docs/project/review-rules.md`, evidence in the PR, and the owner approves every merge. Read `docs/project/pitfalls.md` before starting.

## Commands
- `npm run dev` · `npm run check` (typecheck + tests + grader tests, no API key needed) · `npm run test:int` (API routes against a local Postgres test database) · `npm run db:migrate -- --name <change>` · `npm run db:seed`
- Model eval (paid, ask first): `npm run eval:command` / `npm run eval:call`; regenerate the case list with `npm run eval:cases`.
- Schema changes: edit `prisma/schema.prisma`, then `npm run db:migrate -- --name <change>`.
