---
id: story.7.3.plan
title: "Implementation Plan: Status & artifact-verification tools"
type: plan
story-ref: story.7.3.status-artifact-verification-tools.md
---

# Implementation Plan: Status & artifact-verification tools

> Requirements and acceptance criteria: [story.7.3.status-artifact-verification-tools.md](story.7.3.status-artifact-verification-tools.md)

## Overview

Two read-only deterministic tools, each following the Epic 7 split: a relative-import-free core
module with an injected `node:fs` reader (unit-tested under `node:test`) plus a thin `createTool`
wrapper that wires `repoRoot(requestContext)` (tsc-only). `artifacts.ts` matches CR6 artifact
basenames per type; `story-status.ts` parses the story doc's frontmatter `status:` with a `## Status`
body fallback. No git, no network, no new dependency.

## Task-by-Task Implementation Guide

### Task 1 + 2: `artifacts.ts` (core artifact logic)

**Files to create:**
- `src/mastra/tools/develop-story/artifacts.ts`

**Exact shape:**

```ts
import { readdirSync } from 'node:fs';

export class ArtifactToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactToolError';
  }
}

/** Injectable directory reader — default over node:fs; spec overrides with a fixed list. */
export type DirReader = (dir: string) => string[];

/** Default reader: missing dir ⇒ [] (not an error — pre-work state is "nothing done yet"). */
export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

export type ArtifactType = 'review' | 'qa' | 'gate' | 'dod';

const TYPE_EXT: Record<ArtifactType, string> = {
  review: 'md',
  qa: 'md',
  gate: 'yml',
  dod: 'md',
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** CR6: story.{epic}.{story}.{type}.{num}.{name}.{ext} — captures {num}. */
export function artifactRegex(epic: string, story: string, type: ArtifactType): RegExp {
  const e = escapeRe(epic);
  const s = escapeRe(story);
  const ext = TYPE_EXT[type];
  return new RegExp(`^story\\.${e}\\.${s}\\.${type}\\.(\\d+)\\..+\\.${ext}$`);
}

export interface ArtifactSignal {
  exists: boolean;
  count: number;
  latestNum: number | null;
  files: string[];
}

export interface ArtifactReport {
  review: ArtifactSignal;
  qa: ArtifactSignal;
  gate: ArtifactSignal;
  dod: ArtifactSignal;
}

export function verifyArtifacts(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
}): ArtifactReport {
  const readDir = opts.readDir ?? defaultDirReader;
  const names = readDir(opts.storyDirAbs);
  const signalFor = (type: ArtifactType): ArtifactSignal => {
    const re = artifactRegex(opts.epic, opts.story, type);
    const matched: { file: string; num: number }[] = [];
    for (const name of names) {
      const m = re.exec(name);
      if (m) matched.push({ file: name, num: Number(m[1]) });
    }
    const nums = matched.map((x) => x.num);
    return {
      exists: matched.length > 0,
      count: matched.length,
      latestNum: nums.length ? Math.max(...nums) : null,
      files: matched.map((x) => x.file),
    };
  };
  return {
    review: signalFor('review'),
    qa: signalFor('qa'),
    gate: signalFor('gate'),
    dod: signalFor('dod'),
  };
}
```

**Notes:**
- `defaultDirReader` swallows the missing-dir error → all-false report (IV1 absent). The *status*
  tool, by contrast, throws on a missing file (different semantics — see Task 3).
- `latestNum` uses `Math.max` over captured `{num}`, so gappy numbering (`qa.2` without `qa.1`) still
  reports `latestNum===2`, `count===1`.

### Task 3: `story-status.ts` (core status logic)

**Files to create:**
- `src/mastra/tools/develop-story/story-status.ts`

**Exact shape:**

