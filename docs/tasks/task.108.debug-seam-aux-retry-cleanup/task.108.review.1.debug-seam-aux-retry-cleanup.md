# Task Review Report: Task 108 — Debug-seam & auxiliary-agent retry hardening cleanup

**Reviewed:** 2026-07-13
**Review Depth:** Standard (autonomous — develop-task pipeline, dispatched by /develop-next)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 108 is a precise, low-risk hardening cleanup with two independent, well-scoped changes. Every technical claim (symbols, call sites, import state, token-accounting sites, the debug-block shape) was verified against the current codebase and is accurate. The only finding is that the task's *absolute line numbers* have drifted since it was authored (2026-07-11); the symbol names and surrounding context are correct, so implementation is unblocked.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 2 💡

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Verification Log (anti-hallucination)

| Task claim | Claimed loc | Actual loc | Verdict |
|---|---|---|---|
| `withTransportRetry` def in `require-agent-object.ts` | line 357 | **line 514** | ✅ exists (line drifted) |
| `generateStructuredResilient` def, same file | line 410 | **line 566** | ✅ exists (line drifted) |
| `QA_LEDGER_DEBUG_DIR` env read + `if (ledgerDebugDir)` block in `qa-loop-body-step.ts` | 1207 / 1208–1219 | **1214 / 1215–1226** | ✅ exists (line drifted); block is `try{ mkdirSync + writeFileSync } catch{}` best-effort — matches |
| `surfaceMapAgent.generate` stale-plan re-map (bare `.generate`, un-retried) | line 291 | **line 344** (`const reMap = await surfaceMapAgent.generate(`) | ✅ exists; iteration-1 call at 307–309 already wrapped in `generateStructuredResilient` — matches task |
| `loopAuditAgent.generate` stall-detection (bare `.generate`, un-retried) | line 476 | **line 557** (`const auditResult = await loopAuditAgent.generate(`) | ✅ exists |
| `withTransportRetry` NOT yet imported into `develop-loop-body-step.ts` | — | confirmed NOT imported (only `generateStructuredResilient` on line 27) | ✅ matches task |
| `recordAgentResultUsage` accounting preserved at both seams | 298 / 484 | **351 (reMap) / 565 (auditResult)** | ✅ present |
| Companion plan file present | — | `task.108.plan.debug-seam-aux-retry-cleanup.md` present | ✅ |

All symbols, call shapes, and the wrapped-vs-unwrapped distinction are exactly as the task describes. No hallucinations.

---

## 1. Template Structure Compliance — PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with 2 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log). Frontmatter OKF-conformant: `type: task` present, `description` present, `github_issue: 405`, `status: planned`, `estimated_effort_hours: 4`. Filename follows `task.108.{name}.md` DOTS convention. No placeholders/TBDs.

## 2. Technical Accuracy — ACCURATE (0 hallucinations)

See Verification Log. Every referenced symbol and call site exists; the wrapping guidance (`withTransportRetry(() => agent.generate(…), { label })` — NOT `generateStructuredResilient`, because the results are consumed outside `generateStructured`) is correct and consistent with the QA-loop aux-agent pattern.

## 3. Implementation Plan Completeness — COMPLETE

Two independent phases, each with concrete files, changes, and risk levels. Rollback is per-phase and clean (both changes independently `git revert`-able).

## 4. Consistency & Completeness — CONSISTENT

Testing Strategy covers both changes (debug-flag gating unit assertion; retry-parity fake-agent test with type-strip-safe fallback per the repo's known `@mastra/core` strip-load constraint) plus typecheck/lint/regression. Success Criteria are measurable across functional/quality/non-regression/documentation.

## 5. Risk & Rollback — ADEQUATE

All risks Low/Low with concrete mitigations. Internal hardening only; no public API / default-path behaviour change.

---

## Optional Improvements (non-blocking)

1. **💡 Stale absolute line numbers.** The task's line references (357/410/291/476/1207) are ~+150 (require-agent-object) / +7..+81 (loop files) off current HEAD. Not corrected in the task body to avoid churn — the corrected map is in the Verification Log above and `/develop` resolves each by symbol. Severity: Optional (cosmetic; every reference also names its symbol).
2. **💡 Open Question 2 (flag mechanism) — recommended resolution for `/develop`.** The task defers the debug-flag mechanism choice. Recommended smallest change that satisfies "inert-by-default in production, task.99 workflow preserved": gate the capture block on `process.env.NODE_ENV !== 'production'` **in addition to** the existing `QA_LEDGER_DEBUG_DIR` presence check (i.e. `if (ledgerDebugDir && NODE_ENV !== 'production')`), or an explicit dedicated debug flag that defaults on outside production. This keeps the task.99 live-oscillation harness (which sets `QA_LEDGER_DEBUG_DIR` in a dev/test run) fully functional while making the hook unambiguously inert in a production build. Open Question 1 (nothing depends on the bare env read being unconditional): confirmed — repo-wide grep shows `QA_LEDGER_DEBUG_DIR` is read only in `qa-loop-body-step.ts`; the sole consumer is the task.99 dev/test harness (which runs outside production), so a non-production default-on gate does not break it.

---

## Implementation Readiness Assessment

**Score:** 9/10 — Template 10, Technical Accuracy 10, Implementation Clarity 9 (one open design choice, resolved above), Consistency 9, Risk Management 9.

**Recommendation:** ✅ READY TO IMPLEMENT — score ≥ 8, zero critical/important issues.

**Justification:** All technical claims verified against current code; the two open questions are resolved in this review (grep-confirmed consumer for Q1; recommended minimal mechanism for Q2). Nothing blocks `/develop`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, autonomous)
- **Review Date:** 2026-07-13
- **Task File:** docs/tasks/task.108.debug-seam-aux-retry-cleanup/task.108.debug-seam-aux-retry-cleanup.md
- **Sources consulted:** `require-agent-object.ts`, `qa-loop-body-step.ts`, `develop-loop-body-step.ts`, `usage-accounting.ts`, task.108 plan
