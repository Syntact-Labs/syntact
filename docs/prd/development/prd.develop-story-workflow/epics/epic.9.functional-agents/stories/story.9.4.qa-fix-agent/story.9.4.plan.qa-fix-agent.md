---
id: story.9.4.plan
title: "Implementation Plan: qaFixAgent — targeted fixes per the gate"
type: plan
story-ref: story.9.4.qa-fix-agent.md
---

# Implementation Plan: `qaFixAgent` — targeted fixes per the gate

> Requirements and acceptance criteria: [story.9.4.qa-fix-agent.md](story.9.4.qa-fix-agent.md)

## Overview

Build the `qaFixAgent` — a pure reasoning node that consumes a QA gate object, applies targeted
code fixes in the per-run sandbox (NFR9), verifies with a post-fix test run, and returns a structured
report. Follows the same four-file shape as Stories 9.1–9.3: pure helper + spec (strip-types-safe),
agent file + throwaway harness.

---

## Task-by-Task Implementation Guide

### Task 1: Type-strip-safe QA-fix output core

**Files to create:**
- `src/mastra/agents/develop-story/qa-fix-output.ts` — pure module, no `@mastra/core`
- `src/mastra/agents/develop-story/qa-fix-output.spec.ts` — node:test spec

**Schema definition (`qa-fix-output.ts`):**

```typescript
import { z } from 'zod';

// Reuse or replicate clarificationSchema — same shape as 9.1/9.3.
// If story.9.1 has landed: import { clarificationSchema } from './review-output'
// If story.9.3 has landed: import { clarificationSchema } from './qa-gate-output'
// Otherwise define here and note consolidation for wiring epic.
export const clarificationSchema = z.object({
  question: z.string(),
  header: z.string(),
  options: z.array(z.object({ label: z.string(), description: z.string() })).min(1).max(4),
});

export const qaFixOutputSchema = z.object({
  filesModified: z.array(z.string())
    .describe('Clone-relative paths of files modified by the fix'),
  issuesAddressed: z.array(z.string())
    .describe('Issue IDs from gate.top_issues[] that were acted on'),
  testStatus: z.enum(['pass', 'fail', 'none'])
    .describe('Result of post-fix runTestsTool run'),
  fixApproach: z.object({
    chosen: z.string().describe('The approach chosen for any ambiguous fix decision'),
    rationale: z.string().describe('Why this approach was chosen (D1 recording)'),
  }).describe('D1 autonomous fix-approach decision'),
  clarifications: z.array(clarificationSchema)
    .describe('Step-2a fix-approach ambiguity questions; always produced'),
  blocker: z.object({
    halted: z.boolean(),
    reason: z.string().nullable(),
  }).describe('halt=false under normal operation; halt=true only when fix is structurally impossible'),
});

export type QaFixOutput = z.infer<typeof qaFixOutputSchema>;
```

**`prioritizeIssues` helper:**

```typescript
// Input matches qaGateSchema.shape.top_issues element
export interface GateIssue {
  id: string;
  severity: 'low' | 'medium' | 'high';
  finding: string;
  suggested_action: string;
  suggested_owner: 'dev' | 'sm' | 'po';
}

export interface NfrStatus { status: 'PASS' | 'CONCERNS' | 'FAIL'; notes: string; }
export interface NfrValidation {
  security: NfrStatus; performance: NfrStatus;
  reliability: NfrStatus; maintainability: NfrStatus;
}

export function prioritizeIssues(
  topIssues: GateIssue[],
  nfrValidation: NfrValidation,
): GateIssue[] {
  // Step 1: filter to dev-owned only
  const devIssues = topIssues.filter(i => i.suggested_owner === 'dev');

  const nfrFailDomains = Object.entries(nfrValidation)
    .filter(([, v]) => v.status === 'FAIL')
    .map(([k]) => k);
  const nfrConcernsDomains = Object.entries(nfrValidation)
    .filter(([, v]) => v.status === 'CONCERNS')
    .map(([k]) => k);

  const rank = (issue: GateIssue): number => {
    // Lower = higher priority
    const isDomainFail = nfrFailDomains.some(d => issue.id.toLowerCase().startsWith(d.substring(0, 4)));
    const isDomainConcern = nfrConcernsDomains.some(d => issue.id.toLowerCase().startsWith(d.substring(0, 4)));
    if (issue.severity === 'high') return isDomainFail ? 0 : 1;
    if (issue.severity === 'medium') return isDomainConcern ? 3 : 4;
    return 5; // low
  };

  return [...devIssues].sort((a, b) => rank(a) - rank(b));
}
```

**Spec (`qa-fix-output.spec.ts`):**

