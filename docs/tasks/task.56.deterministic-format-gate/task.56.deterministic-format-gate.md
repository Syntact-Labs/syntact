---
id: task.56
title: "Deterministic Format Gate — self-heal prettier/biome format failures in the QA loop"
type: task
description: "Add a deterministic, self-healing Format Gate to the develop pipeline's QA loop so a `format:check` (prettier --check) failure in the target repo is auto-fixed via `format:write`, instead of only surfacing as an unfixable LLM-judge CONCERNS that exhausts all QA cycles."
category: infrastructure
status: accepted
priority: High
created: 2026-06-29
updated: 2026-06-29
completed_date: 2026-06-29
assignee: pipeline
estimated_effort_hours: 8
tags: [pipeline, qa-loop, gates, formatter, dogfood, deterministic-enforcement]
github_issue: 293
pr_number: 294
---

# Task 56 — Deterministic Format Gate (self-heal format failures in the QA loop)

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.56.review.1.format-gate-accuracy.md` implemented 2026-06-29

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-06-29)

**QA Gate**: `task.56.gate.2.format-gate.yml` — PASS (95/100). 2 QA cycles (cycle 1 CONCERNS → qa-fix → cycle 2 PASS).

- ✅ **Success Criteria**: 10/10 (functional, performance, code quality, migration).
- ✅ **Tests**: 117 co-located unit specs pass (`format-gate.spec.ts`, `commit.spec.ts`, `work-item-dod.spec.ts`, `instruction-templates.spec.ts`); `tsc --noEmit` clean; Biome lint + format clean.
- ✅ **PR**: #294 → develop.
- ✅ **Documentation**: task doc + plan + review + QA + gate + DoD; `failOnFormat` documented in the `dod-json` schema. CHANGELOG N/A (internal pipeline behaviour; no repo CHANGELOG.md).
- ✅ **Security**: PASS — runs the repo's own formatter via the NFR9 sandbox seam; no host child_process, secrets, or new surface.
- ⚠️ **Compliance**: N/A.

**Detailed Verification Log:** See [task.56.dod.1.deterministic-format-gate.md](./task.56.dod.1.deterministic-format-gate.md).
**GitHub Issue**: [#293](https://github.com/Gamaroff/syntact/issues/293)

## 1. Overview

Add a deterministic **Format Gate** to the develop pipeline's QA loop, as a sibling of the existing
Static, Test-Runner, and Lint gates. The gate runs the target repo's **own** `format:check`
(`prettier --check .` / `biome format`) through the sandbox seam and, on a non-zero exit,
**self-heals** by running the repo's `format`/`format:write` script, re-checking, and committing the
formatting diff into the cycle. Only if the check still fails after the write does it synthesize a
deterministic FAIL gate (mirroring `buildGateFromLintVerdict`).

- **Scope**: the QA-loop gate stack (`qa-loop-body-step.ts`) + a new `gates/format-gate.ts`; a
  secondary hardening of the `qaFix` instructions so it actually runs the formatter and stops
  mis-reporting. No product/consumer-repo strings in `pipeline/` (ADR 0003/0004).
- **Key deliverables**: (1) `runFormatGate` + `buildGateFromFormatVerdict` in
  `src/mastra/pipeline/gates/format-gate.ts`; (2) wiring into the QA loop after the Lint Gate;
  (3) `qaFix` instruction/honesty hardening.
- **Expected outcome**: a formatting-only `format:check` failure is auto-fixed deterministically and
  the QA gate reaches PASS — unblocking the task.53 / #288 "prettier --check . green" dogfood proof.

## 2. Motivation

### Current problems

- **A `format:check` failure is invisible to every deterministic gate.** The QA loop runs only the
  Static gate, the Test-Runner gate (`npm test`), and the Lint gate (`npm run lint`). Nothing runs
  `format:check` / `prettier --check .`. (Confirmed via codebase map: no `runFormatGate` exists.)
- **It only surfaces as an LLM-judge CONCERNS with no deterministic fixer.** The `qaStoryAgent` raises
  a `TEST-1` (medium, owner=dev) issue → `gate=CONCERNS`. There is no deterministic step that can clear
  it.
- **`qaFix` never runs the formatter and mis-reports success.** `qaFix` holds `runCommandTool` (it
  *could* run `prettier --write .`) but its instructions never tell it to for a format issue, and its
  output schema lets it report `issuesAddressed=["TEST-1"]`, `testStatus=pass` while only editing the
  pipeline's own doc/gate/bug/registry artifacts.
- **Net effect: a formatting-only CONCERNS can NEVER reach PASS.** Across 4 dogfood `task.1` runs
  (2026-06-29) the gate stayed CONCERNS every cycle, QA exhausted all 5 cycles (with an "Anti-Loop
  Indicator: stagnant failure pattern" log), and finalise correctly denied. This blocks the
  task.53.bug.4 / #288 "prettier --check . green" end-to-end proof.

### Benefits

- A whole class of auto-fixable failures (formatting) is resolved **deterministically** — zero LLM
  tokens, zero non-determinism, no reliance on the unreliable `qaFix` self-report.
- Closes the dogfood `task.1` (ESLint+Prettier) end-to-end proof: develop adds config → format gate
  formats the repo → `format:check` green → QA PASS → finalise accepts.
- Extends the established "run the target repo's OWN tooling as a deterministic QA-loop gate" pattern
  (task.34 Lint Gate; ADR 0001 enforcement = gate not tool) to formatting.

## 3. Technical Background

### Current architecture (QA-loop gate stack — `qa-loop-body-step.ts`)

```
Step 4 area (per cycle, before the LLM judge):
  runStaticGate        (gates/static-gate.ts)      — doc existence/required sections; FAIL → HALT
  runTestRunnerGate    (gates/test-runner-gate.ts) — repo `npm test`; FAIL → buildGateFromTestVerdict
  runLintGate          (gates/lint-gate.ts)        — repo `npm run lint`; advisory unless failOnLint
  → qaStoryAgent (LLM judge) produces the gate (PASS/CONCERNS/FAIL)
  → qaFixAgent on dev-owned issues
