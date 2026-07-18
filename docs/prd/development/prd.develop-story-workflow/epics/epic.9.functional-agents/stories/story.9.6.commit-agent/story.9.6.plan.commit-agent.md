---
id: story.9.6.plan
title: "Implementation Plan: commitAgent — Conventional-Commit message"
type: plan
story-ref: story.9.6.commit-agent.md
---

# Implementation Plan: `commitAgent` — Conventional-Commit message

> Requirements and acceptance criteria: [story.9.6.commit-agent.md](story.9.6.commit-agent.md)

## Overview

Create the `commitAgent` — the simplest functional agent in Epic 9. It is a pure text-generation
node that receives the accepted story's change set as message context and returns a
`commitOutputSchema`-typed structured object containing the Conventional-Commit message. No tools,
no document writes, no clarifications output. All git operations remain in the deterministic
Story-7.2 commit tool (global Epic 10).

## Task-by-Task Implementation Guide

### Task 1: Type-strip-safe commit output core

**Files to create:**
- `src/mastra/agents/develop-story/commit-output.ts` — pure module, imports only `zod`
- `src/mastra/agents/develop-story/commit-output.spec.ts` — node:test spec

**`commit-output.ts` — complete implementation:**

```typescript
import { z } from 'zod';

export const COMMIT_TYPES = ['feat', 'fix', 'docs', 'style', 'refactor', 'perf', 'test', 'chore', 'ci', 'build'] as const;

export type CommitType = typeof COMMIT_TYPES[number];

export const commitOutputSchema = z.object({
  commitMessage: z.string().describe('Full formatted Conventional-Commit message ready to pass to the commit tool'),
  type: z.enum(COMMIT_TYPES).describe('Conventional-Commit type per git-strategy.md allowed set'),
  scope: z.string().describe('Functional area or story.{epic}.{story} identifier'),
  description: z.string().max(72).describe('Short imperative summary, ≤72 chars'),
  body: z.string().nullable().describe('Optional expanded body; null if one-liner suffices'),
});

export type CommitOutput = z.infer<typeof commitOutputSchema>;

const SUBJECT_REGEX = /^(feat|fix|docs|style|refactor|perf|test|chore|ci|build)\([^)]+\): .{1,72}$/;

export function validateConventionalCommit(message: string): boolean {
  const subject = message.split('\n')[0];
  return SUBJECT_REGEX.test(subject);
}
```

**`commit-output.spec.ts` — complete test coverage:**

```typescript
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { commitOutputSchema, validateConventionalCommit } from './commit-output';

describe('commitOutputSchema', () => {
  it('accepts valid output', () => {
    const result = commitOutputSchema.parse({
      commitMessage: 'feat(develop-story): add commitAgent',
      type: 'feat',
      scope: 'develop-story',
      description: 'add commitAgent',
      body: null,
    });
    assert.equal(result.type, 'feat');
    assert.equal(result.body, null);
  });

  it('accepts output with body', () => {
    const result = commitOutputSchema.parse({
      commitMessage: 'feat(develop-story): add commitAgent\n\nAdds commitAgent to the pipeline.',
      type: 'feat',
      scope: 'develop-story',
      description: 'add commitAgent',
      body: 'Adds commitAgent to the pipeline.',
    });
    assert.ok(result.body);
  });

  it('rejects invalid type', () => {
    assert.throws(() =>
      commitOutputSchema.parse({
        commitMessage: 'build-system(scope): desc',
        type: 'build-system',
        scope: 'scope',
        description: 'desc',
        body: null,
      }),
    );
  });

  it('rejects description longer than 72 chars', () => {
    const longDesc = 'a'.repeat(73);
    assert.throws(() =>
      commitOutputSchema.parse({
        commitMessage: `feat(scope): ${longDesc}`,
        type: 'feat',
        scope: 'scope',
        description: longDesc,
        body: null,
      }),
    );
  });
});

describe('validateConventionalCommit', () => {
  it('accepts well-formed subject', () => {
    assert.ok(validateConventionalCommit('feat(develop-story): add commitAgent (#92)'));
  });

  it('accepts subject with 72-char description', () => {
    const desc = 'a'.repeat(72);
    assert.ok(validateConventionalCommit(`feat(scope): ${desc}`));
  });

  it('rejects missing type prefix', () => {
    assert.equal(validateConventionalCommit('add commitAgent to the pipeline'), false);
  });

  it('rejects missing scope parens', () => {
    assert.equal(validateConventionalCommit('feat: description without scope'), false);
  });

  it('rejects description over 72 chars', () => {
    const longDesc = 'a'.repeat(73);
    assert.equal(validateConventionalCommit(`feat(scope): ${longDesc}`), false);
  });

  it('rejects missing colon-space separator', () => {
    assert.equal(validateConventionalCommit('feat(scope)description'), false);
  });
});
```

### Task 2: Build the `commitAgent`

**File to create:** `src/mastra/agents/develop-story/commit-agent.ts`

```typescript
import { Agent } from '@mastra/core/agent';
import { commitOutputSchema } from './commit-output';

export const commitAgent = new Agent({
  id: 'commit-agent',
  name: 'Commit Agent',
  model: 'google/gemini-2.5-flash',  // record chosen model in Dev Agent Record at implementation time
  instructions: `You are the Commit Agent in the develop-story pipeline.

Your role is to craft a Conventional-Commit message for the accepted story's terminal commit.
You receive the accepted story's change set — a list of modified/added/deleted files and a
summary of their purpose — as message context.

## Commit Message Format (per git-strategy.md / CR5)

Format: <type>(<scope>): <description>

