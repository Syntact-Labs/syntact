---
id: task.54
title: "Gate-aware formatter detection in formatGeneratedArtifacts (stop prettier-always-wins)"
type: task
category: refactoring
priority: Medium
status: accepted
completed_date: 2026-06-29
pr_number: 291
created: 2026-06-28
updated: 2026-06-29
estimated_effort_hours: 3
risk_level: low
epic: null
github_issue: 290
assignee: unassigned
related:
  - docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.consumer-docs-format-gate-artifacts.md
  - docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.review.1.consumer-docs-format-gate-artifacts.md
---

# Task 54: Gate-aware formatter detection in formatGeneratedArtifacts

**Source**: Finding I4 (fragile `prettier`-wins heuristic) of the task.51 review —
[task.51.review.1](../task.51.consumer-docs-format-gate-artifacts/task.51.review.1.consumer-docs-format-gate-artifacts.md).

**Review**: ✅ All review recommendations from `task.54.review.1.gate-aware-formatter-detection.md` implemented 2026-06-29 (script-first precedence + run-seam probing written into §3; conflict-case criterion added to §4).

**GitHub Issue**: [#290](https://github.com/Gamaroff/syntact/issues/290)

## 1. Overview

`detectFormatter()` in `src/mastra/pipeline/workspace/format-artifacts.ts` returns `prettier` whenever
`node_modules/.bin/prettier` resolves with exit 0, **before** probing biome. For a consumer whose
actual format gate is **biome** but which carries prettier as a **transitive** dependency (common),
the helper runs `prettier --write` over the artifacts, and a subsequent `biome format --check` (the
real gate) can then reject prettier's output — reintroducing the very failure task.51 set out to
eliminate. The dogfood repo (eslint-prettier) does not exercise this path, so the bug is latent.

## 2. Motivation

Presence of a binary ≠ the formatter the repo's gate uses. The detection must follow the gate, not the
dependency tree, or task.51 silently breaks for biome-gated consumers.

## 3. Implementation Approach

Make detection **gate-aware** rather than presence-ordered. Resolve signals in **strict precedence order** —
the gate (the npm script) is authoritative; config-file presence and binary presence are ordered fallbacks:

1. **Script-first — the real gate (authoritative).** Parse the consumer's `format` / `format:check`
   `package.json` script. Whichever formatter binary it invokes wins (e.g. `"biome format ..."` → biome,
   `"prettier --check ..."` → prettier). This is the gate, so it overrides any conflicting config-file
   presence (a stray `.prettierrc` in a biome-gated repo must NOT win).
2. **Config-file presence (fallback when no script signal).** `biome.json` / `biome.jsonc` present → biome;
   `.prettierrc*` / a `prettier` key in `package.json` → prettier.
3. **Binary presence (final fallback).** Probe `node_modules/.bin/<bin>` `--version` as today, preserving
   current behaviour for single-formatter repos with no config/script signal.

**Probe mechanism — via the injected `run` seam (NOT local fs).** All config probing (reading
`package.json`, testing for `biome.json` / `.prettierrc*`) goes through the injected `ArtifactFormatRunner`
— e.g. `run('cat', ['package.json'])`, `run('test', ['-f', 'biome.json'])` — exactly as the existing
`--version` binary probe does. This is required for remote-sandbox safety: the call sites inject
`run` as `runRepoCommand(sandbox, ...)` (executes in the sandbox) while `readDir` defaults to local
`readdirSync`, so reading config from local fs would silently break when the clone root isn't locally
mounted. No new injectable file-reader is introduced.

4. Keep the strip-safe + best-effort/non-blocking contract intact (injected runner; all failures no-op).
   Every config probe must fall through to the next signal on failure/throw and never block the run.
5. Add a regression test: a biome-gated repo (its `format:check` script invokes biome) that ALSO has
   `node_modules/.bin/prettier` must select **biome**, not prettier — and the test asserts detection
   probes via the **runner**, not the filesystem. The spec's `fakeRunner` is extended to model the config
   probes (`cat package.json`, `test -f ...`) alongside the existing `--version` branch.

## 3a. Files Summary

- **Modify:** `src/mastra/pipeline/workspace/format-artifacts.ts` — `detectFormatter` (gate-aware precedence).
- **Modify:** `src/mastra/pipeline/workspace/format-artifacts.spec.ts` — extend `fakeRunner`; add the
  biome-gated + transitive-prettier regression test and a conflict-case (script=biome + stray `.prettierrc`)
  assertion.

## 4. Success Criteria

- A biome-gated consumer with transitive prettier selects **biome**; a prettier-gated consumer selects
  **prettier**; a repo with neither config still falls back to binary presence (no regression).
- **Conflict case:** a repo whose `format:check` script invokes **biome** but which also carries a stray
  `.prettierrc` selects **biome** (script-first precedence overrides config-file presence).
- `format-artifacts.spec.ts` gains a case covering the biome-gated + transitive-prettier scenario, and the
  test asserts detection probes via the injected **runner** (not local fs).
- The known-limitation note added to task.51 §3 (Option A) can be removed once this lands (verify it still
  exists before removing — docs drift quickly).

## 5. Dependencies

- task.51 (shipped) — the module under change (`format-artifacts.ts`, `detectFormatter`).

## 6. Implementation Record

**Completed**: 2026-06-29 · **Status**: Ready for Review

### Implementation Summary

Rewrote the internal `detectFormatter(run)` in `src/mastra/pipeline/workspace/format-artifacts.ts` from a
presence-ordered probe (prettier-wins) into a **gate-aware** detector with strict precedence:

1. **Script-first (authoritative)** — `formatterFromScripts()` parses the consumer's `format:check` then
   `format` npm script (read once via `run('cat', ['package.json'])`); whichever formatter the script names
   wins and overrides any conflicting config-file presence.
2. **Config-file presence (fallback)** — `fileExists()` probes `biome.json`/`biome.jsonc` (→ biome) then the
   `PRETTIER_CONFIG_FILES` list and a top-level `prettier` key in package.json (→ prettier).
3. **Binary presence (final fallback)** — the original `node_modules/.bin/<bin> --version` probe (prettier
   then biome), preserving prior behaviour for single-formatter repos with no script/config signal.

All probing flows through the injected `run` seam (never local fs) for remote-sandbox safety, and every probe
falls through to the next signal on failure/throw — the strip-safe (no runtime `@mastra/core` import) and
best-effort/non-blocking contract is intact. `detectFormatter` remains internal; the 3 call sites
(`create-pr-step`, `commit-step`, `qa-loop-body-step`) inject `run` unchanged, so the change is fully contained.

### Testing Results

`format-artifacts.spec.ts`: **15/15 pass** (10 pre-existing + 5 new). `fakeRunner` extended with
`packageJson` / `configFiles` opts to model the `cat package.json` and `test -f …` probes via the runner.
New cases: biome-gated + transitive-prettier → biome (asserts `cat package.json` probed via runner, prettier
never invoked); conflict case (script=biome + stray `.prettierrc`) → biome; prettier-gated script → prettier;
config-file fallback (biome.json, no script) → biome; binary fallback (no script/config) → prettier.
`tsc --noEmit` clean; `biome lint` + `biome format` clean on both files.

### Success Criteria — all met

- [x] biome-gated+transitive-prettier → biome; prettier-gated → prettier; neither-config → binary fallback (no regression)
- [x] Conflict case: script=biome + stray `.prettierrc` → biome (script-first overrides config presence)
- [x] Spec covers the biome-gated+transitive-prettier scenario and asserts detection probes via the **runner** (not fs)
- [x] task.51 §3 known-limitation note verified present, then replaced with a "follow-up resolved (task.54)" note

### Files Summary (actual)

- **Modified:** `src/mastra/pipeline/workspace/format-artifacts.ts` — gate-aware `detectFormatter` + `formatterFromScripts` / `hasPrettierKey` / `fileExists` / `PRETTIER_CONFIG_FILES` helpers.
- **Modified:** `src/mastra/pipeline/workspace/format-artifacts.spec.ts` — extended `fakeRunner`; 5 new gate-aware detection tests.
- **Modified:** `docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.consumer-docs-format-gate-artifacts.md` — replaced the §3 known-limitation note with a resolved-follow-up note.

### Change Log

- 2026-06-29 — Implemented gate-aware formatter detection; extended spec (15/15 pass); resolved task.51 §3 note.
- 2026-06-29 — QA cycle 1: addressed code-review finding (script first-match-wins + parse package.json once); spec 16/16; gate PASS.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, lite mode)
**Testing Date**: 2026-06-29
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.54.qa.1.gate-aware-formatter-detection.md](./task.54.qa.1.gate-aware-formatter-detection.md)
- **Gate File**: [task.54.gate.1.gate-aware-formatter-detection.yml](./task.54.gate.1.gate-aware-formatter-detection.yml)

### Test Coverage Summary
- **Tests Executed**: 16 (spec) + full suite 1237
- **Phases Verified**: 1/1
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
One medium-confidence code-review finding (script-precedence edge case) addressed in-cycle (commit 788e17d) with added test coverage. No blocking issues.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (100/100) — `task.54.gate.1.gate-aware-formatter-detection.yml`

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 6/6 met (gate-aware precedence verified against code + 16/16 spec)
- ✅ **Tests:** `format-artifacts.spec.ts` 16/16; full suite 1238/1238; `tsc --noEmit` + biome lint/format clean
- ✅ **PR:** #291 → develop
- ✅ **Documentation:** task doc + reviews updated; task.51 §3 note resolved (CHANGELOG N/A — internal refactor)
- ✅ **Security:** PASS — no new fs/network surface; strip-safe preserved
- ⚠️ **Compliance:** N/A — internal pipeline helper

**Detailed Verification Log:** See `task.54.dod.1.gate-aware-formatter-detection.md`.

**Task marked as ACCEPTED on:** 2026-06-29
