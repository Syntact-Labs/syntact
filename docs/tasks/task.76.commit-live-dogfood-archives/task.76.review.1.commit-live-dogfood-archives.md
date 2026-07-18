---
type: review
review-of: task.76.commit-live-dogfood-archives.md
review-number: 1
reviewer: Claude (review-task)
review-date: 2026-07-04
review-depth: standard
---

# Task Review Report: Task 76 — Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path

> **Implementation Status**: ✅ All 1 actionable recommendation implemented — 2026-07-04

**Reviewed:** 2026-07-04
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

Task 76 is a tightly-scoped, well-researched CI-observability change: switch `e2e-live.yml`'s two jobs from the raw `e2e:live` runner to `dogfood:cycle`, then auto-commit the force-added archive report + trend row using `e2e.yml`'s proven bot-identity + fetch/rebase-retry pattern. Nearly every technical claim was verified against the codebase and holds up. Review surfaced **one substantive bug** in the plan's regression-condition tightening (a `bash -e` exit-code-capture defect that inverts the intended behaviour) — now fixed — plus a few minor observations already acknowledged in the task's own risk section.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (fixed)
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Exit-code capture bug (Phase 2 regression tightening)
- **User Decision**: Fix — capture with `set +e`.
- **Impact**: The plan's Phase 2 run block was amended to `set +e; npm run dogfood:cycle; code=$?; echo "exit_code=$code" >> "$GITHUB_OUTPUT"` with an explanatory comment. The story-job block ("same 3-step shape") inherits the corrected snippet.

### Q2: Output format
- **User Decision**: Comprehensive report.
- **Impact**: This file generated at `task.76.review.1.commit-live-dogfood-archives.md`.

---

## 1. Template Structure Compliance

**Status:** PASS

- ✅ YAML frontmatter present with `type: task` (OKF hard requirement met), `description`, `tags`, `status`, `priority`, `estimated_effort_hours: 8`, `github_issue: 345`.
- ✅ Filename follows `task.{n}.{descriptive-name}.md` dot/hyphen convention.
- ✅ All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References).
- ✅ Body cross-reference link `[#345](.../issues/345)` matches frontmatter `github_issue: 345`; issue verified OPEN with matching title.
- ✅ No unfilled placeholders (`[TBD]`/`[TODO]`/`???`) found.
- ✅ Co-located plan file present and detailed.

### Issues
None.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every load-bearing technical claim was verified against source:

| Claim | Verified |
|---|---|
| `dogfood:cycle` / `dogfood:cycle:story` npm scripts exist | ✅ `package.json` |
| Scripts use `--env-file-if-exists=.env` (harmless no-op in CI) | ✅ |
| `CYCLE_EXIT` = `0` ok / `1` regression / `2` usage / `3` precondition | ✅ `dogfood-cycle-core.ts:13` |
| Scenario names `dogfood-task1` / `dogfood-story1` | ✅ `dogfood-remote-core.ts:58,68` + spec assertions |
| `archivePathFor` → `.e2e/archive/live/<scenario>/<ts>.<runId>.report.json` (glob `*.report.json` matches) | ✅ `dogfood-cycle-core.spec.ts:91` |
| `.gitignore` blanket `.e2e/` at line 36, no scoped negation | ✅ |
| `docs/testing/live-trend.jsonl` is git-tracked (force-add of tracked file is valid) | ✅ (currently 0 bytes) |
| `e2e.yml` commit precedent: `permissions: contents: write`, guard, hermetic `github-actions[bot]` identity, 3-attempt fetch+rebase loop | ✅ `e2e.yml:26,57-80` |
| `archiveAndAnalyse` reads `.e2e/live.<scenario>.report.json`, copies to archive, appends trend row (idempotent by runId) | ✅ `dogfood-cycle.ts:94-135` |
| Existing `On regression` step keys off `steps.<id>.conclusion` | ✅ `e2e-live.yml:52,126` |

### Issues
None. The plan's "why it's safe" reasoning (dogfood:cycle spawns the same underlying runner, secrets read identically) is correct.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (one defect, now fixed)

The plan is exemplary — exact before/after YAML snippets, line-number anchors, per-step rationale, and a cross-check on the `Upload` step's `if:` continuing to fire under `continue-on-error`.

### Issues

