---
id: story.10.5.plan
title: "Implementation Plan: Lite-mode routing"
type: plan
story-ref: story.10.5.lite-mode-routing.md
---

# Implementation Plan: Lite-mode routing

> Requirements and acceptance criteria: [story.10.5.lite-mode-routing.md](story.10.5.lite-mode-routing.md)

## Overview

Add two state signals (`hasSuccessCriteriaTable`, `acCount`) to the workflow, extend the Phase-0
`detect-lite-mode-step.ts` stub to emit them, create the pure `shouldRunTraceabilityMapper`
predicate, and gate the `traceabilityMapperAgent` call + lite directive injection inside
`qa-loop-body-step.ts` — all additive changes with no modifications to the workflow chain or the
QA loop's gate-exit / cap logic.

## Task-by-Task Implementation Guide

### Task 1: Extend `state.ts`

**File to modify:** `src/mastra/workflows/develop-story/state.ts`

**Exact change** — add two fields after the existing `terminalReason` field:

```ts
// NEW — Story 10.5: traceability-mapper gate signals (R3-24 / FR17)
hasSuccessCriteriaTable: z
  .boolean()
  .default(false)
  .describe(
    'True when the story has an Acceptance Criteria section with ≥1 numbered item (R3-24). ' +
    'Written by detect-lite-mode-step at Phase 0; read by shouldRunTraceabilityMapper in the QA loop.',
  ),
acCount: z
  .number()
  .int()
  .default(0)
  .describe(
    'Number of numbered Acceptance Criteria items in the story (R3-24). ' +
    'Written by detect-lite-mode-step at Phase 0; read by shouldRunTraceabilityMapper.',
  ),
mapperContext: z
  .string()
  .optional()
  .describe(
    'Serialized traceability-mapper output from QA cycle 1 (coverage summary string). ' +
    'Written by qa-loop-body-step on cycle 1; reused in cycles 2+ to avoid re-invoking the mapper agent.',
  ),
```

No other changes to `state.ts`. Run `tsc --noEmit` to confirm clean.

---

### Task 2: Update `detect-lite-mode-step.ts`

**File to modify:** `src/mastra/workflows/develop-story/steps/detect-lite-mode-step.ts`

**Background**: Story 10.1 created this stub with a simplified rule (`approvalGates.length === 0 →
lite`). This task extends the `outputSchema` and `execute` function to also parse the story file
for AC count. The pipelineMode decision logic is NOT changed here — that is Story 12.3's job.

**Input source — read `resolvedStoryFile` from `state`, NOT `inputData`/`inputSchema`.** It is already
in `developStoryStateSchema` and is written by `resolve-story-step`, which runs immediately before this
step (`develop-story-workflow.ts:88–89`). Do NOT add it to `inputSchema`: the prior step's output key is
`storyFile`, and a defaulted `inputSchema` field would shadow the real value with `undefined`. Keep the
existing `approvalGates` read via `getInitData`; add a `state.resolvedStoryFile` read in `execute`.

**Additions to `outputSchema`:**

```ts
outputSchema: z.object({
  // existing field (from Story 10.1):
  pipelineMode: z.enum(['lite', 'standard']),
  // NEW — Story 10.5:
  hasSuccessCriteriaTable: z.boolean(),
  acCount: z.number().int(),
}),
```

**Additions to `execute` body** (after resolving `pipelineMode`, before returning):

```ts
// Parse AC count from the resolved story file (R3-24).
// Import only node:fs — `state.resolvedStoryFile` is ALREADY an absolute clone-rooted path
// (Story 10.3 pattern; see qa-loop-body-step.ts:194 "do NOT re-join repoRoot()"), so no
// repoRoot()/path.join is needed here.
import * as fs from 'node:fs';

const storyFileAbs = state.resolvedStoryFile;
let hasSuccessCriteriaTable = false;
let acCount = 0;

if (storyFileAbs && fs.existsSync(storyFileAbs)) {
  const content = fs.readFileSync(storyFileAbs, 'utf8');
  const acHeaderMatch = content.match(/^##\s+acceptance criteria\s*$/im);
  if (acHeaderMatch) {
    const sectionStart = content.indexOf(acHeaderMatch[0]);
    const afterHeader = content.slice(sectionStart + acHeaderMatch[0].length);
    const nextHeadingMatch = afterHeader.match(/^##\s/m);
    const acSection = nextHeadingMatch
      ? afterHeader.slice(0, nextHeadingMatch.index)
      : afterHeader;
    const numberedItems = acSection.match(/^\d+\.\s/gm);
    acCount = numberedItems?.length ?? 0;
    hasSuccessCriteriaTable = acCount >= 1;
  }
}

// Write to state — spread `...state` first (matches detect-lite-mode-step.ts:28) so no live fields drop.
await setState({ ...state, hasSuccessCriteriaTable, acCount, currentStage: 'detect-lite-mode' });

return { pipelineMode, hasSuccessCriteriaTable, acCount };
```

