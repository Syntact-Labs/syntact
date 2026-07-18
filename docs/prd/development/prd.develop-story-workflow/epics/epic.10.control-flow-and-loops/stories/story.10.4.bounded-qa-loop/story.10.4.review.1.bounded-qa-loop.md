# Story Review Report: Story 10.4 — Bounded QA loop (`.dountil`, ≤5 cycles)

**Reviewed:** 2026-06-10
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** NEEDS IMPROVEMENT (structurally excellent; two critical technical-accuracy blockers)

---

## Executive Summary

Story 10.4 is one of the most thoroughly-sourced stories in the epic — clear ACs, a 12-step loop-body
spec, a full plan file, an exit-matrix table, rollback plan, and IV-mapped manual testing. However, an
anti-hallucination pass against the actual codebase found **two critical blockers**: (1) the `commitPushTool`
API described in the story/plan does not match the real tool, and (2) the loop body's `inputSchema` reads
four state fields (`storyDir`, `prUrl`, `tracker`, `trackerIssue`) that do not exist in
`developStoryStateSchema`. Both are localized, concrete corrections — not a conceptual rework — but the
story is not implementable verbatim until they are fixed.

**Critical Issues:** 2 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 5/10 (capped by the Technical-Accuracy floor gate)
**Recommendation:** ⚠️ NEEDS REVISION

> **Implementation Status**: ✅ Critical + Important recommendations implemented (story + plan) — 2026-06-10. Findings C1, C2, I1, I2, I3, I4 and O1 corrected in `story.10.4.bounded-qa-loop.md` and `story.10.4.plan.bounded-qa-loop.md`. O2/O3 left as optional. Re-validate before development.

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format**
- **User Decision:** Comprehensive report
- **Impact:** This report file generated and saved.

**Q2: Missing state fields (`prUrl`, `storyDir`, `tracker`, `trackerIssue`)**
- **User Decision:** Derive + persist `prUrl`
- **Impact:** Recommendation C2: derive `storyDir` as `path.dirname(resolvedStoryFile)` (the Story 10.3
  pattern); add a `prUrl` state field and have `create-pr-step` persist it; drop `tracker`/`trackerIssue`
  from the loop-body `inputSchema` (use `repoOwner`/`repoName`, which are real state). Task 1 and the
  dependency claims must be corrected accordingly.

**Q3: PR-diverged check approach (R3-8)**
- **User Decision:** Deterministic direct REST fetch
- **Impact:** Recommendation I2: standardize on the plan's `fetchPrState()` (returns `string | null`),
  drop `trackerPollAgent` from the PR-state path in the story text, and remove the
  `trackerPollOutputSchema`/`trackerPollAgent` import from Task 4 step 10. The MERGED/CLOSED check is
  mechanical and needs no LLM; this also gives clean `null`-indeterminate detection for the R3-8 re-poll.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

- File name `story.10.4.bounded-qa-loop.md` follows the DOTS-for-structure / hyphens-in-name convention. ✓
- All core sections present: Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes (with Testing
  Requirements and Manual Testing Steps), Change Log, QA Handoff, QA Report, Bug Reports. ✓
- Frontmatter complete: `epic`, `epic_number`, `story_number`, `title`, `status`, `priority`,
  `github_issue: 106`, `dependencies`, `estimated_effort_hours: 4`. ✓
- Tracker linkage: `github_issue: 106` present, body cross-reference `[#106]` and Parent Epic `[#46]`
  present and consistent. ✓ (GitHub path.)

### Optional

- 💡 No explicit `## Dev Agent Record` heading (the story uses `## QA Handoff`). Consistent with the other
  Epic-10 stories, so not flagged as a gap — noted only for template-strictness.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story maps cleanly to PRD relative Story 5.4 and cites the governing requirements throughout: R3-19
(WAIVED documentation gate), R3-8 (PR-diverged / null re-poll), R3-5 (report excluded from qa-fix commit),
FR9 (status backward edge), FR21 (`repoRoot` seam), NFR1 (≤5 cap). The IV criteria (cap-at-5 + escalation,
`weatherAgent`/scorers unaffected, `tsc --noEmit` clean) are concrete and verifiable. No scope expansion or
unjustified deviation found.

---

## 3. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 2 (commit-tool API; non-existent state fields)

### Critical

