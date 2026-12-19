# Pitfalls

Things that have bitten, or will, on this codebase. Add an entry whenever a review or an incident teaches something the code does not make obvious and that no test, lint or guard can check (if one can, add that instead).

Each entry says what goes wrong and what to do instead, in one short paragraph, under a heading for its area.

## Tooling (Windows)

- **Files have CRLF line endings.** A script that searches for multi-line text with `\n` (sed, a Node one-liner) silently finds nothing. Edit with an editor or a tool that matches lines, or normalize first.
- **No winget on this machine.** Install CLIs from their official release archives into `%LOCALAPPDATA%\Programs` and add that folder to the user PATH.
- **`npm run db:seed` doesn't load `.env`.** `tsx prisma/seed.ts` runs without `DATABASE_URL` and Prisma fails with "Environment variable not found". Run `npx tsx --env-file=.env prisma/seed.ts` (or set `DATABASE_URL` in the shell) until the script is fixed.
- **Prisma refuses `migrate reset` from an AI agent.** It drops the database, so Prisma asks for the user's explicit consent. Tests don't need it: `test-int/global-setup.ts` creates `helpdesk_test` if missing and runs the non-destructive `migrate deploy`.
- **`gates.sh` refuses a dirty checkout.** With work in progress in the main checkout, run the gates in a separate worktree (`git worktree add ../helpdesk-lab-gates <branch>`, then `npm ci` there).
- **Stopping `npm run dev` can leave its children running.** Ending the npm process (for example a background task) leaves turbo, `next dev` and `tsx watch` alive: ports 3100/4100 stay taken and Prisma's query engine DLL stays locked, so `prisma generate` fails with `EPERM … rename query_engine-windows.dll.node`. Stop the whole tree: `taskkill /PID <turbo pid> /T /F`.
- **Turbo's cache is shared with git worktrees and replays Next.js builds made in another folder.** A web build cached in the gates worktree restores into the main checkout with that worktree's absolute paths, and `next start` then returns 500 ("Could not find the module … in the React Client Manifest"). Before running the web app in production mode locally, build with `npx turbo run build --filter=@helpdesk-lab/web --force`.
- **curl in Git Bash sends non-ASCII arguments in the ANSI codepage.** A `§` in `-d '…'` arrives as invalid UTF-8 and is stored as U+FFFD, which looks like an app bug. Send such JSON from a UTF-8 file with `--data-binary @file`.
- **`gh auth login --with-token` rejects Git Credential Manager's token** (it lacks `read:org`). With the owner's OK, pass the stored token per command as `GH_TOKEN` instead, without printing or saving it.
- **PowerShell blocks `npm` ("running scripts is disabled").** The default execution policy refuses `npm.ps1`. Use `npm.cmd …` in PowerShell, or the owner can allow local scripts with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.
- **A new environment variable reaches only programs started after it was set.** VS Code, its terminals and a running Claude session keep the old value (or none) until restarted. To check a stored value without printing it, read `[Environment]::GetEnvironmentVariable('NAME','User')` and test its shape, and check `$env:COMPUTERNAME` before assuming which machine a value lives on.
- **Never set a variable from the clipboard in a command you hand over.** `SetEnvironmentVariable(..., (Get-Clipboard))` once stored the text of another command instead of an API key, overwriting the key. Prompt for secrets with `Read-Host -AsSecureString`.

## Claude API

- **The SDK's structured-output helpers use `zod/v4`.** The project's own schemas use zod 3. For a `betaZodOutputFormat` schema import `* as z from "zod/v4"` (zod 3.25 ships it); don't mix the two in one schema.
- **A request with `output_config.format` from the zod helper holds a parse function.** `structuredClone` throws on it. Snapshot requests in tests with `JSON.parse(JSON.stringify(...))`, which is also what goes over the wire.
- **Forced tool choice is rejected on current models.** `tool_choice` `any` or `tool` returns 400 on Claude Opus 5.5. Steer with the prompt and `strict: true` tools.

## Eval

- **`_state.json` `harness_paths` resolve from the directory the runner is started in,** not from the flow folder. Start the runner from the repo root (the `npm run eval:*` scripts do).
- **A server-side fallback fails the eval case.** The runner asserts the served model equals the requested one; a case answered by a fallback model lands in `errors.jsonl` as `serving_substitution`. That is intended: it shows up instead of being scored silently.
- **`--approve-harness` also runs the eval.** It records the harness hash and then runs every case (one repetition by default), billed. Run it from a terminal that has `ANTHROPIC_API_KEY`; without one every case stops at "isn't set up" (nothing billed) and the empty run must be moved aside before the real one.
- **`--reps N` tops up an existing run.** The runner skips (case, repetition) pairs already in `results.jsonl`, so a 1-repetition pilot followed by `--reps 3` runs only repetitions 2 and 3; count the pilot's cost in the total.

## Web

- **`stop()` on speech recognition still delivers the phrase being spoken.** Its final result arrives after `stop()`, so text can appear after the user sent the instruction or switched voice off. Use `cancel()` from `useDictation` (it calls `abort()`, which delivers nothing more) whenever the result is no longer wanted.
- **After an `await` in a client component, read refs, not props or state captured before it.** The ticket assistant once read an answer aloud after voice had been switched off mid-request, because `voice` was the value from when the request started.
- **A server action that throws inside `startTransition` goes to the nearest error boundary, and this app has none.** Wrap client-called actions in try/catch and show the failure next to the control.
