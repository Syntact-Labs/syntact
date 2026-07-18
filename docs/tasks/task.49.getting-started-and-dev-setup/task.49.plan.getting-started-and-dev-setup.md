---
id: task.49.plan
title: "Implementation Plan: Getting-started guide + dev-environment setup script"
type: plan
task-ref: task.49.getting-started-and-dev-setup.md
---

# Implementation Plan: Getting-Started Guide + Dev-Environment Setup Script

> Requirements and success criteria: [task.49.getting-started-and-dev-setup.md](task.49.getting-started-and-dev-setup.md)

## Overview

Three independent deliverables: a `scripts/setup-dev.sh` bootstrap (the mechanical path), a `docs/development/getting-started.md` spine (the narrative path), and additive pointers in `README.md` + a first-time Setup section in `cognee-memory.md`. The hard constraints: **idempotent + never overwrite `.env`**, **Cognee = verify-and-guide only**, **link don't duplicate**.

## Phase-by-Phase Implementation Guide

### Phase 1: Setup script

**Files to modify/create:**
- `scripts/setup-dev.sh` (new) — model the structure on the existing `scripts/cognee-ingest-docs.sh` (strict mode, `usage()` from a header comment, flag-parse loop, `>&2` logging, summary).
- `package.json` (modify) — add `"setup": "bash scripts/setup-dev.sh"` next to `"cognee:ingest"`.

**Skeleton:**
```bash
#!/usr/bin/env bash
# Bootstrap the syntact dev environment. Idempotent and safe to re-run.
#   Verifies prereqs, scaffolds .env (never overwrites), installs deps, runs a
#   smoke check, verifies+guides local Cognee, and (opt-in) re-vendors skills.
# Usage: scripts/setup-dev.sh [--check|--dry-run] [--skip-install] [--vendor-skills] [-h|--help]
set -euo pipefail

MIN_NODE="22.13.0"; DRY=false; SKIP_INSTALL=false; VENDOR=false
NEEDED=()   # collected "⚠️ still needed" items
note_need(){ NEEDED+=("$1"); }

# --- flag parse (mirror cognee-ingest-docs.sh) ---
# --check is an alias for --dry-run (read-only, no writes/installs).

# --- 1. Node gate ---
have="$(node --version 2>/dev/null | sed 's/^v//')"   # NOTE: bare `node` may hit the nvm wrapper on this machine
# Prefer ./node_modules/.bin or a direct path if the wrapper misbehaves (see memory: shell-wraps-node-cli-invocations).
ver_ge(){ printf '%s\n%s\n' "$2" "$1" | sort -t. -k1,1n -k2,2n -k3,3n | head -1 | grep -qx "$2"; }
if [ -z "$have" ] || ! ver_ge "$have" "$MIN_NODE"; then
  echo "FAIL: Node >= $MIN_NODE required (found '${have:-none}'). See engines.node in package.json." >&2
  exit 1
fi

# --- 2. .env scaffold (NEVER overwrite) ---
if [ ! -f .env ]; then
  $DRY || cp .env.example .env
  echo "created .env from .env.example" >&2
else
  echo ".env already present — leaving it untouched" >&2
fi
# flag placeholders still equal to the example's RHS (value-blind: cur == example => unfilled).
# Tier the report: GOOGLE_API_KEY is needed for the default weatherAgent; CRED_* + other
# providers are optional / pipeline-only. note_need (now) vs note_later (when you need pipelines).
NEEDED_LATER=()
note_later(){ NEEDED_LATER+=("$1"); }
while IFS='=' read -r key exval; do
  [ -z "$key" ] && continue; case "$key" in \#*) continue;; esac
  cur="$(grep -E "^${key}=" .env 2>/dev/null | head -1 | cut -d= -f2-)"
  [ "$cur" = "$exval" ] || continue        # filled — skip
  case "$key" in
    GOOGLE_API_KEY)          note_need  "set $key in .env (required for the default weatherAgent)";;
    CRED_*)                  note_later "set $key in .env (only for /develop-task /develop-story pipelines)";;
    *)                       note_later "set $key in .env (optional — only if a tier routes to this provider)";;
  esac
done < <(grep -vE '^\s*#|^\s*$' .env.example)

# --- 3. deps + smoke ---
if ! $SKIP_INSTALL && ! $DRY; then npm ci; fi
$DRY || npm run typecheck

# --- 4. Cognee: verify + GUIDE ONLY ---
if curl -sf -m 3 http://localhost:8011/health >/dev/null 2>&1; then
  echo "Cognee server reachable on :8011" >&2
else
  cat >&2 <<'EOF'
Cognee not reachable. The plugin is per-user and cannot be installed by this script:
  1) In a Claude Code session: /plugin install cognee-memory@cognee
  2) Add LLM + embedding keys to ~/.claude/settings.json (see docs/development/cognee-memory.md → Setup)
  3) Start a session in this repo; first boot takes ~60s. Look for "Cognee Memory Connected".
EOF
  note_need "set up local Cognee (see docs/development/cognee-memory.md → Setup)"
fi

# --- 5. skills re-vendor (opt-in; committed skills already present in a fresh clone) ---
if $VENDOR; then
  dir="${SYNTACT_AGENT_SKILLS_DIR:-}"
  if [ -n "$dir" ] && [ -x "$dir/setup-consumer.sh" ]; then
    $DRY || (cd "$dir" && ./setup-consumer.sh)   # VERIFY exact invocation against the agent-skills repo
  else
    echo "skipping skills re-vendor: set SYNTACT_AGENT_SKILLS_DIR to the agent-skills checkout (committed skills already present)" >&2
  fi
fi

# --- 6. summary ---
echo "" >&2; echo "Setup summary:" >&2; echo "  ✅ Node OK, deps + typecheck ran" >&2
if [ ${#NEEDED[@]} -eq 0 ]; then echo "  ✅ runtime keys present" >&2
else printf '  ⚠️  needed now: %s\n' "${NEEDED[@]}" >&2; fi
[ ${#NEEDED_LATER[@]} -gt 0 ] && printf '  ◦  needed later: %s\n' "${NEEDED_LATER[@]}" >&2
echo "  → then read docs/development/getting-started.md" >&2
```

