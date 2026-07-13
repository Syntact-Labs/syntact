---
id: task.33
title: "Claude Code skill bridge — replay suspended clarifications through AskUserQuestion"
status: cancelled
category: tooling
priority: Medium
created: 2026-06-24
cancelled: 2026-06-24
epic: 13
github_issue: 242
---

# Task 33 — Claude Code Skill Bridge for Clarification Gates

> **🪦 CANCELLED — 2026-06-24.** Dropped without implementation. After review this task had already shrunk to a docs-only `AskUserQuestion` field-mapping contract (a cross-process skill-driven resume proved infeasible — a skill is markdown, not a process; there is no by-`runId` resume). On reflection it added a *fourth* skill↔workflow alignment surface to maintain for marginal value, against the project's direction of reducing dual-surface drift (see [ADR 0004 — skills as single source of truth for standards rules](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md)). The 1:1 `clarificationSchema` ↔ `AskUserQuestion` mapping it would have documented remains true in code (`src/mastra/agents/develop-story/clarification.ts`) for anyone who needs it. Issue #242 closed as not planned. The text below is retained for the decision trail only.

> **Depends on task.30** (the clarification payload shape / `mapClarificationsToResume` reference) and is best landed after task.32 (which establishes the start/resume CLI the skill can lean on). Surface #3 of three. Closes the documented gap where the `/develop-story` and `/develop-task` skills do not surface the Mastra workflow's clarification questions to the user via `AskUserQuestion`.

## Overview

The pipeline has two execution surfaces of the same logic (documented in each SKILL.md "Execution Surfaces" section): the Claude Code skill orchestrator and the Mastra `developStoryWorkflow` / `developTaskWorkflow`. The clarification payload shape (`{ question, header, options: [{ label, description }] }`) was deliberately designed to map 1:1 onto Claude Code's `AskUserQuestion` tool — but no skill currently reads a suspended run's questions and replays them. This task updates the `develop-story` and `develop-task` skill instructions so that, when a run is driven through the workflow and suspends on a clarification gate, the orchestrator reads `pendingApproval.payload.batches`, asks each via `AskUserQuestion`, marshals the answers, and resumes the run. The human drawn into the loop here is the developer driving the skill.

**Key Deliverables:**
- A new "Surfacing workflow clarifications" subsection in `.agents/skills/develop-story/SKILL.md` and `.agents/skills/develop-task/SKILL.md` (canonical `.agents/` location; `.claude/*` are symlinks per project convention).
- A documented, deterministic procedure: detect suspended clarification gate → read `batches` → one `AskUserQuestion` per batch (1:1 field mapping) → build the resume payload → resume via the runner/`resumeDevelopStoryRun`.
- Cross-reference to task.32's runner as the mechanical resume path.

**Expected Outcome:** A developer using `/develop-story` (or `/develop-task`) against the Mastra workflow surface is presented the review/QA clarification questions through native `AskUserQuestion` prompts, and their selections resume the run with answers threaded into review/development — no raw JSON, no manual resume.

---

## Motivation

### Current Problems

1. **Documented but unbridged.** Each SKILL.md "Execution Surfaces" section notes the four opt-in gates and says a reader "should map the skill's `AskUserQuestion` prompts onto the four gates" — but there is no procedure for the *reverse*: taking a suspended gate's questions and replaying them through `AskUserQuestion`.
2. **The 1:1 mapping is unused on the skill surface.** `clarificationSchema` matches `AskUserQuestion`'s `{ question, header, options:[{label,description}] }`, yet the skill never exploits it to surface workflow questions.
3. **Inconsistent human-in-the-loop story.** task.31 (tracker comments) and task.32 (CLI runner) give the workflow surface a human path; the skill surface should have an equivalent so all three are coherent.

### Benefits of Solution

- **Native UX** — questions appear as real `AskUserQuestion` prompts in the Claude Code session, not JSON.
- **Zero schema work** — the field mapping is 1:1; the bridge is instructions + a thin marshalling step, no new types.
- **Coherent surfaces** — completes the three-surface set so a developer on any surface can guide review/development.

