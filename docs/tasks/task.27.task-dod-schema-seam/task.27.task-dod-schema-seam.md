---
id: task.27
title: "Introduce WorkItemDoD schema-driven Definition of Done seam (task + story pipelines)"
status: accepted
category: infrastructure
priority: Low
created: 2026-06-20
updated: 2026-06-21
completed_date: 2026-06-21
estimated_effort_hours: 6
github_issue: 230
pr_number: 232
---

# Task 27 — Introduce `WorkItemDoD` Schema-Driven Definition of Done Seam (Task + Story Pipelines)

**Review**: ✅ All critical + important recommendations from `task.27.review.1.task-dod-schema-seam.md` implemented 2026-06-21.

## Overview

Establish a typed `WorkItemDoDSchema` (zod) that separates `deterministicConstraints` from `semanticProperties`, parse it from the work-item document's `## Success Criteria` section during Phase-0 resolution, and wire it into the Static Gate (Task 24/26) so gate constraints are code-driven rather than hardcoded defaults. This covers **both** `develop-task-workflow` and `develop-story-workflow` via a single shared module in the `pipeline/state/` layer. Completes alignment with agent-loops.md Step 1 ("Schema-Driven Definition of Done").

**Key Deliverables:**
- `src/mastra/pipeline/state/work-item-dod.ts` — `WorkItemDoDSchema`, `WorkItemDoD` type, `parseWorkItemDoD()` helper (shared layer, `@mastra/core`-free)
- `src/mastra/pipeline/state/work-item-dod.spec.ts` — unit tests for `parseWorkItemDoD()`
- `workItemStateExtensionSchema` — add optional `workItemDod` field (additive-only, covers both pipelines)
- `resolveTaskStep.ts` — parse `## Success Criteria` and write `state.workItemDod`
- `resolveStoryStep.ts` — same wiring (identical 5-line addition)
- `qa-loop-body-step.ts` — Step 2c reads `state.workItemDod?.deterministicConstraints`; falls back to existing defaults when absent

**Expected Outcome:** Any task or story document containing a `dod-json` fenced block in `## Success Criteria` will have its Static Gate constraints driven by that block instead of hardcoded defaults. Documents without the block use existing defaults unchanged — zero behavioral change for either pipeline.

---

## Motivation

### Current Problems

1. **Success criteria as unstructured text (both pipelines)** — Acceptance criteria for every task and story are free-form markdown prose. There is no machine-readable contract separating structural requirements (file existence, required sections) from semantic requirements (voice, logic, alignment).

2. **Static Gate uses hardcoded defaults after Task 26** — The Static Gate defaults to `['Success Criteria', 'Implementation Record', 'Status']` (or the request-context `docHeadings` set by `resolve-task-step.ts`) when no structured DoD is present. Custom per-work-item constraints (e.g., a task that requires `src/my-module.ts` to exist) cannot be expressed without code changes.

3. **Agent-loops.md Step 1 gap** — The reference architecture mandates a schema-driven DoD separating `deterministicConstraints` from `semanticProperties`. This is the last remaining structural gap from the convergence audit after Tasks 24–26.

4. **Missed story coverage** — Tasks 24–26 apply to both pipelines automatically via the shared factory and QA loop. Task 27's original scope was task-only, leaving `develop-story-workflow` without the DoD seam despite using the identical shared infrastructure.

### Benefits of Solution

- **Per-work-item constraint customization** — Any task or story document can specify exact `requiredFiles` and `requiredDocSections` in a `dod-json` block; the Static Gate enforces them without code changes.
- **Single shared parser** — `parseWorkItemDoD()` in `pipeline/state/` is called identically from both resolve steps; no duplication.
- **Graceful fallback** — When `workItemDod` is absent (all existing tasks and stories), Static Gate falls back to the request-context `docHeadings` or hardcoded defaults — zero behavioral change.
- **Foundation for LLM guidance** — The `semanticProperties` array can be passed to `qaTaskAgent`/`qaStoryAgent` as structured guidance in a future enhancement.

---

## Technical Background

### agent-loops.md Step 1 Target

```json
{
  "deterministicConstraints": {
    "requiredDocSections": ["Success Criteria", "Implementation Record"],
    "requiredFiles": ["src/my-module.ts"]
  },
  "semanticProperties": [
    { "property": "Voice", "condition": "Active voice, no AI clichés" },
    { "property": "Technical Backing", "condition": "Every claim maps to a verified metric" }
  ]
}
```