```ts
import { readFileSync } from 'node:fs';

export class ArtifactToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactToolError';
  }
}

/** Injectable file reader — default over node:fs; spec overrides with a fixed string / thrower. */
export type FileReader = (file: string) => string;

export const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

export type StatusSource = 'frontmatter' | 'body' | 'none';

export interface StatusResult {
  status: string | null;
  source: StatusSource;
}

const dequote = (v: string) => v.trim().replace(/^["']|["']$/g, '').trim();

export function readStoryStatus(opts: { storyFileAbs: string; readFile?: FileReader }): StatusResult {
  const readFile = opts.readFile ?? defaultFileReader;
  let content: string;
  try {
    content = readFile(opts.storyFileAbs);
  } catch (err) {
    throw new ArtifactToolError(`readStoryStatus: cannot read story file at ${opts.storyFileAbs}`);
  }

  // 1. Frontmatter: leading --- ... --- block, scan for `status:`
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (fm) {
    const line = /^status:\s*(.+)$/m.exec(fm[1]);
    if (line) {
      const status = dequote(line[1]);
      if (status) return { status, source: 'frontmatter' };
    }
  }

  // 2. Body fallback: `## Status` heading, first non-blank line beneath it
  const body = /^##\s+Status\s*$/m.exec(content);
  if (body) {
    const after = content.slice(body.index + body[0].length).split(/\r?\n/);
    for (const raw of after) {
      const t = raw.trim();
      if (t) return { status: t, source: 'body' };
    }
  }

  return { status: null, source: 'none' };
}
```

**Notes:**
- Missing file ⇒ `ArtifactToolError` (AC1) — the catch wraps the raw ENOENT so the gate gets a clear
  message. (No secrets involved, so no scrubbing needed — unlike 7.2.)
- `dequote` handles both `status: Draft` and `status: "Draft"`.

### Task 4: `createTool` wrappers (tsc-only)

**Files to create:**
- `src/mastra/tools/develop-story/artifact-verification-tool.ts`
- `src/mastra/tools/develop-story/story-status-tool.ts`

**`artifact-verification-tool.ts`:**

```ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { verifyArtifacts } from './artifacts';

const artifactSignalSchema = z.object({
  exists: z.boolean(),
  count: z.number().int(),
  latestNum: z.number().int().nullable(),
  files: z.array(z.string()),
});

export const artifactVerificationTool = createTool({
  id: 'verify-story-artifacts',
  description:
    "Assert the existence of a story's pipeline artifacts (review/qa/gate/dod) by the CR6 canonical naming pattern, rooted at the per-run clone, for the skip/resume gates.",
  inputSchema: z.object({
    epic: z.string().describe('Epic number segment, e.g. "7"'),
    story: z.string().describe('Story number segment, e.g. "3"'),
    storyDir: z.string().describe('Story directory path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyDir: z.string(),
    artifacts: z.object({
      review: artifactSignalSchema,
      qa: artifactSignalSchema,
      gate: artifactSignalSchema,
      dod: artifactSignalSchema,
    }),
  }),
  execute: async ({ epic, story, storyDir }, { requestContext }) => {
    const storyDirAbs = path.join(repoRoot(requestContext), storyDir);
    const artifacts = verifyArtifacts({ storyDirAbs, epic, story });
    return { storyDir, artifacts };
  },
});
```

**`story-status-tool.ts`:**

```ts
import path from 'node:path';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { readStoryStatus } from './story-status';

export const storyStatusTool = createTool({
  id: 'read-story-status',
  description:
    "Read a story document's status from YAML frontmatter (with ## Status body fallback), rooted at the per-run clone, for the skip gate.",
  inputSchema: z.object({
    storyFile: z.string().describe('Story document path RELATIVE to the clone root'),
  }),
  outputSchema: z.object({
    storyFile: z.string(),
    status: z.string().nullable(),
    source: z.enum(['frontmatter', 'body', 'none']),
  }),
  execute: async ({ storyFile }, { requestContext }) => {
    const storyFileAbs = path.join(repoRoot(requestContext), storyFile);
    const { status, source } = readStoryStatus({ storyFileAbs });
    return { storyFile, status, source };
  },
});
```

**Note:** wrappers use extension-less relative imports (`./repo-root`, `./artifacts`) per the bundler
moduleResolution rule; only the spec files use `.ts` extensions.

### Task 5: Co-located specs

**Files to create:**
- `src/mastra/tools/develop-story/artifacts.spec.ts`
- `src/mastra/tools/develop-story/story-status.spec.ts`

**`artifacts.spec.ts` (injected reader — hermetic):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyArtifacts, artifactRegex } from './artifacts.ts';

const PRESENT = [
  'story.7.3.review.1.x.md',
  'story.7.3.qa.1.x.md',
  'story.7.3.qa.2.x.md',
  'story.7.3.gate.2.x.yml',
  'story.7.3.dod.1.x.md',
  'story.7.3.gate.1.x.md', // wrong ext for gate — must NOT match
  'unrelated.txt',
];

test('verifyArtifacts: present listing resolves counts + latestNum', () => {
  const r = verifyArtifacts({ storyDirAbs: '/x', epic: '7', story: '3', readDir: () => PRESENT });
  assert.equal(r.qa.count, 2);
  assert.equal(r.qa.latestNum, 2);
  assert.ok(r.review.exists);
  assert.ok(r.gate.exists);
  assert.equal(r.gate.count, 1); // only the .yml, not the stray .md
  assert.ok(r.dod.exists);
});

test('verifyArtifacts: empty listing resolves all-false', () => {
  const r = verifyArtifacts({ storyDirAbs: '/x', epic: '7', story: '3', readDir: () => [] });
  for (const t of ['review', 'qa', 'gate', 'dod'] as const) {
    assert.equal(r[t].exists, false);
    assert.equal(r[t].count, 0);
    assert.equal(r[t].latestNum, null);
  }
});

test('artifactRegex: gate is pinned to .yml', () => {
  assert.ok(artifactRegex('7', '3', 'gate').test('story.7.3.gate.1.x.yml'));
  assert.ok(!artifactRegex('7', '3', 'gate').test('story.7.3.gate.1.x.md'));
});
```

**`story-status.spec.ts` (injected reader — hermetic):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readStoryStatus, ArtifactToolError } from './story-status.ts';

