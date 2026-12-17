# Review rules

Each rule names an invariant, says how it breaks, and gives a **Detect**
line describing what a violation looks like in a diff. The pre-push review
and any automated PR reviewer read this file. The commit that adds a rule
explains the incident behind it; the rule text stays general.

## How to use this file

1. Review "Any change" for every diff that touches runtime code.
2. Add the section for every surface the diff touches (the guard script can
   print which sections apply).
3. Name the applicable rule IDs in the reviewer's brief, and record each as
   clean, fixed, or not applicable in the PR.
4. For every accepted finding, sweep the whole touched surface for the
   same class before pushing.
5. When a rule can be checked mechanically, move it into the guard script,
   a test, or a hook, and keep only judgment rules here.
6. Rules describe the target. A pre-existing violation in a touched file is
   reported once as existing debt with its rule ID and is either fixed in
   the PR or listed under "Not included"; it is not a finding of the diff.
7. Rule IDs are permanent. A new rule takes the next number and sits in its
   section, so numbers need not read in file order.

## Any change

### R1: One owner of the transaction boundary

A commit inside a lower layer breaks callers that batch several calls into
one transaction, and a caller that never commits silently loses the write.
**Detect:** a `commit()` below the layer the repo names as the
transaction's owner (route, job, CLI command); a path that calls a
mutating function and returns without committing.

### R2: State transitions are conditional

"Load the row, check its status in code, set the new status" interleaves
with a concurrent request, a retry or a job, so two actors can both
succeed. **Detect:** a status change without a row lock on the loaded row,
or without a `WHERE status = <expected>` update whose row count is
checked. An unchecked row count on a transition is itself a finding.

### R3: Re-submission is harmless

A double-click, a browser retry or a replayed job must not create a second
row, a second audit event or a second email. **Detect:** a create path
with no uniqueness constraint or dedup key; a job that re-sends on retry.

### R4: Paginated queries end their order in a unique key

Ties in the sort key let the database return rows in a different order per
page, so rows skip or repeat; small fixtures never show it. **Detect:** a
paginated or cursor query whose ordering does not end in a unique column.

### R5: Partial failure is reported

A bulk loop that swallows one item's error and returns success hides data
that was never written. **Detect:** a `try/except` around per-item work
that continues without recording the failure; a response or message that
says "done" for a partially failed batch; a streamed response that keeps
reading the database after headers are sent (a failure mid-body arrives as
a truncated but well-formed file).

### R6: A regression test proves its fix

A test written beside a fix often passes with the fix reverted, because an
earlier fallback already handled the input. **Detect:** a new test whose
assertion would hold with the fix removed; an assertion on "any 4xx"
instead of the specific status; a test that inspects source text instead
of behaviour; a test comparing database text ordering with the language's
own sort (collations differ between machines). The PR states that each new
regression test was run against the reverted fix.

## Authorization and scope

### R7: A permission check at every entry point

Pages, partial-page endpoints, action routes, API endpoints, exports and
jobs each check the permission themselves; a check on the page that links
to an action does not protect the action. **Detect:** a new route or
handler with no permission check; a check that differs between the page
and its partials.

### R8: A scope filter on every list, detail and export

A user who may see some rows must not reach others by id, by a filter, or
through an export or a count. **Detect:** a query on a scoped table without
the scope filter; a detail lookup by id that does not apply the scope; an
aggregate or export that reads the unscoped table.

### R9: Permission names are constants

A permission string typed inline drifts from the defined one and grants
nothing, or everything. **Detect:** a string literal at a permission check
site.

## Migrations and schema

### R10: Migrations are reversible and rehearsed

A downgrade that does nothing, or that was never run, turns a bad deploy
into an outage. **Detect:** an empty `downgrade()`; a data migration with
no reversal; a PR that changes a migration without saying up, down and up
were run; DDL that takes a lock it did not take up front, in a fixed order,
under a lock timeout; a refusal that names neither the offending rows nor
the remedy.

### R11: Schema and code move together

A model change without its migration, or the reverse, fails at runtime,
not at startup. **Detect:** a model change without a migration; a migration
whose autogenerate against the models would not be empty; a new table or
column the app writes without the runtime database role's grant.

### R12: Invariants live in the database

A rule enforced only in application code is broken by the next script,
import or concurrent request. **Detect:** a uniqueness, foreign-key or
allowed-values rule checked in code with no constraint behind it.

## Web

### R13: Mutating controls guard against double submission

**Detect:** a form or button that writes, with no disabled-while-pending
state and no server-side idempotency (R3).

### R14: Failure preserves the user's work

A validation error or a conflict re-renders the form with what the user
entered and says what went wrong. **Detect:** an error path that redirects
to an empty form or replaces a partial with a bare error.

### R15: The URL owns filter, page and mode state

**Detect:** a filter or page held only in client state, so a reload or a
shared link loses it.

## Outbound calls and data

