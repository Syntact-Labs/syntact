---
id: story.13.1.plan
title: "Implementation Plan: approvalGates input + gate registry + four State fields"
type: plan
story-ref: story.13.1.approval-gates-input-and-registry.md
---

# Implementation Plan: `approvalGates` input + gate registry + four State fields

> Requirements and acceptance criteria: [story.13.1.approval-gates-input-and-registry.md](story.13.1.approval-gates-input-and-registry.md)

## Overview

Three concrete changes plus verification: (1) confirm the Epic-12 pre-typed `approvalGates` input field
and four approval State fields are gate-contract-correct (no reshape); (2) add a new strip-types-safe
`approval-gates.ts` registry module (canonical gate-name tuple + `GATE_REGISTRY` + pure `isGateActive` /
`gatesForStage` helpers); (3) echo `inputData.approvalGates` into `state.approvalGates` in the existing
`parseRepoUrlStep`. A co-located spec enforces three-way enum parity and the empty-list no-op guarantee.

## Task-by-Task Implementation Guide

### Task 1: Verify pre-typed input + State approval fields

**Files to inspect (no edit):**
- `src/mastra/workflows/develop-story/input-schema.ts:35-38` — `approvalGates` input field.
- `src/mastra/workflows/develop-story/state.ts:6-11` (`approvalGateEnum`) and `:239-265` (four fields).

**What to confirm:**
- Input: `z.array(z.enum(['review-clarifications','qa-clarifications','pre-finalise','on-halt'])).default([])`.
- State: `approvalGates` (array, default `[]`), `suspendedFor` (`enum('durability','approval')`, optional),
  `pendingApproval` (`{ gate, payload: z.unknown(), requestedAt: z.string() }`, optional), `approvalLog`
  (array of `{ gate, decision, at, by? }`, default `[]`).
- Both schemas use the **same** four gate names. Any drift is a blocking issue logged in the Dev Agent
  Record — do **not** edit the schema to "fix" it here (additive-only). The Task-3 parity spec will red.

### Task 2: Add the gate registry module

**File to create:** `src/mastra/workflows/develop-story/approval-gates.ts`

**Exact content (shape):**

```ts
import { z } from 'zod';

/**
 * Canonical names of the four v1 supervised-execution gates. Single source of truth for the registry;
 * `state.ts` / `input-schema.ts` keep their own literal enums (Epic 12, not reshaped here) and the
 * co-located parity spec keeps all three in lockstep. [story.13.1 AC1-AC3]
 */
export const APPROVAL_GATE_NAMES = [
  'review-clarifications',
  'qa-clarifications',
  'pre-finalise',
  'on-halt',
] as const;

export type ApprovalGate = (typeof APPROVAL_GATE_NAMES)[number];

/** Zod enum mirror of the canonical tuple (parity-checked against state/input schemas in the spec). */
export const approvalGateEnum = z.enum(APPROVAL_GATE_NAMES);

export interface GateRegistryEntry {
  /** Owning step `id` (== the `currentStage` label where a step writes one), or '*' for a
   *  cross-cutting gate (on-halt) that owns no single stage. */
  stage: string;
  /** True ⇒ the gate is not bound to a single stage (fires at any matching site, e.g. HALT). */
  crossCutting: boolean;
  /** Human-readable role; surfaced in audit/Studio context by later stories. */
  description: string;
}

/**
 * Gate name → the stage that owns its suspend site. Behaviour (suspend/resume, deny→bail, waiver) is
 * layered by Stories 13.2-13.8; this story only declares the wiring map + pure guards. [story.13.1 AC3]
 */
export const GATE_REGISTRY: Record<ApprovalGate, GateRegistryEntry> = {
  'review-clarifications': {
    stage: 'review-story',
    crossCutting: false,
    description: 'Restores the review interview (QP1-QP3) on the FR5 review stage (Story 13.7).',
  },
  'qa-clarifications': {
    stage: 'qa-loop-body',
    crossCutting: false,
    description: 'Restores the QA interview + attributable waiver inside the FR9 QA loop (Story 13.8).',
  },
  'pre-finalise': {
    stage: 'finalise',
    crossCutting: false,
    description: 'Suspends before the irreversible FR10 finalise side-effects (Story 13.3).',
  },
  'on-halt': {
    stage: '*',
    crossCutting: true,
    description: 'Turns a terminal HALT into an awaited continue/abort/override decision (Story 13.4).',
  },
};

/**
 * Pure no-op guard: is `gate` opted-in for this run? Returns false for an empty/absent list — the
 * autonomous-baseline guarantee (FR19/FR24). Every concrete gate step (13.2+) calls this first.
 */
export function isGateActive(
  gates: readonly string[] | undefined,
  gate: ApprovalGate,
): boolean {
  return Array.isArray(gates) && gates.includes(gate);
}

/**
 * Active gates owned by `stage`: those whose registry `stage` matches, plus any active cross-cutting
 * gate (which owns no single stage). Pure — used by later gate steps to decide whether to suspend.
 */
export function gatesForStage(
  stage: string,
  gates: readonly string[] | undefined,
): ApprovalGate[] {
  if (!Array.isArray(gates) || gates.length === 0) return [];
  return APPROVAL_GATE_NAMES.filter((g) => {
    if (!gates.includes(g)) return false;
    const entry = GATE_REGISTRY[g];
    return entry.crossCutting || entry.stage === stage;
  });
}
```