**Guard**: if `state.resolvedStoryFile` is absent or the file doesn't exist yet (edge case on a
re-materialized run), default to `false/0` — the mapper simply won't run, which is the safe default.

---

### Task 3: Create `lite-mode-check.ts`

**New file:** `src/mastra/workflows/develop-story/steps/lite-mode-check.ts`

```ts
/**
 * Pure routing predicate for the FR17 traceability-mapper gate.
 * No @mastra/core imports — safe under node --experimental-strip-types.
 */

export function shouldRunTraceabilityMapper(state: {
  pipelineMode?: string;
  hasSuccessCriteriaTable?: boolean;
  acCount?: number;
}): boolean {
  return (
    state.pipelineMode === 'standard' &&
    state.hasSuccessCriteriaTable === true &&
    (state.acCount ?? 0) > 2
  );
}
```

No default export. No side-effects. This is the only function in this file.

---

### Task 4: Create `lite-mode-check.spec.ts`

**New file:** `src/mastra/workflows/develop-story/steps/lite-mode-check.spec.ts`

```ts
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { shouldRunTraceabilityMapper } from './lite-mode-check';

describe('shouldRunTraceabilityMapper', () => {
  it('returns false for lite mode (even with many ACs)', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({ pipelineMode: 'lite', hasSuccessCriteriaTable: true, acCount: 5 }),
      false,
    );
  });

  it('returns true for standard mode with >2 ACs', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({ pipelineMode: 'standard', hasSuccessCriteriaTable: true, acCount: 3 }),
      true,
    );
  });

  it('returns false for standard mode with exactly 2 ACs', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({ pipelineMode: 'standard', hasSuccessCriteriaTable: true, acCount: 2 }),
      false,
    );
  });

  it('returns false for standard mode with no AC section', () => {
    assert.strictEqual(
      shouldRunTraceabilityMapper({ pipelineMode: 'standard', hasSuccessCriteriaTable: false, acCount: 0 }),
      false,
    );
  });

  it('returns false when pipelineMode is undefined (initial state)', () => {
    assert.strictEqual(shouldRunTraceabilityMapper({}), false);
  });
});
```

Run `npm test` to verify all 5 pass.

---

### Task 5: Update `qa-loop-body-step.ts`

**File to modify:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

**New imports** (add at the top with the existing imports):

```ts
import { shouldRunTraceabilityMapper } from './lite-mode-check';
import { traceabilityMapperAgent } from '../../../agents/develop-story/traceability-mapper-agent';
import {
  traceabilityMapOutputSchema,
  type TraceabilityMapOutput,
} from '../../../agents/develop-story/analysis-outputs';
```

**Do NOT extend `inputSchema`.** Read `pipelineMode`, `hasSuccessCriteriaTable`, `acCount`,
`mapperContext`, and `resolvedStoryFile` from `state` — all are already in `developStoryStateSchema`,
and `qa-loop-body-step.ts:177` already destructures `{ state, setState, requestContext }` from a
passthrough `inputSchema`. This step is re-entered by `.dountil`, so its `inputData` is the loop body's
own output (`{ qaCycleCount, qaHalted, lastQaGate }`) and never carries these signals — adding defaulted
`inputSchema` fields would force `pipelineMode: 'standard'` / `acCount: 0` on every cycle and the mapper
would never run.

**In `execute`**, locate the position BETWEEN step 2 (cap check) and step 3 (invoke qaStoryAgent)
and INSERT the following block. Do NOT reorder, rename, or remove any existing step logic:

```ts
// ── Story 10.5: lite-mode routing (FR17) ──────────────────────────────────
// Read the routing signals from `state` (NOT inputData — see note above). `workingDir` and
// `storyText` are already in scope from the existing step body (qa-loop-body-step.ts:178 + :203).
const { pipelineMode, hasSuccessCriteriaTable, acCount, mapperContext: existingMapperCtx } = state;
const runMapper = shouldRunTraceabilityMapper({ pipelineMode, hasSuccessCriteriaTable, acCount });

let qaStoryPromptPreamble = '';

if (runMapper) {
  let contextStr = existingMapperCtx ?? '';
  if (cycleNum === 1 || !contextStr) {
    // Run mapper only on cycle 1 (or if context is absent after resume).
    // Reuse the `storyText` already read at qa-loop-body-step.ts:203 — do NOT re-read the file,
    // and never path.join(repoRoot(...), ...) onto state.resolvedStoryFile (already absolute).
    const mapperResult = await traceabilityMapperAgent.generate(
      [
        {
          role: 'user',
          content: `Map each acceptance criterion to its code/test coverage.\n\nStory:\n${storyText}\n\nWorking directory: ${workingDir}`,
        },
      ],
      { requestContext, structuredOutput: { schema: traceabilityMapOutputSchema, jsonPromptInjection: true } },
    );
    const mapOut: TraceabilityMapOutput = mapperResult.object;
    contextStr =
      `[Traceability Coverage — ${mapOut.uncoveredCount} uncovered AC(s)]\n` +
      mapOut.mappings
        .map((m) => `AC ${m.ac}: ${m.covered ? 'covered' : 'UNCOVERED'} — ${m.evidence.join(', ') || 'no evidence'}`)
        .join('\n');
    // Persist to state so cycles 2+ skip the mapper call — spread `...state` (qa-loop-body-step.ts:185).
    await setState({ ...state, mapperContext: contextStr });
  }
  qaStoryPromptPreamble = contextStr + '\n\n';
} else if (pipelineMode === 'lite') {
  // Lite mode: prepend the direct-tools-only directive (FR17 / FR19)
  qaStoryPromptPreamble =
    '[Lite Mode: direct tools only — skip cross-file traceability analysis]\n\n';
}
// If standard mode with ≤2 ACs: no preamble, standard prompt unchanged
// ── end Story 10.5 ────────────────────────────────────────────────────────
```