```

There is **no** format gate. `format:check` non-zero exit is caught by a deterministic gate only if the
repo's `lint` script happens to chain it (it does not in the dogfood repo, where `format:check` is a
separate `prettier --check .` / `biome format` script).

### Target architecture

Insert a **self-healing Format Gate** immediately after the Lint Gate, before the LLM judge:

```
  runLintGate ...
  runFormatGate (gates/format-gate.ts):
    1. run repo `format:check`  (via runRepoCommand)
    2. exit 0            → PASS  (no-op)
    3. no command        → SKIP
    4. exit != 0         → run repo `format`/`format:write`; re-run `format:check`
         re-check exit 0 → HEALED (stage+commit the formatting diff into this cycle)
         re-check != 0   → FAIL  → buildGateFromFormatVerdict (advisory unless failOnFormat)
  → qaStoryAgent ...
```

Formatter/script resolution reuses the **`detectFormatter`** precedent
(`workspace/format-artifacts.ts:107`, prettier-vs-biome, script-first → config → binary). The
execution seam is `runRepoCommand` (`workspace/sandbox.ts:56`) — no host `child_process` (NFR9).

### Decision flow

```mermaid
---
title: Format Gate decision flow (per QA cycle)
---
flowchart TD
    A[Format Gate entry] --> B{format:check<br/>command resolved?}
    B -- no --> S[SKIP]
    B -- yes --> C[run format:check via runRepoCommand]
    C --> D{exit 0?}
    D -- yes --> P[PASS - no-op]
    D -- no --> E[run format / format:write]
    E --> F[re-run format:check]
    F --> G{exit 0 now?}
    G -- yes --> H[HEALED: stage + commit<br/>formatting diff this cycle]
    G -- no --> I{failOnFormat<br/>opt-in set?}
    I -- yes --> J[FAIL: buildGateFromFormatVerdict<br/>→ skip judge, feed qa-fix]
    I -- no --> K[advisory FAIL: record only,<br/>continue to LLM judge]
