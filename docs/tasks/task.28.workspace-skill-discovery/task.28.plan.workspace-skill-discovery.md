---
id: task.28.plan
title: "Implementation Plan: Per-run workspace skill discovery (target-repo .agents/skills)"
type: plan
task-ref: task.28.workspace-skill-discovery.md
---

# Implementation Plan: Per-Run Workspace Skill Discovery

> Requirements and success criteria: [task.28.workspace-skill-discovery.md](task.28.workspace-skill-discovery.md)

## Overview

Four new files + three small edits. The seam is a direct analogue of the file-edit tools: a
type-strip-safe ops module (`skill-ops.ts`) holds the logic; thin `createTool` wrappers
(`skill-tools.ts`) resolve the per-run `Workspace` off `requestContext` and delegate to it. The only
production-config change is one line on `createRunWorkspace`. Build the ops + tools so a **second**
skill provider (the Task 29 baseline) drops in without touching the tools.

## Pre-implementation Verification

1. Confirm the `WorkspaceSkills` surface for the installed version:
   `node_modules/@mastra/core/dist/workspace/skills/types.d.ts:195` → `list()`, `get(name)`,
   `has(name)`, `refresh()`, plus search types; getter at `workspace.d.ts:574` (`get skills()`).
2. Confirm `createRunWorkspace` is the single construction site (`workspace.ts:52`) and that
   `bind-sandbox-step.ts:56` is the only caller that `init()`s + stashes it on `requestContext`.
3. Confirm both agents list tools statically and neither sets `workspace:`
   (`develop-agent.ts:39-57`, `qa-fix-agent.ts:59-78`).

## Phase-by-Phase Implementation Guide

### Phase 1: `skill-ops.ts` (+ spec) — type-strip-safe

**Files:** `src/mastra/pipeline/tools/skill-ops.ts`, `…/skill-ops.spec.ts`

- Define a minimal provider contract the tools satisfy (no `@mastra/core` import — mirror how
  `file-edit-ops.ts` stays import-light so it loads under `node --experimental-strip-types`):

```ts
export interface SkillSummary { name: string; description?: string; path?: string; source?: string }
export interface SkillProvider {
  list(): Promise<SkillSummary[]>;
  get(name: string): Promise<{ name: string; content: string } | null>;
  has(name: string): Promise<boolean>;
  readFile(skill: string, relPath: string): Promise<string | null>;
  // search(query) is added by Task 29 (needs a configured searchEngine).
}

// Ordered providers: first match wins (Task 28 passes one; Task 29 prepends repo over baseline).
export async function listSkills(providers: SkillProvider[]): Promise<SkillSummary[]> { /* merge, dedupe by name, first wins */ }
export async function getSkill(providers: SkillProvider[], name: string) { /* first provider with the skill */ }
export async function readSkillFile(providers: SkillProvider[], skill: string, relPath: string) { /* … */ }
// searchSkills(providers, query) deferred to Task 29.
```

- Spec: single-provider list/get/read; missing skill → null; empty provider → `[]`;
  dedupe-by-name keeps the first provider's entry (sets up Task 29 precedence).

### Phase 2: enable repo skill discovery on the per-run workspace

**File:** `src/mastra/pipeline/workspace/workspace.ts` (`createRunWorkspace`, ~line 52)

```ts
return new Workspace({
  filesystem: createRunFilesystem(workingDir, sandbox),
  sandbox,
  skills: ['.agents/skills'],            // ← clone-relative; resolved by the contained workspace fs
  tools: { /* unchanged */ },
});
```

- `.agents/skills` is resolved by the workspace filesystem rooted at `workingDir`, so it works for
  `local` (LocalFilesystem, `contained: true`) and `remote-stub` (routes through the sandbox). No cwd
  dependency. An absent dir yields an empty `list()`.

### Phase 3: hand-rolled tools + harness

**File:** `src/mastra/pipeline/tools/skill-tools.ts` (mirror `file-edit-tools.ts` exactly)