### Proposed `WorkItemDoDSchema`

```typescript
export const WorkItemDoDSchema = z.object({
  deterministicConstraints: z.object({
    requiredDocSections: z.array(z.string()).default([]),
    requiredFiles: z.array(z.string()).default([]),
    testCommandOverride: z.array(z.string()).optional(),
  }).default({}),
  semanticProperties: z.array(z.object({
    property: z.string(),
    condition: z.string(),
  })).default([]),
});
export type WorkItemDoD = z.infer<typeof WorkItemDoDSchema>;
```

### `dod-json` Block Format (in task and story documents)

The parser scans for a fenced `dod-json` block anywhere after the `## Success Criteria` heading:

````markdown
## Success Criteria

```dod-json
{
  "deterministicConstraints": {
    "requiredDocSections": ["Implementation Record", "Status"],
    "requiredFiles": ["src/mastra/pipeline/gates/static-gate.ts"]
  },
  "semanticProperties": []
}
```

- [ ] All spec tests pass
- [ ] `tsc --noEmit` clean
````

Prose bullets in `## Success Criteria` are NOT parsed — the `dod-json` block is the only machine-readable source.

### Both Resolve Steps — Identical Wiring Pattern

Both `resolveTaskStep` and `resolveStoryStep` follow the same structure: read the resolved file path from the resolve helper output, then call `setState({...existing fields..., workItemDod})`. The DoD parse adds ~5 lines to each step's `execute` function, immediately before the `setState` call.

> **Path note (review C1):** `resolved.taskFile` / `resolved.storyFile` is **already the absolute** `resolvedAbs` (`resolve-task.ts:264` → `taskFile: resolvedAbs`; `resolve-work-item-common.ts:197` → `path.resolve(...)`). Pass it to `safeParseWorkItemDoD` **directly** — do NOT `path.join(workingDir, ...)` (that double-joins an absolute path into a broken one; cf. `qa-loop-body-step.ts:519-520` "already absolute clone-rooted — do NOT re-join repoRoot()"). No `import path` is needed for this change.

**`resolveTaskStep`** (current setState at line ~77):
```typescript
// resolved.taskFile is ALREADY absolute (resolvedAbs) — no path.join.
const workItemDod = safeParseWorkItemDoD(resolved.taskFile) ?? undefined;
await setState({ ...state, resolvedTaskFile: ..., taskId: ..., workItemDod });
```

**`resolveStoryStep`** (current setState at line ~62):
```typescript
// resolved.storyFile is ALREADY absolute (resolvedAbs) — no path.join.
const workItemDod = safeParseWorkItemDoD(resolved.storyFile) ?? undefined;
await setState({ ...state, resolvedStoryFile: ..., epicId: ..., workItemDod });
```

`safeParseWorkItemDoD` is a thin wrapper that calls `existsSync` + `readFileSync` + `parseWorkItemDoD`, catching any filesystem errors, so the resolve step never throws on a missing or unreadable file.

### Fallback Logic in `qa-loop-body-step.ts` Step 2c (Task 26 → Task 27 update)

> **Review C2/C3/I1/I3 — corrected against the actual Task 26 code** (`qa-loop-body-step.ts:555-560`):
> - `docHeadings` is a **request-context** value (`requestContext.get('docHeadings')`, set by `resolve-task-step.ts:67`), **NOT** a state field. There is no `state.docHeadings`; reading it would always be `undefined` and silently collapse to the hardcoded defaults (a regression).
> - There is **no `state.taskDod`** in the codebase to "replace" — Task 26 added no DoD field. This change **prepends** a `workItemDod` priority in front of the existing inline constraints.
> - The actual doc-path variable is `storyFileAbs` (not `staticDocPath`).
> - `requiredFiles` are resolved **clone-rooted** against `workingDir` (review I1) — `static-gate.ts` does `existsSync()` on the raw path, which otherwise resolves relative paths against the server cwd, and a Static Gate FAIL is a **direct terminal HALT**.

