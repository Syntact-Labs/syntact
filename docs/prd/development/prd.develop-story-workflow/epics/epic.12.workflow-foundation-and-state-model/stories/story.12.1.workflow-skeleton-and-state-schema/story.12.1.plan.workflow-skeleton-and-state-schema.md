---
id: story.12.1.plan
title: "Implementation Plan: Workflow skeleton + state schema"
type: plan
story-ref: story.12.1.workflow-skeleton-and-state-schema.md
---

# Implementation Plan: Workflow skeleton + state schema

> Requirements and acceptance criteria: [story.12.1.workflow-skeleton-and-state-schema.md](story.12.1.workflow-skeleton-and-state-schema.md)

## Overview

The spine and steps already exist. The only source change is **completing `state.ts`**: append eight
additive State-Model fields (+ one shared enum const) in a labelled Story-12.1 block, and add a comment
recording the `current_step → currentStage` supersession. Verify with `tsc --noEmit` + Mastra Studio.
No graph re-shaping, no new step, no `index.ts` change.

## Task-by-Task Implementation Guide

### Task 1: Confirm the as-built skeleton (read-only)

**Files to read (do not modify):**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts:90-152` — `createWorkflow(...)` with
  `inputSchema`/`outputSchema`/`stateSchema`/`options`, the full `.then()/.branch()/.dountil()` chain,
  and `.commit()`.
- `src/mastra/workflows/develop-story/input-schema.ts` — the 9-field Run-Input Contract (complete).

No edits. This task is a checklist confirmation that AC1/AC4 are already met by shipped code.

### Task 2–4: Complete `state.ts`

**File to modify:** `src/mastra/workflows/develop-story/state.ts`

Append a single labelled block **before** the closing `});` of `z.object({ ... })` (i.e. after the last
existing field `resumeChoice`, ~line 196). Define the shared enum **above** the schema object (top of
file, after the `import`).

**Exact changes:**

Add near the top (after `import { z } from 'zod';`):

```ts
// Shared with the Run-Input Contract (input-schema.ts) — the four v1 supervised-execution gates.
// Behaviour (suspend/resume, deny→bail, waiver approver+reason) is wired by Epic 13
// (Supervised Execution & Approvals); Story 12.1 only TYPES the approval fields. [prd FR24-FR28]
const approvalGateEnum = z.enum([
  'review-clarifications',
  'qa-clarifications',
  'pre-finalise',
  'on-halt',
]);
```

Append inside `z.object({ ... })`, after `resumeChoice` (state.ts:189-196):

```ts
  // ── Story 12.1: State-Model completion (additive-only) ──
  // Completes the deliberately-partial lock-file port (state.ts:3-5) with the absent State-Model
  // fields: identity/timing, tracker, and the four approval fields. No existing field is renamed,
  // retyped, or removed. [Source: prd §State Model lines 512-540]

  // Identity / timing (lock task_or_story_directory / started_at)
  storyDir: z
    .string()
    .optional()
    .describe('Clone-rooted story directory (lock task_or_story_directory) — resolved INSIDE workingDir, never the framework cwd (FR21).'),
  startedAt: z
    .string()
    .optional()
    .describe('ISO run-start timestamp (lock started_at); written once at run start, read by the audit report (NFR7).'),

  // Tracker (lock tracker / tracker_issue). Typed here for State-Model completeness; populated by the
  // tracker-resolve / finalise stages (Epic 8 / FR10). resolveTrackerStep routes the live ADAPTER to
  // requestContext (not setState) — these fields carry the resolved TYPE + issue id for audit/resume.
  tracker: z
    .enum(['github', 'jira', 'bitbucket'])
    .optional()
    .describe('Resolved tracker type (lock tracker). Written by the tracker-resolve / finalise stages (Epic 8 / FR10).'),
  trackerIssue: z
    .string()
    .optional()
    .describe('Tracker issue id/key (lock tracker_issue). Written when the issue is created/linked (Epic 8 / FR4 / FR10).'),

  // Approvals (new — supervised execution). TYPED here so Epic 13 attaches suspend/resume gate
  // behaviour without re-shaping state. No Epic 12 step reads/writes these. [prd §State Model 537-540; FR24-FR28; NFR10]
  approvalGates: z
    .array(approvalGateEnum)
    .default([])
    .describe('Config echo of the input contract. Empty ⇒ fully autonomous (FR19) — no stage suspends. Behaviour wired by Epic 13.'),
  suspendedFor: z
    .enum(['durability', 'approval'])
    .optional()
    .describe('Why the run is suspended — drives transport + resume-detector messaging. Both reasons SKIP working-dir cleanup (FR23/NFR10). Set by Epic 13 / durability suspends.'),
  pendingApproval: z
    .object({
      gate: approvalGateEnum,
      payload: z.unknown(),
      requestedAt: z.string(),
    })
    .optional()
    .describe('The in-flight approval request (gate + suspend payload + ISO requestedAt). Set/cleared by Epic 13 gate steps.'),
  approvalLog: z
    .array(
      z.object({
        gate: approvalGateEnum,
        decision: z.string(),
        at: z.string(),
        by: z.string().optional(),
      }),
    )
    .default([])
    .describe('Decision audit trail (gate, decision, ISO at, optional approver by). Mirrored into the audit report (NFR7/NFR10); a WAIVED decision requires by+reason. Appended by Epic 13.'),
