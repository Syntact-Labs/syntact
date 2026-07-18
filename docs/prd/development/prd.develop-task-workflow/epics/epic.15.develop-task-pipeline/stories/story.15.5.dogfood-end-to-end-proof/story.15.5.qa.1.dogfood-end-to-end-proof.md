# QA Report: Story 15.5 — Dogfood end-to-end proof

**Epic**: epic.15.develop-task-pipeline
**Story**: 15.5 — Dogfood end-to-end proof (drive a real remediation task through developTaskWorkflow + new resume harness)
**QA Engineer**: QA Engineer (qa-story, develop-story pipeline)
**Testing Completed**: 2026-06-17
**Status**: WAIVED (deterministic half PASS; AC2/AC4 deferred — waived)

---

## Executive Summary

Story 15.5 ships its **deterministic, CI-provable deliverable** — a new model-free resume harness for the
develop-task pipeline — with **zero defects**. The harness proves the epic.14 `WorkItemDescriptor`/resume
abstraction (E4) holds for a second (task) consumer with **no `pipeline/` patch** (NFR7). The story's
**model-backed half (AC2 dogfood run of `task.8`, AC4 its recording)** is **deferred by explicit maintainer
decision (2026-06-17)** — out of scope for PR #196, shipping separately. Gate = **WAIVED**: the deferred ACs are
acknowledged and waived, not failed; the delivered scope is clean.

## Review Methodology

- **Adaptive strategy**: direct tools (rule 2 — small change: 1 new source file + doc updates; parallel agents
  not justified). Standard pipeline mode.
- **Traceability**: caller-supplied matrix consumed (`.summaries/qa-traceability-matrix.md`) — AC extraction +
  mapping performed by the pre-step Explore subagent.

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status | Test Result | Notes |
| --- | ------ | ----------- | ----- |
| AC1 — dogfood subject reserved/resolvable | ✅ PASS | Verified | `developTaskWorkflow` registered (index.ts:27,68); 15.1–15.4 exports present; no `feature/task.8.*` branch (unstarted). Live `resolveTaskStep` dry-run against task.8 deferred with AC2 (export confirmed; derivation mechanics proven by the harness's task-shaped snapshot). |
| AC2 — real task driven resolve→commit | ⏸️ DEFERRED (waived) | Not executed | Model-backed run of `task.8` deferred by maintainer decision — long-running, non-deterministic, outward-facing. Ships separately. |
| AC3 — new deterministic resume harness | ✅ PASS | 2/2 green | `develop-task-resume.harness.ts`: WARM (re-attach, no re-clone) + COLD (FR12a re-clone, sentinel restore); taskId/workItemBranch/resolvedTaskFile survive; NFR8 token no-leak asserted; E4 `workItemBranch ?? storyBranch` (storyBranch unset). |
| AC4 — run recorded as epic.14 eval | ⏸️ DEFERRED (waived) | Partial | Harness-half recorded (zero gaps, no pipeline/ patch); full model-backed eval + iteration counts pending the deferred run. |
| AC5 — no regression; task policy; control-flow parity | ✅ PASS (delivered scope) | Verified | Spec suite 740/740 unchanged; tsc clean; mastra build green; git diff = harness only (NFR7). Task-policy/PR-issue parity belongs to the deferred run. Harness exercises the same resume code paths shared with develop-story (no task-specific divergence). |

## Issues Found

No defects in the delivered scope. Two **deferred (waived)** scope items:

- **AC2 deferred** (medium, waived) — model-backed dogfood run not executed this PR (maintainer-directed).
- **AC4 deferred** (low, waived) — recording of the deferred run pending.

## NFR Compliance Assessment

| NFR | Status | Notes |
| --- | ------ | ----- |
| Security | ✅ PASS | NFR8 asserted (token never in serialized snapshot/state); no hardcoded secrets. |
| Performance | ✅ PASS | Harness ~1s; NFR3 warm re-attach (no re-clone) proven. |
| Reliability | ✅ PASS | Warm + cold resume round-trips green; identity fields survive. |
| Maintainability | ✅ PASS | Mirrors existing harness pattern; documented runner header; joins suite; zero pipeline/ change. |

## Test Artifacts

### Files Reviewed
- `src/mastra/pipelines/develop-task/develop-task-resume.harness.ts` (new — AC3)
- `src/mastra/pipeline/workspace/resume-run.ts` (reused entrypoint — E4 read path)
- `src/mastra/pipelines/develop-task/state.ts` (task state schema)
- story doc Dev Agent Record / Tasks / QA Handoff

### Test Commands Executed
```bash
/usr/local/bin/node --import tsx --test src/mastra/pipelines/develop-task/develop-task-resume.harness.ts   # 2/2 pass
node --experimental-strip-types --test "src/**/*.spec.ts"                                                  # 740/740 pass
tsc --noEmit                                                                                               # clean
mastra build                                                                                              # green
git diff --stat HEAD -- src/                                                                               # harness only
```

## Final Assessment

### Gate Status: WAIVED

**Rationale**: Delivered scope (AC1/AC3/AC5) has zero defects and strong evidence. AC2/AC4 are intentionally
deferred by maintainer decision and waived — they are future work, not failures. A CONCERNS gate would
incorrectly route to a futile qa-fix cycle (nothing to fix); WAIVED is the accurate signal.

### Deployment Recommendation: APPROVED (with waiver)

**Conditions**: The deferred model-backed `task.8` dogfood run (AC2) and its recording (AC4) must be completed
separately to fully close story 15.5.

### Next Steps
1. Merge PR #196 (epic branch) — the deterministic harness deliverable.
2. Separately drive the `task.8` dogfood run; verify artifacts/PR/issue; record run-time counts to close AC2/AC4.

---

**Gate File**: `story.15.5.gate.1.dogfood-end-to-end-proof.yml` (co-located)
**Traceability Matrix**: `.summaries/qa-traceability-matrix.md` (co-located)
