---
id: task.49
title: "New-developer getting-started guide + dev-environment setup script (incl. local Cognee)"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-27
updated: 2026-06-27
completed_date: 2026-06-27
estimated_effort_hours: 8
epic: null
github_issue: 270
pr_number: 274
---

# Task 49 — Getting-Started Guide + Dev-Environment Setup Script

**GitHub Issue**: [#270](https://github.com/Gamaroff/syntact/issues/270)

**Review**: ✅ All review recommendations from `task.49.review.1.getting-started-dev-setup.md` implemented 2026-06-27. Pipeline re-review `task.49.review.2.getting-started-dev-setup.md` (2026-06-27): READY TO IMPLEMENT (9/10), 0 critical / 0 outstanding important — promoted to Ready for Development.

> Detailed implementation guide: [task.49.plan.getting-started-and-dev-setup.md](task.49.plan.getting-started-and-dev-setup.md)

## Overview

**One-sentence description.** Give new developers a single front-door onboarding path — a `scripts/setup-dev.sh` (`npm run setup`) that mechanically prepares the dev environment plus a `docs/development/getting-started.md` that links (not duplicates) the existing onboarding surfaces, including first-time **local Cognee** setup.

**Scope.** Developer tooling + documentation only. No runtime/pipeline code changes.

**Key deliverables.**
1. `scripts/setup-dev.sh` + `npm run setup` — idempotent, safe-to-re-run environment bootstrap (prereq check, `.env` scaffold, deps, smoke, Cognee verify-and-guide, optional skills re-vendor).
2. `docs/development/getting-started.md` — a narrative "day one" spine that routes to the README runtime procedure, `cognee-memory.md`, `AGENTS.md`, and the architecture concepts rather than restating them.
3. README "Getting started" pointer + a first-time **setup** section in `cognee-memory.md` covering the currently-undocumented per-user plugin install and global LLM/embedding keys.

**Expected outcome.** A developer who just cloned the repo runs `npm run setup`, follows the printed "still needed" list, reads `getting-started.md`, and reaches a verified runtime + working memory/skills without stitching together four documents by hand.

## Motivation

### Current Problems
1. **No single onboarding front door.** A new dev must assemble the picture from `README.md`, `AGENTS.md`, `docs/development/cognee-memory.md`, and the runbook themselves. There is no "start here" doc.
2. **The README is a runtime *reference*, not an onboarding *path*.** Its 6-step "verify the runtime" procedure confirms a working runtime but does not walk a first-timer from clone → ready (env keys, memory, skills).
3. **No setup script.** Every preparatory step (Node check, `.env` copy, `npm ci`, smoke) is manual copy-paste; there is no `npm run setup`.
4. **Local Cognee setup is undocumented.** `cognee-memory.md` is a usage cheatsheet with a debug section but no first-time setup — how a developer installs the Cognee Claude Code plugin and which **global** (`~/.claude/settings.json`) LLM + embedding keys it needs. The repo-side config (`.claude/settings.json`) is committed, but the per-user side is unwritten anywhere.

### Benefits
- **Faster, more reliable onboarding** — one command does the mechanical prep; one doc routes the rest.
- **Fewer "it doesn't work" gaps** — the script flags missing `.env` keys and an unreachable Cognee server *with the exact next command*, instead of failing opaquely later.
- **Honest about machine boundaries** — the script automates what a repo script *can* (verify, scaffold, install deps) and explicitly *guides* what it cannot (install a Claude Code plugin, write a user's global settings), so expectations are correct.
- **No documentation drift** — the guide links the README/AGENTS/cognee surfaces (progressive disclosure) rather than copying them, so there is one source of truth per topic.
- **Idempotent + safe** — re-running `npm run setup` on an existing checkout never clobbers an existing `.env` or committed skills.

## Technical Background

### Current architecture (verified)
- **`README.md`** (129 lines): Prerequisites (Node ≥ 22.13.0, `.env`, the `GOOGLE_API_KEY` gotcha), per-role model tiers, a 6-step "Verify the runtime" procedure (`npm install` → `typecheck` → `lint` → `test` → `build` → `dev` → invoke the weather agent), scorers/evals. It is the **single source of truth for the runtime procedure** (AGENTS.md defers to it).
- **`AGENTS.md`**: "Before you start" (the three always-load architecture concepts), "Verifying your change" (the pre-PR gate `npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test`), tooling-scripts table, CI contract.
- **`docs/runbooks/run-mastra-server.md`**: the deep env/troubleshooting/rollback reference the README points to.
- **`.env.example`**: provider keys (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY`, `DEEPSEEK_API_KEY`) + `CRED_*_GIT_TOKEN`/`CRED_*_GIT_USERNAME`.
- **`docs/development/cognee-memory.md`**: usage cheatsheet (now also documents the two integrations + architecture + `npm run cognee:ingest`). No first-time *setup* section.
- **Cognee plugin install reality**: the plugin is installed via Claude Code's marketplace inside a session (`/plugin install cognee-memory@cognee`) and reads per-user LLM/embedding keys from `~/.claude/settings.json`. A repo bash script **cannot** install a Claude Code plugin or write a user's global settings. The repo-side config (`.claude/settings.json` → `COGNEE_PLUGIN_DATASET=syntact`, `COGNEE_SESSION_STRATEGY=git-branch`) is committed.
- **Skills are committed/vendored** in `.claude/skills/` already, so a fresh clone *has* them. Re-vendoring from the separate `agent-skills` repo (its `setup-consumer.sh`) is an **update/refresh** action, not a first-run requirement.
- **`scripts/`** is otherwise TypeScript; `package.json` scripts use the `node --experimental-strip-types`/`tsx` patterns. There is precedent for a non-TS ops script now (`scripts/cognee-ingest-docs.sh`).

### Target architecture
```mermaid
flowchart TD
  clone["git clone"] --> setup["npm run setup → scripts/setup-dev.sh"]
  setup --> node{"Node ≥ 22.13.0?"}
  node -->|no| failnode["FAIL: print upgrade guidance, exit 1"]
  node -->|yes| env["copy .env.example → .env (only if absent); flag placeholder keys"]
  env --> deps["npm ci"]
  deps --> smoke["smoke: npm run typecheck"]
  smoke --> cog["GET localhost:8011/health"]
  cog -->|up| cogok["report: Cognee server reachable"]
  cog -->|down/absent| cogguide["PRINT: /plugin install + ~/.claude/settings.json keys (cannot auto-install)"]
  cogok --> vendor
  cogguide --> vendor
  vendor{"--vendor-skills?"} -->|yes + agent-skills dir| revendor["run agent-skills setup-consumer.sh"]
  vendor -->|no| skipvendor["skip (committed skills already present)"]
  revendor --> summary
  skipvendor --> summary
  summary["print ✅ ready / ⚠️ still-needed summary"] --> guide["docs/development/getting-started.md (the narrative spine)"]
```
> The script is the *mechanical* path; `getting-started.md` is the *narrative* path that references the script and links every existing surface. Neither duplicates the README runtime procedure — both link to it.

## Scope

### In Scope
- ✅ `scripts/setup-dev.sh` — idempotent bootstrap with flags `--check`/`--dry-run`, `--skip-install`, `--vendor-skills`, `-h/--help`; never overwrites an existing `.env`.
- ✅ `npm run setup` alias in `package.json`.
- ✅ `docs/development/getting-started.md` — narrative spine that links README / AGENTS.md / `cognee-memory.md` / architecture concepts / runbook.
- ✅ README: short top-of-file "Getting started" pointer to the new guide (keep the existing runtime-verify section intact as the reference).
- ✅ `cognee-memory.md`: a first-time **Setup** section (plugin install via `/plugin install cognee-memory@cognee`; required global `~/.claude/settings.json` keys: LLM provider/model, embedding provider/model; how to confirm "Cognee Memory Connected").
- ✅ Cognee step in the script = **verify + guide only** (health check + printed instructions); never attempts plugin install or global-settings writes.
- ✅ Skills re-vendor is **opt-in** (`--vendor-skills`), since committed skills already ship in a fresh clone.

### Out of Scope
- ❌ Auto-installing the Cognee Claude Code plugin or writing `~/.claude/settings.json` (impossible from a repo script; guided instead).
- ❌ Duplicating the README runtime procedure or the model-tier table (link only).
- ❌ Changing the runtime, pipeline, or any `src/` code.
- ❌ A cross-platform (Windows `.ps1`) variant — bash/macOS+Linux only for v1 (note as a follow-up).
- ❌ Managing or minting provider API keys (the script flags placeholders; the developer supplies values).
- ❌ Vendoring mechanics inside the `agent-skills` repo (`setup-consumer.sh` lives there; this task only *invokes* it when a path is supplied).

## Breaking Changes

**None — purely additive.**

- New script + new doc + additive pointers. No existing command, path, or workflow changes behaviour.
- `package.json` gains one script (`setup`); existing scripts are untouched.
- README and `cognee-memory.md` gain sections; existing content is preserved.

## Implementation Plan

> Detailed implementation guide: [task.49.plan.getting-started-and-dev-setup.md](task.49.plan.getting-started-and-dev-setup.md)

3 phases. Each is independently shippable; the script is inert until invoked.

### Phase 1 — Setup script · Risk: Medium
Files: `scripts/setup-dev.sh` (new); `package.json` (modify).
- [x] Strict bash (`set -euo pipefail`); `--help` text; flags `--check`/`--dry-run`, `--skip-install`, `--vendor-skills`.
- [x] Node version gate (parse `node --version` vs `engines.node` ≥ 22.13.0; clear failure message).
- [x] `.env` scaffold: copy `.env.example → .env` **only if `.env` is absent**; then scan `.env` for values still equal to the `.env.example` placeholders (`your-*-here` / `MyUsername`) and list them as "still needed". **Tier the output**: classify each unfilled key as *required for the runtime* (`GOOGLE_API_KEY` — the default `weatherAgent` resolves to `google/gemini-2.5-flash`) vs *optional / pipeline-only* (`CRED_*_GIT_*`, other provider keys), so a fresh dev sees an accurate "needed now" vs "needed later" split rather than a flat over-reported list.
- [x] `npm ci` (skippable with `--skip-install`); smoke = `npm run typecheck`.
- [x] Cognee: `curl -sf localhost:8011/health`; on failure print the `/plugin install` + global-key guidance (never install). On success, report reachable.
- [x] Skills: if `--vendor-skills` and an `agent-skills` dir is resolvable (`SYNTACT_AGENT_SKILLS_DIR` or `--agent-skills-dir`), invoke its `setup-consumer.sh`; else skip with a one-line note that committed skills are already present.
- [x] Final summary: `✅ ready` items vs `⚠️ still needed` items (missing keys, Cognee not connected, etc.). Exit non-zero only on a hard prerequisite failure (Node), not on "guidance" items.
- [x] `npm run setup` alias.

### Phase 2 — Getting-started guide · Risk: Low
Files: `docs/development/getting-started.md` (new).
- [x] Linear day-one path: prereqs → clone → `npm run setup` → fill `.env` (link `.env.example`) → verify runtime (**link** README §Verify the runtime) → set up Cognee (**link** `cognee-memory.md` §Setup) → optional skills refresh → "where to go next" (AGENTS.md, architecture concepts, task workflow).
- [x] Each topic is a 1–3 sentence hook + a link — no duplication of linked content.
- [x] Conform to documentation standards (dots-not-underscores filename already satisfied; YAML frontmatter if the standard requires it for dev docs — verify via `documentation-standards-validator`).

### Phase 3 — README + Cognee setup section · Risk: Low
Files: `README.md` (modify); `docs/development/cognee-memory.md` (modify).
- [x] README: add a short "Getting started" pointer near the top (above or just under Prerequisites) linking `docs/development/getting-started.md`; do not move/rewrite the runtime-verify section.
- [x] `cognee-memory.md`: add a "Setup (first time)" section — install via `/plugin install cognee-memory@cognee`; required global `~/.claude/settings.json` env (`LLM_PROVIDER`/`LLM_MODEL`, `EMBEDDING_PROVIDER`/`EMBEDDING_MODEL` + the key alignment note from the existing debug section); how to confirm "Cognee Memory Connected"; pointer to `npm run setup`'s Cognee check.

## Files Summary

### Core Implementation
1. ✅ `scripts/setup-dev.sh` — idempotent dev-env bootstrap (new).
2. ✅ `package.json` — add `setup` script (modify).

### Documentation
3. ✅ `docs/development/getting-started.md` — narrative onboarding spine (new).
4. ✅ `README.md` — top-of-file "Getting started" pointer (modify).
5. ✅ `docs/development/cognee-memory.md` — first-time "Setup" section (modify).

### Tests
6. ✅ CI/`bash -n` syntax check + `--check`/`--dry-run` no-op exercise (see Testing Strategy). No `.spec.ts` (bash, not strip-types-testable).

## Testing Strategy

### Unit / Static
- Scope: `bash -n scripts/setup-dev.sh` (syntax); `shellcheck` when available; `--help` and `--dry-run` exit 0 without network or writes.
- Command: `bash -n scripts/setup-dev.sh && scripts/setup-dev.sh --dry-run`.
- Target: no syntax errors; dry-run makes zero filesystem/network mutations.

### Integration (manual, recorded in the QA report)
- Fresh-clone simulation (temp copy, no `.env`): run `npm run setup`; assert `.env` created from example, placeholder keys listed, `npm ci` + typecheck run, summary printed.
- Re-run idempotency: run again on the same dir; assert existing `.env` is **not** overwritten and no duplicate work.
- Cognee down vs up: with server stopped → guidance printed, exit still 0; with server reachable → "reachable" reported.
- Vendoring: `--vendor-skills` without an agent-skills dir → clean skip note; with a dir → `setup-consumer.sh` invoked (verify against the agent-skills repo at implementation time).

### Docs validation
- Run `documentation-standards-validator` on `getting-started.md`; confirm no broken relative links (README anchor, cognee-memory anchors, AGENTS.md, architecture concepts).

### Consumer / Regression
- `npm run typecheck && npm run lint && npm test` stay green (the additions are a script + docs + one `package.json` line).

## Success Criteria

### Functional
- [x] `npm run setup` on a fresh clone produces a `.env`, lists missing keys, installs deps, runs the typecheck smoke, reports Cognee status, and prints a ready/still-needed summary.
- [x] Re-running `npm run setup` never overwrites an existing `.env` and never clobbers committed skills.
- [x] The Cognee step only verifies + guides — it never attempts a plugin install or a `~/.claude/settings.json` write.
- [x] `getting-started.md` links (does not duplicate) the README runtime procedure, `cognee-memory.md`, AGENTS.md, and the architecture concepts.

### Performance
- [x] `--dry-run`/`--check` (aliases) completes in < 2s and performs no writes and no network calls beyond a single short, timeboxed Cognee health probe.
- [x] The Cognee health probe is timeboxed (a few seconds) so a missing server never hangs setup.

### Code Quality
- [x] `bash -n` clean; `shellcheck` clean where available.
- [x] `npm run typecheck`, `npm run lint`, `npm test` all pass unchanged.
- [x] Filenames/links pass `documentation-standards-validator`.

### Migration
- [x] README gains a "Getting started" pointer without altering the runtime-verify reference.
- [x] `cognee-memory.md` gains a first-time Setup section documenting the per-user plugin install + global keys.
- [x] No source/runtime files changed.

## Risk Assessment

### MEDIUM
1. **Script clobbers a developer's real `.env` or secrets.**
   - Probability: Low · Impact: High (lost local config / leaked-by-overwrite).
   - Mitigation: copy `.env.example → .env` **only when `.env` is absent**; never write secrets; `--dry-run` shows intended actions first; the script reads `.env` only to compare against placeholder strings, never prints values.
   - Rollback: the script makes no irreversible change; `.env` is created only when missing.
2. **Skills re-vendor overwrites committed/working skills unexpectedly.**
   - Probability: Low · Impact: Medium (working tree churn).
   - Mitigation: vendoring is opt-in (`--vendor-skills`) and delegates to the agent-skills `setup-consumer.sh`; default run skips it entirely. Document that a fresh clone already has committed skills.
   - Rollback: `git checkout -- .claude/skills` restores committed state.

### LOW
3. **Cognee guidance drifts from the actual plugin install flow.**
   - Probability: Medium · Impact: Low (stale instructions).
   - Mitigation: source the plugin commands from the existing `cognee-memory.md` "Updating the plugin" block; keep the script's printed guidance and the doc's Setup section pointing at the same canonical commands.
   - Rollback: doc/prose-level edit.
4. **Doc duplication creeps back in (guide restates README).**
   - Probability: Medium · Impact: Low (drift between two copies).
   - Mitigation: review gate — the guide must link, not restate; `documentation-standards-validator` + reviewer check for copied procedure text.
   - Rollback: trim to links.
5. **`setup-consumer.sh` interface assumptions are wrong (it lives in another repo).**
   - Probability: Medium · Impact: Low (vendoring path errors when used).
   - Mitigation: verify the `setup-consumer.sh` invocation against the agent-skills repo at implementation time; until verified, gate it behind `--vendor-skills` so the default path is unaffected.
   - Rollback: disable the vendoring branch; print manual instructions instead.

## Rollback Plan

### Immediate rollback (< 1 hour)
- Triggers: the script damages a developer's `.env`, hangs, or the docs mislead onboarding.
- Steps: (1) revert `scripts/setup-dev.sh` + the `package.json` `setup` line; `npm run setup` then no-ops (script absent). (2) revert the `getting-started.md` addition and the README pointer; existing onboarding surfaces are unchanged underneath.
- Validation: `npm run typecheck && npm run lint && npm test` green; README runtime procedure intact.

### Partial rollback (1–2 hours)
- When to use: one deliverable misbehaves but the others are fine.
- Steps: deliverables are independent — drop the `--vendor-skills` branch while keeping core setup; or ship the docs while holding the script; or vice-versa.

### Forward fix
- When to use: non-critical issues (guidance wording, missing key in the placeholder scan, slow probe).
- Approach: tune the script's checks/printed text or the guide's links — all prose/script-level, no architectural revert.

### Rollback triggers
- Critical: `.env`/secret overwrite; setup hang; committed skills clobbered on a default run.
- Non-critical: stale Cognee guidance; doc duplication; vendoring-path interface mismatch.

## Implementation Record

**Started**: 2026-06-27 · **Completed**: 2026-06-27 · **Status**: Ready for Review

### Summary
All three phases shipped: a `scripts/setup-dev.sh` bootstrap (`npm run setup`), a `docs/development/getting-started.md` narrative spine, a README "Getting started" pointer, and a first-time `## Setup (first time)` section in `cognee-memory.md`. Additive only — no runtime/`src/` changes.

### Implementation approach
- **Phase 1 — setup script**: mirrored `scripts/cognee-ingest-docs.sh` (strict mode, header-comment `usage()` via `sed`, `case` flag loop, `>&2` logging, summary). Node gate via `ver_ge` (clean semver only — commented). `.env` scaffold copies `.env.example` **only when `.env` is absent**; value-blind placeholder scan tiers keys into "needed now" (`GOOGLE_API_KEY`) vs "needed later" (`CRED_*`, other providers). Cognee = `curl -sf -m 3 .../health` then verify-or-guide (never installs). Skills re-vendor gated behind `--vendor-skills` + `SYNTACT_AGENT_SKILLS_DIR`/`--agent-skills-dir`. Exit non-zero only on the Node gate. `--check`/`--dry-run` are exact aliases (both run the one timeboxed probe, no writes).
  - **Bug fixed during dev**: under `set -o pipefail` the `.env` scan's `grep|head|cut` pipeline failed (and tripped `set -e`) when a key was absent from `.env` — added `|| true`. Converted the summary's `[ ] && printf` to an `if` for the same reason.
- **Phase 2 — getting-started.md**: link-heavy day-one spine (no frontmatter, per dev-doc convention); each step is a hook + link, never a restatement. Folds in the review's optional note that `CRED_*` are pipeline-only.
- **Phase 3 — README + Cognee Setup**: README gains a "New here?" pointer above `## Prerequisites` (runtime-verify section untouched). `cognee-memory.md` gains `## Setup (first time)` above `## Quick debug`, documenting the per-user plugin install (`/plugin marketplace add` + `/plugin install`) and the global `~/.claude/settings.json` keys (`LLM_PROVIDER=anthropic`, `LLM_MODEL=claude-haiku-4-5-20251001`, `EMBEDDING_PROVIDER=litellm`, `EMBEDDING_MODEL=gemini/text-embedding-004`, `EMBEDDING_DIMENSIONS=768`, + the `LLM_API_KEY`↔`ANTHROPIC_API_KEY` alignment note) — values verified against the live plugin config.

### Testing results
- `bash -n scripts/setup-dev.sh` clean; `shellcheck` not installed (skipped).
- `--help`, `--dry-run` exit 0; fresh-clone dry-run (no `.env`) reports "would create .env", tiers keys correctly, creates nothing; real run creates `.env` from `.env.example`; re-run leaves an edited `.env` untouched (idempotent, no clobber). Dry-run wall time 0.18s (< 2s criterion). Cognee-down path prints guidance, exit 0.
- Pre-PR gate green: `npm run typecheck` (0), `npm run lint` (0; warnings only), `npm run sync-registry -- --check` (in sync after regen), `npm test` (**1185 pass / 0 fail**).
- All `getting-started.md` relative links + cross-doc anchors resolve. `package.json`/`README.md`/`docs/*.md` are biome-ignored (no format impact).

### Files
- **New**: `scripts/setup-dev.sh`, `docs/development/getting-started.md`.
- **Modified**: `package.json` (+`setup` script), `README.md` (pointer), `docs/development/cognee-memory.md` (Setup section), `docs/tasks/task-registry.md` (status sync).

### Deferred work
- Cross-platform Windows (`.ps1`) variant — explicitly out of scope (follow-up).

## Change Log

| Date | Change |
|------|--------|
| 2026-06-27 | Implemented Phases 1–3: `setup-dev.sh` + `npm run setup`, `getting-started.md`, README pointer, `cognee-memory.md` Setup section. Pre-PR gate green (1185 tests pass). Status → Ready for Review. |
| 2026-06-27 | QA review cycle 1: Gate **PASS** (100/100). 3/3 phases, 12/12 success criteria, 0 issues; one code-review finding verified as false positive. |

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-27
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.49.qa.1.getting-started-dev-setup.md](./task.49.qa.1.getting-started-dev-setup.md)
- **Gate File**: [task.49.gate.1.getting-started-dev-setup.yml](./task.49.gate.1.getting-started-dev-setup.yml)

### Test Coverage Summary
- **Tests Executed**: 1185 (all passing)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. One high-confidence code-review finding (usage() sed interval) was adversarially verified and rejected as a false positive; one cosmetic cleanup noted as advisory.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.49.qa.1.getting-started-dev-setup.md`
**Gate File**: `task.49.gate.1.getting-started-dev-setup.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** 12/12 met (Functional 4, Performance 2, Code Quality 3, Migration 3)
✅ **Tests & PR:** PR #274 → develop; full pre-PR gate green (1185 tests pass, typecheck/lint/sync-registry)
✅ **Documentation:** `getting-started.md` + `cognee-memory.md` Setup section + README pointer
✅ **Security Review:** ✅ PASS — no secrets, value-blind `.env` scan, verify-and-guide only
✅ **Reliability:** ✅ PASS — idempotent, non-clobbering, correct exit codes
✅ **Maintainability:** ✅ PASS — mirrors `cognee-ingest-docs.sh`; links don't duplicate
⚠️ **Compliance:** N/A — dev tooling/docs; no GDPR/PCI/WCAG/auth surface

**Detailed Verification Log:** See [`task.49.dod.1.getting-started-dev-setup.md`](./task.49.dod.1.getting-started-dev-setup.md).

**Task marked as ACCEPTED on:** 2026-06-27