```typescript
const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
const fallbackConstraints = {
  requiredDocSections: docHeadings
    ? Object.values(docHeadings)
    : ['Success Criteria', 'Implementation Record', 'Status'],
};
// Task 27: workItemDod takes priority; requiredFiles resolved clone-rooted (I1).
const dodConstraints = state.workItemDod?.deterministicConstraints;
const staticConstraints = dodConstraints
  ? {
      requiredDocSections: dodConstraints.requiredDocSections,
      requiredFiles: dodConstraints.requiredFiles.map((f) =>
        path.isAbsolute(f) ? f : path.join(workingDir, f),
      ),
    }
  : fallbackConstraints;
const staticVerdict = runStaticGate(storyFileAbs, staticConstraints);
```
(`path` and `workingDir` are already in scope at this site.)

---

## Scope

### In Scope
- ✅ `src/mastra/pipeline/state/work-item-dod.ts` — `WorkItemDoDSchema`, `WorkItemDoD` type, `parseWorkItemDoD(docContent)`, `safeParseWorkItemDoD(absFilePath)` helpers
- ✅ `src/mastra/pipeline/state/work-item-dod.spec.ts` — unit tests for `parseWorkItemDoD()`
- ✅ `src/mastra/pipeline/state/work-item-extension.ts` — add `workItemDod: WorkItemDoDSchema.optional()` (additive-only)
- ✅ `src/mastra/pipelines/develop-task/resolve-task-step.ts` — call `safeParseWorkItemDoD`, write `state.workItemDod`
- ✅ `src/mastra/pipelines/develop-story/resolve-story-step.ts` — identical 5-line addition
- ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — Step 2c reads `state.workItemDod?.deterministicConstraints`

### Out of Scope
- ❌ Passing `semanticProperties` to LLM qa-agents (future enhancement)
- ❌ Adding `dod-json` blocks to existing task/story documents (optional per-document enhancement)
- ❌ `testCommandOverride` wiring into the Test Runner Gate (parsed but not consumed — forward compatibility field)

---

## Breaking Changes

**Two additive schema changes:**
1. `workItemDod: WorkItemDoDSchema.optional()` added to `workItemStateExtensionSchema` — existing LibSQL snapshots without the field deserialize cleanly (CR2: `z.optional()` without `.default()` → `undefined` on missing key)
2. `WorkItemDoDSchema` sub-fields use `.default({})` and `.default([])` — `WorkItemDoDSchema.parse({})` returns a valid DoD with empty constraint arrays; no `undefined` propagation on sub-objects

**Behavioral change (opt-in, per-document):** Task and story documents with a `dod-json` block get Static Gate constraints driven by that block. All existing documents without the block are completely unaffected — `state.workItemDod` is `undefined`, fallback applies as before.

---

## Implementation Plan

> Detailed implementation guide: [task.27.plan.task-dod-schema-seam.md](task.27.plan.task-dod-schema-seam.md)

### Phase 1 — Create `work-item-dod.ts` and spec (Risk: Low)

**Files to create:**
- `src/mastra/pipeline/state/work-item-dod.ts`
- `src/mastra/pipeline/state/work-item-dod.spec.ts`

**Changes:**
- [x] Define `WorkItemDoDSchema` with `deterministicConstraints` (`.default({})`) and `semanticProperties` (`.default([])`) sub-schemas
- [x] Export `WorkItemDoD = z.infer<typeof WorkItemDoDSchema>`
- [x] Implement `parseWorkItemDoD(docContent: string): WorkItemDoD | null`
  - Regex-scan for ` ```dod-json ` fenced block after `## Success Criteria` heading (case-insensitive)
  - Parse JSON content via `JSON.parse`; call `WorkItemDoDSchema.parse(raw)` to validate
  - Return parsed `WorkItemDoD` on success; `null` if no block found or any parse error
- [x] Implement `safeParseWorkItemDoD(absFilePath: string): WorkItemDoD | null`
  - `readFileSync(absFilePath, 'utf8')` wrapped in try/catch
  - Calls `parseWorkItemDoD(content)` on success; returns `null` on fs error
- [x] Unit tests (6 cases): empty string → null, no `## Success Criteria` → null, section present but no block → null, valid block → typed DoD, malformed JSON → null, empty block `{}` → DoD with defaults
- [x] Confirm no `@mastra/core` import (type-strip-safe, runs under `node --import tsx --test`)

**Dependencies:** None

### Phase 2 — Add `workItemDod` to state schema (Risk: Low)

**Files to modify:**
- `src/mastra/pipeline/state/work-item-extension.ts`

