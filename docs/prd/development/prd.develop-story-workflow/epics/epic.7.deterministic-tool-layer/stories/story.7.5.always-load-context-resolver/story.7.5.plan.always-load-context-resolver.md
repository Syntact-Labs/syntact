---
id: story.7.5.plan
title: "Implementation Plan: Always-load context resolver (FR20)"
type: plan
story-ref: story.7.5.always-load-context-resolver.md
---

# Implementation Plan: Always-load context resolver (FR20)

> Requirements and acceptance criteria: [story.7.5.always-load-context-resolver.md](story.7.5.always-load-context-resolver.md)

## Overview

One read-only deterministic tool following the Epic 7 split: a relative-import-free core module
(`always-load-context.ts`) with an injected `node:fs` reader (unit-tested under `node:test`) plus a thin
`createTool` wrapper (`always-load-context-tool.ts`) that wires `repoRoot(requestContext)` and logs
skipped files (tsc-only). The core reads the clone's `skills-config.yaml`, parses the
`devLoadAlwaysFiles` block sequence with a small line-based extractor (no YAML dependency — precedent is
7.3's frontmatter parse), falls back to the three `docs/architecture/concepts/*` defaults when no usable
list is found, reads each existing file, and reports missing files in `skipped` without throwing. No
git, no network, no new dependency. The "log the skip" side and the FR6 prepend-to-develop-agent
consumption belong to the Epic 10 caller, not this tool.

## Task-by-Task Implementation Guide

### Task 1: `always-load-context.ts` (core resolver logic)

**Files to create:**
- `src/mastra/tools/develop-story/always-load-context.ts`

**Exact shape:**

```ts
import path from 'node:path';
import { readFileSync } from 'node:fs';

/** Injected for hermetic specs; default reads utf8 and throws (ENOENT) on a missing file. */
export type FileReader = (file: string) => string;
const defaultFileReader: FileReader = (file) => readFileSync(file, 'utf8');

/** FR20 fallback set — clone-relative, resolved INSIDE the clone (never the framework tree). */
export const DEFAULT_ALWAYS_LOAD = [
  'docs/architecture/concepts/coding-standards.md',
  'docs/architecture/concepts/tech-stack.md',
  'docs/architecture/concepts/source-tree.md',
] as const;

export interface AlwaysLoadFile {
  path: string;
  contents: string;
}
export interface AlwaysLoadResult {
  source: 'config' | 'defaults';
  configFile: string;
  files: AlwaysLoadFile[];
  skipped: string[];
}

/**
 * Extract the `devLoadAlwaysFiles` block sequence from raw skills-config.yaml text.
 * Line-based on purpose — there is no YAML parser in the dep set and Epic 7 forbids adding one
 * (precedent: story-status.ts parses frontmatter the same way). Block style only; an inline flow
 * sequence (`devLoadAlwaysFiles: [a, b]`) returns [] so the caller falls back to defaults.
 */
export function parseDevLoadAlwaysFiles(yamlText: string): string[] {
  const lines = yamlText.split(/\r?\n/);
  const keyIdx = lines.findIndex((l) => l.trimStart().startsWith('devLoadAlwaysFiles:'));
  if (keyIdx === -1) return [];
  // Reject the inline-flow form: anything non-empty (and not a comment) after the colon.
  const afterColon = lines[keyIdx].slice(lines[keyIdx].indexOf(':') + 1).trim();
  if (afterColon && !afterColon.startsWith('#')) return [];
  const out: string[] = [];
  for (let i = keyIdx + 1; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === '') continue;          // tolerate blank lines between items
    const indented = /^\s+/.test(raw);
    const item = raw.trim();
    if (!indented || !item.startsWith('- ')) break; // next key / dedent ends the sequence
    let val = item.slice(2).trim();
    const hash = val.indexOf(' #');           // strip trailing comment
    if (hash !== -1) val = val.slice(0, hash).trim();
    val = val.replace(/^['"]|['"]$/g, '').trim(); // strip surrounding quotes
    if (val) out.push(val);
  }
  return out;
}

/** Resolve the always-load context for the develop agent (FR20). Pure, read-only, never throws. */
export function resolveAlwaysLoad({
  cloneRoot,
  configFile = 'skills-config.yaml',
  readFile = defaultFileReader,
}: {
  cloneRoot: string;
  configFile?: string;
  readFile?: FileReader;
}): AlwaysLoadResult {
  let parsed: string[] = [];
  try {
    const text = readFile(path.join(cloneRoot, configFile));
    parsed = parseDevLoadAlwaysFiles(text);
  } catch {
    parsed = []; // config absent / unreadable → defaults
  }
  const source: 'config' | 'defaults' = parsed.length > 0 ? 'config' : 'defaults';
  const list = parsed.length > 0 ? parsed : [...DEFAULT_ALWAYS_LOAD];

  const files: AlwaysLoadFile[] = [];
  const skipped: string[] = [];
  for (const p of list) {
    try {
      files.push({ path: p, contents: readFile(path.join(cloneRoot, p)) });
    } catch {
      skipped.push(p); // missing always-load file: logged by the wrapper, non-blocking (FR20)
    }
  }
  return { source, configFile, files, skipped };
}
```

**Notes:**
- Relative-import-free: only `node:fs` / `node:path`, no cross-module relative import → `--experimental-strip-types` holds.
- Both failure modes (missing config, missing listed file) are caught; the function never throws.
- "present-but-short" lists are honoured verbatim — defaults apply only when `parsed.length === 0`.

### Task 2: `always-load-context-tool.ts` (createTool wrapper)

**Files to create:**
- `src/mastra/tools/develop-story/always-load-context-tool.ts`

**Exact shape:**

```ts
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';
import { repoRoot } from './repo-root';
import { resolveAlwaysLoad } from './always-load-context';

export const alwaysLoadContextTool = createTool({
  id: 'resolve-always-load-context',
  description:
    "Resolve the develop agent's always-load context (FR20): read devLoadAlwaysFiles from the per-run clone's skills-config.yaml (or the three docs/architecture/concepts defaults), return the existing files' contents for prepending, and skip+log any missing file. Deterministic, read-only.",
  inputSchema: z.object({
    configFile: z
      .string()
      .default('skills-config.yaml')
      .describe('Config filename RELATIVE to the clone root that carries devLoadAlwaysFiles'),
  }),
  outputSchema: z.object({
    source: z.enum(['config', 'defaults']).describe('Where the file list came from'),
    configFile: z.string().describe('The config path consulted (clone-relative)'),
    files: z
      .array(z.object({ path: z.string(), contents: z.string() }))
      .describe('Existing always-load files, in list order, for prepending to the develop agent'),
    skipped: z.array(z.string()).describe('Listed paths that did not exist in the clone (logged, non-blocking)'),
  }),
  execute: async ({ configFile }, { requestContext, mastra }) => {
    const cloneRoot = repoRoot(requestContext);
    const result = resolveAlwaysLoad({ cloneRoot, configFile });
    const logger = mastra?.getLogger?.();
    for (const p of result.skipped) {
      logger?.warn?.(`[always-load-context] skipping missing file: ${p}`); // FR20: logged + non-blocking
    }
    return result;
  },
});
```

**Notes:**
- Extension-less relative imports (`./repo-root`, `./always-load-context`) per `moduleResolution: bundler`.
- Verify the `execute` second-arg shape (`{ requestContext, mastra }`) against `@mastra/core@1.38.0` in
  the lockfile, not memory — guard `mastra?.getLogger?.()` since the logger may be absent in a bare
  `createTool` call. If the second-arg logger handle differs in 1.38.0, fall back to `console.warn` (the
  core still returns `skipped`, so logging is best-effort and never changes the result).
- Wrapper is tsc-only — **not** a `node:test` target.

### Task 3: `always-load-context.spec.ts` (co-located unit tests)

**Files to create:**
- `src/mastra/tools/develop-story/always-load-context.spec.ts`

**Test scenarios (inject `readFile`; no real disk):**

```ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveAlwaysLoad,
  parseDevLoadAlwaysFiles,
  DEFAULT_ALWAYS_LOAD,
} from './always-load-context.ts';

const CONFIG = 'skills-config.yaml';
const cfgText =
  'devLoadAlwaysFiles:\n' +
  '  - docs/architecture/concepts/coding-standards.md\n' +
  '  - docs/architecture/concepts/tech-stack.md\n' +
  '  - docs/architecture/concepts/source-tree.md\n';

test('config list — one missing file is skipped, not thrown (IV1)', () => {
  const present = new Set([
    'r/skills-config.yaml',
    'r/docs/architecture/concepts/coding-standards.md',
    'r/docs/architecture/concepts/source-tree.md',
  ]); // tech-stack.md intentionally absent
  const readFile = (f: string) => {
    if (f.endsWith('skills-config.yaml')) return cfgText;
    if (present.has(f)) return `CONTENTS:${f}`;
    throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
  };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'config');
  assert.deepEqual(r.files.map((x) => x.path), [
    'docs/architecture/concepts/coding-standards.md',
    'docs/architecture/concepts/source-tree.md',
  ]);
  assert.deepEqual(r.skipped, ['docs/architecture/concepts/tech-stack.md']);
});

test('no config — falls back to defaults (IV2)', () => {
  const readFile = (f: string) => {
    if (f.endsWith('skills-config.yaml')) throw new Error('ENOENT');
    return `CONTENTS:${f}`; // all defaults present
  };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'defaults');
  assert.deepEqual(r.files.map((x) => x.path), [...DEFAULT_ALWAYS_LOAD]);
  assert.deepEqual(r.skipped, []);
});

test('defaults all missing — files empty, skipped length 3, no throw (IV2)', () => {
  const readFile = (_f: string) => { throw new Error('ENOENT'); };
  const r = resolveAlwaysLoad({ cloneRoot: 'r', readFile });
  assert.equal(r.source, 'defaults');
  assert.deepEqual(r.files, []);
  assert.equal(r.skipped.length, 3);
});

test('parseDevLoadAlwaysFiles — quotes + trailing comment + dedent stop (AC4)', () => {
  const txt = 'devLoadAlwaysFiles:\n  - "a.md" # keep\n  - b.md\nother: 1\n';
  assert.deepEqual(parseDevLoadAlwaysFiles(txt), ['a.md', 'b.md']);
});

test('parseDevLoadAlwaysFiles — no key → [] (AC4)', () => {
  assert.deepEqual(parseDevLoadAlwaysFiles('prd:\n  prdShardedLocation: docs/prd\n'), []);
});

test('parseDevLoadAlwaysFiles — inline flow form is out of scope → [] (AC4)', () => {
  assert.deepEqual(parseDevLoadAlwaysFiles('devLoadAlwaysFiles: [a, b]\n'), []);
});
```

**Notes:**
- Import the SUT with the `.ts` extension (type-stripping spec convention; see `repo-root.spec.ts:3`).
- Fully hermetic — the injected `readFile` decides present/absent; no temp dirs, no real clock.

### Task 4: Verification

```bash
npm test                          # all specs green incl. the new suite
./node_modules/.bin/tsc --noEmit  # exit 0 (covers the wrapper)
git status src/mastra/index.ts    # no change (IV3)
```

## Key Patterns and References

- **Re-rooting seam:** `repoRoot(requestContext)` — `src/mastra/tools/develop-story/repo-root.ts:18-28`.
- **Local-symbol / relative-import-free convention:** `auth/git-auth.ts:4-7` (local error class, injected
  resolver).
- **Line-based YAML parse precedent:** 7.3's `story-status.ts` parses frontmatter `status:` the same way
  (no YAML dependency).
- **createTool minimal form:** `src/mastra/tools/weather-tool.ts:4-21`.
- **Injected-reader spec style:** `src/mastra/tools/develop-story/repo-root.spec.ts`.

## Testing Approach

- `node:test` + `node:assert/strict`, run via `npm test` (`node --experimental-strip-types --test`).
- Inject `readFile` for all branches: config-present-with-missing-file (IV1), config-absent→defaults and
  all-defaults-missing (IV2), and direct `parseDevLoadAlwaysFiles` cases for block/quotes/comment,
  no-key, and inline-flow (AC4).
- `tsc --noEmit` covers the wrapper; no `node:test` coverage for the wrapper (imports `@mastra/core`).
