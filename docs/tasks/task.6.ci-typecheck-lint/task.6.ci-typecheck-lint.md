---
id: task.6
title: "CI, typecheck, and lint — engineering infrastructure (Biome + GitHub Actions)"
type: task
category: infrastructure
priority: High
status: accepted
created: 2026-06-13
updated: 2026-06-14
completed_date: 2026-06-14
pr_number: 175
assignee: unassigned
estimated_effort_hours: 8
risk_level: medium
epic: null
github_issue: 157
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.6, Phase 1)"
---

# Task 6: CI, typecheck, and lint

**GitHub Issue**: [#157](https://github.com/Gamaroff/syntact/issues/157)
**Review**: ✅ All review recommendations from `task.6.review.1.ci-typecheck-lint.md` implemented 2026-06-14 (READY TO IMPLEMENT, 9/10). Re-verified by `task.6.review.2.ci-typecheck-lint.md` (pipeline Step 2, 2026-06-14) — all current-state claims still accurate; status promoted to Ready for Development.

> Detailed implementation guide: [task.6.plan.ci-typecheck-lint.md](task.6.plan.ci-typecheck-lint.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — finding **F3** (High), Phase 1.

## 1. Overview

**One-sentence description:** Stand up the project's missing engineering safety net — a `typecheck` script, a real linter/formatter (Biome), and a GitHub Actions CI pipeline that gates every PR on `typecheck + lint + test`, plus a nightly job for the 12 integration harnesses.

**Scope:** Build tooling and CI only. The repository today has **no CI, no `typecheck` script, no lint config** — yet `eslint-disable` directives already sit in source, asserting a linter that was never wired. This task closes that gap: adopt Biome (one tool for lint + format), add a `typecheck` script over the existing strict `tsconfig.json`, and create `.github/workflows/` so the 56-spec suite, the typechecker, and the linter run automatically on PRs (Node 22.x per `engines`). The 12 `*.harness.ts` integration runs get a scheduled nightly job, gated on secrets availability (they need credentials/network, so never per-PR).

**Key deliverables:**
1. `package.json`: `typecheck` (`tsc --noEmit`), `lint`, `lint:fix`, `format`, `format:check`, and `harness` scripts (F3).
2. `biome.json` (or `biome.jsonc`) config; the 3 existing `eslint-disable` directives converted/legitimized or their rules satisfied.
3. `.github/workflows/ci.yml`: on PR/push → `npm ci && npm run typecheck && npm run lint && npm test` on Node 22.x.
4. `.github/workflows/harness.yml`: nightly schedule running the 12 harnesses, gated on repo-secret availability.
5. `AGENTS.md`/`README.md` updated with the new scripts and the CI/lint contract.

**Expected outcome:** Every PR is automatically typechecked, linted, and tested before merge; the `eslint-disable` directives finally correspond to a real, enforced linter; contributors have a single `npm run lint`/`format`/`typecheck` vocabulary; the integration harnesses run nightly without blocking PRs.

## 2. Motivation

**Current problems:**
1. **F3 — no automated gates at all.** There is no `.github/` directory, so nothing runs on PRs. The 56-spec / 660+-assertion suite (`npm test`), which every recent task (task.2, task.3) relied on, is run only by hand and only when a developer remembers. Regressions can merge silently.
2. **No typecheck script.** `npm test` uses `node --experimental-strip-types`, which **strips** types without checking them — only `mastra build` exercises the type system today, and only incidentally. `tsconfig.json` is already `strict` + `noEmit`, so the checker exists but is never invoked as a gate.
3. **`eslint-disable` directives with no ESLint.** Three directives (`develop-story-workflow.ts:86`, `jira-adapter.spec.ts:65`, `file-edit-ops.spec.ts:11`) suppress `@typescript-eslint` rules — but there is no ESLint config, no ESLint dependency, and no lint script. The directives are decorative; the rules they claim to satisfy are never enforced.
4. **No formatter.** Style is maintained by hand/editor convention with no enforced baseline, so formatting drift is invisible until review.

**Benefits of the solution:**
1. **Regression safety** — `typecheck + lint + test` on every PR catches type errors, lint violations, and broken specs before merge, not after.
2. **Honest directives** — once Biome is wired, every suppression comment maps to a rule the linter actually enforces (and any decorative ones get removed).
3. **Fast feedback, right cadence** — the per-PR job stays fast (no network/credentials); the slow, credential-dependent harnesses run nightly where they belong.
4. **Single tooling vocabulary** — Biome gives lint **and** format from one dependency and one config file (no ESLint+Prettier coordination), matching this repo's preference for minimal, fast tooling.
5. **Unblocks downstream** — task.10 (registry-drift automation) plugs a check into this CI; epic.14's move-only refactor leans on these gates to prove behavioural equivalence.

## 3. Technical Background

### Current state (verified 2026-06-13)

| Aspect | Current | Evidence |
| --- | --- | --- |
| CI | **None** | No `.github/` directory exists |
| `typecheck` script | **None** | `package.json` scripts = `test`, `dev`, `build`, `start` only |
| `tsc --noEmit` health | **Passes clean** | Run on the current tree → exit 0, no errors. `tsconfig.json` is `strict`, `noEmit: true`, `skipLibCheck`, `moduleResolution: bundler`, `allowImportingTsExtensions` |
| Linter | **None** | No `biome.*`, no `.eslintrc*`, no `eslint.config.*`, no `.prettierrc*`; ESLint is not a dependency |
| `eslint-disable` directives | **3, all decorative** | `develop-story-workflow.ts:86` (`no-explicit-any`, deliberate `LinkedStep`), `jira-adapter.spec.ts:65` (block `no-explicit-any`), `file-edit-ops.spec.ts:11` (`no-unused-vars` on `_opts`) |
| Test runner | `node --experimental-strip-types --test "src/**/*.spec.ts"` | `package.json:18`; **56 spec files**, strips types (does not typecheck) |
| Harnesses | **12** `*.harness.ts` (not wired to any script) | `src/mastra/{workflows,workspace}/develop-story/*.harness.ts` |
| Node | `>=22.13.0` | `package.json` `engines` |

> **Plan corrections (verified):** the remediation plan says "10 harnesses" and "52 specs" — actual counts are **12 harnesses** and **56 specs**. `tsc --noEmit` is **green today**, so the `typecheck` script passes from day one (the plan's "nothing currently type-checks except `mastra build`" means *no script exists*, not that it fails).

### Target state

```
package.json scripts:
  "typecheck":    "tsc --noEmit"
  "lint":         "biome lint ."
  "lint:fix":     "biome lint --write ."
  "format":       "biome format --write ."
  "format:check": "biome ci ."      # or "biome check ." in CI
  "harness":      "node --experimental-strip-types --test \"src/**/*.harness.ts\""

biome.json:               single lint + format config (recommended ruleset, project overrides)

.github/workflows/ci.yml:       on: [pull_request, push]
                                node 22.x → npm ci → typecheck → lint → test
.github/workflows/harness.yml:  on: schedule (nightly cron) + workflow_dispatch
                                gated on secrets availability → npm ci → harness
```

### Decision flow (PR vs nightly)

```mermaid
flowchart TD
    A[Event] --> B{PR or push?}
    B -- yes --> C[ci.yml: Node 22.x]
    C --> D[npm ci]
    D --> E[npm run typecheck]
    E --> F[npm run lint]
    F --> G[npm test  · 56 specs]
    G --> H{all green?}
    H -- yes --> I[mergeable]
    H -- no --> J[block PR]
    B -- nightly cron --> K[harness.yml]
    K --> L{repo secrets present?}
    L -- yes --> M[npm run harness · 12 harnesses]
    L -- no --> N[skip with notice]
```

## 4. Scope

**In scope:**
- ✅ Add `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, and `harness` npm scripts.
- ✅ Adopt **Biome** (user-confirmed): add `@biomejs/biome` devDependency + `biome.json`.
- ✅ Legitimize the 3 existing `eslint-disable` directives — convert to `// biome-ignore …` with a reason, or satisfy/remove the rule (see plan for the per-file disposition).
- ✅ `.github/workflows/ci.yml` — per-PR `typecheck + lint + test` on Node 22.x.
- ✅ `.github/workflows/harness.yml` — **nightly** harness job, gated on secrets (user-confirmed: include now).
- ✅ Update `AGENTS.md` + `README.md` with the new scripts and the CI contract.
- ✅ Update the remediation plan's **Ordered Backlog** row (task.6 = Seq 1 → move to the ✅ Completed table) + Change Log on merge.

**Out of scope:**
- ❌ **Registry-drift CI check** (a job that fails when `epic-registry.md` is stale) — that is **task.10**, which plugs into this CI.
- ❌ **Per-role / env-overridable model config** — **task.8**.
- ❌ Fixing or rewriting any *test* or *source logic* — this task only adds gates and the formatting/lint baseline. If Biome surfaces auto-fixable style diffs, apply them mechanically (`biome format --write`); it must not change runtime behaviour.
- ❌ ESLint or Prettier (rejected in favour of Biome).
- ❌ Deploy/release pipelines, coverage thresholds, or branch-protection rule configuration in the GitHub UI (note recommended settings in the PR; don't automate org settings here).

## 5. Breaking Changes

**None for runtime — additive build tooling only.**

- New scripts and config files are purely additive; no existing script is changed in behaviour (`test`, `dev`, `build`, `start` are untouched except possible README/AGENTS doc references).
- **Developer-workflow change (not a runtime break):** once CI is live, PRs that fail `typecheck`, `lint`, or `test` will be blocked from merge. Migration: this is the intended gate; contributors run `npm run typecheck && npm run lint && npm test` locally before pushing (documented in `AGENTS.md`/README).
- **Formatting baseline:** the first `biome format --write` may touch many files cosmetically. Mitigation: land the format pass as its own commit within the PR (or a dedicated pre-PR commit) so the functional CI wiring stays reviewable, and confirm `npm test` is green before and after (formatting is whitespace-only).
- **`eslint-disable` directive changes:** converting them to `biome-ignore` (or removing them) is a comment-only change with zero runtime effect.

## 6. Implementation Plan

> Detailed implementation guide: [task.6.plan.ci-typecheck-lint.md](task.6.plan.ci-typecheck-lint.md)

### Phase 1 — Typecheck script (Risk: Low)

**Files:** `package.json`

- [x] Add `"typecheck": "tsc --noEmit"` to scripts.
- [x] Confirm `npm run typecheck` exits 0 on the current tree (verified clean 2026-06-14).

### Phase 2 — Adopt Biome (lint + format) (Risk: Medium)

**Files:** `package.json`, `biome.json` (new), plus the 3 directive sites.

- [x] Add `@biomejs/biome` to devDependencies; pinned **^2.5.0** (current stable 2.x; uses the 2.x `files.includes` schema).
- [x] Create `biome.jsonc` (JSONC — `biome.json` rejects comments) with the recommended ruleset + project overrides (`files.includes` scoped to `src/**/*.ts`; `useIgnoreFile`).
- [x] Add `lint`, `lint:fix`, `format`, `format:check` scripts (`format:check` = `biome format .`, not `biome ci .`, so accepted lint warnings don't fail it).
- [x] Ran `biome lint .`; triaged findings (1 error fixed; `noNonNullAssertion` + `noUselessLoneBlockStatements` set off with rationale; `noExplicitAny` kept at `warn`). Applied `biome format --write` (whitespace/style baseline).
- [x] Converted/resolved the 3 `eslint-disable` directives (2 → `biome-ignore lint/suspicious/noExplicitAny`; 1 removed — `_opts` is `_`-prefixed, rule satisfied).
- [x] Confirmed `npm test` (661 tests, 56 specs) + `npm run typecheck` still green after the format pass.

### Phase 3 — Harness script (Risk: Low)

**Files:** `package.json`

- [x] Add `"harness": "node --experimental-strip-types --test \"src/**/*.harness.ts\""` (mirrors the `test` runner, targets `*.harness.ts`).
- [x] Verified the glob resolves all 12 harness files (green run not required locally).

### Phase 4 — GitHub Actions CI (Risk: Medium)

**Files:** `.github/workflows/ci.yml` (new), `.github/workflows/harness.yml` (new), `AGENTS.md`, `README.md`

- [x] `ci.yml`: triggers on `pull_request` + `push` to `develop`/`main`; Node 22.x; `npm ci` → `npm run typecheck` → `npm run lint` → `npm test` (+ concurrency cancel).
- [x] `harness.yml`: `schedule` (nightly cron `0 3 * * *`) + `workflow_dispatch`; harness step gated on `vars.RUN_HARNESSES == 'true'` (green-skip notice otherwise). No secret env block needed — audit confirmed harnesses self-provide a fake credential and use `file://` origins.
- [x] Documented the scripts + CI contract in `AGENTS.md` (pre-PR sequence + tooling table) and `README.md` (verification table + CI note).

### Phase 5 — Verify (Risk: Low)

- [x] `npm run typecheck` clean (exit 0).
- [x] `npm run lint` clean (0 errors; 38 warnings triaged — accepted `noExplicitAny` backlog documented in `biome.jsonc`).
- [x] `npm test` green (661 tests / 56 spec files, same count as HEAD).
- [x] `npm run harness` glob resolves 12 files locally.
- [ ] CI workflow validated (push the branch; observe the PR check runs and goes green) — happens after PR is opened (pipeline Step 4).

**Dependencies:** **task.4** (orphan-step deletion) is **✅ done** (PR #174, merged 2026-06-14) — the orphan steps are already gone, so the linter and CI will not run over dead code. This task is now **unblocked**. Phases 1→2→4 are sequential (CI references the scripts); Phase 3 is independent.

## 7. Files Summary

**Build config & scripts:**
1. ✅ `package.json` — MODIFY: add `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `harness` scripts; add `@biomejs/biome` devDependency.
2. ✅ `biome.json` — NEW: Biome lint + format configuration.

**CI:**
3. ✅ `.github/workflows/ci.yml` — NEW: per-PR typecheck + lint + test (Node 22.x).
4. ✅ `.github/workflows/harness.yml` — NEW: nightly harness job, secret-gated.

**Source (comment-only — directive disposition):**
5. ✅ `src/mastra/workflows/develop-story/develop-story-workflow.ts` — MODIFY: `eslint-disable` → `biome-ignore` (or satisfy rule) at line 86.
6. ✅ `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts` — MODIFY: block `eslint-disable` → `biome-ignore` per-line(s) or rule satisfied (~line 65).
7. ✅ `src/mastra/tools/develop-story/file-edit-ops.spec.ts` — MODIFY: `no-unused-vars` directive — likely removable (Biome ignores `_`-prefixed args) (~line 11).

**Documentation:**
8. ✅ `AGENTS.md` — MODIFY: pre-PR sequence + new scripts + CI contract.
9. ✅ `README.md` — MODIFY: verification/contributing section references typecheck/lint/CI.
10. ✅ `docs/development/pipeline-review-remediation-plan.md` — MODIFY (on merge): Status Tracker row + Change Log.

**Possibly touched (cosmetic):**
11. ✅ Any `src/**/*.ts` reformatted by the one-time `biome format --write` pass (whitespace-only).

## 8. Testing Strategy

**Unit tests:** No new specs (infrastructure task). The existing suite is the regression guard.
- Command: `npm test` — expect the same 56-spec pass count as HEAD before and after (the format pass is whitespace-only; directive edits are comment-only).
- `npm run typecheck` — clean (it already passes; this task just makes it a script + CI gate).

**Lint/format validation:**
- `npm run lint` — zero errors; warnings reviewed and either fixed or explicitly accepted in `biome.json`.
- `npm run format:check` (or `biome ci .`) — no diff after the format pass commits.

**CI validation (integration):**
- Push the feature branch and open the PR → confirm `ci.yml` triggers, runs on Node 22.x, and all four steps (`ci`, `typecheck`, `lint`, `test`) pass.
- `harness.yml`: trigger via `workflow_dispatch` (or wait for the nightly) → confirm it either runs the harnesses (secrets present) or skips with a clear notice (secrets absent). Never let a missing-secret state fail the nightly red.

**Harness glob:**
- `npm run harness` locally → confirm the runner discovers all 12 `*.harness.ts` files (a green pass is not required locally; credential-dependent).

## 9. Success Criteria

**FUNCTIONAL:**
- [x] `npm run typecheck` exists and exits 0 on the tree.
- [x] `npm run lint` exists, runs Biome, and exits 0 (errors = 0).
- [x] `npm run format:check` reports no diff after the format pass is committed.
- [x] `npm run harness` script exists and its glob resolves all 12 `*.harness.ts` files.
- [x] `.github/workflows/ci.yml` runs `typecheck + lint + test` on Node 22.x for every PR and push (authored + YAML-valid; live green run observed after push).
- [x] `.github/workflows/harness.yml` runs nightly, gated on `vars.RUN_HARNESSES` (skips cleanly with a notice, never red, when unset).
- [x] All 3 former `eslint-disable` directives are now either valid `biome-ignore` comments or removed because the rule is satisfied — no decorative suppressions remain.

**PERFORMANCE:**
- [x] Per-PR CI completes in a reasonable time (no network/credentials in `ci.yml`); harness latency is isolated to the nightly job.

**CODE QUALITY:**
- [x] `npm test` green — same pass count as HEAD (661 tests / 56 spec files; no behaviour changed).
- [x] `npm run typecheck` + `npm run lint` both clean on the final tree.
- [x] No new `eslint-disable`/`@ts-ignore` introduced to silence the new linter; the 2 `biome-ignore` suppressions carry a reason.

**MIGRATION:**
- [x] `AGENTS.md` pre-PR sequence and `README.md` document `npm run typecheck`/`lint`/`format` and the CI contract.
- [x] The remediation plan's **Ordered Backlog** row (task.6, Seq 1) → moved to the ✅ Completed table; Change Log appended (done in this PR so it merges atomically).

## 10. Risk Assessment

**MEDIUM RISK:**
1. **Biome surfaces a large violation backlog.**
   - Risk: the recommended ruleset flags many issues across 56 specs + source, ballooning scope.
   - Probability: Medium (greenfield linter on an unlinted codebase).
   - Impact: Medium (time/scope).
   - Mitigation: start from Biome's `recommended` set; downgrade noisy/opinionated rules to `warn` or `off` in `biome.json` with a comment, deferring deep cleanup to a follow-up. The gate must be *enforceable now*, not *perfect now*. Auto-fix what's safe (`biome lint --write`, `biome format --write`); hand-fix only true errors.
   - Rollback: relax the offending rule in `biome.json`.
2. **CI workflow misconfiguration (wrong Node, wrong triggers, secret leak).**
   - Risk: workflow doesn't trigger, uses the wrong Node, or the harness job exposes secrets in logs.
   - Probability: Low–Medium.
   - Impact: Medium.
   - Mitigation: pin Node 22.x (`actions/setup-node` with `node-version: 22.x` matching `engines`); use `${{ secrets.* }}` only in the gated harness step; guard with an `if:` on a non-secret signal (e.g. a repo variable) so forks/secret-less runs skip rather than fail. Validate by pushing the branch and watching the checks.
   - Rollback: delete/disable the workflow file.

**LOW RISK:**
3. **Format pass obscures the functional diff.**
   - Risk: a repo-wide reformat buries the real CI/script changes in noise, making review hard.
   - Probability: Medium; Impact: Low.
   - Mitigation: commit `biome format --write` as a separate, clearly-labelled commit; keep config/CI/script changes in their own commits.
   - Rollback: the format commit is whitespace-only and trivially revertible.
4. **Directive conversion changes meaning.**
   - Risk: converting a block `eslint-disable` to per-line `biome-ignore` misses a line, re-surfacing a (now-Biome) error.
   - Probability: Low; Impact: Low (caught by `npm run lint`).
   - Mitigation: run `npm run lint` after each conversion; prefer satisfying the rule over suppressing where cheap.
   - Rollback: re-add the suppression with the correct scope.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: CI wiring blocks all PRs incorrectly; `npm test` regression traced to the format pass; Biome config makes `lint` un-passable.
- Steps: revert the PR (single, self-contained PR of additive tooling). Or disable the workflow by renaming/removing `.github/workflows/ci.yml` while keeping the scripts.
- Validation: `npm test` + `npm run typecheck` green locally; PRs mergeable again.

**PARTIAL ROLLBACK (< 30 min):**
- When: only Biome is problematic (CI + typecheck are fine).
- Steps: relax the offending rules in `biome.json` to `off`/`warn`, or temporarily drop the `lint` step from `ci.yml`, keeping `typecheck` + `test`. Land the lint hardening as a follow-up.

**FORWARD FIX:**
- When: a single rule is too strict or a workflow YAML field is off.
- Approach: patch `biome.json` / the workflow forward — no revert needed.

**ROLLBACK TRIGGERS:**
- Critical: CI blocks legitimate PRs; test regression from the tooling change.
- Non-critical: individual lint-rule noise, doc wording, cron timing — fix forward.

---

## Progress Tracking

- [x] Phase 1 — `typecheck` script
- [x] Phase 2 — Biome adoption (config + scripts + 3 directive dispositions + format pass)
- [x] Phase 3 — `harness` script (glob resolves 12 files)
- [x] Phase 4 — GitHub Actions (`ci.yml` per-PR, `harness.yml` nightly secret-gated) + docs
- [x] Phase 5 — verify (typecheck/lint/test green locally; CI run green on the PR pending push)
- [x] QA review (`/qa-task`) — gate decision (PASS 100/100)
- [x] DoD accepted (`/finalise`)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria verified (gate PASS, 100/100):

✅ **Success Criteria:** 13/13 met (typecheck/lint/format scripts; ci.yml + harness.yml; 3 directives disposed; docs; remediation-plan row moved)
✅ **PR & Tests:** PR #175 → develop; **live CI `verify` check PASS (57s)**; 661 tests / 56 spec files green (unchanged)
✅ **Code Quality:** typecheck 0 · lint 0 errors (38 accepted, documented warnings) · format:check clean
✅ **Security:** no secret leaks in workflows; harness env audit confirmed no real credentials read
✅ **Documentation:** AGENTS.md (tooling table + CI contract) + README.md (verification table + CI note)
⚠️ **Compliance:** N/A (build-tooling/CI task)

**Detailed Verification Log:** See [task.6.dod.1.ci-typecheck-lint.md](./task.6.dod.1.ci-typecheck-lint.md).

**Task marked as ACCEPTED on:** 2026-06-14

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, cycle 1)
**Testing Date**: 2026-06-14
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.6.qa.1.ci-typecheck-lint.md](./task.6.qa.1.ci-typecheck-lint.md)
- **Gate File**: [task.6.gate.1.ci-typecheck-lint.yml](./task.6.gate.1.ci-typecheck-lint.yml)

### Test Coverage Summary
- **Tests Executed**: 661 (56 spec files) — 0 failures
- **Phases Verified**: 5/5
- **Critical Issues**: 0
- **Live CI**: `verify` check PASS (57s) — npm ci → typecheck → lint → test, Node 22.x
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Live CI proves the per-PR gate works end-to-end; 38 lint warnings are a documented, accepted `noExplicitAny` backlog (not defects).

## QA Artifacts (created by QA)

- QA report: `task.6.qa.{number}.ci-typecheck-lint.md`
- Bug reports (if any): `task.6.bug.{N}.{name}.md`
- Quality gate: `task.6.gate.{number}.ci-typecheck-lint.yml` (co-located in this directory)

## Next Steps

This skill produced documentation only. To implement, invoke
**`/develop-task docs/tasks/task.6.ci-typecheck-lint/task.6.ci-typecheck-lint.md`** as a separate step.
**task.4** (orphan-step deletion) has already landed (PR #174), so this task is unblocked. It is
mostly deterministic wiring with one judgement call (Biome rule curation) — a candidate for the
pipeline's standard cycle (not lite, given the Medium risk of a lint backlog).

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-14 | **Implemented (status → Ready for Review).** Added `typecheck`/`lint`/`lint:fix`/`format`/`format:check`/`harness` npm scripts; added `@biomejs/biome ^2.5.0` + `biome.jsonc` (recommended ruleset; `noNonNullAssertion` + `noUselessLoneBlockStatements` off with rationale; `noExplicitAny` kept `warn`). Fixed 1 real lint error (`noImplicitAnyLet` in `resolve-credentials-step.ts`); converted 2 directives to `biome-ignore`, removed 1 (rule satisfied); one-time `biome format --write` baseline (121 files, whitespace/style only). Created `.github/workflows/ci.yml` (PR/push typecheck+lint+test, Node 22.x) and `harness.yml` (nightly, `RUN_HARNESSES`-gated; no secrets needed — harnesses self-provide a fake credential). Updated `AGENTS.md` + `README.md`. Verified: typecheck 0, lint 0 errors (38 accepted warnings), format:check clean, **661 tests / 56 specs green** (unchanged), 12 harnesses resolve. `format:check` uses `biome format .` not `biome ci .` (the latter fails on the accepted warning backlog). |
| 2026-06-13 | Task created from remediation plan (F3, Phase 1). Decisions (user-confirmed): **Biome** over ESLint+Prettier (one tool, lint+format); **nightly harness CI job included now** (secret-gated); effort **8h**. Corrections vs plan: **12** harnesses (not 10), **56** specs (not 52); `tsc --noEmit` is already green, so `typecheck` passes from day one. Depends on task.4 (delete orphan steps before linting). |
| 2026-06-14 | `/develop-task` pipeline Step 2 `/review-task` re-review (review.2) — **READY TO IMPLEMENT, 9/10** (0 critical, 0 important, 0 new optional). Re-verified all current-state claims against the live tree (no `.github/`, no Biome, 3 `eslint-disable` at cited lines, 56 specs, 12 harnesses, `tsc --noEmit` exit 0, TS `^6.0.3`, no pre-implemented work). Status promoted **Planned → Ready for Development**. Report: `task.6.review.2.ci-typecheck-lint.md`. |
| 2026-06-14 | `/review-task` standalone — **READY TO IMPLEMENT, 9/10** (0 critical, 0 important, 3 optional). Re-verified every claim against the live tree: no `.github/`, 3 `eslint-disable` directives at cited lines, 56 specs, 12 harnesses, `tsc --noEmit` exit 0, TS `^6.0.3`. Applied 3 cosmetic fixes: (1) "Status Tracker" → "Ordered Backlog" cross-references (plan section was renamed 2026-06-14); (2) noted **task.4 dependency now satisfied** (PR #174 merged) → task.6 unblocked; (3) pinned Biome **2.x** explicitly (config already uses 2.x `files.includes` schema). Report: `task.6.review.1.ci-typecheck-lint.md`. |
</content>
