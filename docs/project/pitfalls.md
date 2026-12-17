# Pitfalls

Things that have bitten, or will, on this codebase. Add an entry whenever a review or an incident teaches something the code does not make obvious and that no test, lint or guard can check (if one can, add that instead).

Each entry says what goes wrong and what to do instead, in one short paragraph, under a heading for its area.

## Tooling (Windows)

- **Files have CRLF line endings.** A script that searches for multi-line text with `\n` (sed, a Node one-liner) silently finds nothing. Edit with an editor or a tool that matches lines, or normalize first.
- **No winget on this machine.** Install CLIs from their official release archives into `%LOCALAPPDATA%\Programs` and add that folder to the user PATH.
- **`npm run db:seed` doesn't load `.env`.** `tsx prisma/seed.ts` runs without `DATABASE_URL` and Prisma fails with "Environment variable not found". Run `npx tsx --env-file=.env prisma/seed.ts` (or set `DATABASE_URL` in the shell) until the script is fixed.
- **Prisma refuses `migrate reset` from an AI agent.** It drops the database, so Prisma asks for the user's explicit consent. Tests don't need it: `test-int/global-setup.ts` creates `helpdesk_test` if missing and runs the non-destructive `migrate deploy`.
- **`gates.sh` refuses a dirty checkout.** With work in progress in the main checkout, run the gates in a separate worktree (`git worktree add ../helpdesk-lab-gates <branch>`, then `npm ci` there).

## Claude API

- **The SDK's structured-output helpers use `zod/v4`.** The project's own schemas use zod 3. For a `betaZodOutputFormat` schema import `* as z from "zod/v4"` (zod 3.25 ships it); don't mix the two in one schema.
- **A request with `output_config.format` from the zod helper holds a parse function.** `structuredClone` throws on it. Snapshot requests in tests with `JSON.parse(JSON.stringify(...))`, which is also what goes over the wire.
- **Forced tool choice is rejected on current models.** `tool_choice` `any` or `tool` returns 400 on Claude Opus 5.5. Steer with the prompt and `strict: true` tools.

## Eval

- **`_state.json` `harness_paths` resolve from the directory the runner is started in,** not from the flow folder. Start the runner from the repo root (the `npm run eval:*` scripts do).
- **A server-side fallback fails the eval case.** The runner asserts the served model equals the requested one; a case answered by a fallback model lands in `errors.jsonl` as `serving_substitution`. That is intended: it shows up instead of being scored silently.