```

## 4. Scope

### In scope

- ✅ `src/mastra/pipeline/gates/format-gate.ts` — `runFormatGate`, `FormatGateVerdict`,
  `buildGateFromFormatVerdict`, and a `format:check`/`format:write` command resolver.
- ✅ Wiring into `src/mastra/pipeline/loops/qa-loop-body-step.ts` after the Lint Gate, including the
  self-heal commit of the formatting diff and the advisory/`failOnFormat` branch.
- ✅ `failOnFormat` opt-in via the work-item `dod-json` (mirror `failOnLint`).
- ✅ Secondary: tighten `buildQaFixInstructions` so `qaFix` runs the repo formatter for format issues
  and stops reporting `issuesAddressed`/`testStatus=pass` without having run it.
- ✅ Unit specs for the gate (PASS / SKIP / HEALED / FAIL) with an injected fake runner.

### Out of scope

- ❌ Any change to the consumer/dogfood repo's source or fixtures (the gate runs the repo's *own*
  scripts; no product strings in `pipeline/`).
- ❌ A bespoke prettier/biome rule engine — the gate runs the repo's own formatter, never re-implements
  one (ADR 0003/0004; same stance as the Lint Gate).
- ❌ Changing the LLM `qaStoryAgent` judge's `TEST-`/`STY-` issue taxonomy (the deterministic gate
  pre-empts the formatting case before the judge runs).
- ❌ Re-running the dogfood proof itself — that is the verification step in task.53/#288, performed
  after this lands.

## 5. Breaking Changes

**None — additive.** The Format Gate is a new step that SKIPs when no `format:check` command is
resolved, so repos without a format script are unaffected. Default behaviour is self-heal +
advisory-on-residual-FAIL (no new hard blocks unless a doc opts in via `failOnFormat`). Existing
gate/commit/state contracts are unchanged. `buildGateFromFormatVerdict` reuses the existing `QaGate`
shape, so `writeGateFile` / `prioritizeIssues` / per-cycle comment consumers need no change.

## 6. Implementation Plan

> Detailed implementation guide: [task.56.plan.deterministic-format-gate.md](task.56.plan.deterministic-format-gate.md)

### Phase 1 — `format-gate.ts` (deterministic gate module) · Risk: Low

Files: `src/mastra/pipeline/gates/format-gate.ts` (new),
`src/mastra/pipeline/gates/format-gate.spec.ts` (new).

- [x] Define `FormatGateVerdictSchema` (`status: PASS | HEALED | FAIL | SKIP`, `actionableFeedback`,
      `rawOutput?`) mirroring `LintGateVerdictSchema`.
- [x] Implement `runFormatGate(runner, checkCommand, writeCommand)`: SKIP when no check command; run
      check; PASS on exit 0; on fail run write then re-check → HEALED on exit 0, else FAIL with literal
      truncated output (reuse the `MAX_OUTPUT_CHARS` truncation idiom).
- [x] Implement `buildGateFromFormatVerdict(v, cycleNum, epicId, storyId)` — synthesize a FAIL `QaGate`
      with `top_issues[0].id = 'STY-${cycleNum}'` (or `FMT-`), severity `high`, owner `dev`,
      `maintainability` NFR FAIL; literal output in `finding`. (Mirror `buildGateFromLintVerdict`.)
- [x] Keep the module `@mastra/core`-free (type-only `QaGate` import) so it loads under the strip-types
      `.spec.ts` runner.

### Phase 2 — format command resolution · Risk: Low

Files: `src/mastra/pipeline/gates/format-gate.ts`, reuse
`src/mastra/pipeline/workspace/format-artifacts.ts` (`detectFormatter`).

- [x] Add `extractFormatCommands(pkgJson, detected)` → `{ check?: string[]; write?: string[] }`:
      prefer package.json scripts (`format:check`/`check:format` and `format`/`format:write`), fall
      back to `detectFormatter` → `prettier --check .` / `prettier --write .` or
      `biome format` / `biome format --write`. Return `{}` (→ SKIP) when nothing resolves.
- [x] **Export `detectFormatter`** from `workspace/format-artifacts.ts` (currently internal). Its real
      signature is `async detectFormatter(run: ArtifactFormatRunner): Promise<FormatterKind>` where
      `FormatterKind = 'prettier' | 'biome' | 'none'` — call it `await detectFormatter(runner)` with the
      injected `runRepoCommand` runner, and treat the `'none'` return as the SKIP signal (`extractFormatCommands`
      takes `FormatterKind`, not `null`).
- [x] Unit-test the resolver against script-present, config-only, and bare-binary fixtures.

### Phase 3 — QA-loop wiring + self-heal commit · Risk: Medium

Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts` (after the Lint Gate block, ~L773–794).

