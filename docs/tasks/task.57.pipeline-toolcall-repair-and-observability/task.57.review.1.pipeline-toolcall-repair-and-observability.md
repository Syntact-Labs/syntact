---
id: task.57.review.1
title: "Review Report: Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood observability"
type: review
task-ref: task.57.pipeline-toolcall-repair-and-observability.md
reviewed: 2026-06-30
review-depth: thorough
---

# Task Review Report: Task 57 — Pipeline tool-call repair + finalise AC determinism + dogfood run observability

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-30

**Reviewed:** 2026-06-30
**Review Depth:** Thorough (full codebase verification of every technical claim)
**Task Status:** Planned
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 57 is a high-quality, well-sourced task. Nearly every technical claim was verified accurate against
the live codebase: `repairToolCall` is genuinely absent, `model-config.ts` / `finalise-step.ts` /
`skill-tools.ts` / `skill-baseline.ts` / `require-agent-object.ts` all exist with the exact cited symbols,
the finalise step's task.52 gate-authoritative acceptance and `resolvedWorkItemFile`-in-state are real, and
GH issue #295, the registry row, and the `npm` scripts (`start` = `mastra start`) all check out. The
structure, scope, risk, and rollback sections are thorough and measurable.

The review surfaced **one material technical finding** — the keystone repair seam's *preferred* wiring
(`wrapLanguageModel` from `ai`) is not viable as written — plus a factual version drift. All findings were
fixed during the review (user chose "Reframe + invert ordering").

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️ (all fixed)
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision:** Comprehensive report file.
- **Impact:** This report saved to the task directory; fixes also applied to the task + plan docs.

### Q2: Repair seam viability (preferred `wrapLanguageModel` vs native `experimental_repairToolCall`)
- **User Decision:** Reframe + invert ordering (Recommended).
- **Impact:** `experimental_repairToolCall` is now the **primary** candidate; `wrapLanguageModel` is the
  fallback with its two blockers (`ai` not installed; resolver returns configs not instances) documented.
  Phase 0 now explicitly tests Mastra's forwarding of `experimental_repairToolCall` and the
  middleware-interception-before-throw question.

---

## 1. Template Structure Compliance

**Status:** PASS

- OKF frontmatter conformant: `type: task` ✅, `description` ✅ (one-sentence summary present),
  `tags` is a YAML list ✅, `github_issue: 295` ✅, `created`/`updated` present.
- All required sections present: Overview, Motivation, Technical Background, Scope (In/Out), Breaking
  Changes, Implementation Plan (phased with risk levels), Files Summary, Testing Strategy, Success
  Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References, Change Log.
- File naming follows `task.{id}.{descriptive-name}.md` (dots as separators) ✅.
- No unfilled placeholders (`[TBD]`/`[TODO]`/`???`) found.
- Mermaid decision flow present in the plan and valid (parse-ok / repair / reparse / surface-original).

### Issues
- **Important (fixed):** No explicit body cross-reference link to the tracking issue (only frontmatter
  `github_issue: 295` + a changelog `(#295)`). → **Fixed:** added `- Tracking issue: [#295](...)` to
  References.

---

## 2. Technical Accuracy

**Status:** ACCURATE (after fixes)
**Hallucinations Detected:** 0

Verified present and correct: `resolveTierModel`, `viaDeepSeek`/`viaOpenModel`/`viaOpenRouter`,
`ModelWithRetries[]` (model-config.ts); `acceptByGate` + `evaluateAcceptance` + advisory dimensions +
`resolvedWorkItemFile` (finalise-step.ts, task.52 comments at ~L191/L210); `generateStructured` +
`jsonStructuredOutput` + `extractJsonObject` (require-agent-object.ts); `skill-tools.ts` /
`skill-baseline.ts` / `skill-ops.ts`; both `develop-story/*` and `develop-task/*` agent dirs.

### Issues
- **Important (fixed):** Version drift — the task/plan cited **"Mastra 1.43"** in 3 places; the installed
  version is `@mastra/core@^1.45.0` (1.45.0). → **Fixed:** all three corrected to 1.45.
