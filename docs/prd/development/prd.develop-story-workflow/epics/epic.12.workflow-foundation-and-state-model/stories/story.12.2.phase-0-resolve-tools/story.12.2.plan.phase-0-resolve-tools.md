---
id: story.12.2.plan
title: "Implementation Plan: Phase-0 resolve tools"
type: plan
story-ref: story.12.2.phase-0-resolve-tools.md
---

# Implementation Plan: Phase-0 resolve tools (story-ref → file + IDs + epic branch)

> Requirements and acceptance criteria: [story.12.2.phase-0-resolve-tools.md](story.12.2.phase-0-resolve-tools.md)

## Overview

Complete the bare-path resolver stub into a full Phase-0 resolve tool. All decision logic stays in the
pure, `@mastra/core`-free helper `resolve-story.ts` (node-only + **injected** filesystem ops, so it
loads under `node --experimental-strip-types`); the `createStep` wrapper `resolve-story-step.ts` supplies
the real `node:fs`/`repoRoot` and converts a `{ ok:false }` into the settled HALT
(`setState(terminalReason='halt')` → `bail`). One new co-located `node:test` spec proves every ref form
and every HALT branch. No workflow graph is re-shaped.

## Task-by-Task Implementation Guide

### Task 1: Ref-form classification + clone-rooted resolution

**Files to modify:** `src/mastra/workflows/develop-story/steps/resolve-story.ts`

**Approach:** introduce an injected `fsOps` shape and a classifier. Keep `node:path` as the only static
import; everything touching disk comes through `fsOps` so the spec passes fakes.

```ts
export interface ResolveFsOps {
  /** Return matching absolute paths for a glob-ish pattern under `cwd` (clone root). */
  glob: (pattern: string, cwd: string) => string[];
  /** Read a UTF-8 file (throws on missing) — reused for frontmatter + status. */
  readFile: (abs: string) => string;
  /** Return absolute story-file paths whose frontmatter line matches `needle` (e.g. "github_issue: 124"). */
  grepFrontmatter: (needle: string, docsRoot: string) => string[];
}

type RefForm = 'abs-path' | 'rel-path' | 'dir' | 'bare' | 'gh-issue' | 'jira-key';

function classifyRef(storyRef: string): RefForm {
  if (/^https?:\/\/.*\/issues\/\d+/.test(storyRef) || /^#?\d+$/.test(storyRef)) return 'gh-issue';
  if (/^[A-Z][A-Z0-9]+-\d+$/.test(storyRef)) return 'jira-key';            // PROJ-123
  if (storyRef.endsWith('.md') && path.isAbsolute(storyRef)) return 'abs-path';
  if (storyRef.endsWith('.md')) return 'rel-path';
  if (storyRef.includes('/') || storyRef.startsWith('story.')) return /\.md$/.test(storyRef) ? 'rel-path' : 'bare';
  return 'bare';
}
```

**Resolution per form** (all rooted at `workingDir`; `docsRoot = path.join(workingDir, 'docs')`):
- `abs-path` → use as-is (assert it is inside `workingDir`, else unresolved).
- `rel-path` → `path.join(workingDir, storyRef)`.
- `dir` → `glob('story.*.md', join(workingDir, storyRef))[0]`.
- `bare` → `glob('**/story.*' + escape(name) + '*.md', docsRoot)` — first match; >1 or 0 ⇒ unresolved.
- `gh-issue` → extract number; `grepFrontmatter('github_issue: ' + n, docsRoot)`.
- `jira-key` → `grepFrontmatter('jira_key: ' + key, docsRoot)`.

Return `{ ok:false, blockingIssues:['resolve-story: unresolved ref <…>'] }` when the matched set is
empty (or ambiguous for `bare`).

**Signature change:** `resolveStoryRef(storyRef: string, workingDir: string, fsOps: ResolveFsOps): ResolveStoryResult`.

### Task 2: Parent epic file + identifiers

**Files to modify:** `resolve-story.ts`

Reuse the existing `match = /story\.(\d+)\.(\d+)\./.exec(...)` and `deriveEpicName`. Add `storyDir` and
the epic-file lookup:

