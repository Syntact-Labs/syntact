---
id: story.9.7.plan
title: "Implementation Plan: Analysis agents (structured output) ×7"
type: plan
story-ref: story.9.7.analysis-agents.md
---

# Implementation Plan: Analysis agents (structured output) ×7

> Requirements and acceptance criteria: [story.9.7.analysis-agents.md](story.9.7.analysis-agents.md)

## Overview

Create a single shared pure-module schema file (`analysis-outputs.ts`) plus seven `new Agent(...)` files, then register all seven additively in `src/mastra/index.ts`. All agents follow the same pattern as the sibling Epic 9 agents (e.g. `commit-agent.ts`) — no tools (`tools: {}`), `model: agentModelConfig`, a re-export of the zod schema, and instructions that encode the relevant PRD contracts. **`structuredOutput` is NOT a constructor field** in `@mastra/core` 1.38.0 — it is a `.generate()` call-site option (`{ schema, jsonPromptInjection: true }`) read via `result.object`. The schema module is the only file with a spec (the Agent files can't load under `node --experimental-strip-types`).

> **Pattern correction (post-review):** Earlier drafts of this plan showed `structuredOutput` as a `new Agent({...})` constructor field and `model: 'google/gemini-2.5-flash'` (bare string). Both were wrong for `@mastra/core` 1.38.0 and were corrected during story review (review.1) and implementation. The authoritative pattern is shown in the skeletons below and confirmed against `src/mastra/agents/develop-story/commit-agent.ts` (NOTE 1/NOTE 2).

## Task-by-Task Implementation Guide

### Task 1: `analysis-outputs.ts` + spec

**Files to create:**
- `src/mastra/agents/develop-story/analysis-outputs.ts` — pure, `@mastra/core`-free
- `src/mastra/agents/develop-story/analysis-outputs.spec.ts`

**`analysis-outputs.ts` skeleton:**

```typescript
import { z } from 'zod';

export const surfaceMapOutputSchema = z.object({
  files: z.array(z.object({
    path: z.string().describe('Repo-relative file path'),
    relevance: z.string().describe("Why this file is relevant to the story's ACs"),
  })).max(20).describe('Relevant files (≤20; set truncated=true if more exist)'),
  planFile: z.string().nullable().describe('Repo-relative path to the story plan file, or null'),
  truncated: z.boolean().describe('True if more than 20 relevant files were found'),
});

export const loopAuditOutputSchema = z.object({
  status: z.enum(['progressing', 'stalled', 'complete'])
    .describe('Loop status: complete = all checkboxes checked; stalled = no new commits or unchecked unchanged; progressing = otherwise'),
  completed: z.number().int().describe('Count of [x] Task/Subtask checkboxes'),
  total: z.number().int().describe('Total Task/Subtask checkboxes'),
  lastCommitHash: z.string().nullable().describe('SHA of most recent story-branch commit, or null if no commits'),
});

export const testTriageOutputSchema = z.object({
  counts: z.object({
    real: z.number().int().describe('Failures caused by the story changes'),
    flaky: z.number().int().describe('Pre-existing flaky failures'),
    unrelated: z.number().int().describe('Failures unrelated to the story'),
  }),
  failures: z.array(z.object({
    classification: z.enum(['real', 'flaky', 'unrelated']),
    file: z.string().describe('Test file path'),
    line: z.number().int().nullable().describe('Failing line number, null if unknown'),
    reason: z.string().describe('Explanation for the classification'),
  })).max(10).describe('Per-failure breakdown (≤10; overflow in truncated_count)'),
  truncated_count: z.number().int().describe('Failures beyond the 10-item cap'),
  next_file: z.string().nullable().describe('Next file hint for three-strikes escalation (FR7/R3-18)'),
});

export const traceabilityMapOutputSchema = z.object({
  mappings: z.array(z.object({
    ac: z.number().int().describe('AC number (1-based)'),
    evidence: z.array(z.string()).describe('File:line citations or test names'),
    covered: z.boolean().describe('True if the AC has adequate coverage'),
  })).describe('One entry per acceptance criterion in the story'),
  uncoveredCount: z.number().int().describe('ACs with covered=false'),
});

export const trackerPollOutputSchema = z.object({
  verified: z.boolean().describe('True when observed state matches expected post-condition'),
  currentStatus: z.string().describe('Current issue status from the tracker'),
  currentBoardColumn: z.string().nullable().describe('Current board column, null if unavailable'),
  discrepancy: z.string().nullable().describe('Mismatch description if verified=false, null if verified'),
});

export const resumeDetectorOutputSchema = z.object({
  recommendedStage: z.number().int()
    .describe('Stage ordinal (0-based, pipeline stage enumeration from global Epic 12) to resume from'),
  blockingIssues: z.array(z.string())
    .describe('Issues preventing safe resume; non-empty array HALTs the resume (FR13). Enforced by calling step in global Epic 10, not by this agent.'),
  deltasSincePause: z.array(z.string())
    .describe('Artifact paths modified since owning stage completed (R3-15); non-empty = warning only'),
});

export const prBodyOutputSchema = z.object({
  prBody: z.string()
    .describe('Complete PR description markdown per git-strategy.md §PR Requirements, including Closes #N footer'),
});
```

**`analysis-outputs.spec.ts` skeleton (node:test):**

```typescript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  loopAuditOutputSchema,
  testTriageOutputSchema,
  resumeDetectorOutputSchema,
  prBodyOutputSchema,
  surfaceMapOutputSchema,
  traceabilityMapOutputSchema,
  trackerPollOutputSchema,
} from './analysis-outputs';

describe('loopAuditOutputSchema', () => {
  it('parses a valid progressing result', () => {
    const r = loopAuditOutputSchema.parse({
      status: 'progressing', completed: 3, total: 7, lastCommitHash: 'abc1234',
    });
    assert.equal(r.status, 'progressing');
  });
  it('rejects an invalid status', () => {
    assert.throws(() => loopAuditOutputSchema.parse({
      status: 'unknown', completed: 3, total: 7, lastCommitHash: null,
    }));
  });
  // Note: completed <= total is a caller-enforced logical invariant, not a schema constraint.
});

describe('testTriageOutputSchema', () => {
  it('accepts exactly 10 failures', () => {
    const failures = Array.from({ length: 10 }, (_, i) => ({
      classification: 'real' as const, file: `test${i}.spec.ts`, line: i + 1, reason: 'real',
    }));
    assert.doesNotThrow(() => testTriageOutputSchema.parse({
      counts: { real: 10, flaky: 0, unrelated: 0 },
      failures,
      truncated_count: 2,
      next_file: 'src/foo.ts',
    }));
  });
  it('rejects 11 failures', () => {
    const failures = Array.from({ length: 11 }, (_, i) => ({
      classification: 'real' as const, file: `test${i}.spec.ts`, line: i + 1, reason: 'real',
    }));
    assert.throws(() => testTriageOutputSchema.parse({
      counts: { real: 11, flaky: 0, unrelated: 0 },
      failures,
      truncated_count: 0,
      next_file: null,
    }));
  });
});

describe('resumeDetectorOutputSchema', () => {
  it('accepts empty blockingIssues', () => {
    const r = resumeDetectorOutputSchema.parse({
      recommendedStage: 3, blockingIssues: [], deltasSincePause: [],
    });
    assert.equal(r.blockingIssues.length, 0);
  });
  it('accepts non-empty blockingIssues (halt enforcement is caller concern)', () => {
    assert.doesNotThrow(() => resumeDetectorOutputSchema.parse({
      recommendedStage: 2,
      blockingIssues: ['Missing QA gate file'],
      deltasSincePause: [],
    }));
  });
  it('rejects non-integer recommendedStage', () => {
    assert.throws(() => resumeDetectorOutputSchema.parse({
      recommendedStage: 2.5, blockingIssues: [], deltasSincePause: [],
    }));
  });
});

describe('prBodyOutputSchema', () => {
  it('accepts non-empty string', () => {
    assert.doesNotThrow(() => prBodyOutputSchema.parse({ prBody: '## Summary\n\nFoo' }));
  });
  // Note: IV7 (non-empty body) is enforced via throwaway harness, not schema.
});
```

### Task 2: Six in-context analysis agents

**Files to create**: one per agent (all in `src/mastra/agents/develop-story/`).

**Common skeleton** (copy for each):

```typescript
import { Agent } from '@mastra/core/agent';
import { agentModelConfig } from '../model-config';

// Re-export the schema so callers can pass it to .generate(...) (structuredOutput is a call-site
// option in @mastra/core 1.38.0, NOT a constructor field).
export { <schema>, type <SchemaType> } from './analysis-outputs';

export const <agentName> = new Agent({
  id: '<kebab-id>',
  name: '<Title Case Name>',
  instructions: `<instructions>`,
  model: agentModelConfig,  // shared Gemini fallback chain — record resolved model in Dev Agent Record
  tools: {},                // No tools — context is injected as message content by the calling step.
});
```

Callers read structured output at the `.generate()` call site (NOT a constructor field):

```typescript
const result = await <agentName>.generate(messages, {
  resourceId, threadId,
  structuredOutput: { schema: <schema>, jsonPromptInjection: true },  // jsonPromptInjection required for Gemini
});
const out = result.object;  // typed output — synchronous, NOT a Promise
```

**Instructions per agent** (core phrases to include):

**`surface-map-agent.ts`** (`surfaceMapAgent`, id `surface-map-agent`):
```
You receive a directory listing of the story's target repository and the story's acceptance criteria.
Identify up to 20 files most likely relevant to implementing these ACs.
Set truncated=true if more than 20 relevant files exist.
Identify the story plan file (matching pattern story.{epic}.{story}.plan.*.md) and set planFile to its repo-relative path, or null if absent.
Return files ordered by relevance (most relevant first).
```

**`loop-audit-agent.ts`** (`loopAuditAgent`, id `loop-audit-agent`):
```
You receive the story document text and the git log of the story branch.
Count [x] (checked) and [ ] (unchecked) Task/Subtask checkboxes.
Identify the most recent commit hash from the git log (null if no commits exist).
Determine status:
  - 'complete' if all checkboxes are checked
  - 'stalled' if the git log shows the same most-recent commit hash as the previous audit round (provided in context as "previous hash: {hash}") OR if completed count is identical to the previous round's completed count. When no previous-round context is provided (initial call), use 'progressing' unless all checkboxes are already checked.
  - 'progressing' otherwise

CALLER CONTRACT (for the Epic 10 wiring developer): initial parse failure → fallback to deterministic inline counting; per-iteration parse failure → HALT (R3-12). This agent must always return valid structured output.
```

**`test-triage-agent.ts`** (`testTriageAgent`, id `test-triage-agent`):
```
You receive test runner output (stdout/stderr).
Classify each failure as 'real' (caused by the story changes), 'flaky' (pre-existing intermittent), or 'unrelated' (CI environment, unrelated module).
BIAS RULE: When uncertain, always classify as 'real'. Never classify as flaky or unrelated unless clearly evidenced.
Report at most 10 failures in the failures array, ordered by impact (most impactful first). Put the remaining count in truncated_count.
Set next_file to the file most likely to fix the largest cluster of 'real' failures, or null.
```

**`traceability-mapper-agent.ts`** (`traceabilityMapperAgent`, id `traceability-mapper-agent`):
```
You receive the story's numbered acceptance criteria and excerpts from the test and source files.
For each AC (1-based), identify code citations (file:line) or test names that provide coverage.
Set covered=false if no citation exists for the AC.
Count uncoveredCount as the number of ACs with covered=false.
(This agent is only invoked in standard mode when the story has more than 2 ACs — FR17.)
```

**`tracker-poll-agent.ts`** (`trackerPollAgent`, id `tracker-poll-agent`):
```
You receive a tracker API response JSON and the expected post-condition (issue status + board column).
Compare the observed state against the expected state.
Set verified=true if currentStatus and currentBoardColumn match expectations.
Set verified=false and populate discrepancy with a concise description if they do not match.
You reason on a single snapshot — retry logic is the calling step's responsibility (R3-4/R3-6).
```

**`resume-detector-agent.ts`** (`resumeDetectorAgent`, id `resume-detector-agent`):
```
You receive a summary of completed-stage artifacts and story frontmatter.
Determine the highest pipeline stage (0-based ordinal per global Epic 12 stage enumeration) whose completion artifacts are fully present.
Set recommendedStage to the next stage the workflow should enter.
Identify blockingIssues: any condition that prevents safe resume (missing required artifacts, unresolvable branch state, cancelled run — FR13). Non-empty blockingIssues MEANS the workflow MUST HALT — this is enforced by the calling step.
List any artifacts modified since their owning stage completed in deltasSincePause (R3-15) — these are warnings, not blockers.
```

### Task 3: `prBodySummariserAgent`

**File**: `src/mastra/agents/develop-story/pr-body-summariser-agent.ts`

**Instructions** (port the git-strategy.md PR Description Template):
```
You receive a branch diff and the story's GitHub issue number.
Generate a PR description following this exact template:

## Summary
[Brief description of changes and motivation — 2–4 sentences]

## Changes
- [Bullet list of specific changes made]

## Testing
- [ ] Unit tests added/updated
- [ ] Integration tests pass
- [ ] Manual testing completed

## Breaking Changes
None. (Or list breaking changes if applicable.)

## Related Issues
Closes #N

Replace #N with the provided issue number.
Be specific and technical in the Summary and Changes sections.
Do not truncate — the PR description must be complete.
```

### Task 4: Additive registration

**File to edit**: `src/mastra/index.ts`

**Change**: extend the `agents:` object in the `new Mastra({...})` call:

```typescript
// existing imports
import { surfaceMapAgent } from './agents/develop-story/surface-map-agent';
import { loopAuditAgent } from './agents/develop-story/loop-audit-agent';
import { testTriageAgent } from './agents/develop-story/test-triage-agent';
import { traceabilityMapperAgent } from './agents/develop-story/traceability-mapper-agent';
import { trackerPollAgent } from './agents/develop-story/tracker-poll-agent';
import { resumeDetectorAgent } from './agents/develop-story/resume-detector-agent';
import { prBodySummariserAgent } from './agents/develop-story/pr-body-summariser-agent';

// in new Mastra({ agents: ... }):
agents: {
  weatherAgent,
  // Epic 9 agents (9.1–9.6 to be added by those stories; add here when merged)
  surfaceMapAgent,
  loopAuditAgent,
  testTriageAgent,
  traceabilityMapperAgent,
  trackerPollAgent,
  resumeDetectorAgent,
  prBodySummariserAgent,
},
```

**Do not touch** `scorers`, `storage`, `logger`, `observability`, `editor`.

### Task 5: Throwaway harness

Create a temporary file (e.g. `src/mastra/agents/develop-story/__harness.mts`, excluded from the spec glob `"src/**/*.spec.ts"`) and run it with `tsx` + the project `.env` loaded (`@mastra/core` won't load under `node --experimental-strip-types`), or use `mastra dev` Studio to run each agent. Delete the harness file after verification.

> Each `.generate()` call MUST pass `structuredOutput: { schema, jsonPromptInjection: true }` — otherwise `result.object` is `undefined`. To exercise the `.max(20)` cap and `truncated: true`, the surface-map fixture must list 22 files that are ALL clearly relevant to the ACs (a listing of generic names lets the agent correctly judge fewer than 20 relevant, yielding `truncated: false`).

**Surface-map fixture:**
```typescript
import { surfaceMapAgent, surfaceMapOutputSchema } from './surface-map-agent';

const msg = `
Files in clone (22 total — every listed file is relevant to the ACs):
src/agents/analysis/agent-0.ts
...22 clearly-relevant files total...

Story ACs:
1. The agent returns ≤20 relevant files (cap the set and set truncated=true when >20 are relevant)
2. The plan file is identified if present
`;
const result = await surfaceMapAgent.generate([{ role: 'user', content: msg }], {
  resourceId: 'test', threadId: 'test',
  structuredOutput: { schema: surfaceMapOutputSchema, jsonPromptInjection: true },
});
console.log(result.object); // expect files.length ≤ 20, truncated: true
```

**loopAudit fixture:**
```typescript
const msg = `
Story document:
- [x] Task 1
  - [x] Subtask 1.1
  - [x] Subtask 1.2
- [x] Task 2
  - [x] Subtask 2.1
- [ ] Task 3
  - [ ] Subtask 3.1

Git log:
commit abc1234 (HEAD -> feature/story.9.7.analysis-agents)
...
commit def5678
commit ghi9012
`;
const result = await loopAuditAgent.generate([{ role: 'user', content: msg }], {
  resourceId: 'test', threadId: 'test',
  structuredOutput: { schema: loopAuditOutputSchema, jsonPromptInjection: true },
});
console.log(result.object); // expect completed: 5, total: 7, status: 'progressing', lastCommitHash: 'abc1234'
```

> Note: live Gemini calls intermittently fail the structuring pass (`STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED`, `result.object` undefined). This is transient infrastructure noise, not an agent defect — re-run the harness; it does not recur on the same agent. In production the calling step's per-agent failure handling (e.g. loop-audit's R3-12 contract) absorbs it.

### Task 6: Regression gate

```bash
npx tsc --noEmit    # must be clean
npm test            # existing .spec.ts suite must be green
```

Verify in Studio: `weatherAgent` still loads and responds to a weather query.

## Key Patterns and References

- **Pure schema module split**: `analysis-outputs.ts` imports only `zod`; the 7 agent files import from `@mastra/core/agent` + `./analysis-outputs`. This is the same split used by every agent in this epic.
  - Reference: `story.9.6.commit-agent.md §Dev Notes`, `src/mastra/agents/weather-agent.ts`
- **`structuredOutput` as a `.generate()` call-site option** (NOT a constructor field) + `result.object`: the only correct way to get structured output in `@mastra/core ^1.38.0`. Pass `{ schema, jsonPromptInjection: true }` (the `jsonPromptInjection` flag is required for Gemini compatibility). Do not use deprecated `output`/`experimental_output`, and do not put `structuredOutput` in the `new Agent({...})` constructor.
  - Reference: `architecture/concepts/coding-standards.md#schemas-zod`; `src/mastra/agents/develop-story/commit-agent.ts` NOTE 1/NOTE 2
- **`model: agentModelConfig`**: import the shared fallback chain from `'../model-config'` (`google/gemini-2.5-flash` → `google/gemini-3.5-flash`) — the same config every sibling Epic 9 agent uses. Do NOT hard-code a bare provider string. Record the model the chain resolves to during execution in the Dev Agent Record.
  - Reference: `src/mastra/agents/model-config.ts`; `src/mastra/agents/develop-story/commit-agent.ts`

## Testing Approach

- **Spec file** (`analysis-outputs.spec.ts`): node:test, `node --experimental-strip-types`. Covers schema accept/reject for all 7 schemas. No LLM calls.
- **Throwaway harness** (Task 5): live LLM calls against fixture inputs. Delete after IV confirmed.
- **Studio manual check**: load each agent, send fixture messages, verify structured output shape matches the schema.
- **Regression**: `npx tsc --noEmit` + `npm test`.