**Changes:**
- [x] Import `WorkItemDoDSchema` from `'./work-item-dod'`
- [x] Append `workItemDod: WorkItemDoDSchema.optional()` to `workItemStateExtensionSchema` (additive-only — after all existing fields, before closing `}`)
- [x] Run `tsc --noEmit`; confirm clean

**Dependencies:** Phase 1 complete

### Phase 3a — Wire into `resolveTaskStep` (Risk: Low)

**Files to modify:**
- `src/mastra/pipelines/develop-task/resolve-task-step.ts`

**Changes:**
- [x] Import `safeParseWorkItemDoD` from `'../../pipeline/state/work-item-dod'` (no `import path` needed — review C1)
- [x] Immediately before the `setState({...})` call (currently line ~77), add:
  ```typescript
  // resolved.taskFile is ALREADY absolute (resolvedAbs) — pass directly, no path.join (review C1)
  const workItemDod = safeParseWorkItemDoD(resolved.taskFile) ?? undefined;
  ```
- [x] Add `workItemDod` to the `setState({...})` call spread

**Dependencies:** Phase 2 complete

### Phase 3b — Wire into `resolveStoryStep` (Risk: Low)

**Files to modify:**
- `src/mastra/pipelines/develop-story/resolve-story-step.ts`

**Changes:**
- [x] Import `safeParseWorkItemDoD` from `'../../pipeline/state/work-item-dod'` (no `import path` needed — review C1)
- [x] Immediately before the `setState({...})` call (currently line ~62), add:
  ```typescript
  // resolved.storyFile is ALREADY absolute (resolvedAbs) — pass directly, no path.join (review C1)
  const workItemDod = safeParseWorkItemDoD(resolved.storyFile) ?? undefined;
  ```
- [x] Add `workItemDod` to the `setState({...})` call spread
- [x] `resolveStoryStep` uses `developStoryStateSchema`, which `develop-story/state.ts:21` defines as a **direct alias** of `workItemPipelineStateSchema` (composing `workItemStateExtensionSchema`) — so the Phase-2 field is present automatically. A `tsc --noEmit` after the edit is sufficient confirmation (review I2).

**Dependencies:** Phase 2 complete (can run in parallel with Phase 3a)

### Phase 4 — Update Step 2c in `qa-loop-body-step.ts` (Risk: Low)

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Changes:**
- [x] In Step 2c (`qa-loop-body-step.ts:555-560`), **prepend** a `state.workItemDod` priority in front of the existing inline `runStaticGate` constraints. There is no `state.taskDod` to "replace" (review C3) and `docHeadings` stays a **request-context** read, not `state.docHeadings` (review C2). `requiredFiles` are resolved clone-rooted against `workingDir` (review I1):
  ```typescript
  const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
  const fallbackConstraints = {
    requiredDocSections: docHeadings
      ? Object.values(docHeadings)
      : ['Success Criteria', 'Implementation Record', 'Status'],
  };
  const dodConstraints = state.workItemDod?.deterministicConstraints;
  const staticConstraints = dodConstraints
    ? {
        requiredDocSections: dodConstraints.requiredDocSections,
        requiredFiles: dodConstraints.requiredFiles.map((f) =>
          path.isAbsolute(f) ? f : path.join(workingDir, f),
        ),
      }
    : fallbackConstraints;
  const staticVerdict = runStaticGate(storyFileAbs, staticConstraints); // storyFileAbs, NOT staticDocPath
  ```
- [x] Confirm the fallback path (`state.workItemDod === undefined`) is **byte-identical** to the current Task 26 code — i.e. `requestContext.get('docHeadings')` is preserved, not replaced by `state.docHeadings`.
- [x] Add a spec/integration case asserting a relative `requiredFiles` entry is resolved against `workingDir` (review I1).