---

## Technical Background

### Current state (verified)
- "Execution Surfaces" sections: `.agents/skills/develop-story/SKILL.md` (~lines 221-235) and the develop-task equivalent — they enumerate the four gates and the autonomous default, but contain no replay procedure.
- Suspended state exposes `state.pendingApproval.payload = { gate, questionCount, batches: Clarification[] }`.
- `AskUserQuestion` input fields: `question`, `header` (≤12 chars), `options: [{ label, description }]` (2–4) — identical to `clarificationSchema`.
- Resume mechanics already exist (`resumeDevelopStoryRun`); task.32 wraps them in a CLI the skill can invoke, or the skill can resume programmatically.
- `.agents/` is the canonical tooling location; `.claude/*` are symlinks (project memory: agent-agnostic tooling layout).

### Target (this task — documentation/instructions only; no TS code)
- Add a subsection to both SKILL.md files: **"Surfacing workflow clarifications (AskUserQuestion bridge)"** describing:
  1. After a `run.start` / resume returns `status === 'suspended'` with `payload.gate ∈ { review-clarifications, qa-clarifications }`, iterate `payload.batches`.
  2. For each batch, call `AskUserQuestion` with `{ question: batch.question, header: batch.header, options: batch.options }` (multiSelect false).
  3. Collect the chosen `label` per batch into the gate resume shape `{ decision: 'approve', answers: [{ question, answer }] }` (the same shape `mapClarificationsToResume` produces — reference it so the skill and runner agree).
  4. Resume the run (via task.32's `npm run pipeline:resume`, or a documented programmatic `resumeDevelopStoryRun` call).
- Keep the autonomous default unchanged: if the developer runs the skill's own orchestration (not the workflow) or with no gates, nothing changes.

### Mermaid — skill bridge
```mermaid
flowchart LR
  sus[workflow suspended\npayload.batches] --> loop[for each batch]
  loop --> auq[AskUserQuestion\nquestion/header/options]
  auq --> ans[collect chosen labels]
  ans --> shape[answers: question→answer]
  shape --> resume[resume run]
```

---

## Scope

### In Scope
- ✅ "Surfacing workflow clarifications" subsection in both `develop-story` and `develop-task` SKILL.md.
- ✅ The deterministic detect → AskUserQuestion → marshal → resume procedure, with the exact field mapping.
- ✅ Cross-references to task.30 (shape/mapping) and task.32 (resume runner).
- ✅ A note updating each "Execution Surfaces" section to record that clarification gates are now developer-surfaceable on all three surfaces.

### Out of Scope
- ❌ Any TypeScript code (this is a skill-instruction task). The mechanical resume relies on task.32's runner or the existing `resumeDevelopStoryRun`.
- ❌ task.30 helpers / task.31 tracker comments (separate tasks).
- ❌ Re-implementing the skill's own Phase-0 `AskUserQuestion` interview (unchanged).
- ❌ `pre-finalise` / `on-halt` decision prompts (could be a follow-up subsection; this task targets clarification gates).

---

## Breaking Changes

**None — documentation/instructions only.** No code, schema, or pipeline change. The skill's autonomous defaults are unchanged; the new procedure only applies when a developer opts into a clarification gate on the workflow surface.

---

## Implementation Plan

> Detailed implementation guide: [task.33.plan.clarification-skill-bridge.md](task.33.plan.clarification-skill-bridge.md)

### Phase 1 — develop-story SKILL.md (Risk: Low)
- Files: `.agents/skills/develop-story/SKILL.md`
- [ ] Add the "Surfacing workflow clarifications (AskUserQuestion bridge)" subsection near "Execution Surfaces" with the 4-step procedure + field-mapping table.
- [ ] Update the Execution-Surfaces note to cross-link the three surfaces (comments / CLI / skill).

### Phase 2 — develop-task SKILL.md (Risk: Low)
- Files: `.agents/skills/develop-task/SKILL.md`
- [ ] Mirror the develop-story subsection, adjusting work-item nouns (task vs story) and gate references.

### Phase 3 — Verify symlinks + references (Risk: Low)
- Files: `.claude/skills/*` (symlinks), cross-task references
- [ ] Confirm `.claude/skills/develop-*` resolve to the edited `.agents/` files (edit canonical, not the symlink target).
- [ ] Confirm task.30/task.32 cross-references are accurate (shape + resume path).

---

## Files Summary

### Modified Files
1. ⬜ `.agents/skills/develop-story/SKILL.md` — new bridge subsection + Execution-Surfaces cross-link
2. ⬜ `.agents/skills/develop-task/SKILL.md` — mirrored bridge subsection

### Verified (no edit)
3. ⬜ `.claude/skills/develop-story/SKILL.md`, `.claude/skills/develop-task/SKILL.md` — symlinks resolve to the above

---

## Testing Strategy

### Documentation Review
- The procedure is unambiguous: a reader can detect a suspended clarification gate, ask each question via `AskUserQuestion`, build the resume payload, and resume — without inventing field names.
- Field-mapping table is exact (`clarificationSchema` ↔ `AskUserQuestion`).

### Dry-Run Verification (manual)
- Walk a suspended-run example (from task.32's runner or a harness) through the documented steps; confirm the resume payload matches `reviewClarificationsResumeSchema` / `qaClarificationsResumeSchema`.

### Standards
- `documentation-standards-validator` on the edited SKILL.md files (structure/headings).

---

## Success Criteria

### Functional
- [ ] Both SKILL.md files contain a clear, deterministic AskUserQuestion-bridge procedure for `review-clarifications` and `qa-clarifications`.
- [ ] The documented field mapping is 1:1 and produces a payload valid against the gate resume schemas.
- [ ] Each Execution-Surfaces section references all three surfaces (comments / CLI / skill).

### Quality
- [ ] No TS code introduced; instructions only.
- [ ] Edits are on the canonical `.agents/` files; `.claude` symlinks resolve.

### Migration
- [ ] Cross-references to task.30 (shape) and task.32 (resume runner) are present and correct.

---

## Risk Assessment

### LOW RISK
1. **Procedure drift vs the real resume schema** — *Risk*: documented payload doesn't match `*ClarificationsResumeSchema`. *Mitigation*: reference `mapClarificationsToResume` (task.30) as the canonical shaper so skill and code agree; dry-run check. *Probability*: Low *Impact*: Medium.
2. **Editing the symlink instead of canonical** — *Risk*: edits land in a `.claude` symlink target ambiguously. *Mitigation*: edit `.agents/` explicitly; verify symlink resolution (project memory: agent-agnostic tooling layout). *Probability*: Low *Impact*: Low.

---

## Rollback Plan

### Immediate Rollback (< 5 minutes)
- **Triggers**: the procedure misleads or conflicts with skill flow.
- **Steps**: revert the two SKILL.md subsections (git revert of the doc edit).
- **Validation**: skills read as before; no code affected.

### Forward Fix
- Clarify wording / field mapping in place with a corrected example.

---

## Progress Tracking

### Phase 1: develop-story SKILL.md
- [ ] bridge subsection + cross-link
### Phase 2: develop-task SKILL.md
- [ ] mirrored subsection
### Phase 3: symlinks + references
- [ ] `.claude` symlinks resolve; task.30/32 refs correct

### Quality Gates
- [ ] documentation-standards-validator passes

---

## References
- Plan: [task.33.plan.clarification-skill-bridge.md](task.33.plan.clarification-skill-bridge.md)
- Depends on: task.30 (clarification shape / `mapClarificationsToResume`), task.32 (resume runner)
- Skill files (canonical): `.agents/skills/develop-story/SKILL.md`, `.agents/skills/develop-task/SKILL.md`
- AskUserQuestion ↔ `clarificationSchema` 1:1 mapping: `src/mastra/agents/develop-story/clarification.ts`
- Resume entrypoint: `src/mastra/pipeline/workspace/resume-run.ts`
- Project memory: agent-agnostic tooling layout (`.agents/` canonical, `.claude/*` symlinks)
- Epic 13 — Supervised Execution & Approvals