```typescript
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qaFixOutputSchema, clarificationSchema, prioritizeIssues } from './qa-fix-output.ts';

// prioritizeIssues: high before medium before low
test('prioritizeIssues — high before medium before low', () => { ... });

// prioritizeIssues: filters out non-dev owners
test('prioritizeIssues — filters sm and po items', () => { ... });

// prioritizeIssues: empty input → empty output
test('prioritizeIssues — empty → []', () => { ... });

// qaFixOutputSchema: rejects invalid testStatus
test('qaFixOutputSchema — rejects invalid testStatus', () => { ... });

// qaFixOutputSchema: allows null blocker.reason
test('qaFixOutputSchema — null blocker.reason valid', () => { ... });

// clarificationSchema: rejects empty options array
test('clarificationSchema — rejects empty options', () => { ... });
```

---

### Task 2: Sandbox-bound code-fix + test execution seam

**Decision at implementation time** — two options; document the choice in Dev Agent Record:

**Option A** (preferred if the fix is a single-command patch):
Introduce `src/mastra/tools/develop-story/run-command-tool.ts` — a thin `createTool` that wraps
`runRepoCommand(sandbox, command, args)` for arbitrary sandbox command execution:

```typescript
export const runCommandTool = createTool({
  id: 'run-sandbox-command',
  description: 'Execute an arbitrary command inside the per-run sandbox (NFR9 — never host process)',
  inputSchema: z.object({
    command: z.string().describe('Command binary'),
    args: z.array(z.string()).describe('Command args'),
  }),
  outputSchema: z.object({
    exitCode: z.number(),
    stdout: z.string(),
    stderr: z.string(),
  }),
  execute: async ({ command, args }, { requestContext }) => {
    const sandbox = requestContext?.get('sandbox');
    if (!sandbox) throw new Error('runCommandTool: sandbox missing from requestContext');
    const result = await runRepoCommand(sandbox, command, args);
    return { exitCode: result.exitCode ?? 0, stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  },
});
```

**Option B** (if existing `runTestsTool` already satisfies all fix needs):
The LLM drives fixes via `runRepoCommand` through the existing `runTestsTool` pattern; document why
no additional tool is needed.

**Reuse `runTestsTool`** from story 9.2/9.3 for post-fix test verification:
```
import { runTestsTool } from '../tools/develop-story/run-tests-tool';
```

---

### Task 3: Build the `qaFixAgent`

**File**: `src/mastra/agents/develop-story/qa-fix-agent.ts`

**Skeleton:**

```typescript
import { Agent } from '@mastra/core/agent';
import { qaFixOutputSchema } from './qa-fix-output';
import { alwaysLoadContextTool } from '../tools/develop-story/always-load-context-tool';
import { storyStatusTool } from '../tools/develop-story/story-status-tool';
import { artifactVerificationTool } from '../tools/develop-story/artifact-verification-tool';
import { qaCycleTool } from '../tools/develop-story/qa-cycle-tool';
import { runTestsTool } from '../tools/develop-story/run-tests-tool';
// import { runCommandTool } from '../tools/develop-story/run-command-tool'; // Task 2 option

export const qaFixAgent = new Agent({
  id: 'qa-fix-agent',
  name: 'QA Fix Agent',
  model: 'google/gemini-2.5-flash',  // record final choice in Dev Agent Record
  instructions: `
    You are the QA Fix agent in the develop-story pipeline. You receive a QA gate object
    (top_issues[], nfr_validation, gate verdict) and apply targeted code fixes in the per-run
    clone (workingDir) using the sandbox-bound tools.

    CRITICAL RULES:
    1. Every target-repo command (tests, lint, patch, run) MUST go through runTestsTool or
       runCommandTool — NEVER host node:child_process or execSync (NFR9).
    2. Only fix issues where suggested_owner === 'dev'. Skip sm/po items.
    3. Process issues in priority order: high severity → NFR FAIL → medium → NFR CONCERNS → low.
    4. AUTONOMOUS DEFAULT (D1): when a fix-approach is ambiguous, PICK an approach and record it
       in fixApproach.chosen + fixApproach.rationale. NEVER pause or halt on ambiguity — always
       complete the fix pass. Set blocker.halted = false.
    5. ALWAYS produce clarifications[] for Step-2a ambiguity decision points — even when you chose
       autonomously. These are for the optional qa-clarifications gate (Epic 13), not for you to act on.
    6. Do NOT modify the gate YAML file — gate ownership stays with qaStoryAgent.
    7. Story document writes are confined to Tasks/Dev Agent Record/Status ONLY.
       NEVER edit Acceptance Criteria, Dev Notes, or Testing sections.

    After applying all fixable issues, run the test suite via runTestsTool and report testStatus.
    Return a structured output object matching qaFixOutputSchema.
  `,
  structuredOutput: { schema: qaFixOutputSchema },
  tools: {
    alwaysLoadContextTool,
    storyStatusTool,
    artifactVerificationTool,
    qaCycleTool,
    runTestsTool,
    // runCommandTool,  // add when Task 2 decision is made
  },
});
```