### R16: Outbound calls have a timeout and cannot reach real people from test

**Detect:** an HTTP, SMTP or queue call with no timeout; email or
notification code with no sandbox or test-recipient guard keyed on the
environment.

### R17: No secrets or personal data in logs, URLs or errors

**Detect:** a log line, exception message, query string or analytics event
that carries a token, a password, or personal or sensitive data.

## Helpdesk Lab domain

Helpdesk Lab has one shared sign-in and no per-user permissions yet, so R7 to R9 apply to the API token and the sign-in middleware only.

### R18: Clocks are computed, never stored

SLA clocks come from events and settings. A stored deadline or elapsed time drifts from the events the moment either changes. **Detect:** a column, setting or cache holding a clock value; a call to `computeClocks` outside `present()` in `apps/api/src/tickets.ts`; clock arithmetic outside `packages/shared/src/clocks.ts`.

### R19: History is append-only and written with the change

Every ticket or work order change writes its event in the same transaction, with the actor. An update or delete of an event, or a change without its event, loses the audit trail a complaint record depends on. **Detect:** `ticketEvent.update`/`delete`/`deleteMany` outside the sample-data reset; a `ticket.update` with no `ticketEvent.create` in the same `$transaction`; an event created outside the transaction of its change.

### R20: Settings, not constants

Anything a support lead might change (targets, calendars, pause states, screening questions, macros) lives in the `Setting` table, is validated by a schema in `packages/shared/src/settings-schema.ts` on read and write, and is editable in the UI. **Detect:** a new hard-coded target, list of states or template in API or web code; a new setting read without its parse function.

### R21: Validate at the edge

Request bodies and query strings are parsed with zod in `apps/api/src/index.ts` before reaching logic; server actions send only the fields the API expects. **Detect:** `req.body` or `req.query` used without a schema; a schema that accepts unknown kinds or unbounded strings.

### R22: Regulated decisions stay with people

Complaint, patient-impact and reportability decisions, and report submissions, are made by a person through the assessment panel, with a rationale. **Detect:** any code path, tool, proposal kind or automation that sets `assessment.complaint`, `patientImpact`, `mdr`, `ivdr` or a submission without a person's explicit action and rationale; a hard trigger that clears a complaint.

## Assistant (Claude API)

### R23: The model proposes, a person applies

Model output never writes to the database. It becomes a proposal the agent reviews and applies through the normal action endpoints, carrying the `assist` mark. **Detect:** a route or server action that applies a proposal without a user's click; a proposal applied without `assist`; a new tool whose handler writes.

### R24: The model perceives, the code judges

Claims the code can check are checked in code: cited sections exist and were read in the request, complaint evidence appears in the source text spoken by the right party, CRM matches are exact. **Detect:** a new field the model fills that is shown to the agent as fact without a check; a check moved into the prompt only; a fuzzy match on serial numbers.

### R25: Untrusted text is data

Ticket bodies, emails and call transcripts are wrapped and labelled as data in prompts, and nothing in them can change the tools, the system prompt or the model's permissions. **Detect:** customer text concatenated into the system prompt; a tool whose availability depends on ticket text; missing delimiters around a new free-text field.

### R26: One Claude client, failures explained

Every model call goes through `apps/api/src/model.ts` (`CreateMessage`), checks `stop_reason` (refusal, max_tokens) before reading content, and maps SDK errors to a message the agent can act on. **Detect:** `new Anthropic()` outside `model.ts`; content read without checking `stop_reason`; a raw SDK error reaching the browser.

### R27: Product facts come from knowledge/

Prompts, macros, tests and replies state product facts (limits, steps, error codes, menu paths) only as written in `knowledge/`. **Detect:** a product fact in a prompt, macro or default that no document states; a document change without the search and grader tests that pin its sections.

### R28: Paid calls stay out of the gates

Unit, API and grader tests use the scripted fake model; only `npm run eval:*` calls the API, and only with the owner's approval. **Detect:** a test that constructs the live client or needs `ANTHROPIC_API_KEY`; a gate that runs the eval.

## Calibration: known noise, never report

- Whitespace, blank lines, import order: the formatter's job.
- Naming preferences and comment style.
- "Consider adding a bound, a comment, or a test" with no concrete failure
  scenario.
- Architecture placement opinions: the architecture document owns those.
- Documentation typos (report factual errors in docs, not style).

## Calibration: what a verifier checks before confirming

1. The real column definition and driver behaviour, before accepting a
   nullability or type claim.
2. The installed library's code or types, before accepting an API-misuse
   claim.
3. The branch head, not the quoted hunk: a later commit may have fixed it.
4. Guards one level out: upstream validation or a caller-side check often
   already prevents the case.
5. The PR description: behaviour it declares deliberate is a design
   decision, not a bug. Humans arbitrate trade-offs.
6. A declared departure from the design is a decision only when it says
   what it changes for a user; one that does not is reviewed as undeclared.