```ts
async function resolveRunSkills(requestContext: RequestContext | undefined): Promise<SkillProvider[]> {
  if (!requestContext) throw new Error('skill tools: requestContext missing — cannot resolve the per-run workspace');
  const workspace = requestContext.get('workspace') as Workspace | undefined;
  if (!workspace) throw new Error('skill tools: workspace not found in requestContext — bind-sandbox-step has not run');
  const skills = workspace.skills;                 // WorkspaceSkills | undefined
  return skills ? [adaptWorkspaceSkills(skills)] : [];   // Task 29 will prepend repo and append baseline
}

export const skillTool = createTool({ id: 'workspace-skill', /* inputSchema: { action: 'list'|'get', name? }, */ execute: /* listSkills / getSkill */ });
export const skillReadTool = createTool({ id: 'workspace-skill-read', /* { skill, path } */ execute: /* readSkillFile */ });
// skillSearchTool deferred to Task 29 (WorkspaceSkills.search() needs a searchEngine createRunWorkspace does not configure).
```

- `adaptWorkspaceSkills` wraps the Mastra `WorkspaceSkills` getter into the `SkillProvider` contract:
  - `list → list` (returns `SkillMetadata[]`),
  - `get → get`, mapping the Mastra `Skill` shape to `{ name, content }` — **the SKILL.md body is `Skill.instructions`** (not `.content`/`.body`),
  - `has → has`,
  - `readFile →` dispatch by path prefix to `getReference()` (for `references/…`) or `getScript()` (for `scripts/…`), both `string | null`. Binary `assets/` (`getAsset()` → `Buffer`) are **deferred** — out of scope for this task.
- Keep `createTool` schemas tight (zod), matching the `file-edit-tools.ts` style and JSDoc density.

**File:** `src/mastra/pipeline/tools/skill-tools.harness.ts` (follow the existing `*.harness.ts` pattern — e.g. `pipeline/loops/qa-loop-body-step.harness.ts`; there is no `file-edit-tools.harness.ts` to mirror)
- Make a temp dir, write `.agents/skills/demo/SKILL.md` (+ a `references/notes.md`), call
  `createRunWorkspace({ workingDir, sandbox })`, `init()`, stash on a fake `requestContext`, and assert
  list/get/read. Repeat with `SYNTACT_SANDBOX_PROVIDER=remote-stub`. Run via `npm run harness`.

### Phase 4: register on agents + instruction fragment

**Files:** `src/mastra/agents/develop-story/develop-agent.ts`, `…/qa-fix-agent.ts`

```ts
import { skillTool, skillReadTool } from '../../pipeline/tools/skill-tools';
// tools: { …existing…, skillTool, skillReadTool }   // skillSearchTool → Task 29
```

- Add a short fragment to `buildDevelopInstructions` / `buildQaFixInstructions` inputs: "Repo skills
  live at `.agents/skills/`; call `workspace-skill` (list/get) before implementing to pick up
  repo-specific conventions; `workspace-skill-read` for a skill's reference/script files."

### Phase 5: docs

**File:** `docs/development/dogfood-test-repo.md`
- **Add** an opt-in skills section (the doc has no existing skills-dir note to replace): target repos
  **may** opt in by committing `.agents/skills/<skill>/SKILL.md`; the pipeline discovers them per run.
  Note this is the convention path the develop/qa-fix agents read.

## Key Patterns and References

- `src/mastra/pipeline/tools/file-edit-tools.ts` (resolve-from-requestContext pattern) and
  `file-edit-ops.ts` (type-strip-safe split) are the templates — match their structure and error text.
- `bind-sandbox-step.ts:56` shows the `createRunWorkspace → init → requestContext.set('workspace')`
  lifecycle the tools depend on; nothing there needs to change.

## Testing Approach

- Unit: `skill-ops.spec.ts` (logic only; no `@mastra/core`).
- Runtime: `skill-tools.harness.ts` under both sandbox providers (`npm run harness`).
- Regression: `npm run typecheck && npm run lint && npm test`.
- For any manual node invocation use `./node_modules/.bin/*` (the nvm wrapper intercepts bare `node`).
