---
id: story.7.4.plan
title: "Implementation Plan: QA-cycle counter + plan-freshness tools"
type: plan
story-ref: story.7.4.qa-cycle-plan-freshness-tools.md
---

# Implementation Plan: QA-cycle counter + plan-freshness tools

> Requirements and acceptance criteria: [story.7.4.qa-cycle-plan-freshness-tools.md](story.7.4.qa-cycle-plan-freshness-tools.md)

## Overview

Two read-only deterministic tools, each following the Epic 7 split: a relative-import-free core
module with injected `node:fs` readers (unit-tested under `node:test`) plus a thin `createTool`
wrapper that wires `repoRoot(requestContext)` (tsc-only). `qa-cycle.ts` scans `.qa.{num}`/`.gate.{num}`
CR6 basenames and returns the loop's iteration index; `plan-freshness.ts` discovers the co-located
plan and compares its mtime against the story's. Both are self-contained (no import of 7.3's
`artifacts.ts` — see the story's "Relationship to Story 7.3" note), and add no git, no network, no new
dependency. The R3-22 retry/proceed-with-latest+warn loop is the Epic 10 consumer's job, **not** these
tools'.

## Task-by-Task Implementation Guide

### Task 1: `qa-cycle.ts` (core cycle-count logic)

**Files to create:**
- `src/mastra/tools/develop-story/qa-cycle.ts`

**Exact shape:**

```ts
import { readdirSync } from 'node:fs';

/** Injectable directory reader — default over node:fs; spec overrides with a fixed list. */
export type DirReader = (dir: string) => string[];

/** Default reader: missing dir ⇒ [] (not an error — pre-work state is "nothing run yet"). */
export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

type CycleType = 'qa' | 'gate';
const TYPE_EXT: Record<CycleType, string> = { qa: 'md', gate: 'yml' };

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * CR6: story.{epic}.{story}.{type}.{num}.{name}.{ext} — captures {num}.
 * Restated locally (not imported from 7.3's artifacts.ts) to keep this core
 * relative-import-free for `--experimental-strip-types` — same rationale 7.3
 * uses for its per-module ArtifactToolError.
 */
function cycleRegex(epic: string, story: string, type: CycleType): RegExp {
  const e = escapeRe(epic);
  const s = escapeRe(story);
  return new RegExp(`^story\\.${e}\\.${s}\\.${type}\\.(\\d+)\\..+\\.${TYPE_EXT[type]}$`);
}

export interface QaCycleResult {
  cycleCount: number;
  qaLatest: number | null;
  qaCount: number;
  gateLatest: number | null;
  gateCount: number;
}

export function qaCycleCount(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
}): QaCycleResult {
  const readDir = opts.readDir ?? defaultDirReader;
  const names = readDir(opts.storyDirAbs);

  const scan = (type: CycleType): { latest: number | null; count: number } => {
    const re = cycleRegex(opts.epic, opts.story, type);
    const nums: number[] = [];
    for (const name of names) {
      const m = re.exec(name);
      if (m) nums.push(Number(m[1]));
    }
    return { latest: nums.length ? Math.max(...nums) : null, count: nums.length };
  };

  const qa = scan('qa');
  const gate = scan('gate');
  const cycleCount = Math.max(qa.latest ?? 0, gate.latest ?? 0);
  return {
    cycleCount,
    qaLatest: qa.latest,
    qaCount: qa.count,
    gateLatest: gate.latest,
    gateCount: gate.count,
  };
}
```

**Notes:**
- `cycleCount = max(qaLatest, gateLatest, 0)` — the highest cycle that produced *any* artifact, so a
  partial final cycle (`qa.3` written, `gate.3` not yet) reports `cycleCount===3`.
- `count` is the number of matches (secondary signal); `cycleCount`/`*Latest` is the iteration index.
- `defaultDirReader` swallows the missing-dir error → `cycleCount:0` (IV1 empty case).

### Task 2: `plan-freshness.ts` (core freshness logic)

