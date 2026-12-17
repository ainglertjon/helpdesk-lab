# Pitfalls

Things that have bitten, or will, on this codebase. Add an entry whenever a review or an incident teaches something the code does not make obvious and that no test, lint or guard can check (if one can, add that instead).

Each entry says what goes wrong and what to do instead, in one short paragraph, under a heading for its area.

## Tooling (Windows)

- **Files have CRLF line endings.** A script that searches for multi-line text with `\n` (sed, a Node one-liner) silently finds nothing. Edit with an editor or a tool that matches lines, or normalize first.
- **No winget on this machine.** Install CLIs from their official release archives into `%LOCALAPPDATA%\Programs` and add that folder to the user PATH.
- **`gates.sh` refuses a dirty checkout.** With work in progress in the main checkout, run the gates in a separate worktree (`git worktree add ../helpdesk-lab-gates <branch>`, then `npm ci` there).