**Implementation notes:**
- **Node wrapper caveat** (memory `shell-wraps-node-cli-invocations`): bare `node --version` can trip an nvm wrapper on this machine. Test the version probe directly; if flaky, read `engines.node` and compare against `process.version` via `node -p` invoked through `./node_modules/.bin`-style resolution, or accept `nvm`-managed `node` if it resolves cleanly in a fresh shell.
- **Placeholder detection**: `.env.example` RHS values are descriptive placeholders (`your-anthropic-api-key-here`, … `your-deepseek-api-key-here`, and `MyUsername` for `CRED_*_GIT_USERNAME`) — **not** literal `...`. The scan is value-blind: a key whose `.env` value still equals whatever the example holds is "unfilled". Print the key name, never the value. **Tier the result**: `GOOGLE_API_KEY` is required for the default `weatherAgent` (`google/gemini-2.5-flash`); `CRED_*_GIT_*` and the other provider keys are optional / pipeline-only — emit two groups ("needed now" vs "needed later") instead of a flat list.
- **`--dry-run`/`--check`** (aliases — identical behaviour): skip `cp`, `npm ci`, `npm run typecheck`, and the vendoring `cd`; still do the read-only Node probe + a single short, timeboxed Cognee health probe + print the summary. (Success Criteria line 179 matches this: both run the one probe.)
- **Exit code**: only a failed Node gate exits non-zero. Missing keys / Cognee-not-connected are *guidance*, not failures (exit 0) — onboarding should report, not block.

### Phase 2: Getting-started guide

**File:** `docs/development/getting-started.md` (new).

