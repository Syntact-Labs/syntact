---
type: review
task-ref: task.9.scorers-evals-production-agents.md
review-number: 1
reviewed: 2026-06-17
review-depth: standard
---

# Task Review Report: Task 9 — Scorers and evals on production pipeline agents

**Reviewed:** 2026-06-17
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 4 Important recommendations implemented — 2026-06-17

---

## Executive Summary

Task 9 is a well-structured, architecturally sound, observer-only task that puts the repo's
dormant scorer/eval infrastructure to work. The companion plan is detailed and correctly
front-loads a blocking Mastra API-verification gate. The design (live sampling + offline
agreement harness + aggregate report) is coherent and ADR 0001-compliant. The issues found are
almost entirely **stale factual decorations** (line numbers, file/dataset counts) plus **one
substantive technical-accuracy gap**: the gate object's decision field is named `gate` (not
`decision`) and carries a fourth enum value, `WAIVED`, that the scorer logic does not handle.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (after applying the factual + WAIVED fixes below)

---

## User Decisions & Clarifications

### Q1 — WAIVED gate handling (Technical)
**Decision:** Score WAIVED as N/A (scorer abstains/returns null for WAIVED gates).
**Impact:** `gate-consistency-scorer` and its `scoreGateConsistency` helper must branch on
WAIVED first and return `null`/abstain so human-override gates don't pollute averages. Plan
Phase 1 logic and the gate-consistency spec must add an explicit WAIVED case.

### Q2 — Output format (Process)
**Decision:** Comprehensive report. (This file.)

### Q3 — Branch base (Process)
**Decision:** Branch from `develop`. Review artifacts written on
`feature/task.9.scorers-evals-production-agents`.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background, Scope, Breaking
Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk
Assessment, Rollback Plan, QA Artifacts, Next Steps). Filename follows
`task.9.<descriptive-name>.md` convention. Frontmatter complete: `status`, `priority`,
`estimated_effort_hours: 16`, `risk_level`, `github_issue: 160`. Body cross-reference link
to `#160` present and correct. Companion plan file present and well-linked. No unfilled
placeholders/TBDs.

### Issues
- **Optional:** `epic: null` is explicit — fine for a standalone task; no action needed.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (no invented libraries/APIs — every referenced primitive exists)

All cited technologies are real and version-pinned (`@mastra/core ^1.38.0`,
`@mastra/evals ^1.2.4`, LibSQL, DuckDB — all documented in `tech-stack.md`). The problems are
drift between the document's baked-in numbers/names and the current tree.

### Important

- **Wrong gate decision field name + missing WAIVED enum value** *(substantive)*
  - **Location:** §3 (Current architecture → qa-story-agent), §6 Phase 1, plan Phase 1
    "gate-consistency-scorer".
  - **Issue:** The doc describes the gate object as `{ decision: PASS|CONCERNS|FAIL,
    top_issues: [{ severity }] }`. The actual schema (`qa-gate-output.ts`) names the field
    **`gate`** with enum **`PASS | CONCERNS | FAIL | WAIVED`** (severity is lowercase
    `low|medium|high`). The scorer logic enumerates only three values; a WAIVED gate falls
    through undefined.
  - **Recommendation:** Rename `decision` → `gate` in prose; add the WAIVED case per Q1
    (scorer abstains / returns null for WAIVED). The plan's "read the real fields first" hedge
    stays, but the canonical field name and the 4-value enum should be correct in the doc.

- **Stale line-number citations**
  - **Location:** §3 ("`index.ts:49`", "`index.ts:57-88`"), plan "Key Patterns" (`index.ts:49`,
    `index.ts:57-88`).
  - **Issue:** Scorer registration is at **`index.ts:69`**; store config spans
    **`index.ts:77-88`**. Registration is `scorers: { ...referenceScorers, answerRelevancyScorer }`
    — `weatherScorer` is contributed via the `referenceScorers` spread, not a bare entry.
  - **Recommendation:** Update line refs to `:69` / `:77-88`; note the `referenceScorers` spread
    so the developer adds the two new scorers in the right place.

- **Wrong agent count**
  - **Location:** §2 problem 1 ("all 13 develop-story agents"), §3 ("13 agents").
  - **Issue:** `src/mastra/agents/develop-story/` contains **12** agent files.
  - **Recommendation:** 13 → 12.

- **Stale dataset counts (and dependent cost estimate)**
  - **Location:** §1, §2 problem 2, §3 Datasets, §8 Testing (Performance), Risk 2.
  - **Issue:** Actual counts are **126** `*.review.*.md` and **82** `*.gate.*.yml` (doc says 99 /
    65). The "~165 artifacts" cost figure (99+65) is now ~208 (126+82).
  - **Recommendation:** Update counts to 126 / 82 and the cost line to "~208". Per the project's
    docs-decay pattern, soften to approximate ("~125 review / ~80 gate, verify at run time") so
    the next pass doesn't re-flag — these counts grow with every completed story.