**Modify step 3** (invoke `qaStoryAgent`): prepend `qaStoryPromptPreamble` to the existing prompt.
The real Story 10.4 prompt (`qa-loop-body-step.ts:206–208`) is built inline in the `.generate()`
call from `storyText` — prepend the preamble to it:

```ts
// BEFORE (Story 10.4) — qa-loop-body-step.ts:206-208:
const qaResult = await qaStoryAgent.generate(
  `Review the implemented story for a QA gate decision (cycle ${cycleNum}` +
    `${cycleNum > 1 ? '; this is a re-review after a prior qa-fix pass' : ''}).\n\n${storyText}`,
  { requestContext, structuredOutput: { schema: qaAgentOutputSchema, jsonPromptInjection: true } },
);

// AFTER (Story 10.5) — prepend the preamble:
const qaResult = await qaStoryAgent.generate(
  `${qaStoryPromptPreamble}Review the implemented story for a QA gate decision (cycle ${cycleNum}` +
    `${cycleNum > 1 ? '; this is a re-review after a prior qa-fix pass' : ''}).\n\n${storyText}`,
  { requestContext, structuredOutput: { schema: qaAgentOutputSchema, jsonPromptInjection: true } },
);
```

No other changes to `qa-loop-body-step.ts`. The gate-exit check, empty-diff check, qa-fix path,
commit/push, PR-diverged check, and escalation artifact logic are all **untouched**.

---

### Task 6: Fixture Verification

Three spec scenarios (can be added to an existing integration harness or as isolated mocks in a
separate test file, NOT as a `.spec.ts` on `qa-loop-body-step.ts` — that file cannot have a spec):

**Lite fixture** (IV1a):
- Stub state: `pipelineMode: 'lite'`, `hasSuccessCriteriaTable: true`, `acCount: 5`
- Verify `shouldRunTraceabilityMapper` returns `false`
- Verify the prompt fed to the `qaStoryAgent` stub INCLUDES `'[Lite Mode: direct tools only'`
- Verify `traceabilityMapperAgent.generate` is NOT called

**Standard >2 ACs fixture** (IV1b):
- Stub state: `pipelineMode: 'standard'`, `hasSuccessCriteriaTable: true`, `acCount: 3`
- Verify `shouldRunTraceabilityMapper` returns `true`
- Verify `traceabilityMapperAgent.generate` IS called once
- Verify the coverage preamble appears in the `qaStoryAgent` stub call

**Standard ≤2 ACs fixture** (IV1c):
- Stub state: `pipelineMode: 'standard'`, `hasSuccessCriteriaTable: true`, `acCount: 2`
- Verify `shouldRunTraceabilityMapper` returns `false`
- Verify `traceabilityMapperAgent.generate` is NOT called
- Verify neither preamble variant appears in the `qaStoryAgent` stub call

---

## Key Patterns and References

- **Pure predicate** pattern: same as `shouldExitDevelopLoop` / `shouldExitQaLoop` — pure function,
  exported constant, no side-effects, `@mastra/core`-free. See `develop-loop-check.ts` and
  `qa-loop-check.ts` for the template.
- **State additive rule**: never remove or rename fields from `developStoryStateSchema`; Story 12.3
  will write the real FR3 detection values over the stub values without a schema change.
- **ADR 0001**: `traceabilityMapperAgent` is called via `.generate()` only; the step decides
  whether to call it, not the agent.
- **FR21 re-rooting**: `repoRoot(requestContext)` for ALL file reads inside step code.

---

## Testing Approach

- **`lite-mode-check.spec.ts`**: 5 node:test scenarios, runs under `--experimental-strip-types`.
  Asserts all routing table rows.
- **`tsc --noEmit`**: validates `detect-lite-mode-step.ts` (new output fields) and
  `qa-loop-body-step.ts` (new imports + inputSchema additions + mapper call).
- **Regression**: `npm test` must still pass all Story 10.3 and 10.4 specs after the changes.
