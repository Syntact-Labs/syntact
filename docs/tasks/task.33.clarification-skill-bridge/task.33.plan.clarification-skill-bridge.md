---
id: task.33.plan
title: "Implementation Plan: Claude Code skill bridge for clarification gates"
type: plan
task-ref: task.33.clarification-skill-bridge.md
---

# Implementation Plan: Clarification Skill Bridge (AskUserQuestion)

> Requirements and success criteria: [task.33.clarification-skill-bridge.md](task.33.clarification-skill-bridge.md)

## Overview

A documentation-only change to two SKILL.md files. Add a deterministic procedure that turns a suspended clarification gate into native `AskUserQuestion` prompts and a resume payload. No TypeScript.

## Pre-implementation Verification

- Read the "Execution Surfaces" section in `.agents/skills/develop-story/SKILL.md` (~221-235) and the develop-task equivalent to place the new subsection consistently and reuse its terminology.
- Confirm `clarificationSchema` fields (`src/mastra/agents/develop-story/clarification.ts`) match `AskUserQuestion` input exactly: `question`, `header` (≤12 chars), `options:[{label,description}]` (2–4).
- Confirm the gate resume shape from `mapClarificationsToResume` (task.30) and `reviewClarificationsResumeSchema` / `qaClarificationsResumeSchema`: `{ decision:'approve', answers:[{question,answer}] }`.
- Confirm `.claude/skills/develop-*` are symlinks into `.agents/` (edit canonical only).

## Phase-by-Phase Implementation Guide

### Phase 1: develop-story SKILL.md

**File:** `.agents/skills/develop-story/SKILL.md`

Add, adjacent to "Execution Surfaces":

```markdown
### Surfacing workflow clarifications (AskUserQuestion bridge)

When you drive the **Mastra `developStoryWorkflow`** with a clarification gate enabled
(`approvalGates` includes `review-clarifications` or `qa-clarifications`) and a run returns
`status: 'suspended'` with `state.pendingApproval.payload.gate` in that set:

1. Read `state.pendingApproval.payload.batches` — an array of `{ question, header, options:[{label,description}] }`.
2. For each batch, call **AskUserQuestion** with that batch verbatim:
   | clarification field | AskUserQuestion field |
   | --- | --- |
   | `question` | `question` |
   | `header` (≤12 chars) | `header` |
   | `options:[{label,description}]` | `options:[{label,description}]` |
   Use `multiSelect: false` (one answer per question).
3. Build the resume payload — the same shape `mapClarificationsToResume` produces:
   `{ decision: 'approve', answers: batches.map((b,i) => ({ question: b.question, answer: chosenLabel[i] })) }`.
4. Resume the run: `npm run pipeline:resume -- --runId <id>` (task.32 runner), or a programmatic
   `resumeDevelopStoryRun({ workflow, runId, snapshotState: state, resumeData })`.

The review answers thread into the develop loop's iteration-1 prompt; QA answers thread into the
qaFixAgent prompt the same cycle (answer consumption already exists — you only supply them).
**Default unchanged:** with no clarification gate enabled, the workflow never suspends here and you
ask nothing.
```

Then add one line to the Execution-Surfaces note: clarification gates are surfaceable via three surfaces — **PR/issue comments (task.31)**, the **interactive CLI runner (task.32)**, and **this AskUserQuestion bridge (task.33)**.

### Phase 2: develop-task SKILL.md

**File:** `.agents/skills/develop-task/SKILL.md`

Mirror Phase 1, changing: `developStoryWorkflow` → `developTaskWorkflow`; "story" nouns → "task"; keep the same gate names and field-mapping table.

### Phase 3: Verify symlinks + references

- `ls -l .claude/skills/develop-story/SKILL.md` etc. → confirm they resolve into `.agents/` (edits already applied there).
- Re-read the task.30 (`mapClarificationsToResume`) and task.32 (`pipeline:resume`) references for accuracy.

## Key Patterns and References

- Place + tone: match the existing "Execution Surfaces" prose in each SKILL.md.
- Canonical shaper to cite: `mapClarificationsToResume` (task.30) — keeps skill instructions and code in lockstep.
- Resume path: task.32 runner (`pipeline:resume`) or `resumeDevelopStoryRun` (`resume-run.ts`).
- Canonical edit location: `.agents/` (project memory: agent-agnostic tooling layout — `.claude/*` are symlinks).

## Testing Approach

- `documentation-standards-validator` on both SKILL.md files.
- Manual dry-run: take a suspended-run example (task.32 runner or a gate harness), follow the four steps, and confirm the resulting `resumeData` parses against the relevant `*ClarificationsResumeSchema`.
- No automated tests (instructions-only task).