```ts
const storyDir = path.dirname(resolvedAbs);
// epic dir is the story-dir's grandparent: {epicDir}/stories/{story.dir}/story.*.md
const epicDir = path.dirname(path.dirname(storyDir));
const epicFiles = fsOps.glob(`epic.${epicId}.*.md`, epicDir);
if (epicFiles.length === 0) {
  return { ok:false, blockingIssues:[`resolve-story: parent epic file not found for epic ${epicId} in ${epicDir}`] };
}
```

`epicBranch = feature/epic.${epicId}.${deriveEpicName(resolvedAbs)}` (unchanged from stub). Add
`storyDir` to the success union member.

### Task 3: `epic:`-frontmatter precondition (ordered BEFORE Task 2's epic-file lookup)

**Files to modify:** `resolve-story.ts`

After the story file resolves, read its frontmatter and check for `epic:` **before** the epic-file
glob:

```ts
const content = fsOps.readFile(resolvedAbs);
const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
const hasEpicField = !!fm && /^epic:\s*\S+/m.test(fm[1]);
if (!hasEpicField) {
  return { ok:false, blockingIssues:[`resolve-story: story ${resolvedAbs} is missing the required 'epic:' frontmatter field (R3-9)`] };
}
// …THEN the Task 2 epic-file lookup…
```

Ordering matters for AC4: a story missing both `epic:` and an epic file must surface the
`epic:`-missing message.

### Task 4: Status gating

**Files to modify:** `resolve-story.ts` (import `readStoryStatus`, `normalizeStatus` from
`../../../tools/develop-story/story-status` — node-only, strip-types-safe)

```ts
const RECOGNIZED = new Set([
  'draft','planned','ready-for-development','in-progress','ready-for-review','accepted','cancelled',
]);
const TERMINAL = new Set(['ready-for-review','accepted','cancelled']);

const { canonicalStatus } = readStoryStatus({ storyFileAbs: resolvedAbs, readFile: fsOps.readFile });
const status = canonicalStatus ?? 'draft';                 // absent status ⇒ treat as draft (proceeds)
if (TERMINAL.has(status)) {
  return { ok:false, blockingIssues:[`resolve-story: story at terminal status '${status}' — halting before side-effects (FR2)`] };
}
if (!RECOGNIZED.has(status)) {
  return { ok:false, blockingIssues:[`resolve-story: unexpected status '${status}' not in lifecycle enum (R3-2)`] };
}
// draft / planned / ready-for-development / in-progress → proceed
return { ok:true, storyFile: resolvedAbs, storyDir, epicId, storyId, epicBranch };
```

`planned` and `draft` both fall through to the success return — that IS the AC5 "Planned like Draft"
behaviour; no special-case needed once `planned` is in `RECOGNIZED` and out of `TERMINAL`.

> `readStoryStatus` already applies `normalizeStatus` internally and exposes `canonicalStatus`, so no
> separate `normalizeStatus` call is required — gate on `canonicalStatus`.

### Task 5: Wrapper-step HALT wiring

**Files to modify:** `src/mastra/workflows/develop-story/steps/resolve-story-step.ts`

```ts
execute: async ({ getInitData, state, setState, requestContext, bail }) => {   // + bail
  const input = getInitData<{ storyRef?: string }>();
  const storyRef = input?.storyRef;
  if (!storyRef) {
    await setState({ ...state, terminalReason: 'halt', currentStage: 'resolve-story' });
    return bail({ ok: false as const, blockingIssues: ['resolve-story: storyRef missing from run input'] });
  }
  const workingDir = repoRoot(requestContext);            // FR21 seam
  const resolved = resolveStoryRef(storyRef, workingDir, realFsOps);   // realFsOps = node:fs impls
  if (!resolved.ok) {
    await setState({ ...state, terminalReason: 'halt', currentStage: 'resolve-story' });
    return bail(resolved);                                 // { ok:false, blockingIssues }
  }
  const storyBranch = state.storyBranch ?? deriveStoryBranch(resolved.storyFile) ?? undefined;
  await setState({
    ...state,
    resolvedStoryFile: resolved.storyFile,
    storyDir: resolved.storyDir,                           // NEW (Story 12.1 field)
    epicId: resolved.epicId,
    storyId: resolved.storyId,
    epicBranch: resolved.epicBranch,
    storyBranch,
    currentStage: 'resolve-story',
  });
  return { ok: true as const, storyFile: resolved.storyFile, storyDir: resolved.storyDir,
           epicId: resolved.epicId, storyId: resolved.storyId, epicBranch: resolved.epicBranch };
}
```