```

### Task 5: Document the `current_step` supersession

**File to modify:** `src/mastra/workflows/develop-story/state.ts`

Augment the existing `currentStage` field's comment (state.ts:57-60) — add the supersession note so a
future reader understands why no numeric `currentStep` exists:

```ts
  // Supersedes the lock's `current_step` (number 1..8): the as-built realizes step position as this
  // string stage label + `recommendedStage` (resume ordinal). Per ADR 0001 the ENGINE owns step
  // position and state reconstructs from artifacts, so NO numeric `currentStep` counter is added. [adr.0001]
  currentStage: z
    .string()
    .optional()
    .describe('Monotonic stage label for audit/resume tracing (written by each stage step).'),
```

### Task 6: Verify

```bash
npx tsc --noEmit          # IV2 — expect exit 0
mastra dev                # IV1/IV3 — Studio renders develop-story-workflow + form; Weather Agent answers
```

No `state.spec.ts` — the schema cannot be exercised under `node --experimental-strip-types`
(`@mastra/core` won't load); `tsc` is the gate.

## Key Patterns and References

- **Additive-only convention** — every prior state extension (Stories 10.2–11.4) appended a labelled
  `// ── Story N.M ──` block and never touched earlier fields. Follow it exactly [Source: state.ts:61, 69, 111, 144, 169].
- **`.default([])` vs `.optional()`** — `approvalGates`/`approvalLog` default to `[]` (presence is
  config-meaningful); identity/tracker/`suspendedFor`/`pendingApproval` are `.optional()` (absence = not
  yet set). Match the State-Model table's defaulting [Source: prd §State Model 537-540].
- **Shared enum** — define `approvalGateEnum` once and reuse across `approvalGates` / `pendingApproval.gate`
  / `approvalLog[].gate`; keep it in sync with `input-schema.ts`'s `approvalGates` enum.
- **`z.unknown()` for `payload`** — the suspend payload differs per gate (DoD summary, clarifications
  array, escalation context); do not over-specify it here — Epic 13's `resumeSchema` validates per gate.

## Testing Approach

- **`tsc --noEmit`** across the `develop-story` tree is the correctness proof: additive optional/defaulted
  fields cannot break existing `DevelopStoryState` readers; a red `tsc` would signal an accidental
  rename/retype.
- **Mastra Studio** confirms the workflow still builds and renders (IV3) and the Weather Agent composition
  is unaffected (IV1).
- No automated spec — strip-types constraint (see story Dev Notes → Testing).
