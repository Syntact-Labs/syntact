# Story Review Report: Story 14.5 — Parameterize agent instructions (shared templates + descriptor fragments)

**Reviewed:** 2026-06-15
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD (READY TO IMPLEMENT after minor accuracy fixes)

---

## Executive Summary

Story 14.5 is an exceptionally well-grounded, behaviour-preserving refactor story. Every *substantive* technical claim was verified against the live codebase and holds — the six agents, the frozen `*-output.ts` modules, the `isWritableStorySection` enforcement path, the `WorkItemDescriptor` fields from 14.4 (`writableSections` as a flat `string[]`, `artifactNaming`), the layering directories, and the "no agent `*.spec.ts` exists" byte-equivalence subtlety all check out. The only issues are factual-accuracy drift in counts and `[Source:]` line references — most notably the repeated **"56 specs"** figure, where the actual count (and the epic's own primary figure) is **57**.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (no genuine ambiguity — all findings resolve to "correct the doc to match verified reality")
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (apply the three Important accuracy fixes first)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-15

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were required. Every finding has a single correct resolution (align the document to verified codebase/epic reality); none involves a design choice, scope decision, or ambiguous requirement that needs user input. Fix application is offered as a single batched action below (Step 9.5).

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

### Issues

#### Critical
- None.

#### Important
- None.

#### Optional
- **H1 heading uses the colon form.** Line 18: `# Story 14.5: Parameterize agent instructions …`. The canonical convention is the bracket form `# [Story 14.5] Parameterize agent instructions …` (matches `^\s*Story\s+[\d.\-]+\s*:` → flagged). Low risk here: the story is **GitHub-tracked** (`github_issue: 169`), and the GitHub issue title already uses the correct bracket form (`[Story 14.5] Parameterize agent instructions …`), so there is no doubled-summary risk (that hazard is Jira-specific). Frontmatter `title:` is the bare descriptive name (correct). This is a local-heading cosmetic deviation only.

### Notes (compliant)
- All expected sections present: Status, Story (As a / I want / So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkboxes + AC annotations), Dev Notes (with Testing Requirements + Manual Testing Steps subsections), QA Handoff, QA Report, Bug Reports, Change Log (table).
- Filename follows `story.{epic}.{story}.{name}.md` with DOTS as separators. ✅
- Tracker linkage verified: `github_issue: 169` present, issue **#169 OPEN**, body cross-reference link `[#169](…/issues/169)` matches frontmatter. ✅ No tracker-sync action needed.

### Recommendations
1. (Optional) Change the H1 to `# [Story 14.5] Parameterize agent instructions (shared templates + descriptor fragments)`.

---

## 2. Epic Alignment

**Status:** ALIGNED (with one count discrepancy)

### Issues

#### Important
- **Spec count "56" vs. actual/epic "57".** The story states "**56 specs** + 12 harnesses" as the behaviour-proof bar in ~10 places (IV1 line 86; Tasks 6 lines 166; Dev Notes lines 231, 240, 268, 283–284, 311; Technical Constraints line 353; Change Log line 445). The actual repository count is **57 `*.spec.ts`** files (12 harnesses is correct). The **parent epic states "57 specs" in 8 places** and "56 specs" in only 1 (its own Risk Mitigation line 345). So the story consistently undercounts by one; the correct figure is **57**.

### Notes (compliant)
- AC1–AC3 prose is textually aligned with epic §Story 14.5 (epic lines ~274–288). The six agent roles (review/develop/qa/qaFix/finalise/commit) match exactly.
- IV2/IV3 prose aligns with the epic.
- Scope is correctly bounded to one epic story item; no scope creep.

### Recommendations
1. Replace every "56 specs" with "57 specs" throughout the story (the harness count "12" is correct and stays).
2. (Out of scope for this story, but worth noting) The **epic** is internally inconsistent — its Risk Mitigation line still says "56 specs" while 8 other references say "57". Flag for a future epic docs-truth pass.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND (source-reference line drift only)
**Hallucinations Detected:** 0

This is the strongest dimension of the story in substance — no invented modules, fields, or APIs. The issues are stale `[Source:]` line numbers, which matter slightly more than usual here because Task 1 uses these exact line ranges as the "byte-equivalence oracle" for capturing the baseline instruction strings.

### Issues

#### Critical (Hallucinations)
- None. Every cited module, field, schema, and tool exists.

#### Important
- **`model-config.ts` path and line are wrong.** Story cites `model-config.ts:19 (agentModelConfig)` (lines 151, 335) with adjacency implying `src/mastra/agents/develop-story/`. Actual: `src/mastra/agents/model-config.ts:22` (file is at the `agents/` root, not in the `develop-story/` subdir; `agentModelConfig` is defined at **line 22**, not 19). The six agents do correctly reference `agentModelConfig`.
- **Instruction-literal line ranges drift for two agents** (the Task 1 baseline-capture oracle):
  - `develop-agent.ts` — story cites `36-108`; the `instructions:` literal actually begins at **line 40** (region ~40-112).
  - `qa-fix-agent.ts` — story cites `56-107`; the `instructions:` literal actually begins at **line 60** (region ~60-111).
  - The other four are accurate: `review-agent.ts:38-97` ✅, `qa-story-agent.ts:64-124` ✅, `finalise-agent.ts:46-150` ✅, `commit-agent.ts:36-86` ✅.

#### Optional
- **`isWritableStorySection` region cite is loose.** Story cites `develop-output.ts:21-43`. Actual: `WRITABLE_SECTIONS` const at lines **21-31**, `isWritableStorySection` function at **41-43**. The "21-43" span covers both but reads as if the function spans the whole region. Acceptable as a region reference; tighten if convenient.

### Notes (verified correct — notable, given the story's precision claims)
- `commitAgent` has **no tools** (`tools: {}` at `commit-agent.ts:90`) — ADR 0001 inv 2 preserved. ✅
- `review-output.ts` imports `'./clarification.ts'` **with the `.ts` extension** (strip-types constraint) ✅ — the exact convention the story flags as a risk.
- All six `*-output.ts` modules exist (`qa-gate-output.ts` carries `qaGateSchema` + `decideGate`). ✅
- `clarification.ts` exists and is re-exported. ✅

### Recommendations
1. Correct `model-config.ts:19` → `src/mastra/agents/model-config.ts:22` (both occurrences).
2. Correct `develop-agent.ts:36-108` → `…:40-112` and `qa-fix-agent.ts:56-107` → `…:60-111`.
3. (Optional) Tighten `develop-output.ts:21-43` to distinguish `WRITABLE_SECTIONS` (21-31) from `isWritableStorySection` (41-43).

---

## 4. Completeness & Gaps

**Status:** COMPLETE (exemplary)

### Issues
- None (Critical/Important/Optional all empty).

### Notes
- **AC → Task mapping is complete:** AC1 (Tasks 2, 3), AC2 (Tasks 1, 4), AC3 (Task 4, 6); IV1/IV2/IV3 all referenced by tasks. No orphaned ACs.
- Dev Notes is unusually thorough: the **Partition table** (the story's one genuine design judgment), the byte-equivalence subtlety, File Locations (NEW/MODIFIED/UNCHANGED/POSSIBLY-UNCHANGED), Testing Requirements, Manual Testing Steps, **Rollback Plan**, and Technical Constraints (ADR 0001 invariants restated).
- The story correctly hedges the one open shape question — `descriptor.writableSections` "(confirm exact shape)" — and the verification confirms it landed in 14.4 as a **flat `string[]`** (`work-item-descriptor.ts:85`, `story-descriptor.ts:47-55`), exactly the case the story's "(confirm)" notes anticipate. `artifactNaming` also exists (`work-item-descriptor.ts:29-35`).
- `estimated_effort_hours: 4` is reasonable for 2 new modules + 6 instruction-field re-points + 1 optional spec, behaviour-preserving. No action.

### Recommendations
- None.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (internally)

### Issues

#### Important
- The "56 specs" figure (see §2) is internally consistent within the story but **conflicts with the actual count and the epic's primary figure (57)**. Captured under §2; resolving it there fixes the conflict.

#### Optional
- None.

### Notes
- File-location references are internally consistent (the proposed NEW paths, MODIFIED agents, and UNCHANGED frozen modules agree across Tasks, Dev Notes File Locations, and Manual Testing Steps).
- Layering direction (`pipelines/` → `pipeline/`, never reverse) is stated consistently and is enforceable by the `git grep` guard in Task 6.

### Recommendations
1. Resolve via the §2 count correction.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 10/10 (specific, measurable: named files, frozen schemas, test counts)
- Tasks/Subtasks: 9/10 (actionable with file:line; two line refs stale per §3)
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 10/10

### Issues
- None blocking. ACs are measurable, tasks are concrete, scope is bounded.

### Scope/Split Assessment
- 6 tasks (+ 1 optional). Single concern (instruction parameterization), behaviour-preserving, ~4h. **No split warranted.**

### Mermaid / Wireframe (Steps 6.5 / 6.6)
- **N/A** — pure backend refactor, no UI surface, no request/response or state flow that a diagram would clarify. No diagram or wireframe recommended.

### Recommendations
- None beyond the §3 line-ref fixes.

---

## 7. Previous Story Context

**Status:** CONSISTENT

### Notes
- The "Previous Story Insights" section correctly references 14.4's `WorkItemDescriptor`, `createDevelopPipeline(descriptor)` factory, and the `writableSections`/`artifactNaming` fields — **all verified to exist** in the merged 14.4 work (`src/mastra/pipeline/descriptor/work-item-descriptor.ts`, `src/mastra/pipelines/develop-story/story-descriptor.ts`).
- ADR 0001 inv 2 (agents are tool-pure for commit/tracker) is correctly carried forward; verified `commitAgent` remains tool-less.
- Continuity of file locations and the `pipeline/` (generic) vs `pipelines/` (descriptor) layering is consistent with 14.1–14.4.

### Recommendations
- None.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
- None.

### Should Fix (Important) — 3
1. ✅ **Spec count:** replaced all "56 specs" with "57 specs" (actual count = 57; epic primary = 57). Harness count "12" is correct. (10 occurrences.)
2. ✅ **`model-config.ts` reference:** `model-config.ts:19` → `src/mastra/agents/model-config.ts:22` (lines 151, 335).
3. ✅ **Instruction line ranges:** `develop-agent.ts:36-108` → `:40-112`; `qa-fix-agent.ts:56-107` → `:60-111`.

### Consider (Optional) — 2
1. ✅ H1 heading: colon form → bracket form `# [Story 14.5] …`.
2. ✅ Tightened `develop-output.ts:21-43` → `develop-output.ts:21-31,41-43` (WRITABLE_SECTIONS + isWritableStorySection).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Epic Alignment: 8/10
- Technical Accuracy: 8/10
- Completeness: 10/10
- Consistency: 9/10
- Quality & Clarity: 10/10
- Previous Story Continuity: 10/10

**Floor Gate:** Not triggered (Technical Accuracy 8 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:**
- ✅ **READY TO IMPLEMENT** — score ≥ 8, zero Critical issues. The three Important findings are documentation-accuracy corrections (counts and `[Source:]` line numbers), not design or scope gaps. Apply them so the Task 1 baseline-capture references and the IV1/Task 6 acceptance gate point at the real artifacts.

**Justification:** All substantive technical claims verified against the live codebase; the only defects are stale numeric references that a developer would catch on first contact but which should be corrected because the story itself elevates byte-/count-equivalence to acceptance criteria.

---

## Next Steps

Story is ready for implementation after the three Important fixes. Recommended order:
1. Apply the spec-count (57), `model-config.ts:22`, and agent line-range corrections.
2. Optionally apply the H1 bracket-form and `isWritableStorySection` region tweaks.
3. Promote status to `Ready for Development` and run `/develop` (or `/develop-story`).

---

## Review Metadata

- **Reviewer:** review-story (Interactive mode)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/stories/story.14.5.parameterize-agent-instructions/story.14.5.parameterize-agent-instructions.md
- **Parent Epic:** docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/epic.14.pipeline-framework-extraction.md
- **Architecture Docs Consulted:** coding-standards.md, source-tree.md, adr.0001.pipeline-lifecycle-and-side-effect-ownership.md
- **Codebase Verification:** 12 concrete claims verified against branch `feature/epic.14.pipeline-framework-extraction` (agents, output modules, descriptor fields, layering, spec/harness counts, model-config)