**Key instructions to encode** (port from `.claude/skills/qa-fix/SKILL.md`):
- Step 2: build deterministic fix plan from `top_issues[]` + `nfr_validation`
- Step 2a: identify ambiguities → produce `clarifications[]` → apply D1 autonomous default
- Step 3: apply code fixes via sandbox tools
- Step 5: update story doc (authorized sections only: Tasks/Dev Agent Record/Status)
- Output contract: `filesModified`, `issuesAddressed`, `testStatus`, `fixApproach`, `clarifications`, `blocker`

---

### Task 4: Register additively

**File to modify**: `src/mastra/index.ts`

```typescript
// Add import
import { qaFixAgent } from './agents/develop-story/qa-fix-agent';

// Extend agents object (additive — do not change any existing key)
export const mastra = new Mastra({
  agents: { weatherAgent, reviewAgent, developAgent, qaStoryAgent, qaFixAgent },
  // ... all other keys unchanged
});
```

Order of the `agents` keys: maintain the pipeline order (review → develop → qaStory → qaFix) for
Studio readability. Actual Epic 9 registration order depends on which stories have landed — add
`qaFixAgent` wherever the existing set currently ends.

---

### Task 5: Throwaway harness

**File** (not committed): `scratch-qa-fix-harness.ts`

```typescript
import { createRunSandbox } from './src/mastra/workspace/develop-story/sandbox.ts';
import { qaFixAgent } from './src/mastra/agents/develop-story/qa-fix-agent.ts';

// Provision fixture
const workingDir = '/tmp/syntact-fix-fixture'; // clone with target story + source + test
const sandbox = createRunSandbox({ workingDir });
await sandbox.start?.();

// Build requestContext
const requestContext = new Map([['workingDir', workingDir], ['sandbox', sandbox]]);

// Build gate (inject — caller already holds qaStoryAgent output)
const gate = {
  gate: 'FAIL',
  top_issues: [
    { id: 'TEST-1', severity: 'high', finding: '...', suggested_action: '...', suggested_owner: 'dev' },
    { id: 'PERF-1', severity: 'medium', finding: '...', suggested_action: 'consider caching OR optimize queries OR use CDN', suggested_owner: 'dev' },
  ],
  nfr_validation: { security: { status: 'PASS', notes: '' }, performance: { status: 'CONCERNS', notes: '' }, reliability: { status: 'PASS', notes: '' }, maintainability: { status: 'PASS', notes: '' } },
};

const result = await qaFixAgent.generate(`Apply fixes for this gate: ${JSON.stringify(gate)}`, { requestContext });
const out = await result.object;

// IV1
console.assert(out.filesModified.length >= 1, 'IV1: filesModified');
console.assert(out.issuesAddressed.length >= 1, 'IV1: issuesAddressed');

// IV3
console.assert(out.clarifications.length >= 1, 'IV3: clarifications from ambiguous action');
console.assert(out.blocker.halted === false, 'IV3: autonomous default — not halted');

console.log('All IVs passed');
await sandbox.stop?.();
```

---

## Key Patterns and References

- **Agent construction**: match `weatherAgent` in `src/mastra/agents/weather-agent.ts` exactly.
- **requestContext guard**: throw if absent — match `storyStatusTool.execute`'s guard pattern
  (`src/mastra/tools/develop-story/story-status-tool.ts:22`).
- **runRepoCommand**: always via `src/mastra/workspace/develop-story/sandbox.ts:56` — the single NFR9 seam.
- **clarificationSchema**: reuse from 9.1 (`review-output.ts`) or 9.3 (`qa-gate-output.ts`) — same shape, same family.
- **No YAML library**: no new YAML dep needed (the agent doesn't write gate files).
- **ADR 0001**: agent is a pure reasoning node — no gate-write, tracker, or commit tools wired.

---

## Testing Approach

- **`qa-fix-output.spec.ts`**: node:test, strip-types-safe, covers `prioritizeIssues` + schema accept/reject.
- **Throwaway harness** (Task 5): not committed; verifies IV1–IV3 against live fixtures.
- **`tsc --noEmit`** (Task 6): type-checks agent + tools; the only verification path for `@mastra/core`-importing files.
- **`npm test`** (Task 6): runs all `.spec.ts` — must stay green (no regressions).
