---
id: task.27.review.1
title: "Review Report: WorkItemDoD Schema-Driven Definition of Done Seam"
type: review
task-ref: task.27.task-dod-schema-seam.md
reviewed: 2026-06-21
review_depth: thorough
---

# Task Review Report: Task 27 — Introduce `WorkItemDoD` Schema-Driven Definition of Done Seam

**Reviewed:** 2026-06-21
**Review Depth:** Thorough
**Task Status:** 📋 Planned
**Overall Assessment:** NEEDS REVISION

> **Implementation Status**: ✅ All 6 critical + important recommendations (C1–C3, I1–I3) implemented in the task and plan documents — 2026-06-21. Status promoted to Ready for Development.

---

## Executive Summary

The task is well-structured, well-motivated, and the *design* (a shared `WorkItemDoD` zod schema parsed from a `dod-json` block, wired into both pipelines via the shared `pipeline/state/` layer) is sound and correctly scoped to both the task and story pipelines. However, **every implementation snippet was written against an imagined version of the Task 26 code rather than what actually landed on `develop`.** Three independent claims about existing state shape are factually wrong, and the headline feature (`requiredFiles` enforcement) is broken as designed. All are mechanical to fix; none invalidate the design.

**Critical Issues:** 3 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 5/10
**Recommendation:** NEEDS REVISION

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: Output format**
- **User Decision**: Comprehensive report
- **Impact**: This file produced; inline summary also given.

**Q2: How should `requiredFiles` paths be resolved?**
- **User Decision**: Resolve against `workingDir` in qa-loop Step 2c before calling `runStaticGate`.
- **Impact**: Drives the corrected Phase 4 (see I1). Doc authors write repo-relative paths; the seam resolves them clone-rooted. A new test asserting requiredFiles resolution should be added.

---

## 1. Template Structure Compliance

**Status:** PASS (with one tracker gap)

All required sections are present and filled (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking). Filename follows `task.{n}.{name}.md`. No unfilled placeholders.

### Important
- **`github_issue: ~`** (frontmatter line 9) — task is unlinked to a tracker issue. Offer to sync on fix-apply (opt-in).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations / mis-descriptions of existing code:** 3 critical

### Critical

#### C1 — `path.join(workingDir, resolved.taskFile)` double-joins an already-absolute path
- **Location:** Task Phase 3a (lines 217–221) and Phase 3b (lines 234–238); plan lines 222–223, 253–254.
- **Issue:** `resolved.taskFile` / `resolved.storyFile` is **already the absolute** `resolvedAbs` — see `resolve-task.ts:264` (`taskFile: resolvedAbs`) and `resolve-work-item-common.ts:197` (`path.resolve(...)`). The qa-loop code comments this explicitly: *"It is already absolute clone-rooted (Story 10.3 pattern) — do NOT re-join repoRoot()"* (`qa-loop-body-step.ts:519-520`). `path.join('/clone/root', '/clone/root/docs/...')` yields a broken doubled path → `safeParseWorkItemDoD` reads nothing → returns `null` → **the DoD seam silently never works for any document.**
- **Evidence:** `grep -n taskFile src/mastra/pipelines/develop-task/resolve-task.ts` → line 264 `return { ok: true, taskFile: resolvedAbs, ... }`.
- **Fix:** Call `safeParseWorkItemDoD(resolved.taskFile)` (resp. `resolved.storyFile`) **directly**. Drop the `path.join`, the `absDocPath` local, and the `import path from 'node:path'` (not otherwise needed).

#### C2 — `state.docHeadings` does not exist; it is a request-context value
- **Location:** Task Phase 4 (lines 134–139, 251–257); Technical Background (lines 134–139); plan lines 281–292.
- **Issue:** The proposed fallback reads `state.docHeadings`. There is **no `docHeadings` field on any state schema** (`grep docHeadings src/mastra/pipeline/state/` → empty). The real Task 26 code reads `requestContext.get('docHeadings')` (`qa-loop-body-step.ts:555`), set only by `resolve-task-step.ts:67` via `requestContext.set('docHeadings', {...})` (the story path never sets it). As written, `state.docHeadings` is **always `undefined`**, so the fallback always collapses to the hardcoded `['Success Criteria','Implementation Record','Status']` — a **silent behavioral regression** that disables the task-specific heading set. The task's claim that the fallback is *"byte-equivalent to Task 26"* (plan line 295) is therefore **false**.
- **Fix:** Preserve `requestContext.get('docHeadings')` exactly; only prepend the `state.workItemDod?.deterministicConstraints ??` priority. Corrected snippet in §3 below.

