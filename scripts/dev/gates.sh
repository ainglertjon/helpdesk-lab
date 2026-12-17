#!/usr/bin/env bash
# The local gates as one command, and the record a push is checked against.
#
#   scripts/dev/gates.sh [<base>]        run what the diff against <base>
#                                        (default origin/main) takes; record a pass
#   scripts/dev/gates.sh --check [<rev>] exit 0 if <rev> (default HEAD) has a record
#   scripts/dev/gates.sh --show [<rev>]  print the record, for the PR's test plan
#
# Why a script: an agent reading piped output is not a reliable gate
# (`pytest | tail -1 && git push` pushes a failing suite: the pipe returns
# tail's status). This script reads every gate's exit status itself.
#
# The record is a file named by the TREE of the commit that passed (its
# content), under <git common dir>/gates: shared by every worktree, never
# pushed. Rewording a commit keeps its record; changing a byte does not.
#
# Docs-only rule: only the gates marked "always" run when every file changed
# since content that passed matches DOC_PATTERN. Content that passed is the
# nearest earlier commit of this branch with a record, or else the commit
# the branch sits on when it is merged to DEFAULT_BASE or has a record.
# Gate commands run under `pipefail`, so a pipe cannot hide a failure.
#
# Exit: 0 passed or already recorded, 1 a gate failed or no record,
#       2 could not run (treat as "not checked", never as clean).
#
# Portable to the bash 3.2 that macOS ships. Edit the CONFIGURATION only.
set -u

# ---------------------------------------------------------------- CONFIGURATION
# One `gate` call per gate, run in this order:
#   gate <name> <always|full> '<command>' ['<success regex>']
# "always" gates also run on a docs-only diff. The regex, when given, must
# match the gate's output: use it so a suite that ran zero tests fails.
# Commands run under `bash -o pipefail`, from the repo root, with $BASE set.
define_gates() {
  # Helpdesk Lab (see docs/project/working-agreement.md). No lint or formatter is configured yet.
  gate guards always 'bash scripts/dev/guards.sh "$BASE"'
  gate prisma full   'npx prisma generate'
  # check = typecheck + unit tests (+ grader tests once evals/ exists); turbo prints each suite's "N passed".
  gate check  full   'npm run check' 'Tests.*[0-9]+ passed'
  # API routes against a local test database (helpdesk_test); starts Postgres via docker compose.
  gate int    full   'npm run test:int' 'Tests.*[0-9]+ passed'
  gate web    full   'npm run build:web' 'Compiled successfully|Generating static pages'
}
# Paths (extended regex, matched against each changed path) that count as
# documentation. A deleted or renamed document is never docs-only.
DOC_PATTERN='^docs/|^[^/]+\.md$|^\.github/.*\.md$|^\.gitlab/.*\.md$'
DEFAULT_BASE='origin/main'
# ------------------------------------------------------------------------------

die2() { echo "gates: $*" >&2; exit 2; }

git rev-parse --git-dir >/dev/null 2>&1 || die2 "not in a git repository"
repo_root="$(git rev-parse --show-toplevel)"
common_dir="$(cd "$repo_root" && cd "$(git rev-parse --git-common-dir)" && pwd)"
record_dir="$common_dir/gates"

tree_of() { git rev-parse --verify --quiet "$1^{tree}"; }
record_of() { echo "$record_dir/$(tree_of "$1")"; }

mode=run
case "${1:-}" in
  --check) mode=check; shift ;;
  --show)  mode=show;  shift ;;
  -h|--help) sed -n '2,8p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
esac

if [ "$mode" != run ]; then
  rev="${1:-HEAD}"
  tree_of "$rev" >/dev/null || die2 "no such commit: $rev"
  rec="$(record_of "$rev")"
  if [ -f "$rec" ]; then
    [ "$mode" = show ] && cat "$rec"
    exit 0
  fi
  echo "gates: no recorded pass for $(git rev-parse --short "$rev"); run scripts/dev/gates.sh" >&2
  exit 1
fi

