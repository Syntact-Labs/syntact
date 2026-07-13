---
id: task.4
title: "Documentation truth pass — registry, AGENTS.md, orphan steps, stale comments, template code"
type: task
category: documentation
priority: Medium
status: accepted
created: 2026-06-13
updated: 2026-06-14
completed_date: 2026-06-14
pr_number: 174
assignee: unassigned
estimated_effort_hours: 4
risk_level: low
epic: null
github_issue: 155
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.4, Phase 0)"
---

# Task 4: Documentation truth pass

**GitHub Issue**: [#155](https://github.com/Gamaroff/syntact/issues/155)
**Review**: ✅ All review recommendations from [`task.4.review.1.docs-truth-pass.md`](task.4.review.1.docs-truth-pass.md) (2026-06-13) and [`task.4.review.2.docs-truth-pass.md`](task.4.review.2.docs-truth-pass.md) (2026-06-14) implemented

> Detailed implementation guide: [task.4.plan.docs-truth-pass.md](task.4.plan.docs-truth-pass.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — findings **F4, F5, F6, F8-comment, F9** (Low–Medium), Phase 0.

## 1. Overview

**One-sentence description:** A single mechanical PR that makes the repo's documentation and composition root tell the truth — refresh the stale epic registry, correct the false "no test suite" claim, delete superseded orphan step files, fix a stale model-config comment, and gate the reference (weather) agent/scorer behind a dev-only flag.

**Scope:** Documentation and hygiene only. Five independent findings, each a small edit or deletion, landing in one PR. No pipeline behaviour, no agent logic, no state schema changes. The only runtime-touching change is moving `weatherAgent`/`weatherScorer` registration behind `process.env.ENABLE_REFERENCE_AGENTS` (default off) — additive and reversible.

**Key deliverables:**
1. `docs/development/epic-registry.md` Status column reconciled to each epic file's frontmatter (F4).
2. `AGENTS.md` corrected to state that `npm test` is a real runner; README verification procedure references it (F5).
3. The three superseded orphan steps deleted from `src/mastra/workflows/develop-story/steps/` (F6).
4. `src/mastra/agents/model-config.ts` header comment corrected (F8-comment).
5. `weatherAgent`/`weatherScorer` registration gated behind `ENABLE_REFERENCE_AGENTS` in `src/mastra/index.ts`; README documents the flag (F9).

**Expected outcome:** A new contributor reading the registry, `AGENTS.md`, `README.md`, and the composition root gets accurate information; `npm test` (the existing 660+-spec runner) stays green; no orphaned/dead source remains in the workflow steps directory; the production Studio surface no longer ships the weather template by default.

## 2. Motivation

**Current problems:**
1. **F4 — epic-registry badly stale.** `epic-registry.md` has stale statuses for epics 1–13: epics 1–5, 7–11, 13 show `📋 Planned` and epics 6 and 12 show `🔄 In Progress`, but the actual frontmatter for all 13 is done (1–6, 9–13 = `✅ Complete`; 7, 8 = `✅ Done`). **No epic is genuinely In Progress** — all of 1–13 are complete. Epics 14–15 (added 2026-06-13/14) are correctly `📋 Planned` in both frontmatter and registry. The registry normalises the `✅ Done` glyph (epics 7, 8) to `✅ Complete` for column consistency — the epic-file `Done`/`Complete` divergence is a separate future cleanup, out of scope here. Already flagged in `epic.13.review.2` and still unfixed — the registry actively misleads anyone using it as the project index.
2. **F5 — `AGENTS.md` lies about testing.** `AGENTS.md:28` states "There is no automated test suite — `npm test` is a stub." In fact `npm test` runs `node --experimental-strip-types --test "src/**/*.spec.ts"` over **56 spec files / 660+ assertions** and is the gate every recent task (task.2, task.3) relied on. The README verification procedure also omits `npm test` entirely.
3. **F6 — orphaned superseded steps on disk.** `develop-step.ts`, `qa-story-step.ts`, `qa-fix-step.ts` were replaced by the loop-body steps (Story 10.3 replaces `developStep`; Story 10.4 replaces `qaStoryStep`/`qaFixStep`). They are imported by nothing — dead code that invites accidental reuse and confuses readers.
4. **F8-comment — stale model-config comment.** `model-config.ts` header claims the chain is shared by "`weatherAgent` + the three develop-story agents". There are now ~13 develop-story agents on this chain — the comment understates the blast radius of any model change.
5. **F9 — template code in the production composition root.** `weatherAgent` and `weatherScorer` (Mastra starter template artifacts) are registered unconditionally in `src/mastra/index.ts`, shipping a toy agent on the production Studio surface alongside the real pipeline agents.

**Benefits of the solution:**
1. **Trustworthy project index** — the registry can again be used to answer "what's done?" without cross-checking every epic file.
2. **Correct onboarding** — `AGENTS.md`/README tell new contributors the real verification command, so `npm test` actually gets run pre-PR.
3. **Cleaner tree** — no dead step files masquerading as live wiring; git history preserves them if ever needed.
4. **Honest change-impact signal** — the model-config comment reflects that ~13 agents share the chain.
5. **Production hygiene** — the default Studio surface shows only real pipeline agents; the weather smoke test remains available on demand via the flag.

## 3. Technical Background

### Current state (verified 2026-06-13)

| Finding | Location | Current (wrong) | Truth |
| --- | --- | --- | --- |
| F4 | `docs/development/epic-registry.md:21–35` | Epics 1–5, 7–11, 13 = `📋 Planned`; 6, 12 = `🔄 In Progress`; 14, 15 = `📋 Planned` (correct) | Epics 1–13 frontmatter all done (1–6, 9–13 = `✅ Complete`; 7, 8 = `✅ Done` → normalise to `✅ Complete` in registry); 14, 15 = `📋 Planned` (no change). No epic is In Progress. Read each epic file's frontmatter — do not copy from this table |
| F5 | `AGENTS.md:28` | "no automated test suite — `npm test` is a stub" | `npm test` = `node --experimental-strip-types --test "src/**/*.spec.ts"` (56 specs, green) |
| F6 | `src/mastra/workflows/develop-story/steps/{develop-step,qa-story-step,qa-fix-step}.ts` | Present, imported by nothing (no `.spec.ts` exists for any) | Superseded by `develop-loop-body-step.ts` / `qa-loop-body-step.ts` |
| F8-comment | `src/mastra/agents/model-config.ts:4–5` | "`weatherAgent` + the three develop-story agents" | ~13 develop-story agents share the chain |
| F9 | `src/mastra/index.ts:8,23,31,49` | `weatherAgent`/`weatherScorer` unconditionally registered | Reference template; should be dev-flag gated |

### Target state (F9 — chosen approach: dev-only flag)

`weatherAgent`/`weatherScorer` registration is conditional on `process.env.ENABLE_REFERENCE_AGENTS`; `answerRelevancyScorer` (task.1's production deliverable) stays registered unconditionally:

```ts
// src/mastra/index.ts
const referenceAgents = process.env.ENABLE_REFERENCE_AGENTS ? { weatherAgent } : {};
const referenceScorers = process.env.ENABLE_REFERENCE_AGENTS ? { weatherScorer } : {};

export const mastra = new Mastra({
  agents: { ...referenceAgents, reviewAgent, developAgent, /* …pipeline agents… */ },
  workflows: { developStoryWorkflow },
  scorers: { ...referenceScorers, answerRelevancyScorer },
  // …storage / logger / observability / editor unchanged…
});
```

**Why dev-flag over delete (user-confirmed):** the README documents `weatherAgent` as the Studio-verifiable smoke test in 7 places, and task.1's `answerRelevancyScorer` is scoped to it. Deleting would cascade into a README rewrite and orphan a completed deliverable. Gating keeps the smoke test reachable (`ENABLE_REFERENCE_AGENTS=1 npm run dev`) while removing the template from the default surface — additive, reversible, no cascade.

## 4. Scope

**In scope:**
- ✅ F4: reconcile every `epic-registry.md` Status cell (epics **1–15**) to the corresponding epic file's frontmatter `status:` — epics 1–13 → `✅ Complete` (normalising the `✅ Done` glyph on epics 7, 8); epics 14, 15 → verify `📋 Planned` (already correct). Cells that change: epic 6 (🔄 In Progress → Complete), 7 (📋 Planned → Complete), 8 (📋 Planned → Complete), 12 (🔄 In Progress → Complete), and the remaining `📋 Planned` cells for 1–5, 9–11, 13.
- ✅ F4 (process note): add a header callout to `epic-registry.md` stating the Status column is a point-in-time snapshot — verify against epic frontmatter, normalise `✅ Done` → `✅ Complete`, durable fix is `task.10` (#161).
- ✅ F5: rewrite `AGENTS.md:28` to describe the real `npm test`; add `npm test` to the README verification procedure.
- ✅ F6: delete the three orphan step `.ts` files (no specs exist to delete).
- ✅ F8-comment: correct the `model-config.ts` header comment.
- ✅ F9: gate `weatherAgent`/`weatherScorer` behind `ENABLE_REFERENCE_AGENTS`; update README to note the flag for the smoke test.
- ✅ Update this plan's Status Tracker row (task.4 → Done) + Change Log on merge.

**Out of scope:**
- ❌ **F8-models** (per-role / env-overridable model *configuration*) — that is the separate **task.8**, a real architectural change. This task fixes only the stale *comment*.
- ❌ Deleting `weatherAgent`/`weatherScorer` or removing `answerRelevancyScorer` — gating only (user-confirmed).
- ❌ Registry *automation* (a script that keeps the registry fresh) — that is **task.10**; this task fixes the data once, by hand.
- ❌ CI / lint / typecheck wiring — **task.6**.
- ❌ Skill-bundle Q3 staleness (**task.5**, cross-repo) and any `src/mastra` behaviour change.

## 5. Breaking Changes

**None — additive and reversible.**

- F4/F5/F8-comment are pure documentation/comment edits — zero runtime effect.
- F6 deletes files imported by nothing; `npm test`, `npm run build`, and the workflow spine are unaffected (git history preserves the files).
- F9 is gated: with `ENABLE_REFERENCE_AGENTS` unset, the weather agent/scorer simply aren't registered (Studio shows the real agents only); with it set, behaviour is byte-identical to today. The `agents`/`scorers` registration stays *additive* (AGENTS.md convention) — no existing pipeline registration is altered or removed.
  - **Consumer note:** any external script or runbook hitting `POST /api/agents/weather-agent/generate` must now export `ENABLE_REFERENCE_AGENTS=1` first. Migration: the README smoke-test section is updated to state this explicitly (the only documented consumer).

## 6. Implementation Plan

> Detailed implementation guide: [task.4.plan.docs-truth-pass.md](task.4.plan.docs-truth-pass.md)

### Phase 1 — Documentation truth (F4, F5) (Risk: Low)

**Files:** `docs/development/epic-registry.md`, `AGENTS.md`, `README.md`

- [x] Reconcile `epic-registry.md` Status cells — read each epic file's frontmatter **before** writing, do not trust any summary table: epics 1–13 → `✅ Complete` (normalise epics 7, 8 `✅ Done` → `✅ Complete`); epics 14, 15 → verify `📋 Planned` (already correct). Cells to change: epic 6 (🔄 In Progress → Complete), epic 7 (📋 Planned → Complete), epic 8 (📋 Planned → Complete), epic 12 (🔄 In Progress → Complete), and all remaining 📋 Planned cells for 1–5, 9–11, 13. *(Re-verified live frontmatter 2026-06-14: matched the spec — no decay.)*
- [x] Rewrite `AGENTS.md:28` to describe the real `npm test` runner (56 specs, strip-types `node --test`).
- [x] Add an `npm test` step to the README "Verify the runtime" procedure (and to `AGENTS.md`'s pre-PR sequence).

### Phase 2 — Dead-code & comment hygiene (F6, F8-comment) (Risk: Low)

**Files:** `src/mastra/workflows/develop-story/steps/{develop-step,qa-story-step,qa-fix-step}.ts` (delete), `src/mastra/agents/model-config.ts`

- [x] Confirm zero importers one last time (`grep -rn "develop-step\|qa-story-step\|qa-fix-step" src --include='*.ts'`), then delete the three orphan step files. *(grep confirmed only the loop-body comment referenced them; `git rm` applied.)*
- [x] Fix the dangling prose reference in `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts:48` — change `"like develop-step.ts"` to `"like the prior state-driven steps"` (or similar) so the comment does not point at the deleted file.
- [x] Correct the `model-config.ts` header comment to reflect the shared chain spans all functional pipeline agents (~13), not "three".

### Phase 3 — Reference-agent gating (F9) (Risk: Low)

**Files:** `src/mastra/index.ts`, `README.md`

- [x] Gate `weatherAgent`/`weatherScorer` registration behind `process.env.ENABLE_REFERENCE_AGENTS`; keep `answerRelevancyScorer` unconditional. *(Used `Record<string, typeof weatherAgent/weatherScorer>` typed holders so the `? {…} : {}` ternary type-checks under Mastra's strict registration types.)*
- [x] Update README smoke-test section: prefix the procedure with `ENABLE_REFERENCE_AGENTS=1` and note the default surface omits the weather agent.
- [x] Update the composition-root comment block to mention the reference-agent flag.

### Phase 4 — Verify (Risk: Low)

- [x] `npm test` green (661 specs pass, 0 fail — same pass count as HEAD, no specs removed).
- [x] `npx tsc --noEmit` clean. *(Also `npm run build` green — composition root bundles with the gating.)*
- [~] `npm run dev` (default) → weather agent absent; `ENABLE_REFERENCE_AGENTS=1 npm run dev` → weather agent present. *(Documented manual step — requires a running server + Google API key; gating is type-checked + builds. Deferred to QA / manual smoke.)*

**Dependencies:** All phases independent; land in one PR. No cross-task dependency (task.6 will later lint this; not required here).

## 7. Files Summary

**Documentation:**
1. ✅ `docs/development/epic-registry.md` — MODIFY: Status column reconciliation (F4).
2. ✅ `AGENTS.md` — MODIFY: correct test-suite claim; add `npm test` to pre-PR steps (F5).
3. ✅ `README.md` — MODIFY: add `npm test` to verification; document `ENABLE_REFERENCE_AGENTS` for the smoke test (F5, F9).
4. ✅ `docs/development/pipeline-review-remediation-plan.md` — MODIFY (on merge): Status Tracker row + Change Log.

**Source (comment / registration only):**
5. ✅ `src/mastra/agents/model-config.ts` — MODIFY: header comment (F8-comment).
6. ✅ `src/mastra/index.ts` — MODIFY: gate reference agent/scorer behind env flag (F9).
7. ✅ `src/mastra/workflows/develop-story/steps/develop-loop-body-step.ts` — MODIFY: fix dangling "like develop-step.ts" prose reference after orphan deletion (F6).

**Deleted:**
8. ❌ `src/mastra/workflows/develop-story/steps/develop-step.ts` (F6).
9. ❌ `src/mastra/workflows/develop-story/steps/qa-story-step.ts` (F6).
10. ❌ `src/mastra/workflows/develop-story/steps/qa-fix-step.ts` (F6).

**Reference (read-only):**
11. Epic files under `docs/prd/**/epics/epic.{1-15}.*/epic.*.md` — frontmatter `status:` is the source of truth for F4.

## 8. Testing Strategy

**Unit tests:** No new specs (mechanical pass). Existing suite must stay green.
- Command: `npm test` (the repo's `node --experimental-strip-types --test "src/**/*.spec.ts"` runner) — expect the same pass count as HEAD minus nothing (the deleted orphan steps have no specs).
- `npx tsc --noEmit` — clean (the orphan-step deletion must not break any import; F9 gating must type-check).

**Integration / manual:**
- `npm run dev` with `ENABLE_REFERENCE_AGENTS` **unset** → `GET /api/agents` does **not** list `weather-agent`; pipeline agents listed.
- `ENABLE_REFERENCE_AGENTS=1 npm run dev` → `weather-agent` listed; README smoke test (`POST /api/agents/weather-agent/generate`) returns the synthetic response.

**Regression / consumer:**
- `grep -rn "weather-agent\|weatherAgent\|weatherScorer" src docs README.md AGENTS.md` after the change — every remaining reference is intentional (README behind the flag; comments).
- Confirm no source file imports the deleted steps.

## 9. Success Criteria

**FUNCTIONAL:**
- [x] `epic-registry.md` Status column matches every epic file's frontmatter `status:` (1–15; `✅ Done` normalised to `✅ Complete`).
- [x] `AGENTS.md` no longer claims a stub test suite; `npm test` is documented in both `AGENTS.md` and the README verification procedure.
- [x] The three orphan step files are deleted and nothing imports them.
- [x] `model-config.ts` comment accurately describes the shared chain's consumers.
- [x] Default `npm run dev` omits the weather agent/scorer; `ENABLE_REFERENCE_AGENTS=1` restores them. *(Gating implemented + type-checked + builds; live two-mode runtime smoke is the documented manual step.)*

**PERFORMANCE:**
- [x] No runtime perf impact (documentation + conditional registration only).

**CODE QUALITY:**
- [x] `npm test` green — same pass count as HEAD (661 pass / 0 fail; no specs removed; no behaviour changed).
- [x] `npx tsc --noEmit` clean.
- [x] No new `eslint-disable`; no dead imports introduced.

**MIGRATION:**
- [x] README documents the `ENABLE_REFERENCE_AGENTS` flag as the single migration step for the weather smoke test.
- [ ] This plan's Status Tracker row (task.4) → ✅ Done; Change Log appended on merge. *(Deferred — done on merge per task scope.)*

## 10. Risk Assessment

**LOW RISK:**
1. **Deleting a step that is actually referenced**
   - Risk: an import (or a dynamic Studio registration) on a deleted step breaks `build`/`test`.
   - Probability: Low (grep + Explore confirmed zero importers; no `.spec.ts` exists for any).
   - Impact: Medium (build break) — but caught immediately by `tsc --noEmit` + `npm test` in Phase 4.
   - Mitigation: re-grep right before deletion; run the full suite + typecheck after.
   - Rollback: `git checkout` the three files (history preserved).
2. **F9 gating hides the smoke test from someone who expects it**
   - Risk: a runbook/CI step invoking `weather-agent` fails after the flag lands.
   - Probability: Low (README is the only documented consumer; updated in the same PR).
   - Impact: Low (one env var to set).
   - Mitigation: update README smoke-test section in the same PR; call out the flag in the PR description.
   - Rollback: unset the conditional (or set `ENABLE_REFERENCE_AGENTS=1` in the environment).
3. **Registry reconciled to the wrong status**
   - Risk: copying a status without reading the actual epic frontmatter re-introduces drift.
   - Probability: Low.
   - Impact: Low (cosmetic, but it's the whole point of the task).
   - Mitigation: read each epic file's frontmatter `status:` before writing the cell (do not trust any summary table blindly). All of epics 1–13 are complete — **no epic is In Progress**; epics 7, 8 use the `✅ Done` glyph (normalise to `✅ Complete`); epics 14, 15 are `📋 Planned`.
   - Rollback: re-edit the file.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: `npm test` or `tsc --noEmit` regression after the orphan-step deletion; weather smoke test unreachable even with the flag set.
- Steps: `git checkout HEAD~1 -- <affected files>` (or revert the PR). The change is a single PR of independent edits — revert is clean.
- Validation: `npm test` + `tsc --noEmit` green; `ENABLE_REFERENCE_AGENTS=1 npm run dev` lists the weather agent.

**PARTIAL ROLLBACK (< 30 min):**
- When: only F9 gating is problematic.
- Steps: revert `index.ts` (and the README flag note) only; keep F4/F5/F6/F8-comment. Weather registration returns to unconditional.

**FORWARD FIX:**
- When: a single registry cell is wrong or README wording is off.
- Approach: patch the one cell / sentence forward — no revert needed.

**ROLLBACK TRIGGERS:**
- Critical: build/test/typecheck failure from the deletion or gating.
- Non-critical: registry wording, README phrasing, comment text — fix forward.

---

## Progress Tracking

- [x] Phase 1 — registry + AGENTS.md + README test claim (F4, F5)
- [x] Phase 2 — orphan-step deletion + model-config comment (F6, F8-comment)
- [x] Phase 3 — reference-agent gating + README flag note (F9)
- [x] Phase 4 — verify (`npm test`, `tsc --noEmit`; build green; dev two-mode smoke = documented manual step, needs running server + Google key)
- [ ] QA review (`/qa-task`) — gate decision
- [ ] DoD accepted (`/finalise`)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
- **QA Report**: `task.4.qa.1.docs-truth-pass.md`
- **Gate File**: `task.4.gate.1.docs-truth-pass.yml`
- **Gate Status**: ✅ PASS — **Quality Score**: 100/100

All Definition of Done criteria verified:

✅ **Success Criteria:** F4 (registry reconciled to live frontmatter), F5 (AGENTS.md/README test claim), F6 (orphan deletion), F8-comment (model-config), F9 (reference-agent gating) — all met.
✅ **Tests:** `npm test` 661/661 pass (0 fail); `npx tsc --noEmit` clean; `npm run build` successful.
✅ **PR:** #174 → develop.
✅ **Documentation:** epic-registry.md, AGENTS.md, README.md updated; `ENABLE_REFERENCE_AGENTS` migration documented.
✅ **Security:** PASS (additive composition-root change; no auth/crypto touched).
✅ **Reliability / Maintainability:** PASS (fully reversible; dead code removed; comments corrected).

**Deferred (non-blocking):** live two-mode `npm run dev` smoke (needs running server + Google API key).

**Task marked as ACCEPTED on:** 2026-06-14
**Detailed Verification Log:** See [task.4.dod.1.docs-truth-pass.md](./task.4.dod.1.docs-truth-pass.md).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-14
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.4.qa.1.docs-truth-pass.md](./task.4.qa.1.docs-truth-pass.md)
- **Gate File**: [task.4.gate.1.docs-truth-pass.yml](./task.4.gate.1.docs-truth-pass.yml)

### Test Coverage Summary
- **Tests Executed**: 661 (0 fail)
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues identified. All five findings verified against source-of-truth; tsc clean, full suite green, build successful. Only the live two-mode dev smoke remains as a documented manual step (non-blocking).

## QA Artifacts (created by QA)

- QA report: `task.4.qa.1.docs-truth-pass.md`
- Bug reports (if any): none
- Quality gate: `task.4.gate.1.docs-truth-pass.yml` (co-located in this directory)

## Next Steps

This skill produced documentation only. To implement, invoke
**`/develop-task docs/tasks/task.4.docs-truth-pass/task.4.docs-truth-pass.md`** as a separate step.
Given the mechanical, low-risk nature, this is a strong candidate for the pipeline's **lite mode** (or
direct `Edit` + `/commit-changes` per the remediation plan's "match ceremony to risk" guidance).

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-13 | Task created from remediation plan (F4, F5, F6, F8-comment, F9). F9 approach = dev-only `ENABLE_REFERENCE_AGENTS` flag (user-confirmed). Corrections vs plan: `npm test` is already a real runner (not a stub to add); the 3 orphan steps have no specs to delete. Effort 4h. |
| 2026-06-14 | `review.2`: F4 facts re-verified against live frontmatter. **No epic is In Progress** — epics 1–13 all complete (6 → Complete, 7 & 8 = `✅ Done`, 12 → Complete). Normalise `✅ Done` → `✅ Complete` in the registry (user-confirmed). Extended F4 scope to epics **1–15** (14, 15 added post-creation, correctly `📋 Planned`). Fixed stale "epic 7 = In Progress" claims in Motivation, Tech Background table, Phase 1, Risk #3, and this log. |
| 2026-06-14 | **Implemented (develop-task pipeline, run 1).** F4: 13 registry cells reconciled to live frontmatter (epics 1–13 → `✅ Complete`; 14–15 unchanged); header snapshot callout already present. F5: `AGENTS.md:28` stub claim replaced with the real `npm test` runner + `npm test` added to the pre-PR sequence and README verification table (now 6 steps). F6: deleted `develop-step.ts`, `qa-story-step.ts`, `qa-fix-step.ts` (`git rm`); fixed dangling `develop-loop-body-step.ts` comment. F8-comment: `model-config.ts` header now lists all ~13 pipeline agents + gated `weatherAgent`. F9: `weatherAgent`/`weatherScorer` gated behind `ENABLE_REFERENCE_AGENTS` (typed `Record` holders; spread keeps registration additive); `answerRelevancyScorer` unconditional; README documents the flag. Verify: `tsc --noEmit` clean, `npm test` 661/661 green, `npm run build` successful. Status → Ready for Review. |
</content>
</invoke>