### Optional
- **`answer-relevancy-scorer` import path** is cited as `@mastra/evals/scorers/prebuilt` — confirmed
  correct against the existing file. No change; the Phase 0 verification gate already covers
  re-confirming it.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Phases are concrete, dependency-ordered, risk-tagged, and map 1:1 to the Files Summary. The
blocking Phase 0 / Phase 1 API-verification gate (via `/mastra` + Context7) is exactly right
given the Mastra scorer/eval API churn — this is the task's strongest feature. File paths are
specific and (apart from the line numbers above) accurate. The pure-helper / strip-types testing
strategy is correct and consistent with the repo's known test-runner constraints.

### Issues
- **Important (folded into §2):** Phase 1 gate-consistency logic must add the WAIVED branch (Q1).
- **Optional:** Plan Phase 3 says "check `package.json` for an existing YAML dep … else add
  `yaml`." Confirmed: **no** YAML dep is currently declared. The developer will add one — fine as
  written, just noting the "else" branch is the live path.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, Implementation Plan, Files Summary, and Success Criteria are mutually
consistent. The Mermaid data-flow diagram accurately depicts the three deliverables and the
"scores persisted → store" relationship; diagram type (flowchart) suits the branching/flow
content. Testing Strategy correctly separates per-PR unit tests (pure helpers) from
secret-gated nightly integration (`npm run eval`), aligned with the task.6 harness precedent.
Success criteria are measurable. The (incorrect) counts are at least applied *consistently*
across all sections — fixing them is a global find-replace.

Scope is appropriately bounded for one task (5 new files + 3 additive agent edits + registration
+ scripts/docs). Not oversized; no split recommended.

### Issues
- None beyond the count corrections already listed.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk register is thorough and honest: stale Mastra API (mitigated by the blocking verification
gate), eval cost/flakiness (mitigated by `--limit`/sampling + nightly-only), and the
review-prose label-extraction fuzziness (mitigated by starting on the structured gate path).
Rollback is realistic — scorers are additive observers, so removal restores exact prior
behaviour; the eval scripts are standalone. ADR 0001 (observer-only) is correctly invoked as
the governing invariant and verified to exist and support the claim.

### Issues
- **Optional:** Risk 2's "~165 artifacts" cost figure inherits the stale count (→ ~208). Already
  covered in §2.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None. No blocking issues._

### Should Fix (Important) — 4
1. Rename gate field `decision` → `gate` and add the WAIVED enum value; encode WAIVED-as-N/A in
   the gate-consistency scorer logic + spec (per Q1). _[task body §3/§6 + plan Phase 1]_
2. Correct line-number citations: `index.ts:49` → `:69`, `:57-88` → `:77-88`; note the
   `referenceScorers` spread. _[task §3 + plan Key Patterns]_
3. Correct agent count 13 → 12. _[task §2, §3]_
4. Correct dataset counts (99→126, 65→82) and the "~165" cost figure (→ ~208); soften to
   approximate, verify-at-run-time wording. _[task §1, §2, §3, §8, Risk 2]_

### Consider (Optional) — 2
1. Add the new `src/mastra/evals/` directory to `source-tree.md` once landed (descriptive doc;
   not a blocker).
2. Keep the Phase 0 verification gate as the single source of truth for exact Mastra API shapes
   (sampling-rate field, `runEvals` data-item shape) — these are confirmed unverified in-doc by
   design.

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 6/10
- Implementation Clarity: 9/10
- Consistency: 8/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero critical issues. The Important
fixes are factual corrections and one enum addition, all applied below; none change the design.

**Justification:** The architecture, scope, and plan are sound and verified against ADR 0001,
the remediation plan (F11), and the task.1/task.8 precedents. Remaining issues are documentation
drift plus one schema-name correction, all low-effort and now addressed.

---

## Next Steps

Task is ready for implementation once the fixes below are applied. Develop with:
`/develop-task docs/tasks/task.9.scorers-evals-production-agents/task.9.scorers-evals-production-agents.md`

The blocking Phase 0 Mastra API-verification gate must be honoured before any scorer/eval code is
written.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-17
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.9.scorers-evals-production-agents/task.9.scorers-evals-production-agents.md
- **Architecture Docs Consulted:** ADR 0001 (pipeline lifecycle & side-effect ownership),
  pipeline-review-remediation-plan.md (F11), tech-stack.md, source-tree.md, task.1, task.8
- **Pre-pass:** 2 parallel Explore agents (codebase scan + architecture alignment)
</content>
</invoke>
