---
id: task.21
title: "Align /develop-story skill ↔ workflow: Execution Surfaces section + Phase-0 dedup note (mirror task.16)"
type: task
category: tooling
priority: Medium
status: completed
created: 2026-06-20
updated: 2026-06-20
assignee: unassigned
estimated_effort_hours: 3
risk_level: low
epic: null
source-plan: "develop-story workflow ↔ /develop-story skill alignment review (mirror of the task.16 evaluation applied to the story surface); siblings: tasks 22–23"
---

# Task 21: Align /develop-story skill ↔ workflow — Execution Surfaces + Phase-0 dedup note

> **Status (2026-06-20)**: ✅ **COMPLETE — already implemented before this task was filed.** Review
> `task.21.review.1.already-implemented.md` confirmed all deliverables shipped in commit `4b08445`
> (`docs(develop-story): add Execution Surfaces section + Phase-0 dedup note`), which precedes the
> commit that registered this task. No implementation work remained. See the review report for the
> full claim-by-claim verification.

> Source: the develop-story counterpart of the develop-task ↔ skill alignment review that produced
> tasks 14–20. Task 16 added an **"Execution Surfaces"** section and a **Phase-0 dedup note** to the
> `/develop-task` `SKILL.md`; this task ports the same two documentation closures to `/develop-story`,
> which never received them. The shared pipeline factory already references a develop-story "Execution
> Surfaces" section that does not yet exist (`create-develop-pipeline.ts:69`).

## 1. Overview

**One-sentence description:** Bring `.agents/skills/develop-story/SKILL.md` to parity with
`.agents/skills/develop-task/SKILL.md` by adding the two alignment artifacts task.16 added on the task
side — an **"Execution Surfaces"** section (skill orchestrator vs the Mastra `developStoryWorkflow` +
the four opt-in approval gates) and the **Phase-0 dedup note** that forbids re-documenting the shared
step-0 dispatch logic.

**Scope:** Documentation only, on the develop-story skill. No behaviour change, no workflow-code change.
The two items task.16 also did on the task side that are **already done** for develop-story are
explicitly out of scope (see §4): the status-vocabulary reconciliation test and the factory `@see`
pointer.

**Key deliverables:**

1. An "Execution Surfaces" section in `develop-story/SKILL.md` documenting both surfaces, the four
   approval gates (`review-clarifications`, `qa-clarifications`, `pre-finalise`, `on-halt`), their
   default-off autonomous semantics, and the inactive-`on-halt` HALT-artifact difference.