**Dependencies:** Task 26 merged AND Phase 3a + 3b complete

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/state/work-item-dod.ts` — shared schema + `parseWorkItemDoD()` + `safeParseWorkItemDoD()`
2. ✅ `src/mastra/pipeline/state/work-item-dod.spec.ts` — 6 unit tests

### Modified Files
3. ✅ `src/mastra/pipeline/state/work-item-extension.ts` — add `workItemDod` field (additive, 2 lines)
4. ✅ `src/mastra/pipelines/develop-task/resolve-task-step.ts` — parse + write `workItemDod` (~5 lines)
5. ✅ `src/mastra/pipelines/develop-story/resolve-story-step.ts` — identical ~5-line addition
6. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — consume `state.workItemDod` in Step 2c (prepended in front of the existing inline `runStaticGate` constraints; there is no prior `state.taskDod`)

---

## Testing Strategy

### Unit Tests (`work-item-dod.spec.ts`)
- **Command:** `node --import tsx --test src/mastra/pipeline/state/work-item-dod.spec.ts`
- **6 cases:** empty → null, no heading → null, heading + no block → null, valid block → typed DoD, malformed JSON → null, empty block `{}` → DoD with sub-field defaults

### Resolve Step Smoke
- Confirm `resolveTaskStep` still passes its existing harness/tests (the new field is additive; existing assertions on other state fields are unaffected)
- Same for `resolveStoryStep`

### Full Suite Regression
- **Command:** `npm test`
- **Target:** ≥ 926 tests pass + new spec tests; no snapshot deserialization errors from the additive schema field

---

## Success Criteria

### Functional
- [x] `parseWorkItemDoD(content)` returns typed `WorkItemDoD` when a `dod-json` block is present after `## Success Criteria`
- [x] `parseWorkItemDoD(content)` returns `null` when no block is present
- [x] `safeParseWorkItemDoD(nonExistentPath)` returns `null` without throwing
- [x] `state.workItemDod` is written by `resolveTaskStep` when the task doc contains a `dod-json` block
- [x] `state.workItemDod` is written by `resolveStoryStep` when the story doc contains a `dod-json` block
- [x] `state.workItemDod` is `undefined` for all existing tasks and stories without a `dod-json` block (no regression)
- [x] Static Gate in QA loop uses `state.workItemDod.deterministicConstraints` when present; falls back correctly when absent
- [x] Both `develop-task-workflow` and `develop-story-workflow` benefit from a `dod-json` block in their respective documents

### Code Quality
- [x] `node --import tsx --test work-item-dod.spec.ts` → all 6 tests PASS
- [x] `tsc --noEmit` → 0 errors
- [x] `biome lint` → 0 errors, 0 warnings
- [x] Zero `@mastra/core` import in `work-item-dod.ts` or `work-item-dod.spec.ts`

### Migration
- [x] `npm test` → no regressions in either pipeline's test suite
- [x] Existing story resolve step tests unaffected (additive field only)

---

## Risk Assessment

### LOW RISK

1. **`requiredFiles` resolved against the wrong cwd → false Static Gate FAIL → terminal HALT** (review I1)
   - Risk: `static-gate.ts:44` calls `existsSync(filePath)` on the raw path; a relative `requiredFiles` entry resolves against the **server `process.cwd()`**, not the per-run clone root. A mis-resolved path FAILs, and Static Gate FAIL is a **direct terminal HALT** (`qa-loop-body-step.ts:561-570`).
   - Probability: High if unaddressed — every `dod-json` example uses repo-relative paths.
   - Impact: High (halts the whole run on a path that actually exists in the clone).
   - Mitigation: Phase 4 maps each relative `requiredFiles` entry to `path.join(workingDir, f)` before `runStaticGate` (absolute entries pass through). Covered by the new Phase-4 spec case.
   - Rollback: Revert Phase 4; the docSections path is unaffected.

2. **`developStoryStateSchema` includes `workItemDod`** — verified, low concern (review I2)
   - `develop-story/state.ts:21` is `export const developStoryStateSchema = workItemPipelineStateSchema`, a **direct alias** that composes `workItemStateExtensionSchema`. The Phase-2 field therefore appears on the story schema automatically — the "field silently dropped" scenario cannot occur and no re-export is needed.
   - Mitigation: a `tsc --noEmit` after Phase 3b is sufficient confirmation.
   - Rollback: Revert Phase 3b only; task pipeline is unaffected.

3. **`safeParseWorkItemDoD` called with a sandbox path (not host-side absolute)**
   - Risk: If `resolved.taskFile`/`resolved.storyFile` were a sandboxed virtual path, `readFileSync` would throw and `safeParseWorkItemDoD` would return `null`
   - Probability: Very Low — the resolve step runs inside the cloned workspace (host-side); the resolved path is `resolvedAbs`, a real host path
   - Impact: Low — `safeParseWorkItemDoD` returns `null` silently; fallback applies; no regression
   - Mitigation: The `safeParseWorkItemDoD` wrapper catches all fs errors; `null` → fallback is the safe path