**Files to create:**
- `src/mastra/tools/develop-story/plan-freshness.ts`

**Exact shape:**

```ts
import { readdirSync, statSync } from 'node:fs';

export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolError';
  }
}

export type DirReader = (dir: string) => string[];
export type StatReader = (file: string) => { mtimeMs: number };

export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
export const defaultStatReader: StatReader = (file) => statSync(file);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** CR6 plan pattern: story.{epic}.{story}.plan.{name}.md */
function planRegex(epic: string, story: string): RegExp {
  return new RegExp(`^story\\.${escapeRe(epic)}\\.${escapeRe(story)}\\.plan\\..+\\.md$`);
}

/** First (lexicographically last, when several) matching plan basename, or null. */
export function findPlanFile(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
}): string | null {
  const readDir = opts.readDir ?? defaultDirReader;
  const re = planRegex(opts.epic, opts.story);
  const matches = readDir(opts.storyDirAbs).filter((n) => re.test(n)).sort();
  return matches.length ? matches[matches.length - 1] : null;
}

export interface PlanFreshnessResult {
  planFile: string | null;
  planExists: boolean;
  planMtimeMs: number | null;
  storyMtimeMs: number;
  isStale: boolean;
}

export function comparePlanFreshness(opts: {
  storyDirAbs: string;
  storyFileAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
  statFile?: StatReader;
}): PlanFreshnessResult {
  const statFile = opts.statFile ?? defaultStatReader;

  let storyMtimeMs: number;
  try {
    storyMtimeMs = statFile(opts.storyFileAbs).mtimeMs;
  } catch {
    throw new ToolError(`comparePlanFreshness: cannot stat story file at ${opts.storyFileAbs}`);
  }

  const planFile = findPlanFile({
    storyDirAbs: opts.storyDirAbs,
    epic: opts.epic,
    story: opts.story,
    readDir: opts.readDir,
  });
  if (!planFile) {
    return { planFile: null, planExists: false, planMtimeMs: null, storyMtimeMs, isStale: false };
  }

  const planMtimeMs = statFile(`${opts.storyDirAbs}/${planFile}`).mtimeMs;
  return {
    planFile,
    planExists: true,
    planMtimeMs,
    storyMtimeMs,
    isStale: planMtimeMs < storyMtimeMs, // plan older than story ⇒ stale (FR6); equal ⇒ fresh
  };
}
```

**Notes:**
- Missing **story** file ⇒ `ToolError` (AC4). Missing plan ⇒ `isStale:false` (nothing to re-discover).
- No retry / loop / HALT here — the tool reports `isStale` and the Epic 10 develop-stage gate owns
  the single re-discovery retry + proceed-with-latest + warn (R3-22).
- Use `node:path` `join` in the wrapper for the plan path; the inline `${dir}/${file}` above is
  illustrative — prefer `path.join(opts.storyDirAbs, planFile)` (still `node:` only, relative-import-free).

### Task 3: `createTool` wrappers (tsc-only)

**Files to create:**
- `src/mastra/tools/develop-story/qa-cycle-tool.ts`
- `src/mastra/tools/develop-story/plan-freshness-tool.ts`

**`qa-cycle-tool.ts`:**

```ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { qaCycleCount } from './qa-cycle';

export const qaCycleTool = createTool({
  id: 'count-qa-cycles',
  description:
    "Reconstruct the QA cycle count from a story's .qa.{num}/.gate.{num} CR6 artifacts in the per-run clone, for the bounded QA loop / skip gate.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "4"'),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyDir: z.string(),
    cycleCount: z.number().int().describe('Highest {num} across qa/gate artifacts; 0 when none'),
    qaLatest: z.number().int().nullable(),
    qaCount: z.number().int(),
    gateLatest: z.number().int().nullable(),
    gateCount: z.number().int(),
  }),
  execute: async ({ epic, story, storyDir }, { requestContext }) => {
    if (!requestContext) {
      throw new Error('qaCycleTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    }
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir);
    const r = qaCycleCount({ storyDirAbs, epic, story });
    return { storyDir, ...r };
  },
});
```