BASE="${1:-$DEFAULT_BASE}"
export BASE
git rev-parse --verify --quiet "$BASE^{commit}" >/dev/null || die2 "no such base: $BASE"
cd "$repo_root" || die2 "cannot cd to $repo_root"

if [ -n "$(git status --porcelain --untracked-files=all)" ]; then
  echo "gates: the checkout has uncommitted or untracked paths; commit or remove them first." >&2
  git status --short >&2
  exit 2
fi

head="$(git rev-parse HEAD)"
tree="$(tree_of HEAD)"
if [ -f "$record_dir/$tree" ]; then
  echo "gates: $(git rev-parse --short HEAD) already has a recorded pass:"
  cat "$record_dir/$tree"
  exit 0
fi

# Decide: docs-only or full.
scope=full
merge_base="$(git merge-base "$BASE" HEAD)" || die2 "no merge base with $BASE"
# The anchor is content that passed: the nearest earlier commit of this
# branch with a record (documents added on top of a pass), else the commit
# the branch sits on, when it is merged to DEFAULT_BASE or has a record. A
# branch stacked on an unrecorded tip has no anchor and takes every gate.
anchor=""
for c in $(git rev-list --first-parent "$merge_base..HEAD^" 2>/dev/null); do
  if [ -f "$record_dir/$(tree_of "$c")" ]; then anchor="$c"; break; fi
done
if [ -z "$anchor" ]; then
  if git merge-base --is-ancestor "$merge_base" "$DEFAULT_BASE" 2>/dev/null \
     || [ -f "$record_dir/$(tree_of "$merge_base")" ]; then
    anchor="$merge_base"
  fi
fi
if [ -n "$anchor" ]; then
  changes="$(git diff --name-status "$anchor" HEAD)"
  if [ -n "$changes" ]; then
    docs_only=yes
    while IFS="$(printf '\t')" read -r status path rest; do
      case "$status" in A|M) ;; *) docs_only=no; break ;; esac
      echo "$path" | grep -Eq "$DOC_PATTERN" || { docs_only=no; break; }
    done <<EOF
$changes
EOF
    [ "$docs_only" = yes ] && scope=docs-only
  fi
fi
echo "gates: $(git rev-parse --short HEAD) against $BASE: $scope diff"

log_dir="$(mktemp -d "${TMPDIR:-/tmp}/gates.XXXXXX")" || die2 "no temp dir"
summary=""
gate() {
  local name="$1" when="$2" cmd="$3" want="${4:-}" log status last
  [ "$scope" = docs-only ] && [ "$when" != always ] && return 0
  echo "gates: [$name] $cmd"
  log="$log_dir/$name.log"
  bash -o pipefail -c "$cmd" >"$log" 2>&1
  status=$?
  tail -n 15 "$log"
  if [ "$status" -ne 0 ]; then
    echo "gates: [$name] FAILED (exit $status); full log: $log" >&2
    exit 1
  fi
  if [ -n "$want" ] && ! grep -Eq "$want" "$log"; then
    echo "gates: [$name] exited 0 but its output never matched /$want/ (did it run nothing?); log: $log" >&2
    exit 1
  fi
  last="$(grep -v '^[[:space:]]*$' "$log" | tail -n 1)"
  summary="$summary$name: passed${last:+ ($last)}
"
}
define_gates

# Nothing may have changed under the run.
if [ "$(git rev-parse HEAD)" != "$head" ] || [ -n "$(git status --porcelain --untracked-files=all)" ]; then
  echo "gates: the commit or the checkout changed during the run; no record written." >&2
  git status --short >&2
  exit 1
fi

mkdir -p "$record_dir" || die2 "cannot create $record_dir"
{
  echo "tree:   $tree"
  echo "commit: $head"
  echo "base:   $BASE ($(git rev-parse --short "$merge_base"))"
  echo "scope:  $scope"
  echo "when:   $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  printf '%s' "$summary"
} >"$record_dir/$tree"
rm -rf "$log_dir"
echo "gates: passed; recorded under $record_dir/$tree"
