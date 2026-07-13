---
id: story.9.2.plan
title: "Implementation Plan: developAgent — sandboxed code edits toward acceptance criteria"
type: plan
story-ref: story.9.2.develop-agent.md
---

# Implementation Plan: `developAgent` — sandboxed code edits toward acceptance criteria

> Requirements and acceptance criteria: [story.9.2.develop-agent.md](story.9.2.develop-agent.md)

## Overview

Build the pipeline's develop reasoning node as an idiomatic Mastra `Agent` modelled on `weatherAgent`
(and the sibling `reviewAgent`, Story 9.1), plus a `developOutputSchema`. The agent edits target-repo
source in the per-run clone, runs tests **through the sandbox seam** (`runRepoCommand`, NFR9), writes
only the **FR6 story-doc surface**, and reports task completion + test status. All unit-testable logic
lives in pure, `@mastra/core`-free modules so it runs under the strip-types test runner; the `Agent` +
`createTool` wrappers are verified by `tsc --noEmit` + a throwaway harness. Side-effect boundary: the
agent edits code + the FR6 doc surface but holds **no** tracker/commit tools (ADR 0001).

## Task-by-Task Implementation Guide

### Task 1: `develop-output.ts` (pure core) + spec

**Files to create:**
- `src/mastra/agents/develop-story/develop-output.ts`
- `src/mastra/agents/develop-story/develop-output.spec.ts`

**Exact changes** (`develop-output.ts`):

```ts
import { z } from 'zod';

export const TEST_STATUS = ['pass', 'fail', 'none'] as const;

export const developOutputSchema = z.object({
  storyStatusWritten: z.string().describe('Verbatim status the agent wrote to the doc, e.g. "In Progress" / "Ready for Review"'),
  tasks: z.object({
    completed: z.number().int().min(0),
    total: z.number().int().min(0),
  }),
  testStatus: z.enum(TEST_STATUS),
  coverage: z.object({
    source: z.enum(['repo-config', 'none']).describe('FR6: thresholds come from the cloned repo config, never hard-coded'),
    threshold: z.number().nullable(),
    met: z.boolean().nullable(),
  }),
  filesModified: z.array(z.string()).describe('Clone-relative target-repo paths the agent edited'),
  devAgentRecord: z.object({
    completionNotes: z.string(),
    fileList: z.array(z.string()),
    debugLogRefs: z.array(z.string()),
  }),
  blocker: z.object({
    halted: z.boolean(),
    reason: z.string().nullable(),
  }).describe('FR7 three-strikes-exhausted escalation'),
});

export type DevelopOutput = z.infer<typeof developOutputSchema>;

// --- FR6 write-surface guard (the testable heart of AC4) ---

const WRITABLE = [
  'tasks / subtasks',
  'dev agent record',
  'debug log references',
  'completion notes list',
  'file list',
  'change log',
  'status',
] as const;

const READONLY = ['acceptance criteria', 'dev notes', 'testing', 'story'] as const;

/** FR6: develop may write only Tasks/Dev-Agent-Record/Change-Log/Status; AC/Dev-Notes/Testing are read-only. */
export function isWritableStorySection(heading: string): boolean {
  const h = heading.trim().toLowerCase().replace(/^#+\s*/, '');
  if (READONLY.some((r) => h === r || h.startsWith(r))) return false;
  return WRITABLE.some((w) => h === w || h.startsWith(w));
}

// --- FR6 coverage-gate resolver (AC5 — NEVER hard-code 80/95) ---

export interface CoverageGate {
  source: 'repo-config' | 'none';
  threshold: number | null;
}

/**
 * Read the coverage threshold from the cloned repo's OWN config text (e.g. a jest/vitest/nyc
 * coverageThreshold / a CI gate). Returns { source:'none', threshold:null } when absent.
 * MUST NOT fall back to a framework constant (FR6).
 */
export function resolveCoverageGate(repoConfigText: string | null | undefined): CoverageGate {
  if (!repoConfigText) return { source: 'none', threshold: null };
  // Line-based extraction (no YAML/JSON parser in the dep set — precedent: always-load-context.ts).
  // Match common shapes: `"lines": 90`, `branches: 80`, `--coverage-threshold=85`.
  const m = repoConfigText.match(/(?:lines|branches|statements|functions|coverage[-_ ]?threshold)["'\s:=]+(\d{1,3})/i);
  if (!m) return { source: 'none', threshold: null };
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < 0 || n > 100) return { source: 'none', threshold: null };
  return { source: 'repo-config', threshold: n };
}
```