#### C3 — `state.taskDod` does not exist; Phase 4 instruction is a hallucination
- **Location:** Task Phase 4, line 250: *"replace `state.taskDod` references with `state.workItemDod`"*.
- **Issue:** `grep -rn 'taskDod\|storyDod\|workItemDod' src/` → **zero matches**. Task 26 introduced **no** DoD state field. The current Step 2c has no `taskDod` reference to replace; it has an inline `runStaticGate(storyFileAbs, { requiredDocSections: ... })` call. An implementer told to "replace `state.taskDod`" will search for a symbol that does not exist.
- **Fix:** Reword Phase 4 to "Insert a `state.workItemDod?.deterministicConstraints ??` priority **in front of** the existing inline `runStaticGate` constraints object at `qa-loop-body-step.ts:556-560`." There is nothing named to "replace."

### Verified-correct claims (no issue)
- `runStaticGate(docPath, constraints)` signature and `StaticGateConstraints { requiredDocSections, requiredFiles? }` — matches `static-gate.ts:11-21`. ✅
- Static Gate FAIL is a **direct terminal HALT** (not a synthesized recoverable gate) — `qa-loop-body-step.ts:561-570`. ✅ (raises the stakes for I1.)
- Schema additivity / LibSQL snapshot reasoning (CR2) — consistent with the `workItemStateExtensionSchema` design notes. ✅
- `developStoryStateSchema` composes `workItemStateExtensionSchema` — confirmed (see I2). ✅

---

## 3. Implementation Plan Completeness — Corrected Snippets

**Phase 3a / 3b (corrected — applies to both resolve steps):**
```typescript
import { safeParseWorkItemDoD } from '../../pipeline/state/work-item-dod';
// (no `import path` needed for this change)

// resolved.taskFile / resolved.storyFile is ALREADY absolute (resolve-*.ts → resolvedAbs).
const workItemDod = safeParseWorkItemDoD(resolved.taskFile) ?? undefined; // story: resolved.storyFile
// add `workItemDod` to the existing setState({ ... }) spread
```