- [x] Resolve `sandbox` + package.json, build the runner `(cmd,args)=>runRepoCommand(sandbox,...)`,
      call `runFormatGate`.
- [x] On **HEALED**: stage the formatting diff (whole-tree, EXCLUDING the work-item dir per the task.18
      allowlist / task.51 artifact-format precedent) and fold it into the cycle's commit so
      `format:check` is green at the PR; record a Git Ledger / report line.
- [x] On **FAIL** + `failOnFormat`: `buildGateFromFormatVerdict` → `persistGateOnce` → skip the LLM
      judge for this cycle (mirror the Test/Lint FAIL synthesis path).
- [x] On **FAIL** advisory (default): record the verdict and continue to the LLM judge (do not block).
- [x] Read `failOnFormat` from the work-item `dod-json` (mirror `failOnLint` resolution).

### Phase 4 — `qaFix` honesty/efficacy hardening (defense-in-depth) · Risk: Low

Files: `src/mastra/pipeline/agents/instruction-templates.ts` (`buildQaFixInstructions:336–391`).

- [x] Add explicit guidance: for a formatting issue (`format:check`/`prettier`), run the repo's
      `format`/`format:write` via `runCommandTool` before reporting it addressed.
- [x] Tighten the output contract: only list an issue in `issuesAddressed` after a verified change;
      `testStatus` must reflect an actual `runTestsTool` run, not an assumption.

## 7. Files Summary

Core implementation:
1. ✅ `src/mastra/pipeline/gates/format-gate.ts` — new: `runFormatGate`, `FormatGateVerdict`,
   `buildGateFromFormatVerdict`, `extractFormatCommands`.
2. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — wire the gate + self-heal commit after the
   Lint Gate (~L773–794); `failOnFormat` resolution.
3. ✅ `src/mastra/pipeline/agents/instruction-templates.ts` — `buildQaFixInstructions` formatter
   guidance + output-honesty (~L336–391).
4. ✅ `src/mastra/pipeline/workspace/format-artifacts.ts` — **add `export`** to the currently-internal
   `detectFormatter` (~L107) so `format-gate.ts` can import it. One-line export change.

Reused (no change, referenced):
5. ↪ `src/mastra/pipeline/gates/lint-gate.ts` — structural precedent.
6. ↪ `src/mastra/pipeline/workspace/sandbox.ts` — `runRepoCommand` (~L56).
7. ↪ `src/mastra/pipeline/gates/run-lint.ts` — `classifyLintRun` truncation idiom (model for a
   `classifyFormatRun` if needed).

Tests:
8. ✅ `src/mastra/pipeline/gates/format-gate.spec.ts` — new: PASS / SKIP / HEALED / FAIL with a fake
   runner; resolver fixtures.

## 8. Testing Strategy

**Unit tests** (`format-gate.spec.ts`, strip-types runner):
- `runFormatGate` returns SKIP (no command), PASS (check exit 0), HEALED (check fails → write → re-check
  exit 0), FAIL (check fails → write → re-check still fails), via an injected fake runner asserting the
  exact command sequence.
- `buildGateFromFormatVerdict` shape: `gate:'FAIL'`, `top_issues[0]` id/severity/owner, maintainability
  NFR FAIL, literal output in `finding`.
- `extractFormatCommands` resolution order: script-first → `detectFormatter` → `{}`.
- Command: `npm run harness` / the project test runner (per project memory:
  harness-runner-needs-tsx, test-runner-strip-types-constraints).

**Integration / e2e**: the dogfood `task.1` (ESLint+Prettier) run is the end-to-end proof — performed
under task.53/#288 after this lands. Expectation: format gate HEALS the repo, `format:check` green, QA
PASS, finalise accepts, `*.implementation.* / *.gate.* / *.dod.*` committed to the dogfood PR.

