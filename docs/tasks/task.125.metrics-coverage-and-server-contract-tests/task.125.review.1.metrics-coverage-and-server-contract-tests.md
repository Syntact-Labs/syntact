# Task Review Report: Task 125 — Metrics coverage expansion + server-layer contract tests

**Reviewed:** 2026-07-17
**Review Depth:** Standard (autonomous, develop-task pipeline Step 2)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-07-17

---

## Executive Summary

Task 125 is a well-structured, actionable task that builds on the solid task.117 metrics foundation. All named source files exist and match the described shapes; all six targeted deliverables are genuinely unimplemented (verified greenfield). Two accuracy drifts against the task's own framing were found and corrected, plus one helpful implementation note added.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed)
**Optional Improvements:** 1 💡 (fixed)

**User Clarifications:** 0 (autonomous — resolved from codebase pre-pass)
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

Autonomous run — no interactive questions. All ambiguities resolved via two parallel Explore pre-pass agents (architecture alignment + codebase already-implemented scan) against ground-truth source.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan (4 phases), Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log. Filename follows `task.{id}.{name}.md` convention. Frontmatter `type: task`, `description`, `tags` all present. Co-located plan file present.

Optional: no `risk_level:` frontmatter field (a `## Risk Assessment` MEDIUM section exists, so the lite-mode detector correctly read `absent` → standard mode). Non-blocking.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (drift) — corrected
**Hallucinations Detected:** 0

Pre-pass Agent B verified all structural claims TRUE:
- `metrics-route.ts:13-24` — `/metrics` GET, `requiresAuth:false`, `Content-Type: text/plain; version=0.0.4`. ✅
- `run-metrics.ts:202-229` — exactly 4 §2 metrics (`syntact_pipeline_run_tokens_total`, `syntact_pipeline_run_duration_seconds`, `syntact_pipeline_qa_cycles`, `syntact_pipeline_run_terminal_total`). ✅
- `metrics-hooks.ts:85-119` — terminal choke point gated by `isTerminalStatus()`. ✅
- `stage-events.ts:101,159` — pure `stageDurations` / `perStageTokenDeltas` helpers. ✅
- `observability-metrics-contract.md` — §2/§3/§6 present. ✅

### Important (fixed)
- **Stale premise — "`src/mastra/server/` has 0 specs".** Actually 1 spec exists (`auth-backend.spec.ts`, a unit spec of the auth resolver). The real gap (no HTTP-layer `/metrics` contract spec) survives, so the task is still valid.
  - **Fix applied:** §1 and §3 reworded to "no HTTP-layer contract specs (only `auth-backend.spec.ts`, a unit test)."
- **Dependencies framed as pending — task.119 and task.122 have BOTH LANDED.** `auth-backend.ts` (`resolveApiAuth`, `SYNTACT_API_AUTH_MODE=none|static-token`, default `none`=open) is wired in `index.ts`; `runs-route.ts` (`POST /runs`, `GET /runs/:id`) ships. The auth-boundary test is directly writable now, and the preferred CLI-durability path (route staging runs through the server) is available.
  - **Fix applied:** added a "Dependencies (both LANDED)" note to §3; rewrote plan Phase 1's "once task.119 lands" to assert `/api/*` fail-closed under `SYNTACT_API_AUTH_MODE=static-token`.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (with one note added)

Four phases with files, risk levels, and concrete changes. Co-located plan file expands each phase.

### Optional (fixed)
- **In-flight gauge emit sites.** The plan said "increment at run start, decrement at terminal — in the same hook that increments `run_terminal_total`". That hook (`metrics-hooks.ts`) is terminal-only, so it covers only the **decrement** half; the run-start **increment** needs a NEW emit site.
  - **Fix applied:** plan Phase 2 now spells out the split — add the gauge as a registry primitive in `run-metrics.ts`, wire the increment at run dispatch, decrement in the terminal choke point (covers error/abort/tripwire), assert return-to-0.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Testing Strategy (unit + HTTP contract + integration) maps to Success Criteria. Rollback plan covers additive-metric revert. Success criteria are measurable (exposition format, gauge leak-free return-to-0, four §2 metrics keep stable names). Scope is greenfield relative to current state (Agent C: `not-implemented` on all 6 deliverables) — scope-down not warranted.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

MEDIUM gauge-leak risk correctly identified with mitigation (decrement in the terminal choke point covering error/abort paths). MEDIUM CLI-durability decision risk mitigated by preferring the low-cost "route through task.122" path. LOW HTTP-test-flakiness risk mitigated by testing the route handler directly. Rollback is realistic (additive — revert emit sites).

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2 (both applied)
1. ✅ Correct the stale "0 specs" premise (§1, §3).
2. ✅ Update task.119 / task.122 from "pending" to "landed — directly testable" (§3, plan Phase 1).

### Consider (Optional) — 1 (applied)
1. ✅ Clarify in-flight gauge needs a new run-start increment site (plan Phase 2).

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 9/10
- Technical Accuracy: 8/10 (drifts corrected)
- Implementation Clarity: 8/10 (gauge emit-site note added)
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; important accuracy drifts corrected in place; the two dependencies (119, 122) having landed makes the task easier than originally framed.

**Justification:** The task targets genuine, verified gaps with a clear phased plan and measurable criteria; all corrections were accuracy/framing fixes rather than substantive rework.

---

## Next Steps

Task is ready for implementation. Developer should follow the 4-phase plan, checking off Implementation Plan + Success Criteria boxes, running `npm test` after each phase, and asserting the in-flight gauge returns to 0.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, autonomous)
- **Review Date:** 2026-07-17
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.125.metrics-coverage-and-server-contract-tests/task.125.metrics-coverage-and-server-contract-tests.md
- **Architecture Docs Consulted:** observability-metrics-contract.md; source: metrics-route.ts, run-metrics.ts, metrics-hooks.ts, stage-events.ts, index.ts, auth-backend.ts, runs-route.ts
- **Pre-pass:** 2 parallel Explore agents (architecture alignment = drift; codebase = not-implemented)
