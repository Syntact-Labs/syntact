---
id: task.36
title: "Changed-file lint scoping — make the Lint Gate's blocking mode safe on repos with pre-existing lint debt"
status: accepted
category: tooling
priority: Medium
created: 2026-06-25
updated: 2026-06-25
completed_date: 2026-06-25
estimated_effort_hours: 5
epic: 14
github_issue: 245
pr_number: 247
depends_on: task.34
implements_adr: adr.0003.library-skill-standards-enforcement-seam
---

# Task 36 — Changed-file Lint Scoping

> Follow-up to [task.34](../task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md) (the Lint Gate). It implements the **deferred refinement** task.34 named in its Risk Assessment and QA gate (`future` recommendation): make `failOnLint:true` usable by scoping the gate to the files the change touched. Read task.34 and its Implementation Record first.

**Review**: ✅ All review recommendations from `task.36.review.1.changed-file-lint-scoping.md` implemented 2026-06-25.

## Overview

**One-sentence description.** Make the Lint Gate (`runLintGate`, task.34) able to judge **only the lint violations the current change introduced** — so a target repo with pre-existing lint debt can safely set `failOnLint:true` and get in-loop auto-remediation, instead of the gate FAILing on debt the change never touched.

**Key deliverables.**
1. A pure, type-strip-safe **changed-file detector** (`changedLintFiles`): `git diff --name-only <base>...HEAD` parsing → file list, base-relative (the QA loop commits per cycle). Pure parsing + path helpers, unit-testable without git.
2. A generic **`{{changed}}` substitution token** in the resolved lint command: when present, the gate substitutes the changed-file list before running (`["npx","biome","lint","{{changed}}"]` → scoped). Empty changeset → `SKIP`. No tool/product knowledge in `pipeline/` — pure templating.
3. **Step 2e wiring**: read `state.baseBranch`, compute the changed set once via the injected runner, pass it to `runLintGate`; safe-degrade to unscoped (today's behaviour) when the diff is unavailable.
4. A documented path for a repo to **opt into blocking-on-changed**: author a scoped `lintCommandOverride` (with `{{changed}}`) + set `failOnLint:true` via the task.27 DoD seam.

**Expected outcome.** A repo that declares a changed-file-scoped lint command can turn on blocking enforcement: the gate runs the linter against only the change's files, a real violation routes to `qaFixAgent`, and pre-existing debt in untouched files never blocks. Repos that do nothing keep today's advisory, whole-repo behaviour byte-for-byte.

## Motivation

### Current Problem (from task.34)
task.34 ships the Lint Gate **advisory-first** (`failOnLint:false`) for one reason, recorded in its Risk Assessment: a whole-repo `npm run lint` gate FAILs on the repo's **pre-existing lint debt**, not just the change. So `failOnLint:true` is unusable on any real repo that isn't already lint-clean — the headline benefit (auto-fix lint before the PR) is gated behind this refinement.

### Why naive scoping does not work (established in task.34)
- Repo lint scripts hardcode their target (`biome lint .`, `eslint .`). Appending changed files — `npm run lint -- <files>` → `eslint . <files>` — still lints the whole repo. So per-file scoping via the existing command does **not** narrow anything.
- Rewriting the linter invocation (replacing its target) requires knowing the linter → violates the genericity guard (no product/tool strings in `src/mastra/pipeline/`).

### The seam that does work
The pipeline owns one thing the repo's own lint command cannot compute on its own: **the base ref** (`state.baseBranch`) and therefore the change's file set. So the pipeline computes the changed-file list and hands it to the repo's (repo-owned) lint command via a generic `{{changed}}` placeholder. Tool knowledge stays in the repo's config (ADR 0004 single-source-of-truth); `pipeline/` only computes a diff and substitutes a token.

## Technical Background (verified)

- **Lint Gate surface to extend** (task.34): `gates/run-lint.ts` (`extractLintCommand`, `classifyLintRun`), `gates/lint-gate.ts` (`runLintGate(runner, lintCommand)`, `LintGateVerdict`, `buildGateFromLintVerdict`), `loops/qa-loop-body-step.ts` **Step 2e**, `state/work-item-dod.ts` (`resolveLintPolicy`, `lintCommandOverride?`, `failOnLint?`).
- **Base branch is available but unused by the QA loop.** `baseBranch` is on the pipeline input/state (`state/input-schema.ts:26`) but **not currently read** in `qa-loop-body-step.ts` — Step 2e must start reading it.
- **Base-relative, not HEAD.** The QA loop commits per cycle on the work-item branch (cut from base), so the change set is `git diff --name-only <base>...HEAD` (merge-base form), **not** a working-tree/`HEAD` diff. `loops/qa-loop-diff.ts` (`buildDiffPathspecs`) is a related pure-helper precedent but is HEAD-based and serves the post-qa-fix dirtiness check — it is **not** reused directly.
- **Base ref is diffable.** The provision clone is `--single-branch --branch <baseBranch>` (`workspace/provision.ts`), so the base ref exists locally and `<base>...HEAD` resolves.
- **Runner seam (NFR9).** The gate already takes an injected `runner` (`(cmd,args)=>runRepoCommand(sandbox,…)`); the diff runs through the same seam — no host `child_process`, unit-testable with a fake.

### Target architecture
```mermaid
flowchart TD
  base["state.baseBranch"] --> diff["git diff --name-only base...HEAD (via injected runner)"]
  diff --> changed["changedLintFiles → file list (pure parse)"]
  dod["DoD seam: lintCommandOverride with {{changed}} + failOnLint"] --> resolve
  changed --> resolve["resolve lint command + substitute {{changed}}"]
  resolve -->|empty changeset| skip[SKIP]
  resolve -->|scoped cmd| gate["runLintGate(runner, scopedCmd)"]
  gate -->|FAIL + failOnLint| synth["buildGateFromLintVerdict + skipJudge"]
  gate -->|PASS/SKIP| judge[LLM judge]
  resolve -.->|no token / diff unavailable| unscoped["unscoped whole-repo lint (today's behaviour, advisory)"]
```
> `pipeline/` still runs the repo's own command; the only new logic is a diff + a token substitution. No product strings.

## Scope

### In Scope
- ✅ `changedLintFiles(diffNameOnlyStdout)` pure parser + path helpers (strip-safe, `.spec.ts`).
- ✅ `{{changed}}` token substitution in the resolved lint command; empty changeset → `SKIP`.
- ✅ Step 2e: read `state.baseBranch`, run the base-relative diff via the injected runner, substitute, run the gate; safe-degrade to unscoped on any diff failure.
- ✅ DoD-seam docs + an example scoped `lintCommandOverride`; a per-doc `dod-json` that pairs a scoped command with `failOnLint:true`.
- ✅ Unit + QA-loop harness tests (scoped FAIL on a changed file blocks; violation only in an *unchanged* file does **not** block; empty changeset → SKIP; diff-unavailable → unscoped/advisory).

### Out of Scope
- ❌ **Output-filtering of whole-repo lint** (parse the linter's text output, keep only findings referencing changed files). Considered and **not chosen for v1** — brittle across linter output formats; mirrors task.34's own rejection of generic heuristic scoping. Recorded under *Alternatives considered*; revisit only if a no-opt-in automatic default is genuinely needed.
- ❌ Flipping the shipped global default to `failOnLint:true` — stays advisory; blocking is per-repo opt-in until validated against a real repo.
- ❌ Changed-file scoping for the **test** gate or typecheck — lint only.
- ❌ Hardcoding lintable extensions in `pipeline/` — pass the changed set as-is; the repo's scoped command owns file-type handling (optional `lintFileGlobs?` on the DoD seam is a noted extension, not v1).

## Alternatives considered
- **`{{changed}}` substitution token (chosen).** Generic (pipeline does dumb templating), precise, composes with the existing `lintCommandOverride` seam, single-source-of-truth aligned (the repo declares how to scope). Cost: requires repo opt-in (a scoped override).
- **Base-ref / changed-files env var** (e.g. export `SYNTACT_BASE_REF` / `SYNTACT_CHANGED_FILES`; the repo's `lint:changed` script consumes it). Equivalent genericity, more flexible for complex repos, but needs the repo to author a script rather than a one-line override. Reasonable second form — could ship alongside the token. Noted, not primary.
- **Output-filtering (rejected for v1).** Automatic (no repo opt-in) but brittle — depends on parsing arbitrary linter output formats; high false-positive/negative risk; safe-degrades to advisory anyway. Reconsider only on concrete need.
- **Per-file args appended to the existing command (rejected).** `npm run lint -- <files>` does not narrow a `.`-targeted script (established in task.34).

## Breaking Changes
**None — additive.** No `{{changed}}` token + no scoped override → the gate runs exactly as task.34 does today (whole-repo, advisory default). The diff is computed only when a scoped command is configured (or behind a guard), and any diff failure falls back to today's behaviour.

## Implementation Plan

### Phase 1 — Changed-file detection + substitution (Risk: Low)
- Files: `gates/lint-scope.ts` (new) + `gates/lint-scope.spec.ts`
- [x] `changedLintFiles(diffNameOnlyStdout: string): string[]` — split/trim/dedupe `git diff --name-only` output. Pure, no imports.
- [x] `substituteChangedToken(cmd, files, opts?)` — replace `{{changed}}` element(s) with the file list; returns a discriminated `SubstituteChangedOutcome` (`substituted` / `empty` / `over-cap` / `no-token`) so the caller routes SKIP vs degrade. Also added `hasChangedToken` (pre-diff guard) + `stripChangedToken` (degrade form) + `CHANGED_TOKEN`/`DEFAULT_CHANGED_FILE_CAP` constants.

### Phase 2 — Step 2e wiring + DoD policy (Risk: Medium)
- Files: `loops/qa-loop-body-step.ts`, `state/work-item-dod.ts`
- [x] In Step 2e: resolve the lint command (override → default), and if it carries `{{changed}}`, run `runRepoCommand(sandbox,'git',['diff','--name-only',`${state.baseBranch}...HEAD`])`, parse with `changedLintFiles`, substitute. Empty changeset → SKIP.
- [x] **Safe-degrade keys on diff failure**, not on an unset `baseBranch`: a non-zero diff exit / unresolvable base ref / diff throw → unscoped + force advisory (`scopedBlockingAllowed=false`) + log. A whole-repo *blocking* run on degrade would re-introduce the pre-existing-debt FAIL this task avoids, so degrade forces advisory.
- [x] **Large-changeset cap:** changed set over `DEFAULT_CHANGED_FILE_CAP` (200) → `stripChangedToken` + unscoped + advisory via the same degrade path (Risk #2).
- [x] `resolveLintPolicy` surfaces the scoped override verbatim; the `{{changed}}` token + `failOnLint:true` pairing is documented on the DoD seam (`WorkItemDoDSchema.lintCommandOverride` JSDoc + `resolveLintPolicy` JSDoc) with an example dod-json.

### Phase 3 — Tests (Risk: Low)
- [x] Unit (`gates/lint-scope.spec.ts`, 20 tests): `changedLintFiles` (empty/one/many/whitespace/dupes/trailing newlines), `hasChangedToken`, `stripChangedToken`, `substituteChangedToken` (token present/absent/empty/mid-command/cap boundary/over-cap/default-200).
- [x] QA-loop harness (`qa-loop-body-step.harness.ts`, Scenario E1–E6): scoped FAIL on a *changed* file → blocking gate; violation only in an *unchanged* file → PASS (not gated); empty changeset → SKIP; diff fails / base unresolvable → unscoped + advisory; over-cap → unscoped + advisory; no-token → task.34 byte-equivalent (blocking preserved).

## Files Summary
### Core (modified / new)
1. ✅ `src/mastra/pipeline/gates/lint-scope.ts` (**new**) — `changedLintFiles`, `hasChangedToken`, `stripChangedToken`, `substituteChangedToken`, `CHANGED_TOKEN`, `DEFAULT_CHANGED_FILE_CAP`. Pure, strip-types-safe, zero imports.
2. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Step 2e: token guard → base-relative diff via injected runner → `changedLintFiles` → `substituteChangedToken` → scoped/SKIP/degrade routing; degrade forces advisory. New import of the scope helpers.
3. ✅ `src/mastra/pipeline/state/work-item-dod.ts` — scoped-override docs on `WorkItemDoDSchema.lintCommandOverride` + `resolveLintPolicy` JSDoc (no schema change — `lintCommandOverride` already carries the token as data).
### Tests
4. ✅ `src/mastra/pipeline/gates/lint-scope.spec.ts` (**new**, 20 tests); `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` Scenario E1–E6 (scoped-block / unchanged-no-block / empty-SKIP / degrade-advisory / over-cap / no-token byte-equivalence).

## Testing Strategy
- **Unit (strip-types):** pure parser + substitution via fixtures (no git).
- **Integration:** QA-loop harness against a fixture repo with a scoped override (`{{changed}}`) — seed a lint error in a changed file (blocks) vs an unchanged file (does not block); empty changeset (SKIP); diff failure / base ref unresolvable (degrade to advisory); changed set over the file-count cap (degrade to advisory).
- **Byte-equivalence:** no scoped override → identical to task.34.

## Success Criteria
### Functional
- [x] With a `{{changed}}` lint override + `failOnLint:true`, a lint violation in a changed file → synthesized `QaGate` + `skipJudge` → `qaFixAgent`. (Harness E1.)
- [x] A violation only in an unchanged file (pre-existing debt) does **not** block. (Harness E2 — scoped command excludes the untouched file; linter never sees it → PASS.)
- [x] Empty changeset → `SKIP`; diff error / base ref unresolvable → unscoped, advisory (task.34 byte-equivalent). (Harness E3/E4; `runLintGate(undefined)` → SKIP.)
- [x] Changed set over the configured file-count cap → unscoped, advisory (Risk #2 mitigation). (Harness E5; unit `over-cap`/`default cap is 200`.)
### Code Quality
- [x] Scope helpers load under `--experimental-strip-types` (run directly via the spec); diff runs only via the injected `runRepoCommand` runner (NFR9 — no host `child_process`); no product/tool strings in `src/mastra/pipeline/` (token is the generic `{{changed}}`).

## Risk Assessment
### MEDIUM
1. **Base ref not diffable in some sandbox/clone shapes.** *Mitigation*: safe-degrade to unscoped + log; never false-block. Probability Low, Impact Low (falls back to today's behaviour).
2. **Large changesets blow command-line length** when `{{changed}}` expands. *Mitigation*: cap the file count → fall back to whole-repo (advisory) past a threshold — **implemented in Phase 2, covered by a unit + harness test**. Probability Low, Impact Medium.
### LOW
3. **Mixed file types passed to a JS linter** (e.g. `.md` in the changed set). *Mitigation*: optional `lintFileGlobs?` on the DoD seam (repo-declared); default passes all and relies on the linter's own filtering / the repo's scoped command.

## Rollback Plan
- **Immediate (<1h):** remove the `{{changed}}` token from the override (or set `failOnLint:false`) → gate reverts to task.34 whole-repo/advisory behaviour.

## Progress Tracking
### Phase 1: detection + substitution
- [x] `changedLintFiles`, `substituteChangedToken` (+ `hasChangedToken`, `stripChangedToken`)
### Phase 2: wiring + policy
- [x] Step 2e base-relative diff + substitution + degrade-on-diff-failure (forces advisory) + large-changeset cap; DoD docs
### Phase 3: tests
- [x] unit (20) + QA-loop harness E1–E6 (block / no-block / SKIP / degrade / over-cap / no-token byte-equivalence)

### Quality Gates
- [x] typecheck (`tsc --noEmit`) clean; `biome lint` clean on touched files (full-repo lint exit 0); 1088 unit tests pass; 11 qa-loop harness tests pass
- [ ] documentation-standards-validator passes _(deferred to QA step)_

## Implementation Record

**Implemented:** 2026-06-25 (develop-task pipeline, run 1).

### Summary
The Lint Gate (qa-loop Step 2e) now scopes its run to the files the change touched when the resolved lint
command carries a generic `{{changed}}` token, making `failOnLint:true` safe on repos with pre-existing
lint debt. The pipeline computes `git diff --name-only <baseBranch>...HEAD` through the existing injected
sandbox runner and substitutes the token; tool knowledge stays entirely in the repo's
`lintCommandOverride` (genericity guard preserved — no product strings in `pipeline/`).

### Approach
- **Phase 1 — pure helpers** (`gates/lint-scope.ts`, strip-types-safe, zero imports): `changedLintFiles`
  (parse/trim/dedupe), `hasChangedToken` (pre-diff guard so tokenless repos never pay for a diff),
  `substituteChangedToken` (returns a discriminated `SubstituteChangedOutcome` — `substituted` / `empty` /
  `over-cap` / `no-token` — so the wiring routes SKIP vs degrade), `stripChangedToken` (degrade form), plus
  `CHANGED_TOKEN` and `DEFAULT_CHANGED_FILE_CAP=200` constants.
- **Phase 2 — Step 2e wiring** (`loops/qa-loop-body-step.ts`): guard on `hasChangedToken`; on a token,
  run the base-relative diff via `runRepoCommand(sandbox,'git',['diff','--name-only',`${state.baseBranch}...HEAD`])`,
  parse, substitute, and route: `substituted` → scoped run (blocking allowed); `empty` → SKIP;
  `over-cap` / diff-fail / diff-throw → `stripChangedToken` + **force advisory** (`scopedBlockingAllowed=false`,
  so a whole-repo fallback never blocks on debt). Tokenless commands are byte-identical to task.34.
- **DoD seam docs** (`state/work-item-dod.ts`): documented the `{{changed}}` token + the scoped-blocking
  opt-in on `WorkItemDoDSchema.lintCommandOverride` and `resolveLintPolicy` (no schema change needed).

### How a repo opts into blocking-on-changed
Author a scoped `lintCommandOverride` carrying `{{changed}}` and set `failOnLint:true` in the work-item
document's `## Success Criteria` `dod-json` block (task.27 seam). Example:

```json
{
  "deterministicConstraints": {
    "lintCommandOverride": ["npm", "run", "lint", "{{changed}}"],
    "failOnLint": true
  }
}
```

The gate then lints only the change's files; a real violation routes to `qaFixAgent`, while debt in
untouched files never blocks. Remove the token (or set `failOnLint:false`) to revert to task.34 behaviour.

### Testing Results
- `gates/lint-scope.spec.ts` — 20 unit tests (strip-types), all pass.
- `loops/qa-loop-body-step.harness.ts` — Scenario E1–E6 added (11 harness tests total incl. A–D), all pass.
- `tsc --noEmit` clean; `biome lint` clean on touched files (full-repo lint exit 0); full strip-types suite
  **1088 tests, 0 failures**. (One unrelated `resume-run.harness.ts` NFR3 *timing* assertion flaked under
  concurrent load; passes in isolation — not a task.36 regression.)

### Deferred / Out of scope (unchanged from plan)
Output-filtering of whole-repo lint; flipping the global default to `failOnLint:true`; test/typecheck
scoping; hardcoded lintable extensions (`lintFileGlobs?` noted as a future extension, not v1).

### Change Log
| Date | Change |
|------|--------|
| 2026-06-25 | Phase 1–3 implemented: `lint-scope.ts` helpers + spec; Step 2e changed-file scoping + safe-degrade; DoD seam docs; harness Scenario E. Status → Ready for Review. |

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-25
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.36.qa.1.changed-file-lint-scoping.md](./task.36.qa.1.changed-file-lint-scoping.md)
- **Gate File**: [task.36.gate.1.changed-file-lint-scoping.yml](./task.36.gate.1.changed-file-lint-scoping.yml)

### Test Coverage Summary
- **Tests Executed**: 31 (20 unit `lint-scope.spec.ts` + 11 qa-loop harness incl. E1–E6)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. All success criteria trace to passing tests; additive (no breaking changes) with verified byte-equivalence to task.34; genericity guard and NFR9 injected-runner constraint preserved.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.36.qa.1.changed-file-lint-scoping.md` · **Gate File**: `task.36.gate.1.changed-file-lint-scoping.yml` · **Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria verified (four parallel checks, all PASS):

✅ **Success Criteria:** 5/5 (4 functional + code quality) — each traced to passing tests (20 unit + harness E1–E6).
✅ **PR & Tests:** PR #247 OPEN; full strip-types suite 1088 pass / 0 fail; typecheck + lint clean.
✅ **Security:** No secrets; command exec via the NFR9 injected sandbox runner (no host `child_process`); changed-file list passed as discrete argv (no shell injection).
✅ **Compliance/Architecture:** ADR 0003/0004 genericity guard + single-source-of-truth preserved; additive with byte-equivalence to task.34 (harness E6); coding standards met.
✅ **Documentation:** DoD seam JSDoc + opt-in example; `lint-scope.ts` helper JSDoc; Implementation Record + Change Log. (CHANGELOG.md N/A — internal pipeline behaviour, no repo CHANGELOG.)

**Task marked as ACCEPTED on:** 2026-06-25
**Detailed Verification Log:** See [task.36.dod.1.changed-file-lint-scoping.md](./task.36.dod.1.changed-file-lint-scoping.md).

## References
- GitHub issue: [#245](https://github.com/Gamaroff/syntact/issues/245)
- Parent: [task.34 — Lint Gate](../task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md) (Risk #1 + QA gate `future` recommendation; Implementation Record "KEY FINDING" on why naive scoping fails)
- ADR: [adr.0003](../../architecture/decisions/adr.0003.library-skill-standards-enforcement-seam.md), [adr.0004](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md) (single source = repo lint config)
- Surface to extend: `src/mastra/pipeline/gates/{run-lint,lint-gate}.ts`; Step 2e in `src/mastra/pipeline/loops/qa-loop-body-step.ts`; DoD seam `src/mastra/pipeline/state/work-item-dod.ts`
- Diff-helper precedent (HEAD-based, not reused directly): `src/mastra/pipeline/loops/qa-loop-diff.ts`
- Base branch in state: `src/mastra/pipeline/state/input-schema.ts:26`