4. **JSON-only `dod-json` block format not documented in work-item templates**
   - Risk: Developers try to use YAML syntax in a `dod-json` block; `JSON.parse` throws; `parseWorkItemDoD` returns `null`
   - Probability: Medium (easy to confuse JSON and YAML)
   - Impact: Low (DoD seam silently falls back to defaults; no runtime error)
   - Mitigation: Update the task/story document template comment or README to specify JSON format. Optional: support a separate `dod-yaml` variant in a follow-on task.

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Trigger:** Any CI failure after merging
- **Steps:**
  1. `git revert <commit-sha>` — removes both new files and reverts all 4 modified files
  2. Static Gate falls back to hardcoded defaults from Task 26; both pipelines unaffected
- **Validation:** `npm test` passes; `tsc --noEmit` passes

### Partial Rollback
- Revert only `resolve-story-step.ts` if story-specific issues arise; task pipeline continues to use `workItemDod` correctly
- Revert only `resolve-task-step.ts` if task-specific issues arise; `work-item-dod.ts` and schema field remain (no runtime effect without the parse call)

---

## Progress Tracking

### Phase 1: Create `work-item-dod.ts` and spec
- [x] `WorkItemDoDSchema` defined with `.default({})` sub-fields
- [x] `parseWorkItemDoD(docContent)` implemented
- [x] `safeParseWorkItemDoD(absFilePath)` implemented (fs wrapper)
- [x] 6 unit tests written and passing under `node --import tsx --test`
- [x] Zero `@mastra/core` imports confirmed

### Phase 2: Add `workItemDod` to state schema
- [x] `workItemDod: WorkItemDoDSchema.optional()` appended to `workItemStateExtensionSchema`
- [x] `tsc --noEmit` clean after addition
- [x] Confirmed `developStoryStateSchema` includes `workItemDod` (via schema shape inspection)

### Phase 3a: Wire into `resolveTaskStep`
- [x] `safeParseWorkItemDoD` imported and called before `setState`
- [x] `workItemDod` included in `setState` spread

### Phase 3b: Wire into `resolveStoryStep`
- [x] `safeParseWorkItemDoD` imported and called before `setState`
- [x] `workItemDod` included in `setState` spread
- [x] `resolveStoryStep` existing tests still pass

### Phase 4: Update Step 2c in qa-loop-body-step
- [x] `state.workItemDod` priority prepended to the existing inline Step 2c constraints (no prior `state.taskDod` exists)
- [x] Fallback confirmed unchanged for absent `workItemDod`

### Quality Gates
- [x] `npm test` → no regressions (both pipelines)
- [x] `tsc --noEmit` clean
- [x] `biome lint` clean
- [x] `work-item-dod.spec.ts` → all 6 tests PASS

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.27.qa.1.task-dod-schema-seam.md` · **Gate File**: `task.27.gate.1.task-dod-schema-seam.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** All Functional, Code Quality, and Migration criteria met (4/4 phases).
✅ **Unit Tests:** 12 new spec tests (parser + fs wrapper + constraint resolver); full suite 971/971.
✅ **PR Review:** PR #232 → develop (open, pending merge); `Closes #230`.
✅ **Documentation:** Implementation Record (with deviations), QA Results, Files Summary; `agent-loops.md` Step 1 covered.
✅ **Security Review:** PASS — no secrets/unsafe patterns; `JSON.parse` guarded; no new deps; `@mastra/core`-free module.
✅ **Compliance Review:** NOT_APPLICABLE — internal infrastructure (no UI/data/payments/healthcare).
✅ **NFRs:** Performance / Reliability / Maintainability all PASS.

**Task marked as ACCEPTED on:** 2026-06-21

**Detailed Verification Log:** See `task.27.dod.1.task-dod-schema-seam.md` for complete verification evidence.

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-21
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.27.qa.1.task-dod-schema-seam.md](./task.27.qa.1.task-dod-schema-seam.md)
- **Gate File**: [task.27.gate.1.task-dod-schema-seam.yml](./task.27.gate.1.task-dod-schema-seam.yml)

### Test Coverage Summary
- **Tests Executed**: 971 (suite) incl. 12 new spec cases
- **Phases Verified**: 4/4
- **Critical Issues**: 0 (0 HIGH, 0 MEDIUM, 2 LOW doc-only)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Fallback path byte-identical to Task 26; relative `requiredFiles` clone-rooted (review I1). Two LOW documentation notes (stale plan snippet, spec-count drift) — non-gating.

