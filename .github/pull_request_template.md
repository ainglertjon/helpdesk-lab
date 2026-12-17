## What and why

<!-- Plain language. What does this change do for a user or for the codebase, and why now? -->

## How

<!-- Anything a reviewer cannot see from the diff: design choices, alternatives rejected, migration notes. Delete if the diff speaks for itself. -->

## Review chain

<!-- Adversarial review → triage → fix, run before pushing. Name the range reviewed and the rule IDs checked. -->

- Range: <!-- base..head -->
- Rules checked: <!-- R1 clean, R2 fixed, R12 n/a, ... -->
- Findings raised: N
- Confirmed real: M (list them briefly)
- Fixed in this PR: M (or say which are deferred and why)

## Test plan

<!-- Only items genuinely needed to trust this change. Check only what was actually done, and say for each HOW it was checked and WHAT was observed. A bare checkmark counts as not done. An item that does not apply is checked with `N/A` and the reason, or deleted. Unchecked items mean not ready to merge. Screenshots: absolute paths from `/`, each file named. -->

- [ ] Gates passed on the pushed commit: <!-- paste `scripts/dev/gates.sh --show` -->
- [ ] Exercised against the running app (browser or real request): <!-- flow, observation -->
- [ ] Writes checked in the database: row before and after, audit/history record and actor <!-- or N/A: no writes -->
- [ ] Permission and scope checked from both sides (allowed succeeds, disallowed refused, including partials and actions) <!-- or N/A -->
- [ ] Migration run up, down, up against the test DB; drift check clean <!-- or N/A: no migration -->
- [ ] New regression tests shown to fail with the fix reverted <!-- or N/A -->
- [ ] Generated files refreshed where touched (API snapshot, lock files) <!-- or N/A -->

## Not included

<!-- Findings declined during review and checks not performed, each with the reason. Delete if empty. -->

## Tracker

Task: <!-- task ID and name -->
