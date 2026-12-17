# CLAUDE.md — Helpdesk Lab

Personal experimental project. Synthetic data only: never copy code, config, documents or data from an employer's systems into this repo.

## Map
- `packages/shared`: domain types, business calendar, clock computation. Pure functions, no I/O; tests live next to the code (`*.test.ts`, vitest).
- `apps/api`: Express 5 + Prisma. Routes in `src/index.ts`, logic in `src/tickets.ts` and `src/settings.ts`.
- `apps/web`: Next.js 15 App Router. Pages are server components; changes go through Server Actions in `src/app/actions.ts`; every API call goes through `src/lib/api.ts`.

## Rules
- **Settings, not constants.** Anything a support lead might change (targets, calendars, pause states, priorities in policies) lives in the `Setting` table and is edited in the UI.
- **Clocks are computed, never stored.** `computeClocks` in `packages/shared/src/clocks.ts` is the only clock logic, and `apps/api/src/tickets.ts` `present()` is the only place it's called.
- **History is append-only.** Write a `TicketEvent` for every change, in the same transaction as the ticket update. Never update or delete events.
- **Validate at the edge** with zod (`settings-schema.ts`, request schemas in `index.ts`).
- Before writing a helper, check `packages/shared` for one.
- **Hosted on Railway** (see README; settings live in the Railway UI, not in repo files). The web app is gated by `src/middleware.ts` + `src/lib/session.ts`; new public paths must be added to the middleware's matcher exclusions on purpose. The API trusts only callers with `API_TOKEN`. Never commit real secrets.

## Process
Work follows `docs/project/working-agreement.md` (the `engineering-process` skill, adapted): branch per task, `bash scripts/dev/gates.sh` before every push (pre-push hook: `git config core.hooksPath scripts/githooks`), review chain against `docs/project/review-rules.md`, evidence in the PR, and the owner approves every merge. Read `docs/project/pitfalls.md` before starting.

## Commands
- `npm run dev` · `npm run check` (typecheck + tests) · `npm run db:migrate -- --name <change>` · `npm run db:seed`
- Schema changes: edit `prisma/schema.prisma`, then `npm run db:migrate -- --name <change>`.