**Notes:**
- Import `zod` only — **no** `@mastra/core` import (keeps the module loadable under
  `node --experimental-strip-types` so the spec can import it directly).
- Named exports only; no default export. No file extensions on the (single) relative-free import.

### Task 3: Cross-check spec

**File to create:** `src/mastra/workflows/develop-story/approval-gates.spec.ts`

**Exact content (shape):**

```ts
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import {
  APPROVAL_GATE_NAMES,
  approvalGateEnum,
  GATE_REGISTRY,
  isGateActive,
  gatesForStage,
} from './approval-gates.ts';
import { developStoryStateSchema } from './state.ts';
import { developStoryInputSchema } from './input-schema.ts';

const CONTRACT = ['review-clarifications', 'qa-clarifications', 'pre-finalise', 'on-halt'];

// Helper: pull the enum option list out of an array field's element schema.
// VERIFIED against the installed zod ^4.4.3 — zod v4 exposes `.def` (not `._def`):
//   default-wrapped field → `.def.innerType`; array → `.def.element`; enum → `.options`.
const elementOptions = (schema: z.ZodTypeAny): string[] => {
  let s = schema as any;
  while (s?.def?.type === 'default') s = s.def.innerType; // unwrap .default([])
  const el = s.def.element; // ZodArray → element (the ZodEnum)
  return [...el.options];
};

describe('approval-gates registry — Story 13.1', () => {
  test('APPROVAL_GATE_NAMES matches the four-gate contract in order', () => {
    assert.deepEqual([...APPROVAL_GATE_NAMES], CONTRACT);
  });

  test('three-way enum parity: registry === state schema === input schema', () => {
    assert.deepEqual([...approvalGateEnum.options], CONTRACT);
    assert.deepEqual(
      elementOptions(developStoryStateSchema.shape.approvalGates).sort(),
      [...CONTRACT].sort(),
    );
    assert.deepEqual(
      elementOptions(developStoryInputSchema.shape.approvalGates).sort(),
      [...CONTRACT].sort(),
    );
  });

  test('GATE_REGISTRY has exactly one entry per gate with a non-empty stage', () => {
    assert.deepEqual(Object.keys(GATE_REGISTRY).sort(), [...CONTRACT].sort());
    for (const g of APPROVAL_GATE_NAMES) {
      assert.equal(typeof GATE_REGISTRY[g].stage, 'string');
      assert.ok(GATE_REGISTRY[g].stage.length > 0);
    }
  });

  test('isGateActive is the no-op guard: false for empty, true when opted-in (IV1)', () => {
    for (const g of APPROVAL_GATE_NAMES) {
      assert.equal(isGateActive([], g), false);
      assert.equal(isGateActive(undefined, g), false);
      assert.equal(isGateActive([g], g), true);
    }
  });

  test('gatesForStage returns stage-owned + cross-cutting active gates', () => {
    assert.deepEqual(gatesForStage('finalise', ['pre-finalise']), ['pre-finalise']);
    assert.deepEqual(gatesForStage('review-story', ['pre-finalise']), []); // wrong stage
    // on-halt is cross-cutting → returned for ANY stage when active
    assert.ok(gatesForStage('finalise', ['on-halt']).includes('on-halt'));
    assert.ok(gatesForStage('review-story', ['on-halt']).includes('on-halt'));
    assert.deepEqual(gatesForStage('finalise', []), []);
  });
});
```

