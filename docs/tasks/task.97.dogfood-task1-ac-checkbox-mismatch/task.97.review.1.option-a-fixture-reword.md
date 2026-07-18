# Task Review Report: Task 97 — Stop the recurring dogfood task.1 ac:FAIL advisory

**Reviewed:** 2026-07-10
**Review Depth:** Standard (pipeline-autonomous)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

---

## Executive Summary

Task 97 is a small, low-risk, **Option A** fixture reword: change the two mismatched Implementation-Plan
checkboxes in the `Gamaroff/syntact-dogfood` `task.1.eslint-prettier-config` fixture so the develop-task
pipeline can tick them, removing the recurring `ac:FAIL — 2 unchecked checkbox(es)` finalise advisory. The
task is well-scoped, the option is already user-decided and registered (issue #390), the root cause is
correctly diagnosed against live run evidence, and the deliverable respects the dogfood-repo invariant. One
structural gap: the task doc lacks a `## Progress Tracking` section (added during develop, Step 3).

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 0 (pipeline-autonomous; Option A already decided in the task doc + registry)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

Pipeline-autonomous review — no interactive questions asked. The material decisions were already made and
recorded:
- **Option A** committed in the task doc (Decision 2026-07-10) and registry (issue #390).
- **Branch/PR** = `develop → develop` (confirmed at pipeline Phase 0d).
- **SC1 live-run verification deferred** to the next scheduled dogfood run (confirmed at pipeline Phase 0d).

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (1 Important)

- ✅ Frontmatter is OKF-conformant: `type: task`, `description`, `tags` (YAML list), `github_issue: 390`,
  `status`, `priority`, `created`/`updated`. OKF's one hard requirement (`type`) is satisfied.
- ✅ Core sections present: Overview, Root cause, Why fix it, Options (A/B/C), Recommendation, Success
  Criteria, Implementation Plan (Option A), Risk Assessment, Notes, Change Log.
- ✅ Filename follows `task.{id}.{name}.md` DOT convention.
- ⚠️ **Important — `## Progress Tracking` section absent.** finalise-ac (`finalise-ac.ts` check 4) requires a
  `## Progress Tracking` heading on a task doc; without it Step 7 finalise flags a DoD gap. Resolution: added
  during **develop** (Step 3), populated with the Option-A phase checklist and ticked as work completes.
  Deliberately NOT stubbed at review time — an empty stub with unticked `- [ ]` boxes would itself
  reintroduce an `ac` gap.

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations Detected: 0

- The root cause is verified against live evidence: the two unchecked boxes are the dogfood `task.1`
  fixture's **Phase 6 step 3** (`- [ ] Commit formatted changes as a separate chore: apply initial format
  commit`) and **Phase 5 note** (`- [ ] Note: the job has if: false …`). Confirmed against the finalise
  counting logic (`finalise-ac.ts`: strip fenced blocks → strip Success-Criteria section → count
  `^\s*[-*+] +\[ \]`) and the trigger-run report `dogfood-run-2026-07-10-run2.md` (lines 50–52, 71–75).
- The fix target path (`docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md` in the
  dogfood repo) exists and matches the description.
- No syntact production code is touched (SC3) — accurate; Option A is a fixture-only change.

## 3. Implementation Plan Completeness

**Status:** COMPLETE

- Three phases (Identify → Reword → Verify), each with concrete deliverables. Phase 2 correctly lands the
  edit on dogfood `develop` (no feature branch — matches the dogfood-repo invariant).
- 💡 **Optional:** Phase 3's live `dogfood:cycle` verification (SC1 `ac:PASS`) is explicitly **deferred** to
  the next scheduled dogfood run per the pipeline Phase 0d decision. This pipeline lands the reword + static
  verification (SC2/SC3) and records SC1 as pending-verification in the implementation report. Non-blocking.

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Root cause, Options, and Success Criteria align. SC1–SC3 are measurable. The fixture reword
  preserves the asserted outcomes (SC2) and touches no acceptance-critical syntact logic (SC3).
- Testing strategy is appropriate for a fixture change: static verification here + deferred live-run proof.

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Correctly rated **low risk** — edits only a test-fixture spec in a separate repo; cannot affect syntact
  production code or any real work item. Worst case (reworded box still not ticked) is caught by the deferred
  Phase 3 verification run. Rollback is a trivial fixture revert on dogfood `develop`.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. Add a `## Progress Tracking` section during develop (Step 3), ticked as the reword lands, so Step 7
   finalise finds it present (mirrors the `scaffoldProgressTracking` requirement in the Mastra path).

### Consider (Optional) — 1
1. Record the deferred SC1 live-run verification as a follow-up in the next dogfood run report + trend row.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 8/10 (missing Progress Tracking — added at develop)
- Technical Accuracy: 10/10
- Implementation Clarity: 10/10
- Consistency: 10/10
- Risk Management: 10/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the single Important gap is resolved
mechanically during develop.

**Justification:** Small, well-diagnosed, user-decided fixture reword with strong live-run evidence and a
correctly-scoped low-risk footprint.

---

## Review Metadata

- **Reviewer:** develop-task pipeline (Step 2, autonomous)
- **Review Date:** 2026-07-10
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.97.dogfood-task1-ac-checkbox-mismatch/task.97.dogfood-task1-ac-checkbox-mismatch.md`
- **Sources consulted:** `src/mastra/pipeline/steps/finalise-ac.ts`, dogfood fixture
  `task.1.eslint-prettier-config.md`, `docs/testing/dogfood-run-2026-07-10-run2.md`
- **Pre-pass:** architecture/codebase pre-pass agents not dispatched — the task touches neither syntact
  architecture nor syntact code (dogfood fixture only); inline verification performed instead (logged).
