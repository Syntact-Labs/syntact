---
type: review
review-ref: task.30.clarification-surfacing-core.md
review-number: 1
reviewed: 2026-06-24
---

# Task Review Report: Task 30 — Clarification Surfacing Core

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-06-24

**Reviewed:** 2026-06-24
**Review Depth:** Standard
**Task Status:** draft
**Overall Assessment:** GOOD

---

## Executive Summary

Task 30 is a well-scoped, accurately-grounded foundation task. Every cited source file and symbol was verified to exist and match the document — including the non-obvious detail that `decision: 'approve'` is a valid `approvalDecisionEnum` member (a common place a hand-written mapper would have guessed wrong). The "purely additive / no breaking changes" claim holds: nothing imports the new module yet. Three substantive issues were found and resolved through user decisions; all were design clarifications rather than factual errors.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applied fixes)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report (this file).

### Q2 — Free-text answer handling
- **Decision:** **Support free-text.** Widen `ClarificationSelection` to carry either an option `label` or free `text`; the mapper accepts free text as the answer string.
- **Impact:** Resolves a latent blocker for task.33 (skill bridge) and any human using AskUserQuestion's "Other" path. Task line 58 prose ("or free-text") and the implementation are now consistent.

### Q3 — Marker convention
- **Decision:** **`tracker:` prefix + register in `TRACKER_MARKERS`.** Use `'<!-- tracker:clarification-requested -->'`, added to `TRACKER_MARKERS` in `tracker-hooks.ts`.
- **Impact:** Marker is now consistent with every existing tracker marker and discoverable in the one registry the adapters reference. Mirrors how `APPROVAL_REQUEST_MARKER` tracks `TRACKER_MARKERS.approvalRequested`.

### Q4 — QA extra context
- **Decision:** **Render `point` / `gateVerdict` when present.** Widen `ClarificationsPayload` to include the optional QA fields; surface them under the heading. Correct the "identical envelope" wording to "shared subset".
- **Impact:** QA clarification comments now carry the source point and agent verdict — useful human context — and the doc no longer overstates payload symmetry.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References). Filename follows `task.{number}.{descriptive-name}.md`. Co-located plan present. No unfilled placeholders.

**Tracker linkage:** No `github_issue` / `jira_key` in frontmatter — this task series (30–33) is untracked. Not flagged for remote sync during this review (foundation task in an untracked series); link via `/sync-*-task` if/when the series is registered.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Verified against live code:

| Claim | Source | Verdict |
|---|---|---|
| `clarificationSchema = { question, header (≤12 chars), options[2–4]{label,description} }` | `agents/develop-story/clarification.ts:19` | ✅ exact (header is `z.string()` with ≤12 in `.describe`, not enforced) |
| `renderApprovalRequestComment` + `APPROVAL_REQUEST_MARKER` JSON-dump in `<details>` | `gates/approval-transport.ts:24,38` | ✅ exact |
| `buildReviewClarificationsPayload` + `reviewClarificationsResumeSchema` + `extractAnswers` | `gates/payloads/review-clarifications-payload.ts` | ✅ exact |
| `buildQaClarificationsPayload` + `qaClarificationsResumeSchema` (+ optional `waiver`) | `gates/payloads/qa-clarifications-payload.ts` | ✅ exact |
| `decision: 'approve'` valid for both resume schemas | `gates/approval-decision.ts:18` (`approvalDecisionEnum`) + payload specs | ✅ verified — **not** a guessed value |
| New module does not exist yet | filesystem | ✅ confirmed |
| Purely additive / no breaking changes | no importers | ✅ confirmed |

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are specific (exact file paths, concrete function signatures, code skeletons in the plan). Risk levels assigned. The plan now also flags a strip-types caveat for importing `tracker-hooks.ts` into the pure module (verify it's `@mastra/core`-free, else duplicate the literal as `APPROVAL_REQUEST_MARKER` already does).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

Issues found and resolved:

### Important
1. **Free-text dropped (Q2).** Overview line 58 promised "or free-text" but the mapper threw on any non-option label and `ClarificationSelection = { label: string }` couldn't carry free text. → mapper + type widened; spec case added.
2. **Marker namespace (Q3).** Plan proposed `syntact:` prefix, diverging from the `tracker:` convention and the `TRACKER_MARKERS` registry. → switched to `tracker:clarification-requested`, registered; `tracker-hooks.ts` added to Modified Files and rollback.
3. **"Identical envelope" inaccuracy (Q4).** QA payload carries extra `point` (always) + `gateVerdict` (optional). → wording corrected to "shared subset"; type + renderer updated to surface QA context.

### Optional
4. **Payload typing.** `build*Payload` return `Record<string, unknown>` and `pendingApproval.payload` is `unknown`; the hand-written `ClarificationsPayload` doesn't connect to them. → plan/doc now call for parsing the payload before rendering rather than blind-casting.
5. **Signature in deliverables.** Key Deliverables listed `mapClarificationsToResume(batches, selections)` (2 args) vs the 3-arg impl. → corrected to include `resumeSchema`.
6. **Heading-level mismatch.** Task body said `### {header}`, plan said `#### {header}`. → task body aligned to `####`.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk register expanded with a new entry (free-text answer rejection — Medium/Medium, now mitigated). Rollback updated to include reverting the single `TRACKER_MARKERS` line. Both helpers remain pure/synchronous/sandbox-free per the performance criteria.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3 (all applied)
1. Support free-text answers in `mapClarificationsToResume` + `ClarificationSelection`. — _Q2_
2. Use `tracker:`-namespaced marker registered in `TRACKER_MARKERS`. — _Q3_
3. Correct "identical envelope" wording; surface QA `point`/`gateVerdict`. — _Q4_

### Consider (Optional) — 3 (all applied)
4. Parse the `unknown` payload before rendering rather than casting.
5. Fix the 2-arg vs 3-arg signature in Key Deliverables.
6. Align `###` vs `####` header level.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10
- Consistency: 9/10 (post-fix)
- Risk Management: 9/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT.** No critical issues; all important and optional items applied to the task doc and plan. Only open verification deferred to implementation: confirm `tracker-hooks.ts` is strip-types-safe before importing it into the pure module (fallback documented).

---

## Next Steps

1. Implement Phase 1–3 per the (now-corrected) plan; keep the module `@mastra/core`-free.
2. Confirm the `tracker-hooks.ts` import is strip-types-safe, or duplicate the marker literal (as `APPROVAL_REQUEST_MARKER` does).
3. Run `npm run typecheck && npm run lint && npm test`.
4. Proceed to task.31–33, which import this module.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-24
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.30.clarification-surfacing-core/task.30.clarification-surfacing-core.md
- **Source Files Consulted:** `clarification.ts`, `approval-transport.ts`, `approval-decision.ts`, `review-clarifications-payload.ts`, `qa-clarifications-payload.ts`, `tracker-hooks.ts`, tracker adapters, payload specs