**`plan-freshness-tool.ts`:**

```ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { comparePlanFreshness } from './plan-freshness';

export const planFreshnessTool = createTool({
  id: 'check-plan-freshness',
  description:
    "Compare a story's plan vs story mtime (plan older ⇒ stale, FR6), rooted at the per-run clone. Pure comparator — reports isStale only; the retry + proceed-with-latest fallback (R3-22) is the develop-stage gate's job.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "4"'),
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyFile: z.string(),
    planFile: z.string().nullable(),
    planExists: z.boolean(),
    planMtimeMs: z.number().nullable(),
    storyMtimeMs: z.number(),
    isStale: z.boolean(),
  }),
  execute: async ({ epic, story, storyFile }, { requestContext }) => {
    if (!requestContext) {
      throw new Error('planFreshnessTool: requestContext missing — cannot resolve the per-run clone (FR21)');
    }
    const storyFileAbs = path.join(repoRoot(requestContext), storyFile);
    const storyDirAbs = path.dirname(storyFileAbs);
    const r = comparePlanFreshness({ storyDirAbs, storyFileAbs, epic, story });
    return { storyFile, ...r };
  },
});
```

**Note:** wrappers use extension-less relative imports (`./repo-root`, `./qa-cycle`,
`./plan-freshness`) per the bundler moduleResolution rule; only the spec files use `.ts` extensions.
Each wrapper's `execute` opens with the same `if (!requestContext) throw new Error('<toolName>: requestContext
missing — cannot resolve the per-run clone (FR21)')` guard as the 7.1/7.2/7.3 siblings
(`story-status-tool.ts:23-25`, `branch-tool.ts:32-34`, `commit-push-tool.ts:31-33`) — it yields a clear FR21
error instead of letting `repoRoot(undefined)` throw downstream.

### Task 4: Co-located specs

**Files to create:**
- `src/mastra/tools/develop-story/qa-cycle.spec.ts`
- `src/mastra/tools/develop-story/plan-freshness.spec.ts`

**`qa-cycle.spec.ts` (injected reader — hermetic):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qaCycleCount } from './qa-cycle.ts';

const MULTI = [
  'story.7.4.qa.1.x.md',
  'story.7.4.qa.2.x.md',
  'story.7.4.gate.2.x.yml',
  'story.7.4.gate.1.x.md', // wrong ext for gate — must NOT count
  'unrelated.txt',
];

test('qaCycleCount: multi-cycle listing resolves cycleCount + per-type signals', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => MULTI });
  assert.equal(r.cycleCount, 2);
  assert.equal(r.qaCount, 2);
  assert.equal(r.qaLatest, 2);
  assert.equal(r.gateCount, 1); // only the .yml, not the stray .md
  assert.equal(r.gateLatest, 2);
});

test('qaCycleCount: empty listing resolves cycleCount 0 / all-null', () => {
  const r = qaCycleCount({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => [] });
  assert.equal(r.cycleCount, 0);
  assert.equal(r.qaLatest, null);
  assert.equal(r.qaCount, 0);
  assert.equal(r.gateLatest, null);
  assert.equal(r.gateCount, 0);
});

