---
id: story.10.4.plan
title: "Implementation Plan: Bounded QA loop (.dountil, ≤5 cycles)"
type: plan
story-ref: story.10.4.bounded-qa-loop.md
---

# Implementation Plan: Bounded QA loop (`.dountil`, ≤5 cycles)

> Requirements and acceptance criteria: [story.10.4.bounded-qa-loop.md](story.10.4.bounded-qa-loop.md)

## Overview

Replace the Stage 5–6 shell `.then()` steps in `develop-story-workflow.ts` with a single `.dountil(qaLoopBodyStep, shouldExitQaLoop)` loop. The loop body runs `qaStoryAgent` → (optionally) `testTriageAgent` → gate-exit check → status backward-edge → `qaFixAgent` → commit/push (report excluded) → PR-state check, capped at 5 cycles. Exit fires when `state.qaHalted === true`, which the step sets on ALL terminal conditions (success and halt alike).

## Task-by-Task Implementation Guide

### Task 1: Extend `state.ts` with 3 QA-loop fields

**File to modify:**
- `src/mastra/workflows/develop-story/state.ts`

**Exact changes** — append after the existing `terminalReason` field:

```ts
qaCycleCount: z.number().int().default(0)
  .describe('QA loop cycle counter; incremented at the start of each loop body execution. 0 = not yet started.'),

qaHalted: z.boolean().optional()
  .describe(
    'Set to true by qa-loop-body-step when the QA loop terminates for any reason ' +
    '(successful PASS/WAIVED exit, cap breach, truncated findings, unfixable diff, PR-diverged). ' +
    'The .dountil exit condition exits when this is true.',
  ),

lastQaGate: z.string().optional()
  .describe(
    'Gate verdict from the most recent QA cycle (PASS/CONCERNS/FAIL/WAIVED/NONE). ' +
    'Written by qa-loop-body-step; read by finalise to confirm the terminal gate state.',
  ),
```

After editing: `tsc --noEmit` must report zero errors.

---

### Task 2: Create `qa-loop-check.ts`

**New file:** `src/mastra/workflows/develop-story/steps/qa-loop-check.ts`

```ts
// Pure, @mastra/core-free QA loop exit-condition helper.
// Safe to import in .spec.ts under node --experimental-strip-types.

export const MAX_QA_CYCLES = 5;

export function shouldExitQaLoop(state: { qaHalted?: boolean }): boolean {
  return state.qaHalted === true;
}
```

No imports beyond this — zero `@mastra/core` dependency.

---

### Task 3: Create `qa-loop-check.spec.ts`

**New file:** `src/mastra/workflows/develop-story/steps/qa-loop-check.spec.ts`

```ts
import assert from 'node:assert/strict';
import { test } from 'node:test';
// `.ts` extension required under the strip-types runner (resolver does not add extensions).
import { MAX_QA_CYCLES, shouldExitQaLoop } from './qa-loop-check.ts';

test('MAX_QA_CYCLES is 5', () => {
  assert.equal(MAX_QA_CYCLES, 5);
});

test('Scenario A — qaHalted: true → exit', () => {
  assert.equal(shouldExitQaLoop({ qaHalted: true }), true);
});

test('Scenario B — qaHalted: false → continue', () => {
  assert.equal(shouldExitQaLoop({ qaHalted: false }), false);
});

test('Scenario C — qaHalted: undefined → continue (initial state)', () => {
  assert.equal(shouldExitQaLoop({ qaHalted: undefined }), false);
});
```

Run `npm test` and confirm all 4 scenarios pass.

---

### Task 4: Create `qa-loop-body-step.ts`

**New file:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

**Skeleton structure** (expand each execute body section with the logic below):