- 🚨 **C1 — `commitPushTool` API mismatch (won't compile/run as written).**
  - **Location:** Dev Notes §"Commit Exclusion of Implementation Report (R3-5)"; Task 4 step 9; plan Task 4 step 10.
  - **Story/plan claim:**
    `commitPushTool.execute({ workingDir, message: "...", excludePaths: [reportPath] }, { requestContext })`
    and the plan's `mastra.getTool('commit-push')`.
  - **Actual** (`src/mastra/tools/develop-story/commit-push-tool.ts`): tool **id is `'commit-and-push'`**
    (not `'commit-push'`); `inputSchema` is `{ type, scope, description, branch, reportPath, dryRun }`.
    There is **no** `workingDir`, `message`, or `excludePaths` parameter. `workingDir` is resolved
    internally via `repoRoot(requestContext)`. Report exclusion is the **single `reportPath`** param fed to
    `stageChanges` (which already excludes the report) — **not** an `excludePaths[]` array.
  - **Established precedent** (`commit-step.ts`, `create-pr-step.ts`, `develop-loop-body-step.ts`): steps do
    **not** call `Tool.execute()` or `mastra.getTool()` for git ops — they import and call the extracted
    helpers directly (`buildCommitMessage` → `stageChanges` → `commitAndPush` from `commit.ts`), because
    "the v1.38.0 `Tool.execute` type requires a full `ToolExecutionContext` a step cannot synthesise."
  - **Recommendation:** Rewrite step 9 to call the extracted `commit.ts` helpers directly (or call
    `commitPushTool` with its real param shape: `type: 'fix'`, `scope: \`story-${epicId}.${storyId}\``,
    `description: \`qa-fix cycle ${cycleNum}\``, `branch: <story branch>`, `reportPath`). Correct the R3-5
    note to describe the `reportPath` (single) exclusion mechanism, not `excludePaths[]`.

- 🚨 **C2 — Loop body reads four state fields that do not exist.**
  - **Location:** Task 4 `inputSchema`; plan Task 4 skeleton; frontmatter `dependencies` claim.
  - **Story claim:** `inputSchema` reads `storyDir`, `prUrl`, `repoOwner`, `repoName`, `trackerIssue`,
    `tracker`, `qaCycleCount`, `reportPath` from state; dependencies note asserts 10.1/create-pr "provide …
    `storyDir` … `prUrl`".
  - **Actual** (`state.ts`): `developStoryStateSchema` has `repoOwner`, `repoName`, `resolvedStoryFile`,
    `reportPath`, `epicId`, `storyId`, `workingDir` (+ the develop-loop fields). It has **no** `storyDir`,
    **no** `prUrl`, **no** `tracker`, **no** `trackerIssue`. `prUrl` exists only as a `create-pr-step`
    discriminated-union **output** (never `setState`'d). `resolve-tracker-step` writes its adapter to
    `requestContext` only — explicitly "never `setState`". `storyDir` is nowhere — `develop-loop-body-step`
    **derives** it: `const storyDirAbs = path.dirname(state.resolvedStoryFile)`.
  - **Impact:** As written, the PR-diverged check (R3-8) has no PR-URL source, and path resolution + tracker
    reads return `undefined`. Task 1 only adds the 3 QA fields, so the gap is unaddressed.
  - **Recommendation (per Q2 decision):** derive `storyDir` from `path.dirname(resolvedStoryFile)`; add a
    `prUrl` field to `state.ts` (Task 1) and persist it from `create-pr-step`; drop `tracker`/`trackerIssue`
    from the `inputSchema` (use `repoOwner`/`repoName`). Fix the dependency claims to match reality.

### Important

- ⚠️ **I3 — Path double-rooting against the 10.3 precedent.** Plan derives
  `storyDirAbs = path.join(repoRoot(requestContext), inputData.storyDir)` and
  `storyFileAbs = path.join(storyDirAbs, path.basename(resolvedStoryFile))`. But `state.resolvedStoryFile`
  is **already an absolute clone-rooted path** (per its schema description and 10.3's usage:
  `const storyFileAbs = state.resolvedStoryFile; const storyDirAbs = path.dirname(storyFileAbs)`). Re-joining
  `repoRoot()` double-roots the path. **Fix:** mirror the `develop-loop-body-step` pattern exactly.

- ⚠️ **I4 — Truncated-findings test-output source is undefined.** Task 4 step 4 / Dev Notes
  §Truncated-Findings invoke `testTriageAgent` with "recent test output from the story directory" via
  `readTestOutput(storyDirAbs)` / a "`.test-output.txt` scratch file". **No prior step writes such a file** —
  `develop-loop-body-step` runs tests via `runRepoTests(requestContext)` and feeds the **in-memory**
  `rawOutput` to triage; nothing is persisted to disk. **Fix:** re-run tests via `runRepoTests(requestContext)`
  (the established sandbox helper, NFR9-compliant) and pass that output to `testTriageAgent`, rather than
  reading a nonexistent scratch file.

### Verified accurate ✓

- `qaAgentOutputSchema`, `qaGateSchema` (`gate`, `top_issues`, `waiver.{active,reason,approved_by}`,
  `nfr_validation`) — all present in `qa-gate-output.ts`; re-exported by `qa-story-agent.ts`. ✓
- `waiver.reason`/`approved_by` are `z.string().nullish()` — the R3-19 `Boolean(...)` non-empty check is
  correct against the schema. ✓
- `gateFileName({ epic, story, num, name })` and `serializeGateYaml(gate)` signatures match. ✓
- `prioritizeIssues(topIssues, nfrValidation)` signature matches; correctly filters to `dev`-owner items. ✓
- `testTriageOutputSchema.truncated_count` (required int) and `qaFixOutputSchema.blocker.{halted,reason}`
  exist as used. ✓
- `MAX_QA_CYCLES`/`shouldExitQaLoop` mirror the `develop-loop-check.ts` pure-helper pattern correctly;
  cap-before-agents at `cycleNum > MAX_QA_CYCLES`, `qaHalted` as unified terminal signal. ✓
- Stage 5 (`qaStoryStep`) + Stage 6 (`qaFixStep`) `.then()` calls exist in `develop-story-workflow.ts` and
  are the correct replacement target. ✓

---

## 4. Completeness & Gaps

**Status:** GAPS FOUND

### Important

- ⚠️ See **C2** (`prUrl` source) and **I4** (test-output source) above — both are completeness gaps that
  block specific loop steps.

### Optional

- 💡 **O3 — `lastQaGate` value domain.** The plan returns `lastQaGate: 'TRUNCATED'` and `'UNKNOWN'`, but the
  documented domain (state.ts describe + exit-matrix table) is `PASS/CONCERNS/FAIL/WAIVED/NONE`. `lastQaGate`
  is `z.string()` so it compiles, but the stated domain is violated. Either widen the documented domain or
  reuse `'NONE'` + the verbatim gate verdict.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (story ↔ plan)

### Important

- ⚠️ **I2 — PR-state approach diverges between story and plan.** Story Task 4 step 10 / Dev Notes
  §"PR-Diverged Check" say call `trackerPollAgent.generate()` and read `pollOut.currentStatus`; the plan
  skeleton uses a direct `fetchPrState()` REST call (`string | null`) and never invokes the agent. They must
  agree. Also `trackerPollOutputSchema.currentStatus` is a **required non-nullable** `z.string()`, so the
  story's "null/indeterminate" detection via `pollOut.currentStatus` can only ever be empty-string.
  **Resolution (Q3 decision):** standardize on the deterministic direct fetch; drop `trackerPollAgent` and
  its schema import from the PR-state path in both the story text and the ADR-0001 bullet.

### Optional

- 💡 **O2 — qa-story prompt construction differs.** The existing `qa-story-step` shell passes only the
  clone-relative story **path** to `qaStoryAgent`; the plan injects the full story **text**. Pick one
  (the shell precedent passes a path). Minor — both are functionally valid.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (precise gate-exit predicate; explicit R-references)
- Tasks/Subtasks: 8/10 (excellent step-by-step; let down by the C1/C2 API/state inaccuracies)
- Dev Notes: 8/10 (rich, well-sourced; the commit + PR-state sections carry the inaccuracies)
- Testing Guidance: 9/10 (7 fixtures, IV-mapped manual steps, strip-types constraint captured)

**Overall Clarity:** 8/10

No ambiguity or unmeasurable-AC issues; the ACs are unusually precise. No split recommended — the story is
appropriately scoped (one `.dountil` substitution + one pure helper + one step). The defects are accuracy,
not clarity.

### Optional

- 💡 **O1 — ADR-0001 bullet vs PR-state.** Task 4's closing ADR-0001 bullet lists `trackerPollAgent` as
  agent-called; with the Q3 decision to use a deterministic fetch, update that bullet so it no longer implies
  an LLM call is required for the PR-state check.

---

## 7. Previous Story Context

**Status:** CONSISTENT

Dev Notes correctly carry forward the 10.1/10.2/10.3 insights: the `MAX_ITER`/`shouldExitDevelopLoop`
pure-helper pattern, the `developHalted`-as-unified-signal model, the `reportPath` initialized by the
develop loop, and the strip-types test-runner constraint. The QA-loop design faithfully mirrors the
develop-loop design. One carryover the story **misapplies**: the strip-types `.ts`-extension rule (see I1).

### Important

- ⚠️ **I1 — Spec import must use the `.ts` extension (strip-types runner).** Story §File Locations states
  "No file extensions on relative imports (moduleResolution: bundler)", and the plan's `qa-loop-check.spec.ts`
  imports `from './qa-loop-check'` (no extension). But under the `npm test` runner
  (`node --experimental-strip-types`), the native ESM resolver does **not** add extensions —
  `develop-loop-check.spec.ts` imports `from './develop-loop-check.ts'` **with** an explicit `.ts` and a
  comment to that effect. As written, Task 3's "verify `npm test` passes" would fail. **Fix:** the spec must
  import `from './qa-loop-check.ts'`; clarify in §File Locations that the no-extension rule applies to
  tsc/bundler-compiled `@mastra/core` files, while strip-types **spec** files require `.ts` on relative
  imports. (`qa-loop-check.ts` itself has zero relative imports, so the file body is unaffected.)

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 2

1. **C1** — Replace the `commitPushTool.execute({ workingDir, message, excludePaths })` /
   `mastra.getTool('commit-push')` usage with the real API: call the extracted `commit.ts` helpers directly
   (precedent: `commit-step.ts`/`create-pr-step.ts`), or use the actual tool id `'commit-and-push'` with
   `{ type, scope, description, branch, reportPath, dryRun }`. Correct the R3-5 exclusion note to `reportPath`.
2. **C2** — Resolve the four phantom state reads (Q2 decision): derive `storyDir` from
   `path.dirname(resolvedStoryFile)`; add `prUrl` to `state.ts` (Task 1) + persist it from `create-pr-step`;
   drop `tracker`/`trackerIssue` from the `inputSchema`. Fix the dependency claims.

### Should Fix (Important) — 4

1. **I1** — `qa-loop-check.spec.ts` must import `from './qa-loop-check.ts'`; clarify the extension rule.
2. **I2** — Standardize the PR-state check on the deterministic direct fetch (Q3 decision); remove
   `trackerPollAgent` from that path in both story and plan.
3. **I3** — Use `state.resolvedStoryFile` as already-absolute (no `repoRoot` re-join); derive `storyDirAbs`
   via `path.dirname` (the 10.3 pattern). Avoid double-rooting.
4. **I4** — Source truncation test output from `runRepoTests(requestContext)` (in-memory), not a
   nonexistent `.test-output.txt` scratch file.

### Consider (Optional) — 3

1. **O1** — Update the ADR-0001 bullet to reflect the deterministic PR-state check.
2. **O2** — Pick one qa-story prompt form (path vs full text); the shell precedent passes a path.
3. **O3** — Keep `lastQaGate` within its documented value domain (or widen the domain).

---

## Implementation Readiness Assessment

**Score:** 5/10 *(Overall score capped at 5 by the floor gate: Technical Accuracy < 6 due to critical
API/state-accuracy blockers.)*

**Scoring Breakdown:**

- Template Compliance: 9/10
- Epic Alignment: 9/10
- Technical Accuracy: 4/10 ⛔ (floor-gate trigger)
- Completeness: 6/10
- Consistency: 5/10
- Quality & Clarity: 8/10

**Confidence Level for Successful Implementation:** Medium — the design is sound and the fixes are concrete
and localized (API shape + state plumbing + import extension), not architectural.

**Recommendation:** ⚠️ **NEEDS REVISION**

**Justification:** The story's structure, ACs, and design are excellent, but it cannot be implemented
verbatim: the commit-tool API and four state-field reads are factually wrong against the current codebase.
With the C1/C2/I1–I4 corrections (decisions for which are captured above), it will be ready for development.

---

## Next Steps

Address before implementation:

1. Apply C1 (commit-tool API) and C2 (state fields — derive `storyDir`, add+persist `prUrl`, drop tracker
   reads) per the Q2 decision.
2. Apply I1 (`.ts` spec import), I2 (deterministic PR-state fetch per Q3), I3 (no double-rooting), I4
   (in-memory test output).
3. Re-run `/review-story` (or `--validate`) to confirm the corrections land a GO.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-10
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/stories/story.10.4.bounded-qa-loop/story.10.4.bounded-qa-loop.md
- **Parent Epic:** epic.10.control-flow-and-loops
- **Source Files Consulted:** state.ts, develop-story-workflow.ts, develop-loop-check.ts(+spec),
  develop-loop-body-step.ts, qa-story-step.ts, qa-gate-output.ts, qa-fix-output.ts, analysis-outputs.ts,
  commit-push-tool.ts, resolve-story-step.ts, resolve-tracker-step.ts, create-pr-step.ts