**Spec** (`develop-output.spec.ts`) — mirror `story-status.spec.ts` style:

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isWritableStorySection, resolveCoverageGate, developOutputSchema } from './develop-output.ts';

test('isWritableStorySection: allows the FR6 surface', () => {
  for (const h of ['Tasks / Subtasks', 'Dev Agent Record', 'File List', 'Status', 'Change Log']) {
    assert.equal(isWritableStorySection(h), true, h);
  }
});

test('isWritableStorySection: rejects read-only sections', () => {
  for (const h of ['Acceptance Criteria', 'Dev Notes', 'Testing', 'Story']) {
    assert.equal(isWritableStorySection(h), false, h);
  }
});

test('resolveCoverageGate: reads repo config, no hard-code', () => {
  assert.deepEqual(resolveCoverageGate('coverageThreshold: { lines: 90 }'), { source: 'repo-config', threshold: 90 });
  assert.deepEqual(resolveCoverageGate(null), { source: 'none', threshold: null });
  assert.deepEqual(resolveCoverageGate('no coverage here'), { source: 'none', threshold: null });
});

test('developOutputSchema: rejects bad testStatus', () => {
  assert.throws(() => developOutputSchema.parse({ testStatus: 'maybe' }));
});
```

### Task 2: sandbox-bound test-run tool

**Files to create:**
- `src/mastra/tools/develop-story/run-tests.ts` (pure helper + `.spec.ts`)
- `src/mastra/tools/develop-story/run-tests-tool.ts` (`createTool` wrapper)

**Pattern** — read the sandbox off `requestContext` and route through `runRepoCommand` (NFR9). Mirror
the `bindSandboxStep` handle convention (`requestContext.set('sandbox', sandbox)`):

```ts
// run-tests-tool.ts
import { createTool } from '@mastra/core/tools';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
import { z } from 'zod';
import { runRepoCommand } from '../../workspace/develop-story/sandbox';
import { classifyTestRun } from './run-tests';

export const runTestsTool = createTool({
  id: 'run-repo-tests',
  description:
    "Run the target repo's test command INSIDE the per-run sandbox bound to workingDir (NFR9). Reads the sandbox handle off requestContext — never host child_process. Returns pass/fail + truncated output + coverage gate read from the repo's own config (FR6).",
  inputSchema: z.object({
    command: z.string().default('npm').describe('Test runner command (target-repo policy)'),
    args: z.array(z.string()).default(['test']),
    coverageConfigFile: z.string().optional().describe('Clone-relative repo config carrying the coverage threshold (FR6)'),
  }),
  outputSchema: z.object({
    testStatus: z.enum(['pass', 'fail', 'none']),
    exitCode: z.number().int().nullable(),
    output: z.string().describe('Truncated combined stdout/stderr'),
    coverage: z.object({ source: z.enum(['repo-config', 'none']), threshold: z.number().nullable(), met: z.boolean().nullable() }),
  }),
  execute: async ({ command, args, coverageConfigFile }, { requestContext }) => {
    if (!requestContext) throw new Error('runTestsTool: requestContext missing — cannot resolve the per-run sandbox (NFR9)');
    const sandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
    if (!sandbox) throw new Error('runTestsTool: sandbox handle absent — bindSandboxStep (Phase -1) has not run');
    const result = await runRepoCommand(sandbox, command, args); // NFR9 single command-exec seam
    return classifyTestRun({ result, requestContext, coverageConfigFile });
  },
});
```

`run-tests.ts` holds the pure `classifyTestRun` (exit-code → pass/fail/none, output truncation,
`resolveCoverageGate` over the repo config text) so it is fully unit-tested under strip-types. Reuse
`resolveCoverageGate` from Task 1 — do NOT re-implement the threshold logic.

> **Decision to record in Dev Agent Record:** the *code-edit* primitive. For a `LocalSandbox`,
> `workingDirectory === workingDir === the clone`, so writing source files via `node:fs` rooted at
> `repoRoot(requestContext)` lands in the same place the sandbox sees. To stay provider-agnostic for a
> future *remote* sandbox, prefer routing file writes through the sandbox FS API if/when one is
> available; until then, repoRoot-rooted edits are acceptable and match the existing tool seam.
> **Test execution, however, MUST always go through `runRepoCommand`** (NFR9) — that is non-negotiable.
> Pick the edit primitive and record the choice.

### Task 3: FR6 restricted story-doc write tool

**Files to create:**
- `src/mastra/tools/develop-story/dev-record.ts` (pure helper + `.spec.ts`)
- `src/mastra/tools/develop-story/dev-record-tool.ts` (`createTool` wrapper)

**Pattern to copy** — `story-status-tool.ts` exactly (the `requestContext` guard + `repoRoot` seam):

```ts
// dev-record-tool.ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { applyDevRecordEdits } from './dev-record';