[optional body]

Allowed types: feat, fix, docs, style, refactor, perf, test, chore, ci, build

Rules:
- description MUST be ≤ 72 characters, imperative mood, no trailing period
- scope is the functional area (e.g. develop-story, story.9.6) derived from the change set
- body is optional — include only when a one-liner does not fully describe the change; list key
  changes as bullet points ("- what changed and why")
- body is separated from the subject by a blank line

## Type Selection

Infer the type from the dominant change nature:
- New feature files (.ts source, new agent/tool/workflow) → feat
- Documentation files only (.md, .yaml story/plan docs) → docs
- Test files only (.spec.ts) → test
- Bug fix in existing file without new feature surface → fix
- Refactoring without behaviour change → refactor
- Build/config changes (.json, .yaml config) → chore
- Mixed: pick the primary intent (new feature + its tests → feat; doc + story update → docs)

## Scope Selection

Use the most specific accurate scope:
- Changes confined to a single Mastra sub-system → that sub-system name (e.g. develop-story)
- Changes to index.ts registration only → mastra
- When in doubt, use story.{epic}.{story} (e.g. story.9.6)

## Output

Return a commitOutputSchema-conforming object. The commitMessage field MUST be the complete,
ready-to-use message string (subject + optional blank line + body). It will be passed verbatim
to the deterministic Stage-7.2 commit tool — do not add any Markdown or formatting beyond the
Conventional-Commit spec.`,
  structuredOutput: { schema: commitOutputSchema },
  // No tools — the change set is injected as generation context by the deterministic commit stage
});
```

**Notes:**
- The model string `'google/gemini-2.5-flash'` matches the `weatherAgent` precedent in this repo; verify against the actual lockfile at implementation time and record the chosen string in the Dev Agent Record.
- `tools: {}` is omitted intentionally — this agent needs no tools.
- `structuredOutput: { schema: commitOutputSchema }` wires the Zod schema; caller reads `await result.object`.

### Task 3: Register additively

**File to modify:** `src/mastra/index.ts`

Locate the `agents: { weatherAgent }` entry in the `new Mastra({...})` constructor call and extend it:

```typescript
// Before:
agents: { weatherAgent },

// After:
agents: { weatherAgent, commitAgent },
```

Add the import at the top of the file alongside existing agent imports:

```typescript
import { commitAgent } from './agents/develop-story/commit-agent';
```

**Constraint**: touch nothing else — no changes to scorers, storage, logger, observability, editor, or existing agents.

### Task 4: Throwaway harness verification

A throwaway harness (not committed as a `.spec.ts`) invokes `commitAgent.generate()` against two fixtures:

```typescript
// throwaway-harness.ts (delete after verification)
import { commitAgent } from './src/mastra/agents/develop-story/commit-agent';
import { validateConventionalCommit } from './src/mastra/agents/develop-story/commit-output';

// IV1 — feature fixture
const featureResult = await commitAgent.generate([{
  role: 'user',
  content: `Changed files:
- src/mastra/agents/develop-story/commit-agent.ts (new — exports commitAgent)
- src/mastra/agents/develop-story/commit-output.ts (new — exports commitOutputSchema, validateConventionalCommit)
- src/mastra/agents/develop-story/commit-output.spec.ts (new — unit tests for commit-output)
- src/mastra/index.ts (modified — added commitAgent to agents registration)

Story: Story 9.6 — commitAgent — Conventional-Commit message`,
}]);
const featureOut = featureResult.object;
console.assert(featureOut.type === 'feat', 'IV1: type should be feat');
console.assert(validateConventionalCommit(featureOut.commitMessage), 'IV1: message must be valid');
console.assert(featureOut.description.length <= 72, 'IV1: description must be ≤72 chars');

// IV2 — docs fixture
const docsResult = await commitAgent.generate([{
  role: 'user',
  content: `Changed files:
- docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.6.commit-agent/story.9.6.commit-agent.md (new story doc)
- docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/stories/story.9.6.commit-agent/story.9.6.plan.commit-agent.md (new plan)`,
}]);
const docsOut = docsResult.object;
console.assert(docsOut.type === 'docs', 'IV2: type should be docs');
```

### Task 5: Regression gate

```bash
npx tsc --noEmit       # must exit 0
npm test               # existing .spec.ts suite must be green
```

If `tsc` fails, the most likely cause is an import error (wrong relative path or missing export from `commit-output.ts`). Check that `commit-agent.ts` imports `commitOutputSchema` without a `.ts` extension.

## Key Patterns and References

- **Agent construction pattern**: `src/mastra/agents/weather-agent.ts` is the canonical reference — `new Agent({ id, name, model, instructions, structuredOutput })`.
- **Pure output module pattern**: `src/mastra/tools/develop-story/story-status.ts` / `story-status.spec.ts` — the same strip-types-safe split used here.
- **Registration pattern**: `src/mastra/index.ts` — additive `agents: { weatherAgent, commitAgent }` with a top-level import.
- **`structuredOutput` read pattern**: `await result.object` — verified against `@mastra/core 1.38.0`.
  [Source: architecture/concepts/coding-standards.md#schemas-zod]

## Testing Approach

All automated tests live in `commit-output.spec.ts` (runs under `node --experimental-strip-types`).
The `commit-agent.ts` Agent file is tested only via: (a) `tsc --noEmit` for type correctness; (b) the throwaway harness for functional verification. No committed spec for the agent file.

Test file location: `src/mastra/agents/develop-story/commit-output.spec.ts`
Co-located with source: `src/mastra/agents/develop-story/commit-output.ts`
