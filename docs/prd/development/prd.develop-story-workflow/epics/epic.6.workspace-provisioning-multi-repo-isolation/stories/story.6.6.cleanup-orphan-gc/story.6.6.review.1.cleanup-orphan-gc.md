# Story Review Report: Story 6.6 — Working-dir / sandbox cleanup + orphan GC

**Reviewed:** 2026-06-06
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 6.6 is an exceptionally well-grounded, self-contained story. Every `@mastra/core@1.38.0` API
claim, every sibling-pattern claim, and every codebase-state claim was independently verified and found
accurate. Scope matches the epic exactly with no creep, the injected-deps / node:test pattern is correctly
carried forward from 6.2–6.5, and the FR23/decision-D2 cleanup-vs-preserve logic is precise. One
template-structure gap (missing `## Dev Agent Record` section) and two minor source-citation nits are the
only findings.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 0 (no ambiguities required a decision)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-06

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were required. The story contains no ambiguous requirements, conflicting
information, or technical decisions needing user input. All findings are mechanical (a missing section)
or cosmetic (source-citation precision) and do not change implementation intent. Only the preflight
output-format question was asked → **Comprehensive report**.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND

### Issues

#### Critical
- None.

#### Important
- **Missing `## Dev Agent Record` section.** Sibling accepted story 6.5 carries a `## Dev Agent Record`
  section (line 546). Story 6.6 jumps from `## Dev Notes` straight to `## QA Handoff` with no Dev Agent
  Record. The story template lists Dev Agent Record as a required agent-editable section (populated during
  development). **Recommendation:** add an empty `## Dev Agent Record` stub before `## QA Handoff`.

#### Optional
- None. File naming (`story.6.6.cleanup-orphan-gc.md` — dots as separators, hyphens in name) is correct.
  Story Statement uses As-a / I-want / So-that. ACs are a numbered list. Tasks use checkbox + `(AC: n)`
  format. Change Log is a table. `## Manual Testing Steps` is present (good practice even for a headless
  story). Tracker linkage is complete: `github_issue: 56` in frontmatter + body cross-reference
  `[#56](https://github.com/Gamaroff/syntact/issues/56)`; issue #56 verified OPEN with matching title.