- **Important (fixed):** **Keystone seam not viable as written.** The plan's *preferred* seam imports
  `wrapLanguageModel` from `'ai'`, but verification shows:
  1. `ai` is **not** an installed/declared dependency — `node_modules/ai` is absent; only
     `@ai-sdk/provider`, `provider-utils-v5/v6`, `provider-v5/v6` are present. The import fails as written.
  2. `resolveTierModel` returns model **strings / config objects** (`viaDeepSeek` →
     `{ providerId, modelId, url, apiKey }`), **not** `LanguageModelV2` instances. `wrapLanguageModel`
     wraps instances, so it can't wrap the resolver output directly.
  3. The parse that throws `Error converting tool call input to JSON` happens *downstream* of the model's
     `doStream` (SDK stream assembly), so a model-wrapping middleware may not even see the raw `arguments`
     string before the throw — unverified.

  The AI-SDK-native mechanism for *exactly* this failure is `experimental_repairToolCall` on the generate
  path — the plan's original "fallback." → **Fixed:** inverted the ordering (native option = primary,
  middleware = fallback), documented the three blockers, and rewrote Phase 0 to test (a) Mastra 1.45
  forwarding of `experimental_repairToolCall` and (b) the middleware interception point, plus updated the
  Risk Assessment mitigation (item 1) which had falsely claimed the middleware is "always available on a
  model instance."

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases 0–5 are concrete with explicit files, risk levels, and checkboxes. The util shape is fully
specified (regex for stray backslash + JSON fence, try-parse-then-repair). Files Summary lists exact paths.
Phase 0 risk was raised Low → Medium to reflect the genuine seam uncertainty found in review.

### Issues
- **Optional:** Phase 4 / Files Summary item 5 targets `develop-story/*` + `develop-task/*` (12 per-agent
  files). The plan also mentions a possible shared `instruction-*.ts` baseline — confirm at implementation
  time where the instruction strings actually live so the prompt edit lands in one place rather than 12.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview ↔ Implementation Plan ↔ Files Summary ↔ Success Criteria all align. Testing Strategy covers unit
(`tool-call-repair.spec.ts`, finalise-AC fixture), harness (stubbed malformed-args model + skill-tool
assertion), and e2e (Phase 5 dogfood proof) with the PR #19 failing log as the named baseline. Scope is
single-sprint-sized (16h estimate is reasonable for 5 phases + spike + e2e). Out-of-scope correctly fences
the dogfood-fixture invariant, default tiers, `node_modules` patching, and the QA-gate re-architecture.

### Issues
- None blocking.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk table is well-calibrated (HIGH: seam availability; MEDIUM: over-aggressive repair, AC divergence;
LOW: no watch-ignore). The env off-switch (`PIPELINE_TOOLCALL_REPAIR=0`) gives a clean immediate rollback,
and the phases-are-independent partial-rollback note is sound. The "repair only on parse-failure" mitigation
(try `JSON.parse` first) directly addresses the corrupt-valid-args risk and is reflected in the util shape.

### Issues
- **Optional:** Add a one-line acceptance check to Phase 5 / Success Criteria that the env off-switch path
  (`PIPELINE_TOOLCALL_REPAIR=0`) is exercised at least once so the documented rollback is proven, not just
  asserted.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 3 (all applied)
1. ✅ Correct "Mastra 1.43" → 1.45 (3 occurrences). — _Per Q2._
2. ✅ Reframe repair seam: `experimental_repairToolCall` primary, `wrapLanguageModel` fallback; document
   the `ai`-not-installed + config-not-instance + interception-point blockers; rewrite Phase 0 spike and
   Risk item 1 accordingly. — _Per Q2._
3. ✅ Add explicit body cross-reference link to issue #295.

### Consider (Optional) — 2
1. 💡 Confirm the real home of develop/qa agent instructions before Phase 4 (per-agent files vs a shared
   baseline).
2. 💡 Prove the `PIPELINE_TOOLCALL_REPAIR=0` rollback path in Phase 5 evidence.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one keystone-seam correction, now fixed)
- Implementation Clarity: 9/10
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues. The single material risk
(repair-seam viability) is correctly de-risked by a Phase 0 spike, now with the right primary candidate and
explicit verification steps.

---

## Next Steps

1. Begin with Phase 0 — confirm Mastra 1.45 forwards `experimental_repairToolCall` before writing
   production wiring.
2. Build the type-strip-safe `repairToolCallArguments` util + spec (Phase 1).
3. Proceed through Phases 2–5; capture the clean dogfood `task.1` run as the acceptance proof.
4. Run via `/develop-task docs/tasks/task.57.pipeline-toolcall-repair-and-observability/`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-30
- **Review Depth:** Thorough
- **Task File:** docs/tasks/task.57.pipeline-toolcall-repair-and-observability/task.57.pipeline-toolcall-repair-and-observability.md
- **Sources Consulted:** src/mastra/agents/model-config.ts, src/mastra/pipeline/steps/finalise-step.ts,
  src/mastra/pipeline/agents/require-agent-object.ts, src/mastra/pipeline/tools/{skill-tools,skill-baseline,skill-ops}.ts,
  package.json, node_modules/@mastra/core (1.45.0) + @ai-sdk/* layout, docs/tasks/task-registry.md, GH issue #295
