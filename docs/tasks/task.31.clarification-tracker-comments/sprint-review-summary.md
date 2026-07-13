# Sprint Review Summary — Task 31

**Task:** Surface review/QA clarifications as PR/issue comments via the gate onSuspend transport
**Status:** ✅ Accepted — 2026-06-24
**PR:** [#239](https://github.com/Gamaroff/syntact/pull/239) (base `develop`, pending merge)
**Epic:** 13 — Supervised Execution & Approvals

## What was delivered

Clarification gate questions (`review-clarifications`, `qa-clarifications`) now surface as a PR (or linked-issue) comment instead of suspending silently. A shared `makeClarificationOnSuspend` factory renders the questions via task.30's `renderClarificationsComment` and posts them with a marker-keyed upsert, so re-suspends edit one rolling comment. This is Surface #1 of three (tasks 31–33).

**Additive + opt-in:** the transport only fires inside the gate-active suspend branch (a gate in `state.approvalGates` AND ≥1 clarification). Autonomous runs (empty `approvalGates`) are byte-identical to before — asserted by gate-off parity tests.

## Key changes

- New `src/mastra/pipeline/gates/clarification-transport.ts` (factory) + `.spec.ts` (3 cases)
- `onSuspend` wired at the review-clarifications suspend and both qa-clarifications suspends (qa-gate, qa-fix)
- Extended `review-clarifications-gate.harness.ts` (issue fallback) and `qa-clarifications-gate.harness.ts` (PR branch + shared upsert marker)
- Separate `style(pipeline)` reformat of `workspace.ts` (user-approved, unrelated)

## Quality

- QA Gate: **PASS** (100/100), 0 issues
- typecheck ✅ · lint ✅ · unit **1034/1034** ✅ (incl. new spec) · clarification harnesses ✅
- NFR: Security ✅ · Performance ✅ · Reliability ✅ · Maintainability ✅

## Known limitations / follow-ups

- One-way surfacing only — answers still arrive via the gate resume schemas (out of scope).
- Execution-Surfaces doc note recording that clarification gates now post comments is intentionally deferred to **task.33** (single owner).
