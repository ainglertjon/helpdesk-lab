#!/usr/bin/env bash
# Mechanical checks on the diff against a base that no linter covers, and which review-rule
# sections it touches (for the reviewers' briefs). Run by scripts/dev/gates.sh as the "guards" gate.
#
#   bash scripts/dev/guards.sh [<base>]     default origin/main
#
# Exit 0 clean, 1 a guard failed, 2 could not run.
set -u
base="${1:-origin/main}"
git rev-parse --verify --quiet "$base^{commit}" >/dev/null || { echo "guards: no such base: $base" >&2; exit 2; }
mb="$(git merge-base "$base" HEAD)" || { echo "guards: no merge base with $base" >&2; exit 2; }
files="$(git diff --name-only --diff-filter=ACMR "$mb" HEAD)"
fail=0
bad() { echo "guards: $*" >&2; fail=1; }

# Secrets and local environment files never enter the repository.
if echo "$files" | grep -E '(^|/)\.env($|\.)' | grep -vq '\.env\.example$'; then
  bad "an .env file is in the diff; only .env.example may be committed"
fi
if git diff "$mb" HEAD -- . ':(exclude)scripts/dev/guards.sh' | grep -E '^\+' | grep -Eq 'sk-ant-[A-Za-z0-9_-]{8,}'; then
  bad "the diff adds something that looks like an Anthropic API key"
fi

# Eval transcripts and generated reports stay out of the repository (they're gitignored; this catches a forced add).
echo "$files" | grep -Eq '^\.claude/hillclimb/.*/(traces/|report\.html$|trajectory/|baseline/ref/)' \
  && bad "eval transcripts or reports are in the diff; commit only cases, _state.json and results"

# R28: tests never call the live model.
for f in $(echo "$files" | grep -E '\.test\.ts$'); do
  grep -Eq 'liveCreateMessage|new Anthropic\(' "$f" && bad "$f uses the live Claude client (R28)"
done
# R26: only model.ts constructs the client.
for f in $(echo "$files" | grep -E '^apps/.*\.tsx?$' | grep -v '^apps/api/src/model\.ts$'); do
  grep -q 'new Anthropic(' "$f" && bad "$f constructs an Anthropic client outside apps/api/src/model.ts (R26)"
done

# Which review-rule sections apply.
sections="Any change (R1-R6)"
echo "$files" | grep -Eq '^prisma/' && sections="$sections; Migrations and schema (R10-R12)"
echo "$files" | grep -Eq '^apps/web/' && sections="$sections; Web (R13-R15)"
echo "$files" | grep -Eq '^(apps/(api|web)/src/(index\.ts|app\.ts|demo\.ts|middleware\.ts|lib/session\.ts|lib/visitor\.ts|lib/api\.ts)|packages/shared/src/demo\.ts)' && sections="$sections; Authorization and scope (R7-R9)"
echo "$files" | grep -Eq '^(apps|packages)/' && sections="$sections; Helpdesk Lab domain (R18-R22); Outbound calls and data (R16-R17)"
echo "$files" | grep -Eq '(assist|call-assist|model|knowledge)\.tsx?$|^knowledge/|^evals/' && sections="$sections; Assistant (R23-R28)"
echo "guards: $(echo "$files" | grep -c .) files changed since $(git rev-parse --short "$mb"); review sections: $sections"
[ "$fail" -eq 0 ] && echo "guards: clean"
exit "$fail"