test('qaCycleCount: partial final cycle (qa.3 without gate.3) counts via max', () => {
  const r = qaCycleCount({
    storyDirAbs: '/x', epic: '7', story: '4',
    readDir: () => ['story.7.4.qa.1.x.md', 'story.7.4.gate.1.x.yml', 'story.7.4.qa.3.x.md'],
  });
  assert.equal(r.cycleCount, 3);
  assert.equal(r.qaLatest, 3);
  assert.equal(r.gateLatest, 1);
});
```

**`plan-freshness.spec.ts` (injected readers — hermetic):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePlanFreshness, findPlanFile, ToolError } from './plan-freshness.ts';

const PLAN = 'story.7.4.plan.x.md';
const STORY = 'story.7.4.qa-cycle-plan-freshness-tools.md';
const dir = () => [STORY, PLAN];

// statFile keyed by basename suffix so we can set plan vs story mtimes independently.
const statWith = (planMtime: number, storyMtime: number) => (file: string) => ({
  mtimeMs: file.endsWith(PLAN) ? planMtime : storyMtime,
});

test('comparePlanFreshness: plan older than story ⇒ stale', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x', storyFileAbs: `/x/${STORY}`, epic: '7', story: '4',
    readDir: dir, statFile: statWith(100, 200),
  });
  assert.equal(r.planExists, true);
  assert.equal(r.isStale, true);
});

test('comparePlanFreshness: plan newer than story ⇒ fresh', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x', storyFileAbs: `/x/${STORY}`, epic: '7', story: '4',
    readDir: dir, statFile: statWith(300, 200),
  });
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: equal mtime ⇒ fresh', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x', storyFileAbs: `/x/${STORY}`, epic: '7', story: '4',
    readDir: dir, statFile: statWith(200, 200),
  });
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: no plan ⇒ planExists false, not stale', () => {
  const r = comparePlanFreshness({
    storyDirAbs: '/x', storyFileAbs: `/x/${STORY}`, epic: '7', story: '4',
    readDir: () => [STORY], statFile: () => ({ mtimeMs: 200 }),
  });
  assert.equal(r.planExists, false);
  assert.equal(r.planFile, null);
  assert.equal(r.isStale, false);
});

test('comparePlanFreshness: missing story file throws ToolError', () => {
  assert.throws(
    () => comparePlanFreshness({
      storyDirAbs: '/x', storyFileAbs: '/x/nope.md', epic: '7', story: '4',
      readDir: dir, statFile: () => { throw new Error('ENOENT'); },
    }),
    ToolError,
  );
});

test('findPlanFile: returns null when none match', () => {
  assert.equal(findPlanFile({ storyDirAbs: '/x', epic: '7', story: '4', readDir: () => [STORY] }), null);
});
```

### Task 5: Verification

```bash
npm test                              # all specs green incl. the two new suites
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # no change (IV3)
```

## Key Patterns and References

- **Injectable-reader pattern** mirrors the injected git runner in `rematerialize-gate-step.ts:14-18`
  and 7.3's `DirReader`/`FileReader` — default impl over `node:` builtins, overridable in the spec.
  Plan-freshness additionally injects a `StatReader`, mirroring `story.6.6`'s injected `stat`/`now`.
- **`repoRoot(requestContext)`** (`repo-root.ts:18-28`) is the single FR21 seam; both wrappers join
  clone-relative input onto it. Never `process.cwd()`.
- **Local error class** (`ToolError`) per module, mirroring `git-auth.ts:4-7` — no cross-module
  relative import, so type-stripping holds.
- **Self-contained vs 7.3:** the qa/gate `{num}` matcher is restated locally (not imported from 7.3's
  `artifacts.ts`) — see the story's "Relationship to Story 7.3" note for the epic-design + type-stripping
  rationale.
- **CR6 naming** is normative in `docs/development/naming-conventions.md`; the plan pattern
  (`story.{epic}.{story}.plan.{name}.md`) matches existing `story.7.3.plan.*.md`.

## Testing Approach

- Both cores are tested with **injected readers** (`DirReader` + `StatReader`) — no temp dirs, no git,
  no network, no real clock — so the suites are fully hermetic and fast.
- Wrappers (`*-tool.ts`) are **not** run under `node:test` (they import `@mastra/core` + relative
  `repo-root`); `tsc --noEmit` is their only gate.
- Assertions cover: multi-cycle counts, wrong-extension exclusion, partial-final-cycle max, empty
  all-zero (qa-cycle); plan older/newer/equal/absent staleness, missing-story throw, and no-match
  plan discovery (plan-freshness).
