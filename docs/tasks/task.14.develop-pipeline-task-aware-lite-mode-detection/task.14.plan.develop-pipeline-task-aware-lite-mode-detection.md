---
id: task.14.plan
title: "Implementation Plan: Develop-pipeline task-aware lite-mode detection"
type: plan
task-ref: task.14.develop-pipeline-task-aware-lite-mode-detection.md
---

# Implementation Plan: Develop-pipeline task-aware lite-mode detection

> Requirements and success criteria: [task.14.develop-pipeline-task-aware-lite-mode-detection.md](task.14.develop-pipeline-task-aware-lite-mode-detection.md)

## Overview

Teach the pure, story-only document parsers in the generic `pipeline/` layer to also recognise the
task heading vocabulary (`## Progress Tracking`, `## … Files Summary`, `## N. Success Criteria` with
checkbox items), so the develop-task pipeline classifies lite/standard and fires the traceability
mapper on the same FR3 / FR17 rules as develop-story — without importing any work-item-specific module
into `pipeline/`.

## Phase-by-Phase Implementation Guide

### Phase 1: Heading-aware lite-mode inputs

**Files to modify:**
- `src/mastra/pipeline/steps/lite-mode-inputs.ts` — `parseTaskCount`, `parseModuleCount`, and the shared
  header regexes.

**Exact changes:**