Define `realFsOps` near the top of the step file using `node:fs` (`readFileSync`, `readdirSync`/a small
recursive walk for glob, and a grep that reads candidate files' frontmatter). Add `storyDir: z.string()`
to the success member of `resolveStoryOutputSchema`.

> **`bail` shape:** `bail(value)` finishes the run early with `value` as the workflow output, exactly as
> `resume-detector-gate-step.ts:191`. Setting `terminalReason='halt'` FIRST makes cleanup preserve the
> snapshot (D2).

### Task 6: Spec + verification

**Files to add:** `src/mastra/workflows/develop-story/steps/resolve-story.spec.ts`

Mirror `resume-gate-decision.spec.ts`: `node:test` + `node:assert/strict`, `.ts` import extensions. Build
a fake `ResolveFsOps` over an in-memory map `{ [absPath]: fileContents }` so tests are hermetic (no real
fixture files needed):

```ts
const makeFs = (files: Record<string, string>): ResolveFsOps => ({
  readFile: (abs) => { if (!(abs in files)) throw new Error('ENOENT ' + abs); return files[abs]; },
  glob: (pattern, cwd) => Object.keys(files).filter((p) => p.startsWith(cwd) && minimatchish(pattern, p)),
  grepFrontmatter: (needle, root) =>
    Object.entries(files).filter(([p, c]) => p.startsWith(root) && c.includes(needle)).map(([p]) => p),
});
```

Cases: path/dir/bare/gh-issue/jira-key all resolve to the same file; unresolved ref; epic-file-missing;
`epic:`-missing (asserts the `epic:` message, not epic-not-found); terminal (`accepted`/`cancelled`/
`ready-for-review`); unexpected status; `Planned`→ok; `Draft`→ok; `In Progress`→ok.

**Gates:**
- `node --experimental-strip-types --test "src/**/resolve-story.spec.ts"` → all pass.
- `npx tsc --noEmit` → clean.

## Key Patterns and References

- **HALT mechanism:** `resume-detector-gate-step.ts:178-191` — `setState(terminalReason='halt')` then
  `bail({ ok:false, blockingIssues })`. Copy verbatim.
- **Injectable-fs-for-strip-types:** `story-status.ts:11-13` (`FileReader` default-over-`node:fs`) — the
  pattern `resolve-story.ts` follows with `ResolveFsOps`.
- **Status read/normalize:** `story-status.ts` `readStoryStatus`/`normalizeStatus` — reuse, don't
  re-parse. Gate on `canonicalStatus`.
- **FR21 seam:** `repo-root.ts` `repoRoot(requestContext)` — the only source of `workingDir`.
- **Sibling spec style:** `resume-gate-decision.spec.ts:1-12` (`.ts` extensions, in-memory fixtures).

## Testing Approach

- **All logic via the pure helper** — `resolve-story.spec.ts` exercises `resolveStoryRef` with a fake
  `ResolveFsOps`. No spec imports `@mastra/core`; `resolve-story-step.ts` stays spec-free (verified by
  `tsc` + Studio render, per the strip-types constraint).
- **Coverage matrix:** 6 ref forms × resolution; 5 HALT branches (unresolved, epic-missing,
  epic-not-found, terminal×3, unexpected); 3 proceed statuses (draft/planned/in-progress) — with the
  HALT-ordering assertion (epic-missing precedes epic-not-found) as the highest-risk case.
- **IV2 (re-rooting) test:** a file under a framework-`docs/`-shaped path that is NOT under the fixture
  `workingDir` must resolve as unresolved → proves no out-of-clone read.
