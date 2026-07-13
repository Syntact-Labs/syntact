# Task Review Report: Task 95 — Fix develop-TASK finalise NFR branch-3 parse mismatch

**Reviewed:** 2026-07-09
**Review Depth:** Standard (source-verified)
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 3 actionable recommendations implemented — 2026-07-09

---

## Executive Summary

Task 95 is a well-constructed, capture-first diagnostic task that succeeds task.94's observability work.
Its central technical claim and both ranked candidate mechanisms were verified against source and hold up
exactly as written — no hallucinations. The findings were structural: a missing tracker link, absent
formal template sections, and one fix-scope clarification.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both fixed)
**Optional Improvements:** 1 💡 (fixed)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Tracker sync (`github_issue: null`)
- **Decision:** Sync to GitHub.
- **Impact:** Issue [#385](https://github.com/Gamaroff/syntact/issues/385) created, added to project
  board 2 (Priority P2), `github_issue: 385` written to frontmatter, body cross-reference link added.

### Q3 — Missing formal template sections
- **Decision:** Add lightweight sections.
- **Impact:** Added Implementation Plan (two-phase: capture / contingent fix), Testing Strategy, Risk
  Assessment, Rollback Plan, and Progress Tracking (SC1–SC4 + skill-doc reconciliation). Diagnostic
  analysis preserved intact.

### Q4 — SC2 fix scope
- **Decision:** Keep SC2 narrow.
- **Impact:** Implementation Plan Phase 2 records that a source-level `qaGateSchema` re-validation of
  `out.gate` is explicitly **deferred** to a separate task if candidate A confirms; this task stays on the
  NFR parse/serialize path per the advisory-only non-goal.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND → FIXED

- **Important (fixed):** `github_issue: null` — GitHub-tracked project. Created + linked #385.
- **Important (fixed):** Missing Implementation Plan, Testing Strategy, Risk Assessment, Rollback Plan,
  Progress Tracking. Added as lightweight sections per Q3.
- **OKF frontmatter:** `type: task` ✓, `description` ✓ (rich), `tags` list ✓, `status: planned` ✓ (valid
  registry vocabulary), `created`/`updated` ✓. Conformant.
- **Filename:** `task.95.finalise-task-nfr-parse-mismatch.md` ✓ (dots as separators, hyphens in name).

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every load-bearing claim was verified against source on branch `develop`:

- **Candidate A (raw-status write + enum-only parser):** CONFIRMED structurally.
  `serializeGateYaml` (`src/mastra/agents/shared/qa-gate-output.ts:306`) writes
  `status: ${n.status}` with **no** enum re-check; `NFR_DOMAIN_RE`
  (`src/mastra/pipeline/steps/finalise-deterministic.ts:76`) matches only `(PASS|CONCERNS|FAIL)`. The gate
  reaches serialization as `out.gate` from `generateStructured(... jsonStructuredOutput(...))`
  (`qa-loop-body-step.ts:1149–1177`) with **no** post-hoc `qaGateSchema` re-validation — so a non-enum
  status leaked by the DeepSeek warn-fallback (per the `deepseek-structured-output-fence` memo) would
  serialize to a line the parser silently drops, yielding `nfr_validation: undefined`. Mechanism is real.
- **Candidate B (skill-doc inconsistency):** CONFIRMED. `qa-gate/SKILL.md:175` (and `qa-story:1187`,
  `qa-task:475`) show a **multi-line nested** `nfr_validation:` template that `NFR_DOMAIN_RE` (single
  physical line, `{ status: …, notes: "…" }`) cannot parse; only `qa-gate/SKILL.md:505` shows the
  single-line flow. Verified latent inconsistency; correctly hedged as "not proven as the autonomous-path
  cause."
- **Candidate C (parser gap):** appropriately ranked least likely and kept open pending bytes.
- **Cross-references:** `qa-loop-body-step.ts:365` (`createQaLoopBodyStep`, both kinds) and `:237`
  (gate write via `serializeGateYaml`) accurate. Both kinds route through `qaStoryAgent` — confirmed.
  Source report `docs/testing/dogfood-run-2026-07-09-run2.md` exists.

*Nit (not flagged):* the doc references `qa-loop-body-step.ts` by basename; the actual path is
`src/mastra/pipeline/loops/` (the doc's `steps/` mention in prose applies to `finalise-deterministic.ts`,
which is correct). No action needed.

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fix)

The task was intentionally capture-first — the fix cannot be fully specified until Phase 1 pins the cause.
Added a two-phase plan that names the likely files per branch and preserves the contingency. Appropriate
for a diagnostic task; a developer can now start Phase 1 without guesswork.

## 4. Consistency & Completeness

**Status:** CONSISTENT

- SC1–SC4 are measurable and map cleanly to the new Progress Tracking checkboxes.
- Non-goals (advisory-only, no story-path change, no dogfood source hand-edit) are clear and reflected in
  Risk Assessment and the narrowed SC2.
- The Capture recipe pre-rules-out three dead-ends (pre-finalise fixture reset, opaque LibSQL snapshot,
  fresh-run-only resume) — unusually strong for a task at this stage.

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (added)

Low risk: advisory-only, gate-authoritative acceptance unchanged; change confined to parser and/or
serializer plus a co-located spec; trivial commit revert, no migration or persisted-state impact. The
primary residual risk (parser over-broadening) is mitigated by the narrow SC2 and the story-path
correctness assertion.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2 (both applied)
1. Link a GitHub issue — **done, #385.**
2. Add formal template sections (Implementation Plan / Testing / Risk / Rollback / Progress) — **done.**

### Consider (Optional) — 1 (applied)
1. Record the SC2 scope boundary (source-level re-validation deferred) in the plan — **done.**

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 9/10 (was 6 — sections + tracker added)
- Technical Accuracy: 10/10 (all claims source-verified, zero hallucinations)
- Implementation Clarity: 8/10 (Phase 2 rightly contingent on capture)
- Consistency: 10/10
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the capture-first plan is sound and
every downstream fix branch is scoped.

---

## Next Steps

1. Run Phase 1 capture: `npm run dogfood:cycle -- --kind task --keep-branches` (to completion).
2. Diff the committed `task.1.gate.1.*.yml` `nfr_validation:` block against `NFR_DOMAIN_RE`; pin cause (SC1).
3. Apply the branch-appropriate fix (SC2) + add the task-named-gate round-trip regression (SC3).
4. Re-run `--kind task` to confirm `nfr:PASS`, branch-3 warning absent (SC4).

> **Status note:** left at `planned` — this project's `registry-sync.ts` vocabulary is
> planned/in progress/accepted/cancelled/deferred; the generic "Ready for Development" status is invalid
> here and would break `sync-registry --check`.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-07-09
- **Review Depth:** Standard (source-verified)
- **Task File:** `docs/tasks/task.95.finalise-task-nfr-parse-mismatch/task.95.finalise-task-nfr-parse-mismatch.md`
- **Source Consulted:** `qa-gate-output.ts`, `finalise-deterministic.ts`, `qa-loop-body-step.ts`,
  `.agents/skills/{qa-gate,qa-story,qa-task}/SKILL.md`, run-2 dogfood report