**Regression**: a repo with no `format:check` script → SKIP, byte-identical loop behaviour; the Lint
Gate and Test-Runner Gate paths unchanged.

## 9. Success Criteria

### Functional
- [x] `runFormatGate` returns PASS / HEALED / FAIL / SKIP correctly against an injected fake runner.
- [x] On HEALED, the formatting diff is committed into the QA cycle (excluding the work-item dir) so
      `format:check` is green at the PR.
- [x] No deterministic gate (Static/Test/Lint) behaviour changes; repos without a format script SKIP.

### Performance
- [x] The gate adds at most one `format:check` (+ on failure one `format:write` + one re-check) per
      cycle — bounded, deterministic, zero LLM tokens.
- [x] No measurable change to cycle latency when the gate SKIPs.

### Code quality
- [x] `format-gate.ts` stays `@mastra/core`-free (loads under the strip-types `.spec.ts` runner).
- [x] `tsc --noEmit` clean; Biome lint/format clean (per biome-config-gotchas).
- [x] New unit specs co-located (`format-gate.spec.ts`); no `__tests__/` dir.

### Migration
- [x] No consumer migration — additive, default advisory.
- [x] `failOnFormat` opt-in documented alongside `failOnLint` in the dod-json reference.

## 10. Risk Assessment

### Medium risk
1. **Self-heal commit scope leakage** — staging the format diff could sweep the pipeline's own
   generated artifacts (report/gate/bug) into a "source format" commit.
   - Probability: Medium · Impact: Medium
   - Mitigation: reuse the task.18 opt-in allowlist + task.51 `formatGeneratedArtifacts` precedent;
     EXCLUDE the work-item dir from the format-heal stage (same superset rule as the Step-8b empty-diff
     scope). Cover with a wiring test.
   - Rollback: gate the self-heal commit behind a flag; fall back to advisory-only (no commit).

2. **`format:write` doesn't converge** (config error makes check fail even after write) — would
   produce a FAIL every cycle.
   - Probability: Low · Impact: Medium
   - Mitigation: single write+re-check (no loop); residual FAIL is advisory by default (only blocks
     under `failOnFormat`), so it degrades to today's behaviour rather than hard-looping.

### Low risk
3. **Formatter mis-detection** (prettier vs biome) — `detectFormatter` already handles this
   (task.54); resolver returns `{}` → SKIP when ambiguous. Probability: Low · Impact: Low.
4. **`STY-`/`FMT-` id not mapped to an NFR domain** in `prioritizeIssues` — severity `high` still
   bands it first; functionally fine. Probability: Low · Impact: Low.

## 11. Rollback Plan

**Immediate rollback (< 1 hour)** — triggers: the format gate wrongly blocks a passing run, or the
self-heal commit corrupts cycle scope.
- Steps: revert the `qa-loop-body-step.ts` wiring commit (the gate module + specs are inert when
  un-wired); the loop returns to the Static→Test→Lint→judge stack exactly as before.
- Validation: re-run the harness QA-loop spec + one dogfood cycle; confirm gate stack order and commit
  scope unchanged.

**Partial rollback (1–2 hours)** — keep `runFormatGate` but disable the self-heal commit: run as
advisory-only (record verdict, never stage/commit), reverting only Phase 3's commit logic.

**Forward fix** — for non-critical issues (e.g. resolver misses a script name): extend
`extractFormatCommands`; no revert needed.

**Rollback triggers**:
- Critical: passing runs blocked, or format-heal commits sweep out-of-scope files.
- Non-critical: SKIP false-negatives (a real format script not detected) → fix the resolver forward.

## 12. Implementation Record

**Completion Date:** 2026-06-29
**Status:** Ready for Review

### Implementation Summary

Added the deterministic, self-healing Format Gate as a structural twin of the Lint Gate, wired it into
the QA loop after the Lint Gate (before the LLM judge), added a `failOnFormat` opt-in, and hardened the
`qaFix` instructions for formatting issues + output honesty. All four phases complete; `tsc --noEmit`
clean, Biome lint + format clean, unit specs green.

