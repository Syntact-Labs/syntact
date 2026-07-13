---
id: task.43
title: "Finalise stage must promote the work item to accepted and emit a DoD artifact"
status: accepted
category: bugfix
priority: Critical
created: 2026-06-26
updated: 2026-06-26
completed_date: 2026-06-26
pr_number: 260
estimated_effort_hours: 6
risk_level: medium
epic: null
assignee: unassigned
depends_on: null
github_issue: 259
---

# Task 43 — Finalise must accept the item and emit a DoD artifact

> **Source:** FIX-2 from the task.39 controlled dogfood run.
> **GitHub Issue**: [#259](https://github.com/Gamaroff/syntact/issues/259)
> **Review**: ✅ Recommendations from `task.43.review.1.finalise-accept-and-dod-fix.md` (review #1) and `task.43.review.2.finalise-accept-and-dod-fix.md` (review #2 — deterministic helpers + diagnosis fix) implemented 2026-06-26.

## 1. Overview

In the task.39 live run the workflow reported `status=success`, but the dogfood `task.1` document was left at `status: "In Progress"` (not `accepted`), `updated` was not bumped, and **no DoD/sprint-review artifact** was written. The finalise stage's acceptance promotion is not taking effect (or not being committed/pushed), and `status=success` does not require acceptance. Make finalise actually promote the item to `accepted` (frontmatter + body), emit a DoD summary, and reconcile the terminal success contract so "success" implies acceptance.

## 2. Motivation

- A pipeline that reports success but leaves every item un-accepted produces no usable end state — the whole point of the run (item → accepted, PR with DoD evidence) is missing.
- Over an unattended sweep, every item would land stuck `In Progress` with no DoD trail.

## 3. Technical Background

- Finalise stage: `src/mastra/pipeline/steps/finalise-step.ts` (Stage 7), wired with `finaliseTaskAgent` via `src/mastra/pipelines/develop-task/task-descriptor.ts:56`.
- Compare against the skill-side `/finalise` contract: writes `*.dod.{N}.*.md`, sets `status: accepted` + `completed_date`, posts DoD body to PR, closes tracker issue.

**Confirmed root cause** (verified in code during review #1 — supersedes the earlier "investigate (a)/(b)/(c)" framing):
1. **Agent-owned, non-deterministic write.** `finaliseTaskAgent` holds `storyStatusTool` + `storyEditTool` and is *instructed* to write `status: accepted` itself (`finalise-task-agent.ts:26-32`). This is a non-deterministic LLM tool-call that evidently did not fire (or did not persist/commit) in the task.39 run. Per ADR 0001 this is a misplaced side-effect — stage wiring should own it, not the agent.
2. **Step never verifies acceptance.** `finalise-step.ts:197` returns `{ ok: true, finalise: out }` whenever `out.blocker.halted` is false; `out.accepted` (present in `finaliseOutputSchema`, `finalise-output.ts:32`) is **ignored** — so `success` is reported even when acceptance never happened.
3. **No DoD artifact is written, and `out.dodBody`/`out.accepted` are never read.** The step builds a **hardcoded** stub comment string at `finalise-step.ts:193` (`✅ Definition of Done verified — accepted.${prUrl…}`) and passes it to `wireFinalised(...)` (`finalise-step.ts:194`). The agent's `out.dodBody` (nullable) **and** `out.accepted` are produced by `finaliseTaskAgent` but **never referenced anywhere** in `src/mastra/pipeline*` — confirmed by grep in review #2. No `*.dod.*.md` file is written by any component.
4. **Deterministic helpers already exist but are unused.** `src/mastra/agents/shared/finalise-output.ts` exports `evaluateAcceptance(dimensions, gate)` (the FR10 acceptance matrix) and `buildDodBody(dimensions, gate, title, prNumber)` (full markdown DoD table with the `<!-- finalise-canonical-summary -->` marker), both unit-tested in `finalise-output.spec.ts`. Neither is **called** in production — they are only *described in prose to the agent* (`instruction-templates.ts:442`, `instruction-baselines.ts:324`). The fix should call them directly in the step rather than trust the agent to replicate them.

## 4. Scope

**In scope.** Finalise must: set the item's `status` to the accepted value (frontmatter + body) and persist it; write a DoD artifact in the item dir; ensure the promotion commit is included in the pushed branch; make `status=success` contingent on acceptance (or add a distinct terminal reason when acceptance fails).

**Out of scope.** Tracker board/issue transitions if handled elsewhere (verify but don't duplicate); commit-staging scope (task.42) — coordinate but keep separate.

## 5. Breaking Changes

The terminal contract tightens: a run that previously returned `success` without acceptance will now either accept or return a non-success/explicit terminal reason. Update harness expectations (task.37) accordingly.

## 6. Implementation Plan

### Phase 1 — Diagnose (Risk: Low)
- [x] Trace the finalise stage in a harness run; confirm where promotion/DoD emission is lost. **Confirmed:** `finalise-step.ts` accept path built a hardcoded stub comment, never wrote a DoD artifact, never promoted status (relied on the agent's non-deterministic tool-call), and returned `{ ok: true }` ignoring `out.accepted` — so `success`/`completed` (set unconditionally by Stage-8 commit) never required acceptance.

### Phase 2 — Fix, stage-side / deterministic (Risk: Medium)

> **Decision (review #1, refined in review #2):** the status promotion and DoD-artifact write become **deterministic side-effects owned by the finalise STEP**, not the agent (ADR 0001). Review #2: gate and DoD-body are computed by **calling the existing unit-tested helpers** `evaluateAcceptance()` / `buildDodBody()` from `finalise-output.ts` directly in the step — **not** by reading the agent's `out.accepted` / `out.dodBody` (which the step has always ignored and which merely replicate those helpers in LLM prose).

- [x] **Confirm helper inputs are in step scope.** All confirmed available on the accept path: `out.dimensions` (agent output), the QA `gate` (loaded from the co-located gate file via the new `loadFinaliseGate`, falling back to `state.lastQaGate`), the title (`extractTitle` from the doc frontmatter), and `prNumber` (`extractPrNumber` from `state.prUrl`).
- [x] **Gate `success` on acceptance (deterministic).** The step computes `evaluateAcceptance(out.dimensions, gate)`; when `accepted === false` it sets the **distinct** terminal reason `non-acceptance` (new enum value in `pipeline-state.ts`) and `bail()`s so the unconditional `.then(commitStep)` (which would overwrite the reason with `completed`) never fires. `out.accepted` is logged as a cross-check only.
- [x] **Promote status in the step.** On the accept path the step calls `applyStoryEdits` directly with `promoteTo: { frontmatter: 'accepted', body: 'Accepted' }` + `frontmatterFields: { completed_date, updated, pr_number? }` — deterministic, not reliant on the agent's tool-call.
- [x] **Write the DoD artifact in the step.** Body computed via `buildDodBody(out.dimensions, gate, title, prNumber)`; written as `task.{id}.dod.{N}.{name}.md` in the item dir (path resolved by the new `resolveDodArtifact` + `buildWorkItemStem`/`deriveDodSlug`, mirroring `task-artifact-naming` conventions). The **same string** replaces the hardcoded comment stub passed to `wireFinalised`, so the PR comment and artifact are byte-identical. (`out.dodBody` is not used — every helper input is available.)
- [x] **Re-read to verify.** After writing, the step re-reads the doc (`isStatusAccepted`) and returns a blocking outcome if the frontmatter is not `accepted`.
- [x] **Idempotent on re-entry.** `applyStoryEdits` rewrites the same status/fields; `resolveDodArtifact` REUSES the highest existing `*.dod.N.*` (overwrite in place — no duplicate). Unit-tested in `finalise-deterministic.spec.ts`.
- [x] **Commit scope.** The DoD artifact + doc change live inside the work-item dir, which Stage-8 `stageChanges` includes (`scope = [state.workItemDir, ...lastFilesModified]`). Confirmed by the harness happy-path assertion reading both from the **pushed** branch.
- [x] **Agent tools.** **Decision: RETAIN** `storyStatusTool`/`storyEditTool` on `finaliseTaskAgent` and the develop-story `finaliseAgent` as a no-op fallback. The step now owns the writes deterministically, so the agent tools are redundant; removing them is a larger, separate agent-surface change (more regression risk across shared instruction templates) and the task explicitly permits the retain-as-fallback option. Re-runs are idempotent, so an agent that also writes `accepted` is harmless.

### Phase 3 — Verify (Risk: Low)
- [x] Harness asserts: post-run, item `status == accepted`, `*.dod.*` exists on the branch, promotion is in the pushed commit. **Done** — `develop-task-fullspine.harness.ts` happy path now reads the pushed branch from the bare origin and asserts all three; a new "terminal contract" test asserts a non-accepted DoD bails with `terminalReason: non-acceptance` and never commits.
- [ ] Re-run the task.39 controlled item; confirm the dogfood `task.1` reaches `accepted` with a DoD artifact. **DEFERRED** — live (paid) dogfood acceptance check; not run in this deterministic pipeline pass. The zero-cost full-spine harness above is the automated equivalent and is green. See Deferred Work.

## 7. Files Summary

**Modified:**
- `src/mastra/pipeline/steps/finalise-step.ts` — deterministic accept path: load gate → `evaluateAcceptance` (bail with `non-acceptance` when not accepted) → `applyStoryEdits` status promotion → `buildDodBody` + write DoD artifact → re-read verify; the DoD body now replaces the hardcoded comment stub passed to `wireFinalised`.
- `src/mastra/pipeline/state/pipeline-state.ts` — added `non-acceptance` to the `terminalReason` enum (additive, CR2-safe).
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` — happy path asserts `status: accepted` + DoD artifact + promotion on the pushed branch; new "terminal contract" test for the non-acceptance bail; `buildStubDescriptor` gains a `finaliseOut` override.

**Added:**
- `src/mastra/pipeline/steps/finalise-deterministic.ts` — pure, strip-types-loadable helpers: `loadFinaliseGate`/`parseGateYaml` (work-item-agnostic gate read), `resolveDodArtifact`/`buildWorkItemStem`/`deriveDodSlug` (idempotent DoD naming), `extractTitle`/`extractPrNumber`/`isStatusAccepted`.
- `src/mastra/pipeline/steps/finalise-deterministic.spec.ts` — 13 unit tests.

**Used (called directly, not modified):**
- `src/mastra/agents/shared/finalise-output.ts` — `evaluateAcceptance()` / `buildDodBody()` (both already unit-tested in `finalise-output.spec.ts`).
- `src/mastra/tools/develop-story/story-edit.ts` — `applyStoryEdits()` for deterministic status promotion.

**Unchanged (decision recorded):** `finalise-task-agent.ts` / `finalise-agent.ts` — `storyStatusTool`/`storyEditTool` retained as no-op fallback (see Phase 2).

## 8. Testing Strategy

Deterministic harness asserting acceptance + DoD artifact + commit inclusion; live re-run as acceptance check.

## 9. Success Criteria

- [x] After a successful run, the item's `status` is the accepted value (frontmatter + body), persisted and pushed. *(harness asserts on the pushed branch)*
- [x] A DoD artifact is written in the item directory and included in the PR. *(harness asserts the DoD file with canonical marker on the pushed branch)*
- [x] `status=success` implies acceptance; non-acceptance yields a distinct terminal reason. *(`non-acceptance` terminal reason + `bail()`; harness "terminal contract" test)*
- [x] task.37 harness updated + green. *(11/11 full-spine harness tests pass)*
- [ ] Re-run of the task.39 item ends with `task.1` accepted + DoD. **DEFERRED** — live paid dogfood check; the deterministic harness is the automated equivalent and is green (see Deferred Work).

## Deferred Work

- **Live task.39 dogfood re-run** (Phase 3 / Success Criterion 5): a live model run against the controlled dogfood item was not executed in this deterministic pipeline pass. The zero-cost full-spine harness asserts the same end state (item `accepted` + DoD artifact + promotion in the pushed commit) and is green. Recommend a manual `/develop-task`-style live re-run as a final acceptance gate before relying on unattended sweeps.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 4/5 FULL; criterion 5 (live task.39 re-run) deferred-by-design with a green automated equivalent (full-spine harness)
✅ **Tests:** 1139 unit + 11 full-spine harness tests pass; `tsc --noEmit` clean; `biome lint` clean
✅ **PR:** #260 → develop (commit f38f835)
✅ **Security Review:** PASS — no secrets, no auth/crypto surface, file IO confined to the work-item dir
✅ **Compliance Review:** PASS / N/A — internal pipeline change, no public surface
✅ **Documentation:** Task doc, inline comments, and 13 unit tests document the deterministic behaviour
✅ **QA Gate:** PASS (100/100) — `task.43.gate.1.finalise-accept-and-dod-fix.yml`

**Detailed Verification Log:** See [task.43.dod.1.finalise-accept-and-dod-fix.md](./task.43.dod.1.finalise-accept-and-dod-fix.md).

**Task marked as ACCEPTED on:** 2026-06-26

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-26
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.43.qa.1.finalise-accept-and-dod-fix.md](./task.43.qa.1.finalise-accept-and-dod-fix.md)
- **Gate File**: [task.43.gate.1.finalise-accept-and-dod-fix.yml](./task.43.gate.1.finalise-accept-and-dod-fix.yml)

### Test Coverage Summary
- **Tests Executed**: 1139 unit + 11 full-spine harness (all pass); tsc + biome clean
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues. Diff review found 0 real correctness bugs (1 false-positive "missing await" — `applyStoryEdits` is synchronous) and 2 advisory cleanups. Success Criterion 5 (live task.39 re-run) deferred with a green automated equivalent.

## 10. Risk Assessment

**MEDIUM** — changing the terminal contract can break existing harness assertions. Mitigation: update task.37 in the same PR; keep the new terminal reason explicit.

## 11. Rollback Plan

Revert the finalise change + harness expectations. No schema impact.