test('readStoryStatus: frontmatter status (quoted)', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '---\nstatus: "Done"\n---\n# x' });
  assert.equal(r.status, 'Done');
  assert.equal(r.source, 'frontmatter');
});

test('readStoryStatus: body fallback', () => {
  const r = readStoryStatus({ storyFileAbs: '/x', readFile: () => '# x\n\n## Status\n\nDraft\n' });
  assert.equal(r.status, 'Draft');
  assert.equal(r.source, 'body');
});

test('readStoryStatus: missing file throws ArtifactToolError', () => {
  assert.throws(
    () => readStoryStatus({ storyFileAbs: '/nope', readFile: () => { throw new Error('ENOENT'); } }),
    ArtifactToolError,
  );
});
```

### Task 6: Verification

```bash
npm test                              # all specs green incl. the two new suites
./node_modules/.bin/tsc --noEmit      # exit 0
git status src/mastra/index.ts        # no change (IV3)
```

## Key Patterns and References

- **Injectable-reader pattern** mirrors the injectable git runner in `rematerialize-gate-step.ts:14-18`
  and `provision.ts` — default impl over `node:` builtins, overridable in the spec for hermetic tests.
- **`repoRoot(requestContext)`** (`repo-root.ts:18-28`) is the single FR21 seam; both wrappers join
  clone-relative input onto it. Never `process.cwd()`.
- **Local error class** (`ArtifactToolError`) per module, mirroring `git-auth.ts:4-7` — no cross-module
  relative import, so type-stripping holds.
- **CR6 naming** is normative in `docs/development/naming-conventions.md`; `review` is an in-use sibling
  type (see completed `story.6.6.review.1.*.md`).

## Testing Approach

- Both cores are tested with **injected readers** — no temp dirs, no git, no network — so the suites are
  fully hermetic and fast (unlike 7.1/7.2 which needed real git fixtures).
- Wrappers (`*-tool.ts`) are **not** run under `node:test` (they import `@mastra/core` + relative
  `repo-root`); `tsc --noEmit` is their only gate.
- Assertions cover: present/absent artifact listings, wrong-extension non-match, gate `.yml` pinning,
  frontmatter vs body status, and the missing-file throw.