**Structure (link-heavy spine — each item is a hook + a link, not a copy):**
```markdown
# Getting Started

Day-one path from a fresh clone to a verified runtime with working memory and skills.

## 1. Prerequisites
- Node ≥ 22.13.0 (`engines.node`). [Details in the README](../../README.md#prerequisites).

## 2. One-command setup
    npm run setup
What it does + what it can't (Cognee plugin is per-user). Link to `scripts/setup-dev.sh --help`.

## 3. Fill in your .env
Point at `.env.example`; call out the GOOGLE_API_KEY gotcha by linking the README note (don't restate).

## 4. Verify the runtime
> Link straight to [README → Verify the runtime](../../README.md#verify-the-runtime-repeatable-procedure). Do NOT duplicate the six steps.
Deep reference: [run-mastra-server runbook](../runbooks/run-mastra-server.md).

## 5. Set up local Cognee (memory)
Link to [cognee-memory.md → Setup](cognee-memory.md#setup-first-time) and the two-integrations overview.

## 6. Skills (optional refresh)
A fresh clone already has committed skills. To refresh from upstream: `npm run setup -- --vendor-skills` with `SYNTACT_AGENT_SKILLS_DIR` set.

## 7. Where to go next
Link AGENTS.md (Before you start + Verifying your change), the three architecture concepts, and the task workflow (`/create-task` → `/develop-task`).
```

**Anti-duplication rule:** if a sentence would restate a procedure that already lives in the README/AGENTS/cognee docs, replace it with a link. The guide's job is routing.

### Phase 3: README pointer + Cognee Setup section

**`README.md` (modify):** add near the top (under the intro or just above `## Prerequisites`):
```markdown
> **New here?** Start with [docs/development/getting-started.md](docs/development/getting-started.md) — one command (`npm run setup`) plus a guided path to a working runtime, memory, and skills.
```
Leave `## Verify the runtime (repeatable procedure)` exactly as-is (it is the SoT the guide links to).

**`docs/development/cognee-memory.md` (modify):** add a `## Setup (first time)` section (anchor `#setup-first-time`) ABOVE the existing "Quick debug", covering:
- Install: `/plugin install cognee-memory@cognee` (+ the marketplace add if needed, mirroring the existing "Updating the plugin" block).
- Required **global** `~/.claude/settings.json` env: `LLM_PROVIDER`/`LLM_MODEL` (Anthropic Haiku), `EMBEDDING_PROVIDER`/`EMBEDDING_MODEL` (LiteLLM + Gemini) — reuse the exact values already listed in the "Configuration reference" table; cross-reference the key-alignment note (`LLM_API_KEY` must match `ANTHROPIC_API_KEY`).
- Repo-side config is already committed (`.claude/settings.json` → dataset `syntact`, `git-branch` strategy) — nothing to do.
- Confirm: "Cognee Memory Connected" at session start (cold boot ~60s); else `tail ~/.cognee-plugin/claude-code/hook.log`.
- Pointer: `npm run setup` runs the same health check.

## Key Patterns and References

- **Script style**: `scripts/cognee-ingest-docs.sh` (this repo) — strict mode, header-comment `usage()`, `>&2` logging, flag loop, summary line. Mirror it for consistency.
- **`.env.example`**: placeholder RHS is a descriptive `your-<provider>-api-key-here` (and `MyUsername` for the git username) for every uncommented key — the basis for the value-blind "unfilled key" scan.
- **AGENTS.md**: `## Before you start` (always-load concepts) and `## Verifying your change` (pre-PR gate) are the canonical link targets — do not restate them.
- **README**: `#verify-the-runtime-repeatable-procedure` is the canonical runtime procedure anchor.
- **cognee-memory.md**: `## Configuration reference` already holds the exact env values to cite in the new Setup section (single source — cite, don't fork).
- **Memory `shell-wraps-node-cli-invocations`**: be careful with bare `node`/`npx` in the script on this machine.

## Testing Approach

- `bash -n scripts/setup-dev.sh` (syntax) + `shellcheck` if installed.
- `scripts/setup-dev.sh --dry-run` in a throwaway copy with and without a pre-existing `.env`: assert no `.env` overwrite, placeholder keys listed, no writes in dry-run.
- Stop the Cognee server (`lsof -ti :8011 | xargs kill -9`) and confirm the guidance prints and exit code is 0.
- `documentation-standards-validator` on `getting-started.md`; manually click every relative link/anchor.
- `npm run typecheck && npm run lint && npm test` remain green.