### Recommendations
1. **Add a `## Dev Agent Record` stub section** before `## QA Handoff` (mirror 6.5's structure).

---

## 2. Epic Alignment

**Status:** ALIGNED

The epic's Story 6.6 acceptance criteria map 1:1 to the story:

| Epic AC | Story | Match |
|---|---|---|
| Clean up working dir + sandbox on success + gate deny/abort | AC2 / IV1 / IV2 | ✅ |
| Do NOT clean up on suspend or HALT/escalation (decision D2) | AC3 / IV3 / IV4 | ✅ |
| Out-of-band TTL sweeper for hard-kill orphans (FR23), never deleting a preserved snapshot | AC4 / IV5 | ✅ |

- "Modules + tests only; no workflow assembly; `src/mastra/index.ts` unmodified" framing matches the epic's
  compatibility requirements and siblings 6.1–6.5.
- Dependencies (6.2 `workingDir`, 6.3 sandbox handle, 6.5 preserve-contract) match the epic story-flow
  (`6.5 → 6.6`) and are documented in the story's Dependency note.
- Task 5 (`terminalReason`) is not separately enumerated in the epic AC list but is **implicit** in epic
  AC1 ("predicate consumes `WorkflowRunStatus` plus an additive `state.terminalReason` discriminator"). The
  story correctly identifies it as a cross-epic field (written by Epics 12/13.6, first read here) and
  defaults it to **preserve** when absent — the safe default.
- The epic review file (`epic.6.review.1.*.md`) independently affirms D2 ("Story 6.6 'do NOT clean on HALT'
  matches the D2 ruling").

### Recommendations
- None. No scope deviation.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every `@mastra/core` shape was verified against the **installed 1.38.0** dist (not memory):

- **Version 1.38.0** — CONFIRMED (`node_modules/@mastra/core/package.json:3`).
- **`WorkflowRunStatus`** — CONFIRMED exact union at `dist/workflows/types.d.ts:196`, including
  `'bailed' | 'tripwire' | 'suspended' | 'paused'`. The predicate switches on this correctly.
- **`WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo`** — CONFIRMED present in
  `dist/workflows/types.d.ts` (~lines 288–350). The error info's `status` is genuinely constrained to
  `'failed' | 'tripwire'`. Both carry `status`, `state`, and `requestContext` as the story relies on.
- **`WorkspaceSandbox.destroy()`** — CONFIRMED optional (`destroy?(): void | Promise<void>` via the
  `Lifecycle` parent), documented "Clean up resources (terminate instance)". The `sandbox?.destroy?.()`
  call shape is correct.
- **`RequestContext.get(key)`** — CONFIRMED. And the live producer is real: 6.3's `bind-sandbox-step.ts:47`
  and 6.5's `rematerialize-gate-step.ts:62,87` actually call `requestContext.set('sandbox', sandbox)`, so
  `requestContext.get('sandbox')` will return the handle as claimed.
- **Subpath exports** `@mastra/core/workflows` and `@mastra/core/workspace` — CONFIRMED in the package
  `exports` map, so the type-only imports resolve.

#### Optional (precision nits — not hallucinations)
- The story's prose for `WorkflowFinishCallbackResult` / `WorkflowErrorCallbackInfo` lists a **subset** of
  the real fields (omits `result`, `tripwire`, `runId`, `workflowId`, `logger`, `getInitData`,
  `stepExecutionPath`). This is harmless and intentional — the story trails the list with "…" and the hook
  only reads `status` / `state` / `requestContext` structurally (a richer real object satisfies the
  narrower structural param). No fix required; noted for completeness.

### Recommendations
- None blocking. Optionally, the API-Specifications prose could append "(plus additional fields — only
  `status` / `state` / `requestContext` are read here)" to pre-empt confusion, but the existing "…" already
  signals this.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

- Dev Notes are self-contained: scope decision, dependency note, previous-story insights, data model, API
  specs, file locations, testing, manual testing steps, edge cases/risks, rollback plan, technical
  constraints, and a flow diagram. A developer can implement without external reading.
- Every AC maps to tasks and to an IV: AC1→Task 1/5 (IV2–IV4), AC2→Task 2/4 (IV1), AC3→Task 4 (IV3/IV4),
  AC4→Task 3 (IV5). IV6 (index.ts untouched) and IV7 (`tsc --noEmit`) are explicit gates.
- File locations are concrete (`src/mastra/workspace/develop-story/cleanup.ts` + `.spec.ts`,
  `src/mastra/workflows/develop-story/state.ts`).
- Error handling is addressed (best-effort, secret-free teardown; throwing `destroy`/`rm` swallowed +
  warned; lifecycle callback never throws).
- Edge cases are unusually thorough: ambiguous `bailed`, mid-teardown failures, sweeper scope-escape
  (`..`/absolute/symlink), sweeping a live run, idempotent double-fire, and snapshot-outlives-working-dir.
- Effort estimate `8h` present and reasonable for one DI module + one additive state field + table tests.

### Recommendations
- None.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

- Story ↔ plan file (`story.6.6.plan.cleanup-orphan-gc.md`) are in lockstep on signatures, the D2 mapping,
  and the test cases.
- Internal mapping is coherent: the `terminalReason` enum includes `'completed'` though `classifyCleanup`
  keys clean completion off `status === 'success'` (not `terminalReason`); `'completed'` is simply an
  allowed value and is harmless — not a contradiction.
- The deliberate `TerminalReason` type duplication (in `cleanup.ts` vs the `state.ts` zod enum) is called
  out explicitly with rationale (keeping `cleanup.ts` relative-import-free for node:test) and a drift
  backstop (`tsc --noEmit` on the assembly epic's wiring). Sound.
- Naming, fs-injection, and spec `.ts`-extension conventions are consistent with siblings.

### Recommendations
- None.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 10/10 (specific, testable, each backed by a numbered IV)
- Tasks/Subtasks: 10/10 (granular, AC-tagged, sourced)
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 10/10

- **Mermaid diagram (Step 6.5 check):** a `flowchart TD` decision flow is present and is the correct type
  for a branching cleanup-vs-preserve decision. Syntax is valid; actor/branch names match the prose. PASS —
  no change recommended.
- **Wireframe (Step 6.6 check):** N/A — headless backend module, no UI surface. Correctly stated "No UI".
- **Scope/size:** 6 tightly-coupled tasks producing one module + one state field (~8h). No split indicated.

### Recommendations
- None.

---

## 7. Previous Story Context

**Status:** CONSISTENT

- The "relative-import-free + injected-deps → full node:test coverage" pattern is verified live in
  `re-materialize.ts` (6.5), `sandbox.ts` (6.3), and `provision.ts` (6.2); their specs import with explicit
  `.ts` and use `node:test` + `node:assert/strict`. 6.6 correctly inherits this and (because cleanup is a
  callback, not a step) has **no** tsc-only module — an accurate, well-reasoned distinction from siblings.
- `tsconfig.json` already has `allowImportingTsExtensions: true` and `moduleResolution: bundler` (6.1) —
  confirmed; no tsconfig change needed.
- `package.json` test script is `node --experimental-strip-types --test "src/**/*.spec.ts"`, Node `>=22.13`
  — confirmed.

### Recommendations
- None.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
- None.

### Should Fix (Important) — 1
1. ✅ **Add a `## Dev Agent Record` section** (empty stub) before `## QA Handoff`, mirroring sibling 6.5, to
   satisfy template structure. — *applied 2026-06-06*

### Consider (Optional) — 2
1. ✅ **`.ts`-extension "documented exception" wording.** The story (Testing + Task 6) calls the spec-only
   `.ts` import "the documented spec-only exception", but `coding-standards.md` does not document it — it is
   enabled by `tsconfig` (`allowImportingTsExtensions`) and is a de-facto convention established by the 6.x
   specs. Soften to "the tsconfig-enabled spec-only exception (per 6.1)" or similar. (Truly optional; every
   sibling spec does exactly this.)
2. ✅ **Stale source citation for the test runner.** The story cites
   `[Source: architecture/concepts/tech-stack.md#tooling-ops]` for the node:test runner, but that doc still
   says "No test runner is configured yet (`npm test` is a stub)". The story's claim is **correct against
   the codebase** (`package.json` already wires it); the arch doc is simply stale. Either update
   `tech-stack.md` (out of this story's scope) or re-anchor the citation to the 6.1 implementation report.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 8/10 (missing Dev Agent Record section)
- Epic Alignment: 10/10
- Technical Accuracy: 9/10 (all claims verified; callback-field prose is an intentional subset)
- Completeness: 10/10
- Consistency: 10/10
- Quality & Clarity: 10/10
- Previous Story Continuity: 10/10

**Floor gate:** not triggered (Technical Accuracy 9 ≥ 6, Completeness 10 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Zero critical issues, near-perfect technical grounding (independently verified against
the installed dependency and live codebase), exact epic alignment. The single Important item is a one-line
structural stub; the two Optional items are cosmetic citation nits.

---

## Next Steps

Story is ready for implementation. Recommended order:
1. Add the `## Dev Agent Record` stub (Important — can be applied now).
2. Optionally soften the two source-citation nits.
3. Read Dev Notes + plan file, then implement `cleanup.ts` (predicate → teardown → sweeper → hook factory),
   add the `terminalReason` state field, and author `cleanup.spec.ts`.
4. Gate on `npm test` green + `npx tsc --noEmit` clean + `git status` showing `src/mastra/index.ts`
   unchanged.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-06
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/stories/story.6.6.cleanup-orphan-gc/story.6.6.cleanup-orphan-gc.md
- **Parent Epic:** epic.6.workspace-provisioning-multi-repo-isolation.md
- **Architecture Docs Consulted:** concepts/coding-standards.md, concepts/tech-stack.md
- **Dependency verified against:** @mastra/core@1.38.0 (installed dist)