---

## Implementation Record

**Implemented:** 2026-06-21 — branch `feature/task.27.task-dod-schema-seam`
**Status:** Ready for Review

### Implementation Summary

All 4 phases complete across 6 files (2 new, 4 modified). A shared, `@mastra/core`-free `work-item-dod.ts` module provides the `WorkItemDoDSchema`, `parseWorkItemDoD`/`safeParseWorkItemDoD`, and a `resolveStaticGateConstraints` helper. The `workItemDod` field is wired through both resolve steps and consumed in the QA loop's Static Gate (Step 2c), with the no-`dod-json`-block fallback path kept byte-identical to Task 26.

### Implementation Approach

- **Phase 1** — `work-item-dod.ts` + `work-item-dod.spec.ts`. Zod + `node:fs`/`node:path` only. `parseWorkItemDoD` regex-scans for a `dod-json` fenced block after `## Success Criteria`; `safeParseWorkItemDoD` wraps fs I/O and never throws.
- **Phase 2** — appended `workItemDod: WorkItemDoDSchema.optional()` as the last field of `workItemStateExtensionSchema` (additive; snapshot order preserved). `developStoryStateSchema` (direct alias) and `developTaskStateSchema` (`.extend`) inherit it automatically.
- **Phase 3a/3b** — both resolve steps call `safeParseWorkItemDoD(resolved.{task,story}File)` (already absolute — no `path.join`) and write `workItemDod` into `setState`.
- **Phase 4** — Step 2c now calls `resolveStaticGateConstraints(state.workItemDod, fallbackConstraints, workingDir)`; relative `requiredFiles` resolve clone-rooted against `workingDir` (review I1), absolute pass through, fallback unchanged when `workItemDod` is absent.

### Deviations from Plan (corrected during implementation)

1. **zod v4 `.default({})` does not re-parse** — under zod 4.4.3, a `.default()` value is returned as-is, so the nested `deterministicConstraints` sub-field defaults were NOT applied for an empty `{}` block (sub-fields stayed `undefined`). The plan assumed older zod semantics. Fixed by spelling out the full default object: `.default({ requiredDocSections: [], requiredFiles: [] })`. This matters functionally — Step 2c calls `.map` on `requiredFiles`.
2. **Spec import needs `.ts` extension** — the full suite runs under `node --experimental-strip-types`, which (unlike `tsx`) requires explicit `.ts` on relative imports. Spec import changed to `'./work-item-dod.ts'`.
3. **`tmpdir` import** — the plan imported `tmpdir` from `node:path`; it lives in `node:os`. Corrected.
4. **Phase-4 logic extracted to a testable helper** — to satisfy the review-I1 spec requirement (qa-loop-body-step can't load under strip-types due to `@mastra/core`), the constraint-resolution logic was extracted into `resolveStaticGateConstraints` in the strip-types-safe `work-item-dod.ts` and unit-tested there. The param uses `z.input<typeof WorkItemDoDSchema>` to match how Mastra types `state.workItemDod`.

### Testing Results

- `work-item-dod.spec.ts`: **12/12 pass** (8 parser/fs + 4 `resolveStaticGateConstraints`) under both `tsx` and `node --experimental-strip-types`.
- Full suite (`npm test`): **971/971 pass**, 0 failures, no regressions (baseline was 959 pass).
- `tsc --noEmit`: 0 errors. `biome lint`: 0 errors/0 warnings. Zero `@mastra/core` imports in the new module/spec.

### Files

- **New:** `src/mastra/pipeline/state/work-item-dod.ts`, `src/mastra/pipeline/state/work-item-dod.spec.ts`
- **Modified:** `src/mastra/pipeline/state/work-item-extension.ts`, `src/mastra/pipelines/develop-task/resolve-task-step.ts`, `src/mastra/pipelines/develop-story/resolve-story-step.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`

### Change Log

| Date | Change |
|------|--------|
| 2026-06-21 | Phases 1–4 implemented; status → Ready for Review. zod-v4 default + strip-types-import + helper-extraction deviations applied. |

---

## References

- **GitHub Issue**: [#230](https://github.com/Gamaroff/syntact/issues/230)

---

## QA Artifacts (to be created by QA)

- QA report: `task.27.qa.1.task-dod-schema-seam.md`
- Quality gate: `task.27.gate.1.task-dod-schema-seam.yml`
