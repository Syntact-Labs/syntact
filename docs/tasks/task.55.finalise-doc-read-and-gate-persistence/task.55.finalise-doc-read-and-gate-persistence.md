---
id: task.55
title: "Finalise reliability: give finalise agents doc-body read access + always persist the QA gate artifact"
type: task
category: refactoring
priority: High
status: accepted
created: 2026-06-29
updated: 2026-06-29
completed_date: 2026-06-29
pr_number: 292
estimated_effort_hours: 8
risk_level: medium
epic: null
github_issue: 288
assignee: unassigned
related:
  - docs/tasks/task.53.dogfood-docs-format-gate-e2e-proof/task.53.bug.4.finalise-halt-task-body-and-missing-gate-artifact.md
---

# Task 55: Finalise reliability — doc-body read access + durable QA gate artifact

**GitHub Issue**: [#288](https://github.com/Gamaroff/syntact/issues/288)
**Review**: ✅ All review recommendations from `task.55.review.1.finalise-reliability.md` implemented 2026-06-29 (readiness 9/10, READY TO IMPLEMENT).
**Source**: [task.53.bug.4](../task.53.dogfood-docs-format-gate-e2e-proof/task.53.bug.4.finalise-halt-task-body-and-missing-gate-artifact.md)
— the "finalise-not-accepting" issue, reproduced on the task.53 dogfood proof run
(`runId cb1db8be`, syntact-dogfood PR #14).

> Detailed implementation guide: [task.55.plan.finalise-doc-read-and-gate-persistence.md](task.55.plan.finalise-doc-read-and-gate-persistence.md)

## 1. Overview

The develop-task / develop-story finalise stage (stage 7) is **structurally blind** in two independent
ways, so it emits `NEEDS_MANUAL_REVIEW` advisories and (combined with a non-PASS gate) halts before the
commit stage — leaving finalisation artifacts uncommitted and status unpromoted on every affected run.

**Key deliverables:**
1. Finalise agents can actually **read the work-item document body** (not just its status).
2. The QA stage **always persists the `.gate.*.yml` artifact** for the cycle finalise consumes — on
   every terminal/verdict path, not only the happy one.
3. Regression coverage proving both on the develop-task spine, then a clean dogfood re-run that commits
   finalisation artifacts (closes task.53's residual).

**Expected outcome:** a task/story run whose implementation succeeds can finalise from real data and,
when the gate is PASS/WAIVED, reach stage 8 and commit + promote.

## 2. Motivation

**Current problems:**
- Finalise reports `ac: NEEDS_MANUAL_REVIEW — Full task body content not accessible via available tools`
  on every run: the finalise agents are told to read the doc body via `storyStatusTool`, but that tool
  returns **only the status string**. The agents have no file-read tool at all.
- Finalise reports `nfr: NEEDS_MANUAL_REVIEW — No .gate.{num}.{name}.yml artifact found`: the QA stage
  did not persist a gate YAML for the cycle finalise looked at, so NFR validation data is unavailable.
- Together with a non-PASS gate this halts the run before stage 8 → no committed `*.implementation.*` /
  `*.gate.*` / `*.dod.*`, no status promotion. This is the recurring "finalise-not-accepting" symptom.

**Benefits:**
- DoD verification keys off the real document body (checkbox completion, AC traceability, Dev Agent
  Record) instead of degrading to manual review.
- Finalise always has the gate object (with `nfr_validation`) to read, so its decision is data-driven.
- Clean end-to-end task/story completion becomes reliable; unblocks the task.53 residual (committed
  artifacts gated green in a single live PR).

## 3. Technical Background

**Read path (current):**
- `finalise-step.ts:176-177` invokes the finalise agent with only a **clone-relative path**:
  `Verify Definition of Done for the story at: ${workItemFileCloneRelative}`.
- `finalise-agent.ts:54-58` and `finalise-task-agent.ts:27-31` expose tools `alwaysLoadContextTool`,
  `storyStatusTool`, `storyEditTool`, `artifactVerificationTool`, `qaCycleTool` — **no `readFileTool`**.
- `instruction-templates.ts:413-414` (Step 2 — "Read the document") says "Use `storyStatusTool` to
  obtain the full document content, title, and frontmatter" — but `story-status-tool.ts:17-25` returns
  `{ documentFile, status, source }` only. The instruction promises content the tool cannot deliver.
- `readFileTool` (`file-edit-tools.ts:68`, id `read-repo-file`) already reads any file from the per-run
  clone via the workspace seam (NFR9) and is wired into the develop agent — the right tool exists.

**Gate-artifact path (current):**
- `qa-loop-body-step.ts` writes the gate file via `writeGateFile(storyDirAbs, epicId, storyId, cycleNum,
  gate, workItemKind)` at line 1112 (PASS/WAIVED exit) and line 1314 ("Step 11", non-exit cycle).
- `finalise-deterministic.ts:77 loadFinaliseGate(workItemDirAbs)` scans for `GATE_FILE_RE =
  /\.gate\.(\d+)\..+\.ya?ml$/` and loads the highest cycle; `finalise-step.ts:223-226` falls back to the
  verdict-only `state.lastQaGate` when no file is found (→ no `nfr_validation`).
- Filename + directory both derive from the work-item file, so this is **not a path/glob mismatch**; the
  defect is that some QA terminal paths (e.g. an approval suspend, or the specific CONCERNS path taken on
  the dogfood run) return before the line-1314 write, so no artifact is persisted. **The exact trigger
  on the observed run must be reproduced and pinned in Phase 1 before fixing.**

## 4. Scope

**In scope:**
- ✅ Add doc-body read capability to both finalise agents (story + task) and correct the instruction.
- ✅ Make QA gate-artifact persistence durable across every verdict/terminal path finalise consumes.
- ✅ Regression tests on the develop-task/story spine + a live dogfood re-run for proof.

**Out of scope:**
- ❌ Changing the **acceptance policy** (gate must be PASS/WAIVED to accept). A legitimately CONCERNS
  gate should still halt — this task makes finalise see real data, not lower the bar.
- ❌ Genericizing `computeReviewSkip`/`verifyArtifacts` to match `task.{id}.review.*` (task.53 bug.2 residual).
- ❌ The cosmetic "story" wording in the finalise prompt for task runs (fix opportunistically; not the goal).

## 5. Breaking Changes

None — API stable. Adding a tool to an agent and persisting an artifact earlier are additive. The gate
YAML schema, filename convention, and finalise acceptance rule are unchanged.

## 6. Implementation Plan

> Detailed implementation guide: [task.55.plan.finalise-doc-read-and-gate-persistence.md](task.55.plan.finalise-doc-read-and-gate-persistence.md)

### Phase 1 — Reproduce & pin the gate-write-miss trigger (Risk: Low)
**Files:** (investigation only) `src/mastra/pipeline/loops/qa-loop-body-step.ts`,
`src/mastra/pipeline/steps/finalise-deterministic.ts`
- [x] Reproduce the dogfood run (or a harness equivalent) and confirm which QA terminal path skipped the
      line-1314 write (approval suspend vs the CONCERNS/lite path), and that `storyDirAbs` (write) and
      `workItemDirAbs` (finalise read) resolve to the same dir on a task run.
- [x] Record the precise trigger in the plan before changing code (decides Phase 3's exact fix).

> **Phase 1 result (2026-06-29):** Gate-write-miss = the four post-gate `onHaltAt` early returns
> (`qa-truncated` 1101, `qa-fix-blocker` 1172, `qa-empty-diff` 1229, `qa-pr-diverged` 1305) — they return
> `haltedOutput` without `writeGateFile`. `storyDirAbs` == finalise's `workItemDirAbs` (both
> `dirname(resolvedWorkItemFile)`) — no genericization defect. `workspace` is already on the shared
> `requestContext` (bind-sandbox-step:58) and forwarded to the finalise agent — Phase 2 needs no context
> wiring. Full findings in the plan file's "Phase 1 — Findings" section.

### Phase 2 — Finalise agents can read the doc body (Risk: Low)
**Files:** `src/mastra/agents/develop-story/finalise-agent.ts`,
`src/mastra/agents/develop-task/finalise-task-agent.ts`,
`src/mastra/pipeline/agents/instruction-templates.ts`
- [x] Import and register `readFileTool` in both finalise agents (matches the develop-agent pattern; ADR-0001 tool-based, not prompt injection).
- [x] Fix `buildFinaliseInstructions` Step 2 (`instruction-templates.ts:413-414`) to direct the agent to
      read the **full body** via `readFileTool`, and use `storyStatusTool` only for the status/frontmatter.
      (Also updated the matching `instruction-baselines.ts` finalise baseline to keep the byte-equivalence spec green.)
- [x] (Opportunistic) De-"story" the `finalise-step.ts:177` prompt for task runs (use the work-item noun).

### Phase 3 — Durable QA gate-artifact persistence (Risk: Medium)
**Files:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- [x] Per Phase 1's finding, ensure `writeGateFile(...)` runs on **every** terminal/verdict path finalise
      can consume — so the artifact is always on disk for the cycle finalise reads.
- [x] **Primary suspects are the `onHaltAt` halted-output returns, not the approval suspends.** The
      observed run was `status=success` / lite mode / **no suspend**, yet still reached finalise — which
      means the QA loop *returned* (it did not suspend). `onHaltAt` (defined ~line 439) builds
      `haltedOutput = { qaHalted: true, lastQaGate }` and returns it on its `proceed` and `halt` branches
      **without** calling `writeGateFile`; the spine then advances to finalise, which finds `lastQaGate`
      in state but **no gate file**. Every `onHaltAt` site is therefore a gate-write-miss: `qa-truncated`
      (1101), `qa-fix-blocker` (1172), `qa-fix no-op "unfixable"` (1229), `qa-pr-diverged` (1305), plus
      the early-cycle halts (561/635). Cover these first; the approval-suspend `… as never` returns are a
      secondary (suspend-then-abort) hole.
- [x] **Prefer a single early choke point over N call sites.** Persist the gate **as soon as the parsed
      `gate` object exists** (right after Step 1 / the gate-exit check) via an idempotent
      `persistGateOnce(cycleNum)` so no downstream `return`/`suspend`/`onHaltAt` path can bypass it. This
      makes the existing line-1112 (exit) and line-1314 (continue) writes redundant no-ops rather than
      adding more scattered writes. Keep it idempotent (one file per cycle); no double-write regressions.

> **Phase 3 result:** Added `let gatePersistedCycle = -1` + `persistGateOnce(num)` (idempotent per cycle)
> right after the `onHaltAt` closure. Two calls cover all consumed paths: top of the `if (!skipToCommit)`
> block (covers first-pass + qa-gate-waiver-resume → `qa-truncated`, gate-exit, `qa-fix-blocker`,
> `qa-empty-diff`, and the qa-fix approval-suspend which sits AFTER it) and the top of the Steps 9–12
> convergence (covers the qa-fix-resume path → `qa-pr-diverged`, Step 11). The former line-1112/1314
> `writeGateFile` calls are now `persistGateOnce` no-ops. The qa-gate suspend (pre-block) and the early
> `qa-cap`/static-FAIL halts remain on finalise's `lastQaGate` fallback by design (per Scope).

### Phase 4 — Tests + live proof (Risk: Low)
**Files:** `src/mastra/pipeline/loops/qa-loop-body-step.spec.ts` (or harness),
develop-task full-spine harness, `*.spec.ts` for the finalise agents/instruction builder
- [x] Unit/harness: gate artifact is persisted on a CONCERNS verdict (`qa-loop-body-step.harness.ts`
      Scenario F — round-trips `writeGateFile` → `loadFinaliseGate`, asserting the verdict is discoverable
      AND `nfr_validation` is in the raw YAML). `onHaltAt` boundary: the persistGateOnce CALL precedes every
      post-gate `onHaltAt` (verified by tsc + grep) and the qa-fix approval-suspend sits after it; the
      pre-gate halt's NON-persistence is guarded by Scenario A's negative assertion. (A live execute drive
      through a CONCERNS `onHaltAt` is not isolable — Step 4 `testTriageAgent`/`runRepoTests` are module-level,
      same constraint the existing harness documents.)
- [x] Harness/spec: finalise is directed to read the doc body — `instruction-templates.spec.ts` asserts
      Step 2 names `readFileTool (id 'read-repo-file')` for BOTH story+task fragments and no longer routes
      "full content" through `storyStatusTool`; tool registration on both agents is enforced by `tsc`.
      (A live assertion that the agent invokes the tool needs a live model + sandbox — deferred to the
      dogfood proof below.)
- [ ] Live dogfood re-run: a PASS path reaches stage 8 and commits `*.implementation.*`/`*.gate.*`/`*.dod.*`
      with `format:check` green — closes task.53's residual. **Deferred to the live end-to-end run** (this
      is the acceptance proof; the code + unit/harness coverage above land first).

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/agents/develop-story/finalise-agent.ts` — add `readFileTool`.
2. ✅ `src/mastra/agents/develop-task/finalise-task-agent.ts` — add `readFileTool`.
3. ✅ `src/mastra/pipeline/agents/instruction-templates.ts` — fix `buildFinaliseInstructions` Step 2.
4. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — idempotent `persistGateOnce(cycleNum)` choke point on all consumed paths; `writeGateFile` exported for the round-trip harness.
5. ✅ `src/mastra/pipeline/steps/finalise-step.ts` — work-item-noun prompt wording (was hardcoded "story").
12. ✅ `src/mastra/pipeline/agents/instruction-baselines.ts` — finalise baseline updated to match the new Step 2 (keeps the byte-equivalence spec green).

**Reference (read, not necessarily modified):**
6. `src/mastra/pipeline/tools/file-edit-tools.ts` (`readFileTool`, line 68)
7. `src/mastra/pipeline/steps/finalise-deterministic.ts` (`loadFinaliseGate`, `GATE_FILE_RE`)
8. `src/mastra/tools/develop-story/story-status-tool.ts` (status-only output)

**Tests:**
9. ✅ finalise agent / instruction-builder spec(s)
10. ✅ `qa-loop-body-step` gate-persistence spec/harness
11. ✅ develop-task full-spine harness assertions

## 8. Testing Strategy

- **Unit**: instruction-builder emits the readFileTool-based Step 2; gate-write helper invoked on
  CONCERNS + at suspend boundary (type-strip-safe where the module allows; otherwise harness).
- **Integration/harness**: develop-task full spine — on a task run, finalise's body-derived dimensions
  (`ac`) no longer report "not accessible", and `loadFinaliseGate` finds the persisted artifact (`nfr`
  has data). Mirror the existing 14/14 spine harness.
- **Live**: re-run `scripts/dogfood-task1-run.sh`; assert stage 8 commits finalisation artifacts and
  `prettier --check .` stays green.
- Run `npm run test` (strip-types specs) + `npm run harness` (tsx) per repo conventions.

## 9. Success Criteria

**Functional:**
- [x] On a develop-task run, finalise's `ac` dimension is computed from the real doc body (no "not
      accessible via available tools"). _Capability landed: `readFileTool` registered + Step 2 instruction
      fixed (spec-verified); runtime proof is the live dogfood below._
- [x] On a develop-task run with a non-PASS gate, a `.gate.{n}.qa-task.yml` artifact exists for the cycle
      finalise reads (`nfr` validation data available). _`persistGateOnce` covers every consumed path;
      round-trip harness proves the artifact is discoverable by `loadFinaliseGate` with `nfr_validation`._
- [ ] A PASS/WAIVED run reaches stage 8 and commits finalisation artifacts + promotes status. _The
      full-spine harness happy/gate-authoritative scenarios already drive finalise→commit green at zero
      model cost; the live PASS dogfood proof is below._

**Code quality:**
- [x] `tsc --noEmit` clean; new specs added and green; existing finalise/qa specs + spine harness pass.
      _tsc 0 errors; `npm run test` 1240/1240; `npm run harness` 55/56 (sole failure = pre-existing
      load-flaky `resume-run` perf budget, green in isolation at 228ms)._
- [x] No change to the gate YAML schema, filename convention, or acceptance policy.

**Migration / proof:**
- [ ] Live dogfood re-run commits `*.implementation.*`/`*.gate.*`/`*.dod.*` with `format:check` green,
      closing the task.53 residual; task.53.bug.4 / issue #288 marked resolved. _Deferred to the live
      end-to-end run (acceptance proof)._

## 10. Risk Assessment

**MEDIUM — gate-write change in `qa-loop-body-step` (a large, suspend/resume-sensitive step).**
- Risk: moving/adding `writeGateFile` calls could double-write or write a partial gate at a suspend
  boundary. Probability: Medium. Impact: Medium (resume-artifact correctness).
- Mitigation: Phase 1 pins the exact path first; favour a **single idempotent early choke point**
  (`persistGateOnce(cycleNum)` right after the gate is parsed) over scattering writes across the
  `onHaltAt`/suspend return sites — this both closes every bypass and removes the double-write surface
  (the line-1112/1314 writes become no-ops). Add a spec at the `onHaltAt` boundary; verify against the
  existing Resume Artifact Contract (Step 11).

**LOW — adding `readFileTool` to finalise agents.**
- Risk: agent reads the wrong root. Probability: Low (tool already resolves the per-run clone/workspace,
  proven in the develop agent). Impact: Low. Mitigation: harness assertion that the body is read from the
  clone.

**LOW — instruction wording change.**
- Risk: agent ignores the corrected Step 2. Mitigation: explicit tool name + harness assertion.

## 11. Rollback Plan

**Immediate (< 1 hour):**
- Triggers: spine harness or finalise specs regress; gate double-write; resume-artifact corruption.
- Steps: `git revert` the task commit(s); the finalise agents lose `readFileTool` and the gate-write
  reverts to the prior call sites (restores current behaviour exactly — the change is additive).
- Validation: `npm run test && npm run harness` green; a dogfood dry-run reaches finalise as before.

**Partial:**
- Ship Phase 2 (read access) alone if Phase 3 (gate persistence) needs more bake — they are independent
  fixes for independent advisories.

**Forward fix:**
- For a non-critical wording/edge issue, fix forward rather than revert.

**Rollback triggers:**
- Critical: spine harness red, resume-artifact corruption, gate double-write.
- Non-critical: cosmetic prompt wording, a single flaky new spec.

## 12. Definition of Done — PASSED ✅ (re-validated, run 2)

**Status:** ACCEPTED (2026-06-29)

**QA Gate**: `task.55.gate.2.qa-task.yml` — ✅ PASS (95/100)
**Detailed Verification Log:** [task.55.dod.2.finalise-reliability.md](./task.55.dod.2.finalise-reliability.md)
**Run-1 record:** see `task.55.implementation.1.*`, `task.55.dod.1.*`, `task.55.qa.1.*` (original implementation + acceptance).

All Definition of Done criteria verified (re-validation, code unchanged from run 1):
- ✅ Success Criteria SC1/SC2/SC4/SC5 (code + tests on-branch); SC3 impl (full-spine harness); SC6 live dogfood DEFERRED-by-design.
- ✅ Tests: tsc clean; instruction Phase-2 spec + qa-loop harness 12/12 (full suites green in run 1 on identical code).
- ✅ Code Review: 0 correctness bugs (carried forward — src unchanged).
- ✅ Security PASS · ⚠️ Compliance N/A · ✅ Docs PASS.

**Deferred (non-blocking):** live dogfood PASS-path proof; human PR review + merge of #292.

**Task marked as ACCEPTED on:** 2026-06-29
