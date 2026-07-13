#!/usr/bin/env bash
#
# Bootstrap the syntact dev environment. Idempotent and safe to re-run.
#
# Verifies prerequisites, scaffolds .env (NEVER overwrites an existing one),
# installs dependencies, runs a typecheck smoke, and (opt-in) re-vendors committed
# skills. It automates what a repo script CAN and explicitly GUIDES what it cannot.
#
# Usage:
#   scripts/setup-dev.sh [options]
#   npm run setup -- [options]
#
# Options:
#   --check, --dry-run        Read-only. Probe prerequisites and print the summary,
#                             but make NO writes, installs, or vendoring. The two
#                             flags are exact aliases.
#   --skip-install            Skip `npm ci` (and the typecheck smoke that needs it).
#   --vendor-skills           Re-vendor skills from an agent-skills checkout. Needs
#                             SYNTACT_AGENT_SKILLS_DIR or --agent-skills-dir. Off by
#                             default — a fresh clone already ships committed skills.
#   --agent-skills-dir <dir>  Path to a local agent-skills checkout. Implies the dir
#                             for --vendor-skills; overrides SYNTACT_AGENT_SKILLS_DIR.
#   -h, --help                Show this help and exit.
#
# Exit code:
#   Non-zero ONLY on a hard prerequisite failure (Node too old). Missing keys are
#   GUIDANCE, not failures (exit 0) — onboarding should report, not block.
#
set -euo pipefail

MIN_NODE="22.13.0"
DRY=false
SKIP_INSTALL=false
VENDOR=false
AGENT_SKILLS_DIR="${SYNTACT_AGENT_SKILLS_DIR:-}"
NEEDED=()         # "needed now" — required for the runtime
NEEDED_LATER=()   # "needed later" — optional / pipeline-only
note_need()  { NEEDED+=("$1"); }
note_later() { NEEDED_LATER+=("$1"); }

# usage() prints the header comment block (line 2 through the line before `set -`),
# stripping the leading "# ".
usage() { sed -n '2,/^set -/p' "$0" | sed '$d' | sed 's/^#\{0,1\} \{0,1\}//'; }

# --- flag parse ---
while [ $# -gt 0 ]; do
    case "$1" in
        --check|--dry-run)  DRY=true; shift ;;
        --skip-install)     SKIP_INSTALL=true; shift ;;
        --vendor-skills)    VENDOR=true; shift ;;
        --agent-skills-dir) AGENT_SKILLS_DIR="${2:?--agent-skills-dir needs a value}"; shift 2 ;;
        -h|--help)          usage; exit 0 ;;
        -*) echo "error: unknown option '$1' (try --help)" >&2; exit 2 ;;
        *)  echo "error: unexpected argument '$1' (try --help)" >&2; exit 2 ;;
    esac
done

# Run from the repo root regardless of where the script was invoked from.
cd "$(dirname "$0")/.."

$DRY && echo "[dry-run] read-only — no writes, installs, or vendoring will happen" >&2

# --- 1. Node version gate (the only hard prerequisite) ---
# ver_ge handles clean MAJOR.MINOR.PATCH only — a pre-release/-nightly suffix
# (e.g. 22.13.0-nightly) is not parsed and may compare loosely. Acceptable for v1.
have="$(node --version 2>/dev/null | sed 's/^v//')"   # NOTE: bare `node` may hit an nvm wrapper on some machines
ver_ge() { printf '%s\n%s\n' "$2" "$1" | sort -t. -k1,1n -k2,2n -k3,3n | head -1 | grep -qx "$2"; }
if [ -z "$have" ] || ! ver_ge "$have" "$MIN_NODE"; then
    echo "FAIL: Node >= $MIN_NODE required (found '${have:-none}'). See engines.node in package.json." >&2
    exit 1
fi
echo "Node $have OK (>= $MIN_NODE)" >&2

# --- 2. .env scaffold (NEVER overwrite an existing .env) ---
if [ ! -f .env ]; then
    if $DRY; then
        echo "[dry-run] would create .env from .env.example" >&2
    else
        cp .env.example .env
        echo "created .env from .env.example" >&2
    fi
