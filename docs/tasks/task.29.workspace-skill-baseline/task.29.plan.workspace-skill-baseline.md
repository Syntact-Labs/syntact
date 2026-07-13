---
id: task.29.plan
title: "Implementation Plan: Curated syntact baseline skills layered under target-repo skills"
type: plan
task-ref: task.29.workspace-skill-baseline.md
---

# Implementation Plan: Curated Syntact Baseline Skills

> Requirements and success criteria: [task.29.workspace-skill-baseline.md](task.29.workspace-skill-baseline.md)

## Overview

Add a second, host-resident skill provider beneath Task 28's repo provider. The merge already lives in
`skill-ops.ts` (ordered providers, first-wins dedupe); this task supplies the baseline provider, wires
it as the *second* entry, ships curated content, and proves repo-wins precedence + baseline fallback.

## Pre-implementation Verification

1. Task 28 merged: `skill-ops.ts` exposes ordered-provider helpers with first-wins dedupe; `skill-tools.ts`
   has `resolveRunSkills(requestContext)` returning `[repoProvider]`.
2. Confirm `import.meta.url` is available — verified: `package.json` has `"type": "module"` (ESM), so it is.
3. **Phase 0 build spike (do first).** Run `mastra build` and inspect `.mastra/output/`. The output is a
   set of flattened `.mjs` bundles in a separate tree from `src/mastra/`, so a path derived from
   `new URL('../../skills', import.meta.url)` will NOT resolve to `src/mastra/skills/` in the bundle —
   it works only under `mastra dev` (source layout). Determine whether the build copies non-TS data dirs,
   and lock a resolution strategy that holds in BOTH dev and the bundle BEFORE writing Phase 2. This is
   the single biggest risk; resolve it up front.
4. Curated baseline set is pinned to one starter skill: **`repo-conventions`** (small, develop-relevant;
   do NOT reuse `.agents/skills/`).

## Phase-by-Phase Implementation Guide

### Phase 1: curated baseline content

**Files:** `src/mastra/skills/<skill>/SKILL.md`, `src/mastra/skills/README.md`

- Author 1–2 valid skills, e.g. a "repo-conventions" or "run-the-pipeline-tests" skill. Frontmatter per
  agentskills.io:

```markdown
---
name: repo-conventions
description: How to discover and follow a target repo's own conventions before editing code.
version: 1.0.0
---
# Repo Conventions
1. Check `.agents/skills/` for repo-specific skills first (they override this baseline).
2. …
```

- README documents: purpose, repo-override semantics, and how to add a baseline skill.

### Phase 2: host-rooted baseline provider singleton

**File:** `src/mastra/pipeline/tools/skill-baseline.ts`

```ts
import { Workspace, LocalFilesystem } from '@mastra/core/workspace';
import type { SkillProvider } from './skill-ops.ts';

// Path resolution is decided in Phase 0. Under `mastra dev` (source layout) this resolves correctly;
// under the built `.mastra/output/` bundle it does NOT (flattened .mjs tree) unless the build copies
// src/mastra/skills/ to a matching offset. Use the Phase 0-locked strategy here (copy step + this
// offset, or a runtime anchor other than import.meta.url). `.pathname` also URL-decodes — fine here.
const BASELINE_DIR = new URL('../../skills', import.meta.url).pathname;

let cached: Promise<SkillProvider> | null = null;

export function getBaselineSkillProvider(): Promise<SkillProvider> {
  if (!cached) {
    cached = (async () => {
      const ws = new Workspace({
        filesystem: new LocalFilesystem({ basePath: BASELINE_DIR }),
        skills: ['.'],                 // discover skills at the baseline root
      });
      await ws.init();                 // tolerate absent/empty dir → empty list
      return adaptWorkspaceSkills(ws.skills, 'baseline');   // Task 28 adapter, now source-parameterized
    })();
  }
  return cached;
}
```

- Single construction for the whole process (baseline content is static host data).
- `adaptWorkspaceSkills` currently lives **privately** in `skill-tools.ts` and **hard-codes
  `source: 'repo'`** (line ~50). Export it and add a `source` parameter
  (`adaptWorkspaceSkills(skills, source: 'repo' | 'baseline')`) so baseline skills are labelled
  `'baseline'`; update the repo call site to pass `'repo'` explicitly. The `SkillSummary.source` field
  and `skillSummarySchema` already document `'baseline'` as the expected label.
- If `ws.skills` is undefined (no skills found), return a no-op provider that yields `[]`/null.

### Phase 3: precedence + tool wiring

**File:** `src/mastra/pipeline/tools/skill-tools.ts`

```ts
async function resolveRunSkills(requestContext: RequestContext | undefined): Promise<SkillProvider[]> {
  // …Task 28 repo-provider resolution…
  const repo = workspace.skills ? [adaptWorkspaceSkills(workspace.skills, 'repo')] : [];
  const baseline = await getBaselineSkillProvider();
  return [...repo, baseline];          // repo first → repo wins on name collision
}
```

**File:** `src/mastra/pipeline/tools/skill-ops.ts`
- Confirm `listSkills` dedupes by `name` keeping the first occurrence; `getSkill`/`readSkillFile`
  iterate providers in order and return the first hit. (Likely already true from Task 28 — add specs.)

### Phase 4: tests

**File:** `src/mastra/pipeline/tools/skill-ops.spec.ts` (extend)
- Two fake providers: collision → first (repo) wins; baseline-only name resolves from second; merged
  list de-duped; ordering deterministic; each summary carries its provider's `source` label
  (`'repo'` vs `'baseline'`) and the surviving entry on collision keeps the repo's `'repo'` label.

**File:** `src/mastra/pipeline/tools/skill-tools.harness.ts` (extend)
- Empty repo `.agents/skills/` ⇒ `skillTool.list` returns baseline skills; a repo skill named like a
  baseline skill ⇒ `skillTool.get` returns repo content. Run under `local` and `remote-stub`.

### Phase 5: packaging + docs

- **Packaging:** implement the strategy locked in **Phase 0**. The `.mastra/output/` bundle is flattened
  `.mjs` (separate tree from `src/mastra/`), so by default `BASELINE_DIR` will NOT resolve in a built run —
  add the copy step (build script / config) so the dir ships at the offset the resolution code expects,
  OR resolve from a non-`import.meta.url` runtime anchor. Add a post-build assertion that
  `getBaselineSkillProvider()` lists ≥1 skill from the built output. `mastra dev` already resolves from source.
- **Docs:** `docs/development/dogfood-test-repo.md` — note the baseline + override semantics.
  `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — add a row: workspace skills
  = PORT (hand-rolled tools) with repo `.agents/skills/` over a syntact baseline.

## Key Patterns and References

- `file-edit-tools.ts` / `file-edit-ops.ts` — the hand-rolled, requestContext-resolved, type-strip-split
  template Task 28 followed; this task only adds a provider and content.
- Mastra filesystem-only `Workspace` + `skills` (workspace overview docs) — the baseline uses exactly
  this pattern, off the clone.

## Testing Approach

- Unit: precedence/fallback in `skill-ops.spec.ts`.
- Runtime: `skill-tools.harness.ts` (both providers; collision + fallback) via `npm run harness`.
- Build: post-`mastra build` resolution check for `BASELINE_DIR`.
- Regression: `npm run typecheck && npm run lint && npm test`.
- Manual node calls via `./node_modules/.bin/*` (nvm wrapper intercepts bare `node`).