**Phase 4 (corrected — at `qa-loop-body-step.ts:556-560`), incorporating Q2 (`requiredFiles` resolution):**
```typescript
const docHeadings = requestContext.get('docHeadings') as Record<string, string> | undefined;
const fallbackConstraints = {
  requiredDocSections: docHeadings
    ? Object.values(docHeadings)
    : ['Success Criteria', 'Implementation Record', 'Status'],
};
// task.27 — workItemDod takes priority; requiredFiles resolved clone-rooted (Q2).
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

## 4. Consistency & Completeness

### Important
- **I1 — `requiredFiles` relative-path resolution gap (headline feature broken).** `static-gate.ts:44-45` does `existsSync(filePath)` on the raw path; `existsSync` resolves a relative path against `process.cwd()` (the Mastra server cwd), not the per-run clone root `workingDir`. The `dod-json` examples use repo-relative paths (`src/my-module.ts`, `src/mastra/pipeline/gates/static-gate.ts`). So a `requiredFiles` entry is checked in the wrong directory and FAILs — and Static Gate FAIL is a **direct terminal HALT**, so a single mis-resolved path halts the whole run. **Resolution (per Q2):** map each `requiredFiles` entry to `path.join(workingDir, f)` (absolute passthrough) in Step 2c before `runStaticGate` — see corrected Phase 4 above. Add a phase task + a spec case covering clone-rooted resolution.
- **I2 — Risk #1 is over-stated; its mitigation is already satisfied.** `develop-story/state.ts:21` is literally `export const developStoryStateSchema = workItemPipelineStateSchema`, which composes `workItemStateExtensionSchema`. Adding `workItemDod` to the extension schema (Phase 2) **automatically** appears on the story schema. The "High impact: field silently dropped" scenario cannot occur, and the suggested `console.log(developStoryStateSchema.shape)` probe + "re-export `workItemPipelineStateSchema`" mitigation are dead work (it is already that re-export). Downgrade Risk #1 to a one-line `tsc --noEmit` confidence check.
- **I3 — Phase 4 snippet variable `staticDocPath` does not exist** (actual: `storyFileAbs`, `qa-loop-body-step.ts:556`). Symptomatic of C2/C3 — the block was not reconciled with the real function.

### Testing
- Test plan is otherwise solid: 8 unit cases (6 `parseWorkItemDoD` + 2 `safeParseWorkItemDoD`) with real temp files, type-strip-safe (`@mastra/core`-free), plus full-suite regression. Add one case for **requiredFiles clone-rooted resolution** (I1) — ideally at the Step 2c integration level, since the resolution lives in qa-loop, not in `parseWorkItemDoD`.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (with I2 correction)

Rollback plan is realistic (single `git revert`; additive-only; partial-revert paths per pipeline). Risk #2 (`safeParseWorkItemDoD` on a sandbox path → null → fallback) and Risk #3 (JSON-vs-YAML confusion → null → fallback) are correctly assessed as low-impact because every failure path degrades to the fallback. **Add a risk:** *"`requiredFiles` resolved against the wrong cwd → false Static Gate FAIL → terminal HALT"* — mitigated by the Q2 clone-rooting fix (I1).

---

## Summary of Recommendations

### Must Fix (Critical) — 3
1. **C1** — Phase 3a/3b: call `safeParseWorkItemDoD(resolved.taskFile|storyFile)` directly; remove the `path.join(workingDir, ...)` double-join and the unused `path` import.
2. **C2** — Phase 4: keep `requestContext.get('docHeadings')`; do **not** read `state.docHeadings`. Replace the false "byte-equivalent" claim.
3. **C3** — Phase 4: reword "replace `state.taskDod`" to "prepend a `workItemDod` priority to the existing inline `runStaticGate` constraints at `qa-loop-body-step.ts:556-560`."

### Should Fix (Important) — 3
1. **I1** — Resolve `requiredFiles` against `workingDir` (Q2); add a phase task + spec case. Add the corresponding risk.
2. **I2** — Downgrade Risk #1 and delete the dead `developStoryStateSchema` re-export mitigation; it is already a direct alias.
3. **I3** — Fix the `staticDocPath` → `storyFileAbs` variable name in the Phase 4 snippet.

### Consider (Optional) — 3
1. **O1** — Reconcile the test count: task body says "6 unit tests" (lines 192, 270, 284, 309); plan says "8 tests" (line 307). The plan's spec has 8. Standardize on **8** (or "6 parse + 2 safe").
2. **O2** — `npm test` baseline "≥ 926 tests" (line 292) is unverified and will drift; phrase as "no regressions vs current baseline" instead of a hard number.
3. **O3** — Add a one-line note to the task/story document template documenting the `dod-json` JSON-only format (mitigates Risk #3 proactively).

---

## Implementation Readiness Assessment

**Score:** 5/10

- Template Compliance: 9/10
- Technical Accuracy: 3/10 (3 critical mis-descriptions of existing code)
- Implementation Clarity: 5/10 (snippets need correction before they compile/work)
- Consistency: 6/10 (test-count + variable-name drift)
- Risk Management: 7/10 (sound except the over-stated Risk #1 and the missing requiredFiles-cwd risk)

**Confidence Level for Successful Implementation:** Medium — the design is right and the fixes are mechanical, but implementing the plan *verbatim* would ship a silently-non-functional seam (C1) plus a behavioral regression (C2).

**Recommendation:** ⚠️ **NEEDS REVISION** — apply C1–C3 and I1–I3, then the task is ready.

---

## Next Steps
1. Apply C1–C3 + I1–I3 to the task and plan documents.
2. (Optional) Sync the GitHub issue (`github_issue: ~`).
3. Re-validate, then promote status to Ready for Development.

---

## Review Metadata
- **Reviewer:** Claude (review-task skill, thorough)
- **Review Date:** 2026-06-21
- **Task File:** docs/tasks/task.27.task-dod-schema-seam/task.27.task-dod-schema-seam.md
- **Source Files Consulted:** `qa-loop-body-step.ts`, `static-gate.ts`, `resolve-task-step.ts`, `resolve-story-step.ts`, `resolve-task.ts`, `resolve-work-item-common.ts`, `work-item-extension.ts`, `develop-story/state.ts`
