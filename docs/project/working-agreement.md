# Working agreement

How work on Helpdesk Lab is planned, built, reviewed and merged. It follows the `engineering-process` skill; where this file says something different, this file wins. Helpdesk Lab is a personal experimental project with synthetic data only (see `CLAUDE.md`).

## Roles

| Role | Who | Responsibilities |
|---|---|---|
| Owner | ainglertjon (GitHub) | Decisions, answers to open questions, merge approval |
| Engineering | Claude sessions and their sub-agents | Planning, implementation, review chain, PRs |

## Sources of truth

- **Code and migrations:** this repository (GitHub origin `ainglertjon/helpdesk-lab`).
- **Plan, status, open questions:** GitHub Issues and PR descriptions. PRs cite an issue when one exists.
- **Durable guidance:** `docs/project/`, `docs/`, and `CLAUDE.md`.

## Workflow for every task

The loop in the `engineering-process` skill, with these specifics:

- **Branches:** `<type>/<short-slug>` from `main`. Types: feat, fix, refactor, docs, test, ci, chore.
- **Gates:** `bash scripts/dev/gates.sh [<base>]` before every push, from a clean checkout (a separate worktree when the main checkout has work in progress). The pre-push hook refuses a commit without its record. What it runs:

  ```bash
  bash scripts/dev/guards.sh "$BASE"   # secrets, .env files, eval transcripts; prints review-rule sections touched
  npx prisma generate                  # the API's types come from the Prisma client
  npm run check                        # type check, unit tests (shared, api) and, where present, grader tests
  npm run test:int                     # API routes against a local Postgres test database (needs Docker Desktop)
  npm run build:web                    # Next.js production build
  ```

- **Review chain:** before every push that changes runtime behaviour, against `docs/project/review-rules.md`.
- **PRs:** opened with `gh pr create` from `.github/pull_request_template.md`.
- **Merge method:** rebase-merge; source branch deleted on merge. Stacked PRs target the branch below them and are retargeted to `main` as it merges.
- **Merging:** ask the owner first, every time.
- **After merge:** delete the branch and any worktree; in the main checkout run `npm install`, `npm run db:migrate` if the PR had a migration, and `npm run build -w @helpdesk-lab/shared`; add to `docs/project/pitfalls.md` anything learned the hard way.

## CI

None yet. The local gate record is the gate before a merge, so the pre-push hook must be enabled in every clone:

```bash
git config core.hooksPath scripts/githooks
```

## Who decides what

The defaults in the `engineering-process` skill, plus:

- **Paid model calls.** Running the assistant eval (`npm run eval:*`) or any script that calls the Claude API spends money: ask the owner first, with the case count, repetitions and model.
- **Eval harness approval.** `--approve-harness` records that a person reviewed the eval harness. Only the owner runs it.
- **Secrets.** Sessions never read, print or copy `ANTHROPIC_API_KEY` or other secrets; the owner puts them in `.env` or the Railway variables.
- **Product documents.** Changes to `knowledge/` that alter a product fact (a limit, a step, a definition) are product decisions, because tests and the assistant's answers depend on them.

## Environments

- **Local:** Postgres from `docker-compose.yml` (`npm run db:up`, port 5433), `npm run db:migrate`, `npm run db:seed`, `npm run dev` (web 3100, API 4100). Docker Desktop must be running.
- **Deployed:** Railway (`docs/DEPLOY.md`); variables are set in the Railway UI.

## Project-specific evidence

- **History:** every write produces a `TicketEvent` or `WorkOrderEvent` with the right actor; check the event, not only the row.
- **Clocks:** a change that affects events or states is checked on a ticket's SLA milestones in the UI.
- **Assistant:** a change to prompts, tools or checks records which unit tests cover it; a change expected to move model behaviour is measured with the eval (with the owner's approval for the spend) and the before and after numbers go in the PR.