### Implementation Approach (by phase)

- **Phase 1 — `gates/format-gate.ts` (new):** `FormatGateVerdictSchema` (`PASS|HEALED|FAIL|SKIP`),
  `FormatRunner` seam, `MAX_OUTPUT_CHARS=4000`, `runFormatGate` (SKIP / PASS / write+re-check-once →
  HEALED, else truncated FAIL), and `buildGateFromFormatVerdict` (copy of `buildGateFromLintVerdict`;
  `STY-${cycle}` id, `maintainability` NFR FAIL). Module is `@mastra/core`-free (type-only `QaGate`).
- **Phase 2 — command resolution:** `extractFormatCommands(pkgJsonRaw, detected)` (script-first →
  prettier/biome detector fallback → `{}` SKIP) + a thin `resolveFormatCommands(runner, pkgJsonRaw)`
  wrapper. **Exported** the previously-internal `detectFormatter` from `workspace/format-artifacts.ts`
  (one-line change, per the review fix). Biome bare-binary caveat (review Optional #2) documented in the
  resolver doc comment; script-first remains authoritative for biome repos.
- **Phase 3 — QA-loop wiring (`loops/qa-loop-body-step.ts`):** new "Step 2f" block inside `if (sandbox)`,
  guarded by `!skipJudge` (mirrors the Lint Gate guard), reusing the existing `pkg` read. HEALED →
  `stageFormatHeal` (new `tools/commit.ts` helper that stages the whole tree EXCEPT the work-item dir +
  report — Risk #1 mitigation) → `commitAndPush` as a `style(...)` commit + Git Ledger row. FAIL +
  `failOnFormat` → synthesize gate + `skipJudge`; FAIL advisory (default) → record only.
  `resolveFormatPolicy` added to `state/work-item-dod.ts` (sibling of `resolveLintPolicy`; the live helper
  shape, per review Optional #1) + a `failOnFormat` schema field.
- **Phase 4 — `qaFix` hardening (`agents/instruction-templates.ts` + `instruction-baselines.ts`):**
  explicit "run the repo formatter + verify the re-run before reporting" guidance for format issues;
  `STY-→maintainability` prefix mapping; output-contract honesty (only list `issuesAddressed` after a
  verified non-doc change; `testStatus` must reflect an actual `runTestsTool` run). Golden baseline
  regenerated to match.

### Testing Results

- `src/mastra/pipeline/gates/format-gate.spec.ts` (new) — SKIP / PASS / HEALED (asserts the exact
  `[check, write, check]` sequence) / FAIL / no-writer FAIL / truncation; `extractFormatCommands`
  resolution order (script-first, alternates, prettier/biome fallback, `none`, malformed JSON);
  `buildGateFromFormatVerdict` schema validity + `STY-` id + maintainability FAIL.
- `src/mastra/pipeline/tools/commit.spec.ts` — 3 new `stageFormatHeal` tests (work-item-dir exclusion,
  empty-stage → false, no-workItemDir path).
- `instruction-templates.spec.ts` golden byte-equivalence — passes with the regenerated `qaFix` baseline.
- `tsc --noEmit` clean; Biome lint + format clean on all changed files.

### Files Changed

- **New:** `src/mastra/pipeline/gates/format-gate.ts`, `src/mastra/pipeline/gates/format-gate.spec.ts`.
- **Modified:** `src/mastra/pipeline/workspace/format-artifacts.ts` (export `detectFormatter`);
  `src/mastra/pipeline/state/work-item-dod.ts` (`failOnFormat` + `resolveFormatPolicy`);
  `src/mastra/pipeline/tools/commit.ts` (`stageFormatHeal`); `src/mastra/pipeline/tools/commit.spec.ts`;
  `src/mastra/pipeline/loops/qa-loop-body-step.ts` (Format Gate wiring);
  `src/mastra/pipeline/agents/instruction-templates.ts` + `instruction-baselines.ts` (qaFix hardening).

### Change Log

| Date | Change |
|------|--------|
| 2026-06-29 | Implemented Phases 1–4; status Ready for Development → Ready for Review. |
