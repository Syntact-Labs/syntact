# Task Review Report: Task 124 — Correlated run observability

**Reviewed:** 2026-07-17
**Review Depth:** Standard (autonomous, develop-task pipeline)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-07-17

---

## Executive Summary

Task 124 is a well-authored, tightly-scoped observability task sourced from the 2026-07-17 staging-readiness assessment (gaps P1-6, P1-7). Its three deliverables (runId log stamping, config-driven JSON logs, a supported DuckDB trace-query path) are accurate, unimplemented, and grounded in real code. Review found no critical issues; one medium-severity security consideration (secret redaction in shipped JSON logs) and two minor factual-accuracy fixes were applied.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (applied)
**Optional Improvements:** 2 💡 (applied)

**User Clarifications:** 0 (autonomous pipeline run — no interactive Q&A)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Pre-pass Summaries

- **Agent B (architecture alignment):** `drift` — 1 security + 2 factual-accuracy findings (all addressed below).
- **Agent C (codebase already-implemented):** `not-implemented`, empty findings — nothing already built; no scope-down or close needed.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with 4 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Change Log). Frontmatter conforms to OKF: `type: task`, `description`, `tags` list present. Filename follows `task.{id}.{name}.md`. GitHub issue #455 linked in frontmatter and body. Co-located plan file present.

No issues.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (all applied) — Hallucinations Detected: 0

All referenced libraries verified as real and present: `PinoLogger` (`@mastra/loggers`), `MastraStorageExporter` / `MastraPlatformExporter` / `Observability` (`@mastra/observability`), DuckDB `observability` store (`src/mastra/storage-backend.ts`). No invented technologies.

### Important (applied)
- **Security — JSON log secret hygiene**: The `Observability` construction (`src/mastra/index.ts:130`) auto-applies `SensitiveDataFilter`, but that filter covers **trace/span attributes only — not Pino log lines**. Shipping structured JSON logs to an aggregator widens the exposure of any `CRED_*` token or API key that reaches a log message. **Fix applied**: added an in-scope secret-hygiene note, a MEDIUM risk entry, and a Quality success criterion requiring no new secret-bearing log lines + operator-redaction guidance in the runbook. Building a Pino redaction serializer is explicitly deferred.

### Optional (applied — factual accuracy)
- **Line reference drift**: Overview cited `src/mastra/index.ts:93` for the `PinoLogger`; the construction is actually at **line 122**. **Fix applied**: corrected to `:122`.
- **prettyPrint framing**: Overview implied prettyPrint is a set flag; it is Pino's implicit default (not set explicitly). **Fix applied**: clarified that Phase 2 adds explicit format config rather than flipping an existing flag. (The Technical Background parenthetical "prettyPrint default true" was already accurate.)

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Four phases with clear risk levels and a co-located detailed plan (`task.124.plan.correlated-run-observability.md`). Each phase names the concrete choke point (run-boundary child logger, `LOG_FORMAT`/`NODE_ENV` selection in `index.ts`, DuckDB read helper vs Mastra Cloud, runbook). Files Summary lists core, docs, and test targets. A developer can follow it without guesswork.

No issues.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Implementation Plan, and Success Criteria align. Testing Strategy covers unit (format selection + runId-context helper), integration (file:// e2e assert runId on log lines; trace helper resolves spans), and manual. The added secret-hygiene criterion is now traceable to the Scope note and Risk entry. Rollback plan (immediate `LOG_FORMAT=pretty`, partial, forward-fix) is realistic and covers the phases. Task is appropriately sized (4 phases, single subsystem + docs) — no split needed.

No issues.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Original risks (runId context propagation across async agent calls; no queryable DuckDB trace path; JSON dev readability) are well-identified with mitigations. Review added the secret-exposure MEDIUM risk. Rollback is immediate (<1h) via an env flag — appropriate for a logging-format change.

No outstanding issues.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 1
1. ✅ Secret hygiene for shipped JSON logs — added scope note, MEDIUM risk, and success criterion.

### Consider (Optional) — 2
1. ✅ Corrected `index.ts` line reference (93 → 122).
2. ✅ Clarified prettyPrint is the implicit Pino default, not an explicit flag.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Technical Accuracy: 9/10 (line ref + framing corrected; secret-hygiene gap closed)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues; all applied fixes are documentation/scope refinements that sharpen an already-solid task.

**Justification:** The deliverable is real, unimplemented, and grounded in verified code; the only substantive gap (secret redaction on the newly-widened log surface) is now captured as an explicit scope/risk/criterion rather than left implicit.

---

## Review Metadata

- **Reviewer:** Claude (develop-task pipeline, Step 2)
- **Review Date:** 2026-07-17
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.124.correlated-run-observability/task.124.correlated-run-observability.md`
- **Architecture Docs Consulted:** `docs/deployment/observability-metrics-contract.md`, `src/mastra/index.ts` (verified inline)
- **Pre-pass agents:** B (architecture alignment), C (codebase scan)