export const devRecordTool = createTool({
  id: 'write-dev-record',
  description:
    'Apply develop-stage edits to a story doc — tick Tasks/Subtasks checkboxes, append Dev Agent Record / File List / Completion Notes, set Status — rooted at the per-run clone. FR6 restricted write surface: REFUSES edits to Acceptance Criteria / Dev Notes / Testing.',
  inputSchema: z.object({
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
    tickTasks: z.array(z.string()).default([]).describe('Task/subtask labels to mark complete'),
    appendDevRecord: z.string().optional().describe('Markdown to append under Dev Agent Record'),
    setStatus: z.string().optional().describe('New verbatim status (frontmatter + body)'),
  }),
  outputSchema: z.object({ storyFile: z.string(), edited: z.array(z.string()), rejected: z.array(z.string()) }),
  execute: async ({ storyFile, tickTasks, appendDevRecord, setStatus }, { requestContext }) => {
    if (!requestContext) throw new Error('devRecordTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    const storyFileAbs = path.join(repoRoot(requestContext), storyFile);
    return { storyFile, ...applyDevRecordEdits({ storyFileAbs, tickTasks, appendDevRecord, setStatus }) };
  },
});
```

`dev-record.ts` holds the pure read-file → locate-section → guarded-write logic (injectable
`FileReader`/`FileWriter` like `story-status.ts`). **Every** write target passes through
`isWritableStorySection` (Task 1); a write aimed at a read-only section is **rejected** (collected in
`rejected[]`, never written). The dual-status set reuses 9.1's `promotionEdits()` semantics (frontmatter
kebab + body Title Case) where applicable.

### Task 4: `develop-agent.ts`

**Files to create:** `src/mastra/agents/develop-story/develop-agent.ts`

```ts
import { Agent } from '@mastra/core/agent';
import { developOutputSchema } from './develop-output';
import { alwaysLoadContextTool } from '../../tools/develop-story/always-load-context-tool';
import { planFreshnessTool } from '../../tools/develop-story/plan-freshness-tool';
import { storyStatusTool } from '../../tools/develop-story/story-status-tool';
import { runTestsTool } from '../../tools/develop-story/run-tests-tool';
import { devRecordTool } from '../../tools/develop-story/dev-record-tool';

export const developAgent = new Agent({
  id: 'develop-agent',
  name: 'Develop Agent',
  instructions: `<ported develop instructions — see below>`,
  model: 'google/gemini-2.5-flash', // provider-prefixed (FR7); confirm a coding model at impl time
  structuredOutput: { schema: developOutputSchema },
  tools: { alwaysLoadContextTool, planFreshnessTool, storyStatusTool, runTestsTool, devRecordTool },
});
```

**Instruction content to port** (from `.claude/skills/develop/SKILL.md`):
- Implement toward the **Acceptance Criteria** (read-only — never edit them); follow the Dev Notes /
  Testing guidance (also read-only).
- On the **first iteration**, use the supplied **surface map** + the **plan file** (`planFreshnessTool`)
  + the **always-load set** (`alwaysLoadContextTool`) as context; do NOT re-derive them (the contract
  rule — honour prepended context, no second discovery pass).
- Run tests **only** through `runTestsTool` (the sandbox seam); classify pass/fail; read any coverage
  gate from the repo config (never hard-code `80`/`95`).
- Write **only** the FR6 surface via `devRecordTool`: tick task checkboxes, fill Dev Agent Record /
  File List / Completion Notes, set Status (`In Progress` per iteration; `Ready for Review` on
  completion). The tool itself rejects read-only-section writes — but instruct the agent never to
  attempt them.
- Encode the **FR19 autonomous defaults**: Draft-readiness gate = affirmative; alignment mismatch →
  align code to the document (document is source of truth); never pause for human input.
- Encode the **FR7 three-strikes** in-iteration cap: 1st failure → analyse + fix; 2nd → re-examine via
  the triage `next_file` hint; 3rd → set `blocker.halted = true` and document the blocker (per-attempt
  summaries, strategies tried, suspected root causes).

> **Scope note for the implementer:** the bounded ≤5 develop loop, the loop-audit agent (reads
> `{status, completed, total, lastCommitHash}`), the surface-map agent (~20-file cap), and the
> test-triage agent are **Story 9.7 / global Epic 10** — NOT this story. `developAgent` performs **one**
> iteration's work and reports it; it does not loop, count commits, or build the surface map itself.

### Task 5: register additively

**File:** `src/mastra/index.ts`

```ts
import { developAgent } from './agents/develop-story/develop-agent';
// ...
agents: { weatherAgent, /* reviewAgent (9.1), */ developAgent },   // additive — weatherAgent untouched
```

### Task 6: throwaway harness (IV1–IV3)

A `scratch-*.ts` (uncommitted) that:
1. Provisions a cloned-repo fixture (tiny target repo + story doc + trivial test) under a temp dir.
2. `const sandbox = createRunSandbox({ workingDir }); await sandbox.start();`
3. Builds a `requestContext` with `workingDir` = the clone **and** `sandbox` = the handle.
4. `const result = await developAgent.generate(prompt, { requestContext }); const out = await result.object;`
5. Asserts: `out.filesModified.length >= 1` + `out.testStatus` set (IV1); the test command ran on the
   sandbox, not host (IV2); the fixture story's AC/Dev-Notes/Testing are byte-for-byte unchanged (IV3).

Delete after verification (cannot be a `.spec.ts` — `@mastra/core` fails under strip-types).

### Task 7: regression gate

`npx tsc --noEmit` and `npm test` both clean; confirm the `weatherAgent`/composition still loads.

## Key Patterns and References

- **Command-exec seam (NFR9)**: `workspace/develop-story/sandbox.ts` `runRepoCommand(sandbox, …)` —
  the single point every target-repo command routes through; sandbox handle stashed by
  `bindSandboxStep` via `requestContext.set('sandbox', …)`.
- **Path seam (FR21)**: `tools/develop-story/repo-root.ts` `repoRoot(requestContext)`.
- **Pure-helper + thin-tool split**: `story-status.ts` (tested) vs `story-status-tool.ts` (no spec);
  `always-load-context.ts` line-based config parsing (no YAML parser in the dep set).
- **Agent shape**: `weather-agent.ts`; sibling structured-output agent: `reviewAgent` (Story 9.1).
- **Structured output**: `architecture/concepts/coding-standards.md#schemas-zod` (`structuredOutput` +
  `await result.object`).

## Testing Approach

- Unit (strip-types, `npm test`): `develop-output.spec.ts`, `run-tests.spec.ts`, `dev-record.spec.ts` —
  pure logic only (`isWritableStorySection`, `resolveCoverageGate`, `classifyTestRun`,
  `applyDevRecordEdits`).
- Type check: `npx tsc --noEmit`.
- Behavioural: throwaway harness over a cloned-repo fixture (IV1–IV3), exercising the sandbox seam.
- Regression: existing spec suite + composition load (IV4).