```ts
import { createStep } from '@mastra/core/workflows';
import { z } from 'zod';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { execSync } from 'node:child_process';
import { repoRoot } from '../../../tools/develop-story/repo-root';
import { qaStoryAgent } from '../../../agents/develop-story/qa-story-agent';
import { qaAgentOutputSchema, gateFileName, serializeGateYaml } from '../../../agents/develop-story/qa-gate-output';
import { qaFixAgent } from '../../../agents/develop-story/qa-fix-agent';
import { qaFixOutputSchema, prioritizeIssues } from '../../../agents/develop-story/qa-fix-output';
import { testTriageAgent } from '../../../agents/develop-story/test-triage-agent';
import { testTriageOutputSchema } from '../../../agents/develop-story/analysis-outputs';
import { buildCommitMessage, stageChanges, commitAndPush } from '../../../tools/develop-story/commit';
import { MAX_QA_CYCLES } from './qa-loop-check';
// NOTE: trackerPollAgent is intentionally NOT imported — the PR-state check (step 10) is a deterministic
// direct REST fetch (fetchPrState), not an agent call.

export const qaLoopBodyStep = createStep({
  id: 'qa-loop-body',
  description: 'One bounded QA cycle: qaStory → exit-check → qaFix → commit/push → PR-check',
  // State-driven step — passthrough inputSchema; reads everything from `state` (like develop-loop-body-step).
  // There is NO storyDir field — derive it as path.dirname(state.resolvedStoryFile). No tracker/trackerIssue.
  inputSchema: z.object({}).passthrough(),
  outputSchema: z.object({
    qaCycleCount: z.number().int(),
    qaHalted: z.boolean(),
    lastQaGate: z.string(),
  }),
  execute: async ({ state, requestContext, setState }) => {
    const { epicId = '', storyId = '', reportPath, workingDir } = state;

    // Step 1: increment counter
    const cycleNum = (state.qaCycleCount ?? 0) + 1;
    await setState({ ...state, qaCycleCount: cycleNum });

    // Step 2: cap check
    if (cycleNum > MAX_QA_CYCLES) {
      appendToReport(reportPath, `## QA Escalation — Cycle cap reached (${MAX_QA_CYCLES})`);
      await setState({ ...state, qaCycleCount: cycleNum, qaHalted: true, lastQaGate: 'NONE' });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: 'NONE' };
    }

    // resolvedStoryFile is already absolute clone-rooted (Story 10.3 pattern) — do NOT re-join repoRoot().
    const storyFileAbs = state.resolvedStoryFile;
    const storyDirAbs = path.dirname(storyFileAbs);
    const storyText = fs.readFileSync(storyFileAbs, 'utf8');

    // Step 3: invoke qaStoryAgent
    const qaResult = await qaStoryAgent.generate(
      buildQaStoryPrompt(storyText, cycleNum),
      { requestContext, structuredOutput: { schema: qaAgentOutputSchema, jsonPromptInjection: true } },
    );
    const out = qaResult.object;

    // Step 4: truncated-findings check
    // Re-run the target repo's tests in the sandbox to capture raw output (NO persisted scratch file) —
    // reuse runRepoTests(requestContext) from develop-loop-body-step.
    const testOutput = await runRepoTests(requestContext);
    const triageResult = await testTriageAgent.generate(
      buildTestTriagePrompt(testOutput),
      { requestContext, structuredOutput: { schema: testTriageOutputSchema, jsonPromptInjection: true } },
    );
    const triageOut = triageResult.object;
    if (triageOut && triageOut.truncated_count > 0) {
      const msg = `## QA Escalation — Cycle ${cycleNum}: findings truncated (${triageOut.truncated_count} issues exceed one-pass capacity)`;
      appendToReport(reportPath, msg);
      await setState({ qaHalted: true, lastQaGate: out?.gate?.gate ?? 'UNKNOWN' });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: 'TRUNCATED' };
    }

    // Step 5: gate-exit check
    const gate = out.gate;
    const isCleanPass = gate.gate === 'PASS' && gate.top_issues.length === 0;
    const isDocumentedWaived =
      gate.gate === 'WAIVED' &&
      gate.waiver.active === true &&
      Boolean(gate.waiver.reason) &&
      Boolean(gate.waiver.approved_by);

    if (isCleanPass || isDocumentedWaived) {
      writeGateFile(storyDirAbs, epicId, storyId, cycleNum, gate);
      appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'exit');
      await setState({ qaHalted: true, lastQaGate: gate.gate });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
    }

    // Step 6: empty-diff check (before qa-fix)
    const hasDiff = checkForDiff(workingDir);
    if (!hasDiff) {
      appendToReport(reportPath, `## QA Escalation — Cycle ${cycleNum}: empty diff — unfixable`);
      await setState({ qaHalted: true, lastQaGate: gate.gate });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
    }

    // Step 7: status backward transition (FR9 — Ready for Review → In Progress)
    writeStoryStatus(storyFileAbs, 'in-progress', 'In Progress');

    // Step 8: invoke qaFixAgent
    const sortedIssues = prioritizeIssues(gate.top_issues, gate.nfr_validation);
    const fixResult = await qaFixAgent.generate(
      buildQaFixPrompt(storyText, sortedIssues, gate),
      { requestContext, structuredOutput: { schema: qaFixOutputSchema, jsonPromptInjection: true } },
    );
    const fixOut = fixResult.object;
    if (fixOut.blocker.halted) {
      appendToReport(reportPath, `## QA Escalation — Cycle ${cycleNum}: qaFix blocker — ${fixOut.blocker.reason}`);
      await setState({ qaHalted: true, lastQaGate: gate.gate });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
    }

    // Step 9: commit/push — exclude implementation report (R3-5).
    // Use the extracted commit.ts helpers directly (commit-step.ts / create-pr-step.ts precedent) — a step
    // cannot synthesise the ToolExecutionContext that v1.38.0 Tool.execute() requires.
    const credential = requestContext.get('gitCredential'); // resolved per-run (NFR8)
    const message = buildCommitMessage({
      type: 'fix',
      scope: `story-${epicId}.${storyId}`,
      description: `qa-fix cycle ${cycleNum}`,
    });
    await stageChanges({ workingDir, reportPath }); // R3-5: reportPath (single) excluded by stageChanges
    await commitAndPush({ workingDir, message, branch: state.storyBranch, credential, dryRun: false });

    // Step 10: PR-diverged check (R3-8) — deterministic direct fetch, NO trackerPollAgent.
    let prState = await fetchPrState(state.repoOwner, state.repoName, state.prUrl);
    if (!prState) prState = await fetchPrState(state.repoOwner, state.repoName, state.prUrl); // one re-poll
    if (prState && ['MERGED', 'CLOSED'].includes(prState.toUpperCase())) {
      appendToReport(reportPath, `## QA Escalation — Cycle ${cycleNum}: PR diverged (${prState})`);
      await setState({ ...state, qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate });
      return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
    }
    // If null/indeterminate: proceed optimistically (R3-8 — do NOT halt)

    // Step 11: write gate file for non-exit cycles
    writeGateFile(storyDirAbs, epicId, storyId, cycleNum, gate);

    // Step 12: append QA cycle log
    appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'continue');
    await setState({ ...state, qaCycleCount: cycleNum, lastQaGate: gate.gate, qaHalted: false });

    return { qaCycleCount: cycleNum, qaHalted: false, lastQaGate: gate.gate };
  },
});
```

**Helper functions** (add below the export, or in a sibling `qa-loop-helpers.ts` if growing large):

```ts
function writeGateFile(storyDirAbs: string, epicId: string, storyId: string, num: number, gate: any) {
  const fileName = gateFileName({ epic: epicId, story: storyId, num, name: 'qa-story' });
  fs.writeFileSync(path.join(storyDirAbs, fileName), serializeGateYaml(gate), 'utf8');
}