`parseTaskCount` — match either story or task section, and count both numbered Tasks and checkbox items:
```ts
// before (story-only)
export function parseTaskCount(content: string): number {
  const section = sliceSection(content, /^##\s+tasks\s*\/\s*subtasks\s*$/im);
  if (!section) return 0;
  const matches = section.match(/^- \[[ xX]\]\s+\*?\*?Task\b/gm);
  return matches?.length ?? 0;
}

// after — story `## Tasks / Subtasks` OR task `## [N.] Progress Tracking`.
// CRITICAL: branch the item-count by which section matched so the STORY path stays byte-equivalent.
// Relaxing the shared matcher to a bare checkbox is NOT additive — it changes story `taskCount`
// for any story with a non-`Task` top-level checkbox.
export function parseTaskCount(content: string): number {
  const storySection = sliceSection(content, /^##\s+(?:\d+\.\s+)?tasks\s*\/\s*subtasks\s*$/im);
  if (storySection) {
    // unchanged story matcher: top-level `- [ ] **Task N**…` rows only
    return storySection.match(/^- \[[ xX]\]\s+\*?\*?Task\b/gm)?.length ?? 0;
  }
  const taskSection = sliceSection(content, /^##\s+(?:\d+\.\s+)?progress tracking\s*$/im);
  if (!taskSection) return 0;
  // task rows are `- [ ] Phase N …` — count top-level checkboxes
  return taskSection.match(/^- \[[ xX]\]\s+/gm)?.length ?? 0;
}
```

`parseModuleCount` — fall back to the task `Files Summary` section when there is no `### File Locations`:
```ts
export function parseModuleCount(content: string): number {
  const section =
    sliceSubsection(content, /^###\s+file locations\s*$/im) ??
    sliceSection(content, /^##\s+(?:\d+\.\s+)?files summary\s*$/im);
  if (!section) return 1;
  const paths = [...section.matchAll(/`([^`]+\.[a-z]{1,4})`/gi)]
    .map((m) => m[1]).filter((s) => s.includes('/'));
  if (paths.length === 0) return 1;
  return new Set(paths.map(moduleRoot)).size;
}
```

Notes:
- Keep `sliceSection`/`sliceSubsection` helpers; only the header regexes and the count pattern change.
- Story behaviour is preserved because the story regex is tried first and matches exactly as before.

### Phase 2: Heading-aware AC/SC gate signals

> **Testability constraint (critical):** the AC/SC parsing currently lives inline in
> `detect-lite-mode-step.ts`, which imports `@mastra/core/workflows`. That file **cannot load** under the
> runner (`node --experimental-strip-types --test "src/**/*.spec.ts"`), has no `.spec.ts`, and cannot
> have one. Editing it in place leaves the change unverified. Per the `test-runner-strip-types-constraints`
> pattern, **extract** the logic into a pure helper in `lite-mode-inputs.ts` and have the step delegate.

**Files to modify:**
- `src/mastra/pipeline/steps/lite-mode-inputs.ts` — add the pure `parseSuccessCriteria` helper.
- `src/mastra/pipeline/steps/detect-lite-mode-step.ts` — replace the inline `acHeaderMatch` block (lines
  ~55-66) with a single call to the helper.

**Exact changes:**
```ts
// NEW — in lite-mode-inputs.ts (pure, import-free; strip-types-safe; has a co-located spec).
// Accepts "Acceptance Criteria" OR "Success Criteria", optional "N." prefix; counts BOTH numbered and
// checkbox items (tasks use `- [ ]`). Anchored to a level-2 heading via the trailing `.*$`.
export function parseSuccessCriteria(
  content: string,
): { hasSuccessCriteriaTable: boolean; acCount: number } {
  const header = content.match(/^##\s+(?:\d+\.\s+)?(?:acceptance|success) criteria\b.*$/im);
  if (!header) return { hasSuccessCriteriaTable: false, acCount: 0 };
  const after = content.slice(content.indexOf(header[0]) + header[0].length);
  const next = after.match(/^##\s/m);
  const section = next ? after.slice(0, next.index) : after;
  const numbered = section.match(/^\d+\.\s/gm)?.length ?? 0;
  const checkboxes = section.match(/^- \[[ xX]\]\s/gm)?.length ?? 0;
  const acCount = numbered + checkboxes;
  return { hasSuccessCriteriaTable: acCount >= 1, acCount };
}
```

```ts
// detect-lite-mode-step.ts — inside the existsSync branch, replace the inline acHeaderMatch block with:
const sc = parseSuccessCriteria(content);
hasSuccessCriteriaTable = sc.hasSuccessCriteriaTable;
acCount = sc.acCount;
```

Notes:
- The step's output is byte-equivalent for stories — `## Acceptance Criteria` with numbered items yields
  the same `acCount` as before (no checkboxes present → `checkboxes = 0`).
- `hasSuccessCriteriaTable` / `acCount > 2` semantics stay; only the inputs broaden.

### Phase 3: Specs & fixtures

**Files to modify:**
- `src/mastra/pipeline/steps/detect-lite-mode.spec.ts`
- `src/mastra/pipeline/steps/lite-mode-check.spec.ts`

**Test scenarios:**
- Task fixture A (lite): `risk_level: low`, 2 Progress-Tracking items, 1 module in Files Summary → `lite`.
- Task fixture B (standard): 4 Progress-Tracking items OR 2 distinct module roots → `standard`.
- Task fixture C (mapper): `parseSuccessCriteria` on a task with 4 checkbox Success Criteria →
  `{ hasSuccessCriteriaTable: true, acCount: 4 }`; feeding that into `shouldRunTraceabilityMapper` with
  `pipelineMode: 'standard'` → `true`.
- AC/SC story parity: `parseSuccessCriteria` on a story `## Acceptance Criteria` with N numbered items →
  `acCount === N` (matches the pre-extraction inline behaviour).
- Regression: every existing story fixture asserts the same `pipelineMode`/`acCount` as before, **plus** a
  new story fixture whose `## Tasks / Subtasks` has a non-`Task` top-level checkbox — its `taskCount` must
  exclude that row (proves the story branch still requires the `Task\b` anchor).

## Key Patterns and References

- Pure-parser + injectable-`FileReader` pattern already in `lite-mode-inputs.ts` (mirrors
  `src/mastra/tools/develop-story/story-status.ts`). Keep imports at zero.
- Decision helpers `decideLiteMode` (`detect-lite-mode.ts:31`) and `shouldRunTraceabilityMapper`
  (`lite-mode-check.ts:15`) are the SSOT — do not touch their logic.
- Canonical task headings to support (verified against `docs/tasks/`): `## Progress Tracking`,
  `## 7. Files Summary`, `## 9. Success Criteria` (and `## Success Criteria Verification`).
- Layering rule: `pipelines/` → `pipeline/` one-way. The descriptor labels in
  `pipelines/develop-task/task-agent-fragments.ts` (`sectionLabels.tasks='Progress Tracking'`,
  `criteriaLabel='Success Criteria'`) document the vocabulary but MUST NOT be imported here — encode the
  same strings as local regex alternation instead.

## Testing Approach

- `npm test` — the two `.spec.ts` files are the main gate (pure parsers, strip-types-safe).
- `npx tsc --noEmit` — type-clean.
- Optional end-to-end: assert `detectLiteModeStep.execute` output for a real task doc path; confirm
  `pipelineMode` reflects size/breadth, not just `risk_level`.