> **Note on the enum-introspection helper:** the `elementOptions` accessor above was **verified working
> against the installed zod `4.4.3`** (`.def.innerType` → `.def.element` → `.options`). zod v4 renamed the
> internal handle from `._def` to `.def`, so any older `_def`-based snippet returns `undefined` here — do
> not copy one. If a future zod minor moves the shape again, the version-robust fallback is to assert
> parity by `safeParse`: each contract name `safeParse([name]).success === true` on every schema, a bogus
> name `safeParse(['__bogus__']).success === false`, and equal accepted-count across the three. The
> *intent* — fail if any of the three lists drift — is the requirement; the exact introspection is detail.

### Task 4: Wire the input echo into state

**File to modify:** `src/mastra/workflows/develop-story/steps/parse-repo-url-step.ts`

**Before (`:39-46`):**

```ts
await setState({
  ...state,
  repoUrl: inputData.repoUrl,
  repoHost: info.repoHost,
  repoOwner: info.repoOwner,
  repoName: info.repoName,
  baseBranch: inputData.baseBranch ?? 'develop',
});
```

**After:**

```ts
await setState({
  ...state,
  repoUrl: inputData.repoUrl,
  repoHost: info.repoHost,
  repoOwner: info.repoOwner,
  repoName: info.repoName,
  baseBranch: inputData.baseBranch ?? 'develop',
  approvalGates: inputData.approvalGates ?? [], // Story 13.1 — echo opt-in gates into state (FR24)
});
```

Single additive line. No other field changes; the step's output contract is untouched.

### Task 5: Verify

```bash
npm test            # approval-gates.spec passes; existing specs green
npx tsc --noEmit    # exit 0 (IV3)
git diff --stat src/mastra/index.ts   # empty — registration untouched (IV2)
```

## Key Patterns and References

- **Echo pattern:** `parseRepoUrlStep` already echoes input→state via `setState({ ...state, ... })`
  (`parse-repo-url-step.ts:39-46`) — follow it exactly; do not introduce a new echo step.
- **Strip-types-safe module:** mirror `state.ts` (zod-only) so the spec can import it directly, unlike
  step files that import `@mastra/core` and have no spec (`develop-story-workflow.spec.ts:1-8`).
- **Stage labels:** registry `stage` values are the owning step `id` — `reviewStoryStep` id
  `review-story`, `qaLoopBodyStep` id `qa-loop-body`, `finaliseStep` id `finalise`. For review/finalise
  the id equals the `currentStage` label the step writes; `qaLoopBodyStep` writes loop counters, not
  `currentStage`, so its `id` is the stable handle (`qa-loop-body-step.ts:183`).
- **Named exports, no default; no relative-import extensions** (`coding-standards.md`).

## Testing Approach

- One new co-located spec (`approval-gates.spec.ts`), `node:test` + `node:assert/strict`, run by
  `npm test` (`node --experimental-strip-types`).
- Coverage: tuple order, three-way enum parity (the highest-value regression guard), registry
  completeness, `isGateActive` no-op (IV1), `gatesForStage` stage-owned + cross-cutting behaviour.
- The `parse-repo-url-step.ts` echo gets no dedicated spec (step imports `@mastra/core`, won't load under
  strip-types); it is covered by `tsc --noEmit` + transitively by the parity spec.