function appendToReport(reportPath: string | undefined, entry: string) {
  if (!reportPath) return;
  fs.appendFileSync(reportPath, `\n${entry}\n`, 'utf8');
}

function appendQaCycleLog(reportPath: string | undefined, cycle: number, gate: string, issueCount: number, action: string) {
  appendToReport(reportPath, `## QA Cycle ${cycle} — Gate: ${gate} — Issues: ${issueCount} — ${action}`);
}

function checkForDiff(workingDir: string): boolean {
  // Import execSync at the TOP of the file alongside other imports (ESM — no require())
  // import { execSync } from 'node:child_process';
  const diff = execSync('git diff HEAD --', { cwd: workingDir, encoding: 'utf8' });
  return diff.trim().length > 0;
}

function writeStoryStatus(storyFileAbs: string, frontmatter: string, body: string) {
  let content = fs.readFileSync(storyFileAbs, 'utf8');
  // Dual-field sync: update YAML frontmatter status AND body Status heading
  content = content.replace(/^status:\s*.+$/m, `status: "${frontmatter}"`);
  content = content.replace(/^## Status\s*\n\s*.+$/m, `## Status\n\n${body}`);
  fs.writeFileSync(storyFileAbs, content, 'utf8');
}

async function fetchPrState(repoOwner: string, repoName: string, prUrl: string | undefined): Promise<string | null> {
  if (!prUrl) return null;
  // Extract PR number from prUrl (e.g. https://github.com/owner/repo/pull/42)
  const match = prUrl.match(/\/pull\/(\d+)$/);
  if (!match) return null;
  const prNumber = match[1];
  try {
    const resp = await fetch(`https://api.github.com/repos/${repoOwner}/${repoName}/pulls/${prNumber}`, {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });
    if (!resp.ok) return null;
    const json: any = await resp.json();
    // GitHub PR states: 'open', 'closed'. merged PRs also have json.merged === true.
    if (json.merged) return 'MERGED';
    return (json.state as string)?.toUpperCase() ?? null;
  } catch {
    return null;
  }
}
```

> **Note on `fetchPrState` auth**: Production usage MUST include the resolved GitHub token from `credentialsRef` (Epic 6 / Story 6.4) in the request header. The skeleton above omits the auth header for readability; the developer must thread the token via `requestContext` → `repoRoot(requestContext)` credential resolution pattern.

---

### Task 5: Update `develop-story-workflow.ts`

**File to modify:**
- `src/mastra/workflows/develop-story/develop-story-workflow.ts`

**Exact change** (find the Stage 5–6 region):

```ts
// BEFORE (Story 10.1 shell steps):
.then(qaStoryStep)
.then(qaFixStep)

// AFTER:
import { qaLoopBodyStep } from './steps/qa-loop-body-step';
import { shouldExitQaLoop } from './steps/qa-loop-check';

// ... in the chain:
.dountil(qaLoopBodyStep, (state) => shouldExitQaLoop(state))
```

After editing: `tsc --noEmit` must report zero errors.

---

### Task 6: Fixture verification (spec scenarios)

The spec scenarios in Task 6 of the story doc should be implemented in a `qa-loop-fixtures.spec.ts` or inline in the integration harness. Key patterns to stub:

```ts
// Never-passing stub: always FAIL with top_issues
const qaStoryStub = { generate: async () => ({
  object: { gate: { gate: 'FAIL', top_issues: [{ id: 'SEC-1', severity: 'high', ... }], ... }, clarity: { deterministic: true, reason: '' }, clarifications: [] }
}) };

// Truncated findings stub
const testTriageStub = { generate: async () => ({
  object: { counts: { real: 15, flaky: 0, unrelated: 0 }, failures: [...10 items], truncated_count: 5, next_file: null }
}) };

// PASS+empty stub
const qaStoryPassStub = { generate: async () => ({
  object: { gate: { gate: 'PASS', top_issues: [], waiver: { active: false, reason: null, approved_by: null }, ... }, ... }
}) };
```

Each scenario drives `qa-loop-body-step.execute(...)` via injection and asserts the returned state fields.

---

## Key Patterns and References

- The `shouldExitQaLoop` / `MAX_QA_CYCLES` pattern mirrors `shouldExitDevelopLoop` / `MAX_ITER` from `develop-loop-check.ts` (story 10.3) — read that file as the canonical reference
- `qaHalted` serves as the unified terminal signal (both success and halt), same as `developHalted` — the exit condition is a single boolean check; the step owns the success-vs-halt distinction for the report
- `gateFileName` and `serializeGateYaml` are pure utilities in `qa-gate-output.ts` — use them, do not reinvent
- `prioritizeIssues` in `qa-fix-output.ts` — call before `qaFixAgent` prompt construction
- `repoRoot(requestContext)` — always use as the path re-rooting seam (FR21); never `process.cwd()`
- The QA gate file is a Resume Artifact (Story 7.3 / 11.3) — it MUST be written to `storyDir` at the canonical `story.{epic}.{story}.gate.{num}.qa-story.yml` path so the cycle counter (Story 7.4) can reconstruct QA progress on resume

## Testing Approach

**Pure unit tests** (`qa-loop-check.spec.ts`):
- 4 scenarios, no mocks needed — just call `shouldExitQaLoop` with state shapes and assert boolean

**Fixture-based integration** (`qa-loop-fixtures.spec.ts` or inline harness):
- Stub `qaStoryAgent`, `qaFixAgent`, `testTriageAgent`, `trackerPollAgent` as in-memory objects
- Drive `qaLoopBodyStep.execute(...)` directly
- Assert `state.qaHalted`, `state.qaCycleCount`, `state.lastQaGate` after each call
- Scenarios: cap-at-5, truncated, clean-pass, WAIVED-documented, WAIVED-undocumented, PR-diverged, null-PR-state

**Type-check only** (imports `@mastra/core/workflows`):
- `qa-loop-body-step.ts` — verified by `tsc --noEmit`
- Updated `develop-story-workflow.ts` — verified by `tsc --noEmit`
