---
id: task.82
title: "Easy-to-configure HITL for PRs: reuse pre-finalise gate via env/flag across the real pipeline and dogfood cycle + teardown keep-open control"
type: task
description: "Make the existing pre-finalise approval gate easy to enable via env var + CLI flag on both the real develop pipeline and the dogfood e2e cycle, drive it interactively, and add keep-open teardown control so a gated dogfood run leaves a reviewable PR open."
tags: [pipeline, hitl, approval-gates, dogfood, e2e, developer-experience]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-05
updated: 2026-07-05
completed_date: 2026-07-05
pr_number: 358
assignee: TBD
estimated_effort_hours: 8
github_issue: 348
---

# Technical Task: Easy-to-configure HITL for PRs (reuse pre-finalise gate)

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.82.review.1.hitl-pr-approval-config.md` implemented 2026-07-05

## Definition of Done — PASSED ✅

**Status:** ACCEPTED (2026-07-05)

**QA Gate:** ✅ PASS (100/100) — `task.82.gate.1.hitl-pr-approval-config.yml`

- ✅ **Success Criteria:** all statically-verifiable met (resolver parse/validate, autonomous parity, typecheck/lint/test green, specs). 2 live-integration criteria (interactive approve/deny; dogfood `--keep-branches` PR-open) documented as deferred real-token manual checks — code implemented + statically verified, non-blocking per QA.
- ✅ **Tests:** typecheck 0 errors, lint 0 errors, `npm test` 1486/1486.
- ✅ **PR:** #349 → develop (open).
- ✅ **Documentation:** runbook knobs + pause-and-leave-open semantics + exit 4; task docs.
- ✅ **Security:** PASS (NFR8 preserved; gate names validated; no new secret/crypto surface).
- ⚠️ **Compliance:** N/A (internal developer tooling).

**Detailed verification log:** `task.82.dod.1.hitl-pr-approval-config.md`. **Sprint Review:** `sprint-review-summary.md`.

**GitHub Issue**: [#348](https://github.com/Gamaroff/syntact/issues/348)

## 1. Overview

**One-sentence description:** The pipeline already has a mature opt-in human-in-the-loop (HITL) approval-gate subsystem (Epic 12/13/14), but it is hard to configure, not fully drivable interactively for the `pre-finalise` gate, and completely unavailable in the dogfood e2e cycle — this task makes it easy to turn on via env var + CLI flag on both surfaces and lets a gated dogfood run leave its PR open for review.

**Scope:** The gate *configuration* and *plumbing* surface only — no new gate is invented. It reuses the existing `pre-finalise` gate (`finalise-step.ts`), which is exactly "review the PR before the run accepts and closes it."

**Key deliverables:**
1. A shared `resolveApprovalGates()` helper (env `PIPELINE_APPROVAL_GATES` + `--gates` flag) used by the interactive pipeline and the dogfood cycle.
2. Interactive resume for the `pre-finalise` and `on-halt` gates in `scripts/pipeline.ts` (today only the two *clarification* gates are driven).
3. Dogfood e2e cycle: `--gates` + `--keep-branches` flags (threaded via `E2E_LIVE_APPROVAL_GATES` / `E2E_LIVE_KEEP_BRANCHES`), conditional teardown, and clean handling of a run that ends `suspended`.
4. Runbook documentation of the new knobs and semantics (and a fix to the existing "PR left open" ↔ teardown contradiction).

**Expected outcome:** A human can pause a run before it accepts/closes a PR — `npm run pipeline -- --gates pre-finalise` for a full interactive approve/deny, or `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` to leave a reviewable PR open on the dogfood repo — configured in one place, with the autonomous default byte-identical to today.

## 2. Motivation

### Current problems

- **HITL exists but is hard to reach.** `approvalGates: string[]` is a run-input field (`input-schema.ts:43`, default `[]` = autonomous). There is no env-var default and no ergonomic switch — the only driver is `scripts/pipeline.ts --gates`.
- **`pre-finalise` is not interactively drivable.** `scripts/pipeline.ts`'s readline resume loop only maps the two *clarification* gates (`review-clarifications`, `qa-clarifications`). A run that suspends at `pre-finalise` (or `on-halt`) has no interactive answer path in the CLI.
- **The dogfood e2e cycle can't do HITL at all.** `run-e2e-live.ts` omits `approvalGates` (always autonomous) and never surfaces a `suspended` run.
- **Teardown defeats any PR review.** `teardownDogfood` runs in an unconditional `finally` (`run-e2e-live.ts:351`) and deletes the pushed `feature/*` branch — GitHub then auto-closes the PR. This is precisely why the 2026-07-04 dogfood PR #24 showed as CLOSED seconds after an accepted run. There is no `--keep-branches` / `--keep-pr` control anywhere.
- **The runbook lacks the keep-open knobs.** `docs/runbooks/live-e2e-dogfood-run.md` was recently corrected (uncommitted working-tree edit) so its narrative is now internally consistent — an accepted autonomous run tears the branch down and the PR **auto-closes** (lines 39, 147–149), and a forward-reference to this task's keep-open path already exists (lines 150–151). What remains for Phase 4 is *documentation of the new knobs* — the `--gates` / `--keep-branches` flags, the `PIPELINE_APPROVAL_GATES` / `E2E_LIVE_*` envs, the pause-and-leave-open semantics, and exit `4` — not a contradiction fix (that is done).

### Benefits of the solution

- **Turns an existing-but-buried capability into a one-flag switch** on both the real pipeline and the dogfood loop.
- **Makes `pre-finalise` a real PR-review checkpoint**: PR is open, QA is green, human approves/denies the accept-and-close.
- **Lets dogfood runs leave a reviewable PR open** instead of auto-closing it — the thing the user actually wanted to see on the pulls page.
- **Single configuration source** (`resolveApprovalGates`) shared by both drivers — no divergent parsing.
- **Zero behaviour change by default** — autonomous runs (`approvalGates` empty) stay byte-identical (FR19 baseline preserved).

## 3. Technical Background

### Current architecture (reused as-is — no changes)

- `src/mastra/pipeline/state/input-schema.ts:43` — `approvalGates` run input, default `[]`.
- `src/mastra/pipeline/gates/approval-gates.ts` — `APPROVAL_GATE_NAMES`, `approvalGateEnum`, `gatesForStage`, `isGateActive`.
- `src/mastra/pipeline/gates/approval-gate-step.ts` — `suspendForApproval` two-phase suspend/resume primitive.
- `src/mastra/pipeline/gates/approval-decision.ts` — `approvalResumeSchema`, `resolveApprovalOutcome`, `ApprovalOutcome`.
- `src/mastra/pipeline/steps/finalise-step.ts:98-162` — `pre-finalise` gate suspends before accept (guard at :99, `suspendForApproval` at :109), posting a **PR comment** with the DoD summary + PR URL (`state.prUrl`, :122-127); deny → `bail()` (:156-159) leaves the story un-accepted, tracker untouched.
- Stage order (`factory/create-develop-pipeline.ts`): create-branch (1) → review (2) → develop loop (3) → **create-pr (4)** → QA loop (5-6) → **finalise (7, pre-finalise gate)** → commit (8). The PR is opened at Stage 4; `pre-finalise` (Stage 7) is the natural human checkpoint.

### Target architecture (what this task adds — plumbing only)

- A `resolveApprovalGates(explicit?, env?)` helper validating against `approvalGateEnum`, consumed by `scripts/pipeline.ts` and `scripts/e2e/run-e2e-live.ts`.
- `scripts/pipeline.ts` resume loop extended to `pre-finalise` / `on-halt`.
- Dogfood cycle threads gates + a keep-branches flag through env into the headless runner, which handles a `suspended` terminal state and skips teardown accordingly.

**Headless constraint (design driver):** the dogfood live runner cannot interactively approve mid-run. So HITL in the dogfood loop is **"pause-and-leave-open"**: suspend at `pre-finalise`, leave the PR + branch intact, exit on a non-failure code; the human reviews/merges on GitHub. Full interactive approve/deny stays in `npm run pipeline`. The next cycle's `reset` closes any leftover pipeline PR before the next run, so re-runnability is preserved.

## 4. Scope

### In scope

- ✅ New shared `resolveApprovalGates()` helper + spec.
- ✅ `scripts/pipeline.ts`: env-default gate resolution + interactive `pre-finalise` / `on-halt` resume.
- ✅ `scripts/e2e/dogfood-cycle-core.ts` (+ spec): `--gates` and `--keep-branches` flags.
- ✅ `scripts/e2e/dogfood-cycle.ts`: env forwarding (`E2E_LIVE_APPROVAL_GATES`, `E2E_LIVE_KEEP_BRANCHES`).
- ✅ `scripts/e2e/run-e2e-live.ts`: pass `approvalGates`, handle `suspended`, conditional teardown.
- ✅ `docs/runbooks/live-e2e-dogfood-run.md`: document knobs + resolve the teardown contradiction.

### Out of scope

- ❌ **No new gate** — `pre-finalise` is reused; a pre-PR-open or pre-merge gate is explicitly not built (user decision).
- ❌ No change to the gate primitive, `finalise-step.ts`, or the `approvalGates` schema itself.
- ❌ No change to `dogfood-reset.ts` — its pre-run PR-close is the correct re-runnability seam and stays.
- ❌ Per-work-item frontmatter gate config (env + flag chosen instead).
- ❌ Auto-merge of PRs — merging remains a human action.

## 5. Breaking Changes

**None.** All new configuration is opt-in and defaults to the current behaviour:
- `resolveApprovalGates` with no flag/env → `[]` (autonomous), identical to today.
- `run-e2e-live.ts` with no `E2E_LIVE_APPROVAL_GATES` → autonomous run, unconditional teardown → PR auto-closes (today's behaviour).
- Teardown only becomes conditional when the run ends `suspended` or `E2E_LIVE_KEEP_BRANCHES` is set.

The only *behavioural* addition is a new `CYCLE_EXIT` value (proposed `4 = suspended / awaiting approval`) for the dogfood cycle — additive, does not change existing 0/1/2/3 semantics.

## 6. Implementation Plan

> Detailed implementation guide: [task.82.plan.hitl-pr-approval-config.md](task.82.plan.hitl-pr-approval-config.md)

**Phase 1 — Shared gate-config resolver (Risk: Low)**
- Files: new `src/mastra/pipeline/gates/resolve-approval-gates.ts` (+ `.spec.ts`); `scripts/pipeline.ts`.
- [x] `resolveApprovalGates(explicit?, env = process.env.PIPELINE_APPROVAL_GATES)` — split comma list, trim, dedupe, validate each via `approvalGateEnum`, throw on unknown; empty → `[]`.
- [x] Wire `scripts/pipeline.ts` to derive `approvalGates` through the helper (replaces the inline `gatesArg ? split : []`).

**Phase 2 — Drive pre-finalise / on-halt in the interactive pipeline (Risk: Low)**
- Files: `scripts/pipeline.ts`.
- [x] Extend the readline resume loop: on a suspend whose `pendingApproval.gate` is `pre-finalise`, print the DoD summary + PR URL and prompt approve/deny (+ optional note) → resume with `approvalResumeSchema`.
- [x] Handle `on-halt` (continue / abort / override) via the same resume schema.
- [x] Reuse `gates/payloads/pre-finalise-payload.ts` + `approval-decision.ts`; no new schema.

**Phase 3 — Dogfood cycle: enable gates + keep-open teardown (Risk: Medium)**
- Files: `scripts/e2e/dogfood-cycle-core.ts` (+ spec), `scripts/e2e/dogfood-cycle.ts`, `scripts/e2e/run-e2e-live.ts`.
- [x] `parseCycleArgs`: add `--gates <list>` + `--keep-branches`; update the unknown-flag error text; extend the spec. (Also added `CYCLE_EXIT.suspended = 4` + severity-aware `mapCycleExits` so exit 4 ranks below regression.)
- [x] `dogfood-cycle.ts`: forward to the spawned runner via `E2E_LIVE_APPROVAL_GATES` / `E2E_LIVE_KEEP_BRANCHES` (mirroring `--max-tokens → E2E_LIVE_MAX_TOKENS`).
- [x] `run-e2e-live.ts`: pass `approvalGates: resolveApprovalGates(undefined, process.env.E2E_LIVE_APPROVAL_GATES)` into `run.start`; branch on `result.status === 'suspended'` (log pending approval + PR URL + resume hint, exit `4`, skip the accept/regression gate); gate `teardownDogfood` on `suspended || E2E_LIVE_KEEP_BRANCHES` (keep the local `resetDogfoodDocsFixtures`).

**Phase 4 — Docs (Risk: Low)**
- Files: `docs/runbooks/live-e2e-dogfood-run.md`.
- [x] Document `--gates` / `--keep-branches`, `PIPELINE_APPROVAL_GATES` / `E2E_LIVE_APPROVAL_GATES`, the pause-and-leave-open semantics, and exit `4`.
- [x] Update the keep-open narrative: the earlier "PR left open" ↔ unconditional-teardown contradiction is **already resolved** in the working tree (autonomous → tears down → PR auto-closes; forward-ref at lines 150–151). Extend it so the gated/`--keep-*` path is documented as a real, implemented option (not just "tracked in task.82").

## 7. Files Summary

Core implementation:
1. ✅ `src/mastra/pipeline/gates/resolve-approval-gates.ts` *(new)* — shared env+flag gate resolver
2. ✅ `scripts/pipeline.ts` — resolver wiring + `pre-finalise`/`on-halt` interactive resume
3. ✅ `scripts/e2e/dogfood-cycle-core.ts` — `--gates` / `--keep-branches` parsing
4. ✅ `scripts/e2e/dogfood-cycle.ts` — env forwarding to the runner
5. ✅ `scripts/e2e/run-e2e-live.ts` — pass gates, handle `suspended`, conditional teardown

Tests:
6. ✅ `src/mastra/pipeline/gates/resolve-approval-gates.spec.ts` *(new)*
7. ✅ `scripts/e2e/dogfood-cycle-core.spec.ts` — new-flag parse + reject-unknown cases

Documentation:
8. ✅ `docs/runbooks/live-e2e-dogfood-run.md`

Reused unchanged: `finalise-step.ts`, `approval-gates.ts`, `approval-gate-step.ts`, `approval-decision.ts`, `gates/payloads/pre-finalise-payload.ts`, `dogfood-reset.ts`.

## 8. Testing Strategy

- **Unit:** `npm test` — `resolve-approval-gates.spec.ts` (comma parse, trim/dedupe, env fallback, unknown-throws, empty→[]); extended `dogfood-cycle-core.spec.ts` (new flags parse; unknown flag still throws → exit 2).
- **Integration (interactive):** `npm run pipeline -- --kind task --file 1 --gates pre-finalise` against dogfood → suspends at Stage 7, prints PR URL; approve → accepts; re-run + deny → un-accepted, tracker untouched, fixture stays `ready-for-development`.
- **Integration (dogfood pause-and-leave-open):** `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` → opens PR #N, suspends, exits `4`, PR still OPEN on the pulls page, branch intact.
- **Regression parity:** `npm run dogfood:cycle` (no flags) → byte-identical to today (accept → teardown → PR auto-closes).
- **Harness:** existing `src/mastra/pipelines/develop-story/pre-finalise-gate.harness.ts` still passes.

## 9. Success Criteria

**Functional**
- [x] `resolveApprovalGates` parses/validates gate lists from flag and `PIPELINE_APPROVAL_GATES`; unknown name throws. *(unit-proven — `resolve-approval-gates.spec.ts`, 13 cases)*
- [~] `npm run pipeline -- --gates pre-finalise` completes a full interactive approve AND deny path. *(code path implemented + typechecks; requires a manual real-token live run to exercise end-to-end — deferred to manual verification, cannot run in the autonomous pipeline)*
- [~] `npm run dogfood:cycle -- --gates pre-finalise --keep-branches` leaves the PR OPEN (verified on the dogfood pulls page) with the branch intact. *(code path implemented + typechecks; requires a manual real-token dogfood run — deferred to manual verification)*
- [x] Autonomous default (`npm run dogfood:cycle`) is behaviourally unchanged. *(resolver returns `[]` when env unset ⇒ runner passes `approvalGates: []` exactly as before; `mapCycleExits` regression cases still green; suspended branch is only reached when a gate is active)*

**Code Quality**
- [x] `npm run typecheck`, `npm run lint`, `npm test` all green.
- [x] New resolver has ≥ its own dedicated spec; dogfood-cycle spec extended.

**Migration / Docs**
- [x] Runbook documents every new flag/env and the pause-and-leave-open semantics.
- [x] The "PR left open" ↔ teardown contradiction is resolved in the runbook.

> `[~]` = implemented and statically verified (typecheck/lint), but the acceptance check is a real-token
> live integration run (interactive prompt / dogfood PR page) that cannot execute inside the autonomous
> pipeline. Reserved for manual verification before merge.

## 10. Risk Assessment

**MEDIUM**
1. **Suspended-run exit handling misclassified as failure.**
   - Risk: a `suspended` dogfood run flows into the tolerant accept/regression gate and exits 1 (false failure).
   - Probability: Medium · Impact: Medium.
   - Mitigation: branch on `result.status === 'suspended'` *before* `buildRunReport`/gate; cover in the runner's status handling; document exit `4`.
2. **Teardown skip leaks branches across runs.**
   - Risk: kept branches accumulate on the dogfood remote.
   - Probability: Low · Impact: Low.
   - Mitigation: `dogfood-reset.ts` already sweeps leftover pipeline branches + closes pipeline PRs at the start of the next cycle — kept branches are cleaned then; no new leak path.

**LOW**
3. **Byte-equivalence / FR19 baseline drift.**
   - Risk: threading a default gate accidentally changes autonomous behaviour.
   - Mitigation: resolver returns `[]` when unset; regression-parity test asserts unchanged autonomous run.

## 11. Rollback Plan

**Immediate (< 1 hour)**
- Triggers: gated run hangs/mis-exits, or autonomous parity test regresses.
- Steps: revert the task's commits (all changes are additive plumbing in 5 files + 1 doc); the reused gate subsystem is untouched, so revert fully restores today's behaviour.
- Validation: `npm run dogfood:cycle` green + `npm test`.

**Partial**
- Keep Phases 1-2 (real-pipeline config, self-contained) and revert only Phase 3 (dogfood wiring) if the headless `suspended` handling proves fiddly.

**Forward fix**
- For non-blocking issues (e.g. runbook wording, exit-code choice), fix forward — no revert needed.

**Rollback triggers**
- Critical: autonomous dogfood run no longer accepts / tears down as before.
- Non-critical: interactive prompt wording, exit-code value, doc phrasing.

---

## QA Testing Results

**QA Status**: PASS · **Quality Score**: 100/100 · **Gate Decision**: PASS (cycle 2; CONCERNS in cycle 1, CR-1 fixed)
**QA Engineer**: QA Engineer · **Testing Date**: 2026-07-05

### QA Report
- **Full Report**: [task.82.qa.1.hitl-pr-approval-config.md](./task.82.qa.1.hitl-pr-approval-config.md)
- **Gate File**: [task.82.gate.1.hitl-pr-approval-config.yml](./task.82.gate.1.hitl-pr-approval-config.yml)

### Test Coverage Summary
- **Tests Executed**: 1486 (all passing) · typecheck ✅ · lint ✅
- **Phases Verified**: 4/4
- **Critical Issues**: 0 HIGH, 1 MEDIUM (CR-1)
- **NFR Status**: Security PASS, Performance PASS, Reliability CONCERNS (CR-1), Maintainability PASS

### Key Findings
CR-1 (MEDIUM): a suspended (exit 4) dogfood run called `archiveAndAnalyse` although the runner emits no report — misleading output / stale-report reprocessing. **Fixed** (commit `7ecef90`) by guarding on `runnerCode === CYCLE_EXIT.suspended`. Cycle-2 re-review: gate **PASS** (100/100).

## Dev Agent Record

**Implemented:** 2026-07-05 · **Status:** Ready for Review

**Implementation summary:** All four phases landed as additive plumbing over the existing (unchanged)
approval-gate subsystem. A new shared `resolveApprovalGates()` resolver is the single source of gate
parsing for both drivers; the interactive `scripts/pipeline.ts` now answers `pre-finalise`/`on-halt`
suspends in-terminal; the dogfood cycle threads `--gates`/`--keep-branches` through env into the headless
runner, which handles a `suspended` terminal (exit `4`) and conditionally skips remote-branch teardown so a
gated run leaves its PR open. The runbook documents every knob and the pause-and-leave-open semantics.

**Approach / key decisions:**
- **Resolver import extension.** `resolve-approval-gates.ts` value-imports `approval-gates.ts`, so it uses
  the `.ts` extension (not the extensionless form) — matching the 226 existing runtime sibling imports in
  the strip-types-tested pipeline tree. Extensionless would fail `--experimental-strip-types` module
  resolution (confirmed: the spec red-flagged it, then went green after adding `.ts`).
- **Exit-code severity.** `CYCLE_EXIT.suspended = 4` breaks the old "severity == numeric value" invariant
  (4 must rank *below* 1). `mapCycleExits` now folds by an explicit `EXIT_SEVERITY` map
  (ok < suspended < regression < usage < precondition) so a sibling regression is never masked by a
  suspended run under `--kind all`.
- **Conditional teardown.** `teardownDogfood` gained a `keepBranches` param; `shouldKeepBranches(result)`
  returns true when the run suspended or `E2E_LIVE_KEEP_BRANCHES` is set. The local `docs/` fixture reset
  always runs (harmless clone hygiene). Autonomous parity preserved: env unset ⇒ `[]` ⇒ byte-identical.
- **on-halt** has no dedicated payload builder; `scripts/pipeline.ts` drives it generically
  (continue/abort/override → `approvalResumeSchema`), defaulting an unrecognised answer to the safe `abort`.

**Files changed:**
- `src/mastra/pipeline/gates/resolve-approval-gates.ts` *(new)* + `.spec.ts` *(new, 13 cases)*
- `scripts/pipeline.ts` — resolver wiring, `--gates` help text, `pre-finalise`/`on-halt` resume handlers
- `scripts/e2e/dogfood-cycle-core.ts` — `--gates`/`--keep-branches`, `CYCLE_EXIT.suspended`, severity fold
- `scripts/e2e/dogfood-cycle-core.spec.ts` — new-flag parse + suspended-severity cases
- `scripts/e2e/dogfood-cycle.ts` — env forwarding + exit-4 doc
- `scripts/e2e/run-e2e-live.ts` — pass gates, `suspended` branch (exit 4), conditional teardown
- `docs/runbooks/live-e2e-dogfood-run.md` — HITL knobs, exit 4, pause-and-leave-open narrative

**Testing results:** `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors; pre-existing warnings only) ·
`npm test` ✅ (full suite; resolver 13/13, dogfood-cycle-core 11/11). Live integration criteria (interactive
approve/deny; dogfood PR-open) are real-token manual checks — see the `[~]` Success Criteria note.

**Reused unchanged:** `finalise-step.ts`, `approval-gates.ts`, `approval-gate-step.ts`,
`approval-decision.ts`, `pre-finalise-payload.ts`, `dogfood-reset.ts`.

## QA / Next Steps

- QA report will land at `task.82.qa.1.hitl-pr-approval-config.md`.
- Bug reports (if any) at `task.82.bug.N.<name>.md`.
- Quality gate at `task.82.gate.1.hitl-pr-approval-config.yml` (co-located).
- **Next step is the user's call**: invoke `/develop-task docs/tasks/task.82.hitl-pr-approval-config/task.82.hitl-pr-approval-config.md` to implement. This skill does not implement.