else
    echo ".env already present — leaving it untouched" >&2
fi

# Flag placeholder keys still equal to the example's RHS. Value-blind: a key whose
# live value still equals whatever .env.example holds is "unfilled". Never print
# values. Tier the result: GOOGLE_API_KEY is required for the default weatherAgent
# (google/gemini-2.5-flash); CRED_* and other provider keys are optional / pipeline-only.
# When .env does not yet exist (dry-run on a fresh clone), compare against .env.example
# itself so the "still needed" list is still meaningful.
ENV_SCAN_TARGET=".env"; [ -f .env ] || ENV_SCAN_TARGET=".env.example"
while IFS='=' read -r key exval; do
    [ -z "$key" ] && continue
    case "$key" in \#*) continue ;; esac
    # `|| true` keeps a no-match grep from tripping `set -o pipefail` (key absent from .env).
    cur="$(grep -E "^${key}=" "$ENV_SCAN_TARGET" 2>/dev/null | head -1 | cut -d= -f2- || true)"
    [ "$cur" = "$exval" ] || continue        # filled — skip
    case "$key" in
        GOOGLE_API_KEY) note_need  "set $key in .env (required for the default weatherAgent)" ;;
        CRED_*)         note_later "set $key in .env (only for /develop-task and /develop-story pipelines)" ;;
        *)              note_later "set $key in .env (optional — only if a model tier routes to this provider)" ;;
    esac
done < <(grep -vE '^\s*#|^\s*$' .env.example)

# --- 3. deps + smoke ---
if $DRY; then
    echo "[dry-run] would run: npm ci && npm run typecheck" >&2
elif $SKIP_INSTALL; then
    echo "skipping npm ci (--skip-install); running typecheck smoke against existing node_modules" >&2
    npm run typecheck
else
    npm ci
    npm run typecheck
fi

# --- 4. skills re-vendor (opt-in; committed skills already ship in a fresh clone) ---
if $VENDOR; then
    if [ -n "$AGENT_SKILLS_DIR" ] && [ -x "$AGENT_SKILLS_DIR/setup-consumer.sh" ]; then
        if $DRY; then
            echo "[dry-run] would run: (cd \"$AGENT_SKILLS_DIR\" && ./setup-consumer.sh)" >&2
        else
            # VERIFY the exact invocation against the agent-skills repo before relying on it.
            ( cd "$AGENT_SKILLS_DIR" && ./setup-consumer.sh )
            echo "re-vendored skills from $AGENT_SKILLS_DIR" >&2
        fi
    else
        echo "skipping skills re-vendor: set SYNTACT_AGENT_SKILLS_DIR (or --agent-skills-dir) to an" >&2
        echo "  agent-skills checkout containing an executable setup-consumer.sh. Committed skills are" >&2
        echo "  already present in this clone, so this step is an update/refresh, not a first-run need." >&2
    fi
else
    echo "skills re-vendor skipped (opt-in via --vendor-skills; committed skills already present)" >&2
fi

# --- 5. summary ---
{
    echo ""
    echo "Setup summary:"
    if $DRY; then
        echo "  - dry-run: Node probed; no writes/installs performed"
    else
        echo "  ✅ Node OK; deps + typecheck $($SKIP_INSTALL && echo '(install skipped)' || echo 'ran')"
    fi
    if [ ${#NEEDED[@]} -eq 0 ]; then
        echo "  ✅ nothing needed now"
    else
        printf '  ⚠️  needed now:   %s\n' "${NEEDED[@]}"
    fi
    if [ ${#NEEDED_LATER[@]} -gt 0 ]; then
        printf '  ◦  needed later: %s\n' "${NEEDED_LATER[@]}"
    fi
    echo "  → next: read docs/development/getting-started.md"
} >&2

# Exit 0 even with "needed" items — they are guidance, not failures. Only the Node
# gate above can exit non-zero.
exit 0