#### Important (FIXED)
- **Exit-code capture defeated by `bash -e`** — Phase 2, step 3 run block.
  - **Problem:** GitHub Actions executes `run:` blocks under `bash --noprofile --norc -eo pipefail`. With `set -e`, a nonzero `npm run dogfood:cycle` (exit `1` = a genuine regression, the exact case this logic exists to detect) aborts the script immediately, so `echo "exit_code=$?" >> "$GITHUB_OUTPUT"` never runs. `steps.e2e_live.outputs.exit_code` stays empty → the new "Fail the job on non-regression error" step (`exit_code != '0' && != '1'`) fires on a real regression, and the "On regression — surface the findings→task hint" step (`exit_code == '1'`) never fires. The behaviour is inverted precisely when it matters.
  - **Failure scenario:** A CI run with a real structural/budget regression (cycle exit 1) → job fails with a misleading "usage/precondition failure" error, and the actionable findings→task hint is suppressed.
  - **Fix applied (per Q1):** `set +e; npm run dogfood:cycle; code=$?; echo "exit_code=$code" >> "$GITHUB_OUTPUT"`, with an inline comment explaining why `set +e` is required. `continue-on-error: true` is now redundant (the trailing `echo` makes the step exit 0 regardless) but harmless — left in place as belt-and-suspenders.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- ✅ Overview, Scope, Files Summary, and the 3-phase plan all agree (only `e2e-live.yml` + the runbook change).
- ✅ Success Criteria are measurable and map to the stated benefits.
- ✅ Testing Strategy correctly scopes to manual `workflow_dispatch` verification (no unit tests — workflow-only) plus a downstream `live-report` check.
- ✅ Task size is appropriate for one document (3 low/medium-risk phases, single primary file).
- ✅ No Mermaid diagrams present; none needed — the change is linear CI wiring, adequately conveyed in prose.

### Issues
None.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- ✅ Concurrent-push race between the two parallel jobs is identified, correctly rated Minor, and mitigated by the reused retry loop (with a `needs:` serialization noted as a follow-up).
- ✅ `git add -f` scope-creep risk flagged with explicit-glob mitigation.
- ✅ Repo-growth and non-diffable-churn tradeoffs acknowledged as accepted, with pruning deferred.
- ✅ Rollback plan is realistic (revert the workflow file; commits are additive, no data corruption).

### Optional Observations (not blocking)

- 💡 **Both jobs commit `docs/testing/live-trend.jsonl` in parallel.** Each job appends only its own scenario's row to a fresh checkout; the fetch+rebase retry loop replays the second job's commit on top of the first, so both rows land. This is the acknowledged concurrent-push race — no action needed, but worth confirming during the first live dispatch.
- 💡 **`[skip ci]` + push to `GITHUB_REF_NAME`.** On a `workflow_dispatch`/`schedule` from `develop`, the archive commit pushes directly to `develop` with `[skip ci]` — matching `e2e.yml`'s established behaviour. Since `e2e-live.yml` triggers only on schedule/dispatch (not `push`), `[skip ci]` has no effect on this workflow itself; it just suppresses push-triggered workflows on the bot commit, which is the intended outcome. No change needed — noted for reviewer awareness of the first CI-produced commit.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 1
1. ✅ **DONE** — Exit-code capture bug in Phase 2 (`set +e` fix applied to the plan per user decision Q1).

### Consider (Optional) — 2
1. Manually inspect the first CI-produced commit to confirm the parallel-job trend-row merge behaves as reasoned.
2. Be aware the bot commit lands on `develop` with `[skip ci]` (inherited `e2e.yml` pattern) — expected, not a defect.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (was 7 pre-fix — the one snippet defect)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues; the single Important defect has been corrected in the plan.

**Justification:** The task is accurate, well-scoped, and mirrors a proven sibling pattern. The lone substantive bug (a `bash -e` exit-code trap) is fixed, so an implementer following the plan verbatim will now produce correct regression/failure branching.

---

## Next Steps

1. Implement Phases 1–3 per the (now-corrected) plan.
2. Verify end-to-end via `gh workflow run "E2E Live (real-token dogfood)"` with `RUN_E2E_LIVE=true` and the documented secrets: confirm (a) one commit with both a new archive file and a trend row, (b) no empty commit on a no-change run, (c) correct bot identity/message, (d) `npm run live-report` shows full stage analytics for the CI run.
3. Hand off to QA.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-04
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.76.commit-live-dogfood-archives/task.76.commit-live-dogfood-archives.md
- **Sources Consulted:** `.github/workflows/e2e-live.yml`, `.github/workflows/e2e.yml`, `scripts/e2e/dogfood-cycle.ts`, `scripts/e2e/dogfood-cycle-core.ts`, `scripts/e2e/dogfood-remote-core.ts`, `package.json`, `.gitignore`, `docs/runbooks/live-e2e-dogfood-run.md`, GitHub issue #345
