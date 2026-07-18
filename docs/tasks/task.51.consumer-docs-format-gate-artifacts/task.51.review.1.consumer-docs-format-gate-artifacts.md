# Task Review Report: Task 51 — Keep pipeline-generated docs artifacts out of consumer format gates

**Reviewed:** 2026-06-28
**Review Depth:** Thorough
**Task Status:** accepted (PR #279 merged 2026-06-28)
**Overall Assessment:** GOOD (implementation solid; task document needs hygiene + two follow-ups)

> **Implementation Status**: ✅ Doc fixes D1 + D2 applied to task.51; follow-ups I3 (→ task.53) and
> I4 (→ task.54) filed — 2026-06-28.

---

## Executive Summary

Task 51 shipped a clean, well-tested, security-sound fix: a strip-safe `formatGeneratedArtifacts`
helper wired at the three staging chokepoints (`create-pr-step`, `commit-step`, `qa-loop-body-step`),
formatting the pipeline's own generated artifacts with the consumer's formatter before they enter a
whole-tree format gate. The **code is correct and, notably, more complete than the task document
describes**. This review was a post-merge audit (the task was accepted without running the formal
`/develop-task` pipeline). No code defects block acceptance; the findings are document drift, a stale
planning section, an unproven primary success criterion, and one fragile formatter-detection heuristic.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 7/10 (the work is done and merged; score reflects task-document quality + residual verification)
**Recommendation:** NEEDS REVISION (document hygiene) + 2 FOLLOW-UPS — code stays accepted

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision:** Comprehensive report.
- **Impact:** This file is saved alongside the task.

### Q2: Unproven Success Criterion #1 (whole-tree gate green end-to-end, no per-repo ignore)
- **User Decision:** File a follow-up task (keep task.51 accepted).
- **Impact:** Residual stays documented; a follow-up will flip the dogfood `task.1` fixture to cover
  `docs/` and prove the gate stays green across a full run. Recommendation I3 below.

### Q3: `prettier`-wins formatter detection heuristic
- **User Decision:** File a follow-up task.
- **Impact:** A follow-up will make detection gate-aware (`biome.json(c)` → biome; `.prettierrc` /
  prettier in the `format` script → prettier) instead of always preferring prettier. Recommendation I4 below.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (acceptable for a finding-driven task)

### Important
- The doc follows a lightweight, finding-driven shape (Overview / Motivation / Approach / Success
  Criteria / Dependencies) rather than the full task template. It omits formal **Testing Strategy**,
  **Risk Assessment**, **Rollback Plan**, **Files Summary**, and **Progress Tracking** sections. For a
  small infra finding that is already merged this is tolerable, but the absence of a Testing/Files
  summary made the doc/code artifact-set drift (Finding 2.1) harder to catch.

### Optional
- `github_issue:` is empty and `epic: null`. No tracker linkage exists. Since the task is already
  accepted and merged, retroactive issue creation is optional (not flagged Critical).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (doc undersells code — no code hallucination)
**Hallucinations Detected:** 0

### Important
- **2.1 — Artifact-set drift (doc undersells code).** The Overview (lines 44–45) and the decision
  block (lines 27–39) enumerate only **four** artifact types: `*.implementation.*.md`, `*.gate.*.yml`,
  `*.review.*.md`, `*.bug.*.md`. The shipped code (`format-artifacts.ts`, `MD_TYPE_INFIX`) correctly
  matches **six**: `implementation`, `review`, `qa`, `gate`, `dod`, `bug` — mirroring
  `tools/develop-story/artifacts.ts` (`ArtifactType = 'review' | 'qa' | 'gate' | 'dod' | 'bug'`).
  - **Evidence:** the repo holds **119** `*.dod.*.md` files and many `*.qa.*.md` files; both are real,
    high-volume artifacts the code formats but the doc never mentions. The DoD file for this very task
    (`task.51.dod.1.*.md`) is itself a `.dod.` artifact — had the code matched only the doc's list, it
    would not have been formatted.
  - **Recommendation:** update Overview + decision block to list all six artifact types (the commit
    message already lists `.dod.`).

### Optional
- The decision block claims detection order `node_modules/.bin/prettier → biome` "via the NFR9 sandbox
  seam (`runRepoCommand`)" — accurate, but see Finding 5.1 for the heuristic's fragility.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (stale planning language post-implementation)

### Important
- **3.1 — Stale "decide during review" Options block.** Section 3 ("Implementation Approach") still
  reads as open planning: *"Pick ONE primary strategy (decide during review); they are not mutually
  exclusive"* with Options A/B/C presented as undecided — even though the top-of-file decision block
  records Option A as chosen, implemented, and merged. For an `accepted` task this is internally
  inconsistent and will mislead a future reader.
  - **Recommendation:** mark Option A as **CHOSEN — implemented (PR #279)**; demote B/C to "Alternatives
    considered" with one line each on why they were not chosen (B = per-repo workaround, not general;
    C = brittle across formatter configs).

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important
- **4.1 — Primary Success Criterion unverified end-to-end.** Success Criterion #1 ("a consumer with a
  whole-tree format gate stays green across a full develop-task / develop-story run **without** a
  per-repo ignore workaround") was **not proven**. The DoD itself admits: *"Live end-to-end proof needs
  a consumer whose gate covers `docs/`; the dogfood repo currently excludes it via the fixture fix."*
  The task is `accepted` on unit/harness coverage + reasoning, not the end-to-end proof the criterion
  demands.
  - **User decision (Q2):** keep accepted, file a follow-up — see I3.

### Consistency that PASSED
- The three call sites (`create-pr-step.ts:170`, `commit-step.ts:155`, `qa-loop-body-step.ts:1262`) are
  consistent: each derives the sandbox from `requestContext.get('sandbox')`, passes the injected NFR9
  runner (or `null`), runs `formatGeneratedArtifacts` immediately before `stageChanges`, and scopes to
  `state.workItemDir ?? state.storyDir`. Best-effort/non-blocking contract is uniform.
- Test coverage (`format-artifacts.spec.ts`, +10) matches the documented edges: glob matching,
  prettier/biome argv shapes, formatter detection (prettier / biome-fallback / none), and the
  best-effort no-ops (no sandbox, no artifacts, thrown error, non-zero exit).

---

## 5. Risk & Rollback Assessment

**Status:** GAPS FOUND (one fragile heuristic)

### Important
- **5.1 — `prettier`-wins detection heuristic is fragile.** `detectFormatter()` returns `prettier`
  whenever `node_modules/.bin/prettier` resolves with exit 0 — **before** probing biome — even for a
  consumer whose actual format gate is **biome** but which carries prettier as a transitive dependency
  (common). In that repo the helper would run `prettier --write` over the artifacts, and a subsequent
  `biome format --check` (the real gate) could then reject prettier's output — reintroducing the very
  failure task.51 set out to eliminate. The dogfood repo (eslint-prettier) does not exercise this path,
  so the bug is latent and the suite stays green.
  - **User decision (Q3):** file a follow-up to make detection gate-aware — see I4.

### Risk handling that PASSED
- **Non-blocking by construction:** no sandbox / no formatter / non-zero exit / thrown error all no-op.
  A formatting hiccup cannot fail the run. This is the correct safety posture and removes rollback risk.
- **Security (per DoD Step 3):** execution only via the NFR9 `runRepoCommand` seam (never host
  `child_process`); paths from a `readdir` of the work-item dir passed as argv (no shell); scoped to
  `workItemDirAbs`, never the whole tree / never the repo's `format` script. Confirmed against the code.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 4

1. **D1 — Update artifact-set lists** in Overview + decision block to all six types
   (`implementation`, `review`, `qa`, `gate`, `dod`, `bug`). _Finding 2.1._
2. **D2 — Resolve the stale Options block:** mark Option A as CHOSEN/implemented (PR #279), demote B/C
   to "Alternatives considered." _Finding 3.1._
3. **I3 — File a follow-up task** to prove Success Criterion #1 end-to-end: flip the dogfood `task.1`
   fixture to include `docs/` in its format gate and confirm a full run stays green with no per-repo
   ignore. Reference the residual in the DoD. _Finding 4.1, per Q2._
4. **I4 — File a follow-up task** to make `detectFormatter()` gate-aware (`biome.json(c)` → biome;
   `.prettierrc` / prettier in the `format` script → prettier) instead of prettier-always-wins; add a
   regression test for a biome-gated repo with transitive prettier. _Finding 5.1, per Q3._

### Consider (Optional) — 2

1. Add a one-line known-limitation note to the task doc pointing at I4 until it lands.
2. Optionally backfill a `github_issue` link if standalone tasks are expected to carry one (skipped —
   task already accepted/merged).

---

## Implementation Readiness Assessment

**Score:** 7/10 (post-merge audit — the deliverable itself is shipped and green)

**Scoring Breakdown:**
- Template Compliance: 6/10
- Technical Accuracy: 7/10 (code accurate; doc drift)
- Implementation Clarity: 8/10
- Consistency: 6/10 (stale Options + doc/code drift)
- Risk Management: 6/10 (prettier-wins edge + unproven SC1)

**Confidence Level for Successful Implementation:** High (code is merged, tested, security-sound)

**Recommendation:** ⚠️ **NEEDS REVISION** of the task document (D1, D2) + **2 FOLLOW-UPS** (I3, I4).
The merged code stays accepted.

**Justification:** The implementation is correct and well-guarded; the gaps are documentation hygiene
and a latent formatter-detection edge plus an unverified primary criterion — both routed to follow-ups
by user decision.

---

## Next Steps

1. Apply doc fixes D1 + D2 to `task.51.consumer-docs-format-gate-artifacts.md` (offered in this review).
2. Create the two follow-up task docs (I3 dogfood end-to-end proof; I4 gate-aware formatter detection).
3. Leave task.51 status `accepted` — no reopen.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standalone post-merge audit)
- **Review Date:** 2026-06-28
- **Review Depth:** Thorough
- **Task File:** docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.consumer-docs-format-gate-artifacts.md
- **Code Consulted:** `src/mastra/pipeline/workspace/format-artifacts.ts`, `format-artifacts.spec.ts`,
  `steps/create-pr-step.ts`, `steps/commit-step.ts`, `loops/qa-loop-body-step.ts`,
  `tools/develop-story/artifacts.ts`
- **Note:** Task was marked complete/accepted without the formal `/develop-task` pipeline; this review
  serves as the retrospective quality gate.