2. The Phase-0 dedup note ("do not duplicate the dispatch logic here — modifications belong in
   `references/develop-pipeline-step-0-resolve-and-prepare.md`").
3. Cross-repo release + re-vendor per the established agent-skills process.

**Expected outcome:** A reader of `develop-story/SKILL.md` learns the programmatic surface and its gates
exist (closing the promise the factory JSDoc already makes), and the Phase-0 reference becomes the single
documented home for the dispatch logic — exactly as on the task side.

## 2. Motivation

### Current problems

1. **No "Execution Surfaces" section (the task side has one).** `develop-task/SKILL.md` lines 216–231
   document that the skill and the Mastra `developTaskWorkflow` are two surfaces of the same 8-stage
   logic, list the four approval gates, and state the HALT-artifact difference. `develop-story/SKILL.md`
   has **no equivalent**. The pipelines share one factory (`create-develop-pipeline.ts`) and the same
   gate registry (`gates/approval-gates.ts`), and the gates are exercised for develop-story by dedicated
   harnesses (`src/mastra/workflows/develop-story/{review-clarifications,qa-clarifications,pre-finalise}-gate.harness.ts`,
   `deny-teardown.harness.ts`, `resume-represent.harness.ts`) — so the section would be accurate today,
   it simply was never written.

2. **The factory already promises this section exists.** `create-develop-pipeline.ts:67-69` points
   readers at `.agents/skills/develop-task/SKILL.md` and adds "Likewise `.agents/skills/develop-story/SKILL.md`
   … see the skill's 'Execution Surfaces' section." The develop-story skill does not have that section —
   a dangling cross-reference.

3. **No Phase-0 dedup note.** `develop-task/SKILL.md:36` carries a blockquote stating the Phase-0
   parallel dispatch (resolver + tracker poller + lite-mode detector) is defined in the shared reference
   and must not be duplicated in the skill body. `develop-story/SKILL.md` (line 36) has the Phase-0
   reference link but **not** the dedup guardrail, leaving the door open to re-documenting dispatch logic
   in the story skill and re-introducing drift.

### Benefits

1. **Documentation parity + lower maintenance cost** — one read of either skill reveals both surfaces.
2. **Closes the dangling factory cross-reference.**
3. **Drift guardrail** — the Phase-0 dedup note prevents future re-documentation of shared dispatch logic.

## 3. Technical Background

### Current state

```
develop-task/SKILL.md   : has "Execution Surfaces" (lines 216–231) + Phase-0 dedup note (line 36)
develop-story/SKILL.md  : has NEITHER
shared factory          : src/mastra/pipeline/factory/create-develop-pipeline.ts (both pipelines)
shared gate registry    : src/mastra/pipeline/gates/approval-gates.ts
                          review-clarifications / qa-clarifications / pre-finalise / on-halt
develop-story gate proof: src/mastra/workflows/develop-story/*.harness.ts (gates exercised for story)
```

The four gates and the HALT-artifact difference are **factory-level** — identical for both pipelines —
so the develop-task "Execution Surfaces" copy can be adapted near-verbatim, swapping `developTaskWorkflow`
→ `developStoryWorkflow` and the `pipelines/develop-task/` path → `pipelines/develop-story/`.

### Target state

- `develop-story/SKILL.md` gains an "Execution Surfaces" section (same position as the task side: after
  the Phase 2 Completion block, before "Autonomous Decision Defaults") and the Phase-0 dedup blockquote
  (after the Phase 0 reference, mirroring `develop-task/SKILL.md:36`).

## 4. Scope

### In scope

- ✅ Add an "Execution Surfaces" section to `.agents/skills/develop-story/SKILL.md`.
- ✅ Document the inactive-`on-halt` HALT-artifact difference (verbatim — it is factory-level).
- ✅ Add the Phase-0 dedup note after the Phase 0 reference.
- ✅ Cross-repo: edit the canonical source in the agent-skills repo, release, re-vendor into syntact.

### Out of scope

- ❌ **Status-vocabulary reconciliation test — ALREADY DONE.** `story-status.spec.ts` (the `task.16` block,
  ~lines 121–145) already pins both the story and task Title-Case vocabularies through `normalizeStatus`.
- ❌ **Factory `@see` pointer — ALREADY DONE.** `create-develop-pipeline.ts:67-69` already cross-points to
  the develop-story skill (this task makes the section it references real).
- ❌ Any workflow-code change (covered by tasks 22–23), gate mechanism change, or behaviour change.
- ❌ Editing the shared `references/develop-pipeline-step-*.md` (byte-identical between the two skills and
  already carrying tasks 16–20's step-level fixes).

## 5. Breaking Changes

**None.** Documentation only.

## 6. Implementation Plan

### Phase 1 — Verify vendoring path (Risk: Low)

**Files:** none (investigation).

- [ ] Confirm whether `.agents/skills/develop-story/SKILL.md` is edited in place here or vendored from the
  agent-skills repo (per the `skills-cross-repo-release-vendor` process). Confirm `.claude/skills/develop-story`
  is a symlink to `.agents/...` (no separate edit) or a copy needing re-vendor.

### Phase 2 — Execution Surfaces section (Risk: Low)

**Files:** `develop-story/SKILL.md` (canonical source; re-vendor after).

- [ ] Adapt the develop-task "Execution Surfaces" section (lines 216–231): point to
  `src/mastra/pipelines/develop-story/` assembled by `src/mastra/pipeline/factory/create-develop-pipeline.ts`.
- [ ] Reuse the four-gate table (`review-clarifications` → review-story, `qa-clarifications` → qa-loop,
  `pre-finalise` → finalise, `on-halt` → any HALT) with default-off autonomous semantics.
- [ ] Keep the HALT-artifact-difference caveat verbatim (factory-level; identical for both surfaces).
- [ ] Cite the develop-story gate harnesses as evidence the gates are live for the story path.

### Phase 3 — Phase-0 dedup note (Risk: Low)

**Files:** `develop-story/SKILL.md`.

- [ ] After the Phase 0 reference (line 36), add the blockquote from `develop-task/SKILL.md:36`
  ("Phase 0 parallel dispatch … do not duplicate the dispatch logic here. Modifications belong in
  `references/develop-pipeline-step-0-resolve-and-prepare.md`.").

### Phase 4 — Release + vendor (Risk: Low)

**Files:** agent-skills repo → syntact `.agents/`.

- [ ] Per `skills-cross-repo-release-vendor`: edit canonical source, `release.sh` from main,
  `setup-consumer.sh` to re-vendor into syntact.

## 7. Files Summary

### Modified

1. `.agents/skills/develop-story/SKILL.md` — "Execution Surfaces" section + Phase-0 dedup note (canonical
   source in agent-skills repo; re-vendored copy in syntact).

### Reference only (no change)

- `.agents/skills/develop-task/SKILL.md` — the template (lines 216–231 + line 36).
- `src/mastra/pipeline/factory/create-develop-pipeline.ts` — the cross-reference this task satisfies.
- `src/mastra/pipeline/gates/approval-gates.ts` — gate names/stages.
- `src/mastra/workflows/develop-story/*.harness.ts` — proof the gates are live for develop-story.

## 8. Testing Strategy

- **Parity check:** `diff` the new "Execution Surfaces" section against the develop-task one — only
  workflow name + pipeline path should differ.
- **Cross-reference check:** confirm `create-develop-pipeline.ts:69`'s promise is now satisfied.
- **Docs validation:** re-read `develop-story/SKILL.md` end-to-end; run `documentation-standards-validator`
  if it covers skills.
- **Skill-load check:** confirm the re-vendored skill loads (no frontmatter/structure breakage).
- No code tests (documentation-only change; the status-vocab spec already exists).

## 9. Success Criteria

### Functional

- [ ] `develop-story/SKILL.md` has an "Execution Surfaces" section cross-referencing the workflow and
  listing the four approval gates + autonomous default.
- [ ] The inactive-`on-halt` HALT-artifact difference is documented.
- [ ] `develop-story/SKILL.md` carries the Phase-0 dedup note.
- [ ] The factory JSDoc (line 69) cross-reference now resolves to a real section.

### Code Quality

- [ ] No doc naming-convention violations introduced.
- [ ] The re-vendored skill loads cleanly.

### Migration

- [ ] Agent-skills change made on the canonical source, released, and re-vendored (no orphaned copy).

## 10. Risk Assessment

### Low risk

**1. Editing the vendored copy instead of the canonical source.**
- Probability: Low. Impact: Low.
- Mitigation: Phase 1 confirms the edit location; follow `skills-cross-repo-release-vendor`.

**2. Over-claiming parity in the doc.**
- Probability: Low. Impact: Low.
- Mitigation: state the known HALT-artifact difference explicitly (reuse the task-side wording).

## 11. Rollback Plan

- **Immediate (< 1h):** revert the doc edit — no runtime impact.
- **Forward fix:** amend wording.
- **Triggers:** the skill fails to load, or a reviewer flags an inaccuracy in the gate table.

## Progress Tracking

- [x] Phase 1 — Verify vendoring path (`.claude` copy identical to `.agents` canonical)
- [x] Phase 2 — Execution Surfaces section (`develop-story/SKILL.md:221`)
- [x] Phase 3 — Phase-0 dedup note (`develop-story/SKILL.md:38`)
- [x] Phase 4 — Release + vendor (content present in both `.agents` and `.claude`)

> All phases satisfied by commit `4b08445` prior to task registration — see
> `task.21.review.1.already-implemented.md`.

## Change Log

| Date | Change |
| --- | --- |
| 2026-06-20 | Task filed from the develop-story workflow ↔ skill alignment review — the story-side port of task.16's two documentation closures (Execution Surfaces + Phase-0 dedup note). Status-vocab test and factory `@see` pointer confirmed already done and scoped out. |
| 2026-06-20 | **Closed as already-done.** `/review-task` verification (`task.21.review.1.already-implemented.md`) found both deliverables already present and committed in `4b08445` — which precedes the registration commit `89b2bfa`. Parity diff confirmed the Execution Surfaces section differs from the task-side template by exactly the two expected lines. Status `planned → completed`; no skill changes needed. |
