---
id: task.98.review.1
title: "Review Report: QA-loop early-accept hysteresis + cross-cycle decision ledger"
type: review
task-ref: task.98.qa-loop-early-accept-decision-ledger.md
reviewed: 2026-07-10
review_depth: standard
---

# Task Review Report: Task 98 — QA-loop early-accept + decision ledger

> **Implementation Status**: ✅ All 4 recommendations (I1 + O1–O3) implemented in the task doc and
> co-located plan — 2026-07-10

**Reviewed:** 2026-07-10
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Task 98 is an exceptionally well-authored, evidence-driven task. Every anchor line reference in the
task and its co-located plan was verified against `develop` @ `9434dba` and found accurate; the
GitHub issue (#392) exists and matches; scope, risk, rollback, and success criteria are complete and
measurable. The findings below are refinements, not blockers — one escape-hatch design gap (the plan
references a run-level state field no phase creates), one render-path omission, one task↔plan
inconsistency on `terminalGateReason`, and one stale bookkeeping claim.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applying the escape-hatch scope fix)

---

## User Decisions & Clarifications

### Q1 — Early-accept scope (QA-weakening tension, Risk R1)
- **Decision:** **Accept all lows (as written).** `isQaGateEarlyAccept` stays PASS ∧ non-empty ∧
  all-low, without task.58's non-dev-owned / non-code-edit carve-out.
- **Impact:** Predicate design is confirmed correct as specified — no change to Phase 1. The
  trigger-run cycle-1 gate (2× LOW) exits at cycle 1 as intended. R1 remains mitigated by
  CR-blocking (drives FAIL before the check), deterministic gates never yielding PASS, advisory
  recording, and the per-doc escape hatch. The forward-fix note already contemplates tightening to
  non-dev-owned later if evidence warrants — that stays a documented future option, not this task.

### Q2 — Escape-hatch sourcing
- **Decision:** **Full `code_review_blocking` mirror** — add a run-level `qaEarlyAccept` state field
  to `pipeline-state.ts` (parity with `codeReviewBlocking` at L292), alongside per-doc frontmatter
  and dod-json.
- **Impact:** Resolves finding I1. The task doc must be updated so `pipeline-state.ts` gains **two**
  fields (`qaEarlyAccept` + `qaDecisionLedger`), not one. Phase 2, Phase 3, Files Summary, and the
  Migration success criteria need this addition. The plan's Step-5a snippet (`state.qaEarlyAccept ??
  true`) then works as written.

### Q3 — Output format
- **Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

- OKF frontmatter: `type: task` present ✓, `description` present (rich) ✓, `tags` is a YAML list ✓,
  `github_issue: 392` ✓. No placeholders / TBD markers.
- All required sections present: Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback
  Plan, Progress Tracking, QA Artifacts.
- Filename convention `task.98.{descriptive-name}.md` with dots-as-separators ✓; co-located plan ✓.
- Body cross-reference link `[#392]` matches frontmatter `github_issue: 392` ✓.

No issues.

---

## 2. Technical Accuracy

**Status:** ACCURATE — **Hallucinations Detected: 0**

Every claimed anchor was verified against `develop` @ `9434dba`:

| Claim | Cited | Verified |
|---|---|---|
| Step 5 `isQaGateExit` exit block | L1354–1370 | L1354 ✓ (block ends 1370, Step 5b follows) |
| CR-blocking drives `gate.gate='FAIL'` before exit | L1219–1232 | L1231 `gate.gate = 'FAIL'` ✓ |
| Escape-hatch resolver precedent | L1212–1215 | L1212 `resolveCodeReviewPolicy`, L1214 `readCodeReviewBlockingFrontmatter` ✓ |
| Preamble builder | L1099–1146 | L1099 init, L1146 CR-context prepend ✓ |
| Judge `temperature: 0` (task.87) | L1189 | L1189 `modelSettings: { temperature: 0 }` ✓ |
| `generateStructuredResilient` (task.96) | Step 3 | L1172 ✓ |
| `createQaLoopBodyStep(qa, qaFix)` shared body | L369 / factory L131 | L369 def, L131 instantiation ✓ |
| `priorQaFixFilesModified` cross-cycle precedent | state L298 | L298 ✓ |
| `qaCycleCount` state | L184 | L184 ✓ |
| `codeReviewBlocking` state (mirror target) | — | L292 ✓ |
| Three continue paths (5b / 6 / 12) | ~L1391 / fall-through / ~L1650 | 5b L1391, Step-12 L1650 ✓ |

The `qa-loop-check.ts` zero-import / strip-types constraint and the existing predicate-doc style the
new predicate must mirror were both confirmed by reading the file. No invented APIs, paths, or
patterns.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (minor)

### Important

**I1 — Escape hatch references a run-level state field no phase creates.**
- **Location:** Plan Phase 2 snippet (`state.qaEarlyAccept ?? true`); task Phase 3 / Files Summary
  list only `qaDecisionLedger` for `pipeline-state.ts`.
- **Issue:** A full `code_review_blocking` mirror (per Q2 decision) needs a run-level `qaEarlyAccept`
  field in `pipeline-state.ts` (like `codeReviewBlocking` at L292). As written, the plan's snippet
  would not typecheck (`state.qaEarlyAccept` is not on the schema).
- **Resolution (per Q2):** add `qaEarlyAccept` to the state schema and reflect it in Phase 2, Phase 3,
  Files Summary, and the Migration success criteria.

### Optional

**O1 — `appendQaCycleLog` render path omitted.**
- **Location:** Plan Phase 2 note ("extend its type with `'early-accept'`"); function at L202–214.
- **Issue:** The `historyRow` uses `action === 'exit' ? 'exit' : 'fix applied'` (L212). Adding
  `'early-accept'` to the union without touching the ternary renders an early-accept cycle as **"fix
  applied"** in the report history — misleading, since no fix ran. The plan extends the *type* but not
  the *render*.
- **Fix:** update the ternary to surface `early-accept` distinctly (e.g. `action === 'exit' ? 'exit'
  : action === 'early-accept' ? 'early-accept' : 'fix applied'`). Add this to the Phase 2 checklist.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (minor)

### Optional

**O2 — `terminalGateReason` intent: task says "distinct", plan reuses `distilGateReason`.**
- **Location:** Task Target Architecture ("a distinct `terminalGateReason` note") and Phase 2
  ("...`terminalGateReason`") vs plan Step-5a snippet
  `terminalGateReason: distilGateReason(gate, isNonActionableConcerns(gate))`.
- **Issue:** For a PASS gate, `isNonActionableConcerns(gate)` is `false` (it returns early on
  `gate !== 'CONCERNS'`), so `distilGateReason` yields the ordinary PASS reason — **not** a distinct
  early-accept marker. Only the stage-event `detail` string carries `early-accept`. This weakens
  run-outcome legibility (relevant given the known finalise "halted-with-all-PASS advisory noise").
- **Fix:** reconcile toward the task's stated intent — emit a distinct terminal reason for
  early-accept (e.g. an `early-accept-low-residuals` reason string, or a `distilGateReason` branch),
  so `run-outcome.ts` / finalise can name the cause. Decide during Phase 2; either update the plan
  snippet or relax the task wording — currently they disagree.

**O3 — "Next Available Task Number 97 → 99" is already satisfied.**
- **Location:** Task Success Criteria (Migration) + Files Summary + plan Phase 4 all say "correct the
  stale 'Next Available Task Number' (97 → 99)".
- **Issue:** The working-tree `docs/tasks/task-registry.md` already reads **99** (confirmed). The
  "97 → 99" correction is stale — it was true when the task was drafted but has since been applied.
- **Fix:** soften to "verify Next Available Task Number is 99 (already applied in working tree) and
  add the task.98 row". Blindly re-applying "97 → 99" is a no-op at best. Also note the pre-existing
  `sync-registry` CI red (task.93 1-cell drift, per project memory) is unrelated and out of scope.

### Positive consistency notes
- Files Summary matches the phase file lists (modulo I1's missing `qaEarlyAccept`).
- Testing Strategy covers the predicate truth table, archived-gate replays, CR-interplay, escape
  hatch, and ledger resume — good traceability to Success Criteria.
- The "parity is automatic" claim for the task pipeline is **correct**: the preamble is built inside
  the shared `createQaLoopBodyStep` body (L369, one instantiation per kind at factory L131), so
  rendering into `qaStoryPromptPreamble` reaches both `qaStoryAgent` and `qaTaskAgent`. Task Phase 3's
  "verify preamble path is shared/mirrored" is satisfied by construction; keep the one task-path
  harness assertion.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (strong)

- R1 (QA-weakening via mislabeled low) — mitigations are real and verified: CR-blocking drives FAIL
  at L1231 *before* the exit check, deterministic gates never yield PASS, residuals recorded as
  advisory, per-doc escape hatch. Per Q1, the broad "all lows" scope is accepted with these
  mitigations; the forward-fix tightening path is documented.
- R2 (ledger rubber-stamping) — mitigation is the scoped instruction ("only aspects untouched by the
  latest diff are settled; latest diff fully in scope") plus the existing `priorQaFixFilesModified`
  scoped re-review. Fixture asserting cycle-4-style CR findings still gate is the right guard.
- R3 (resume-path regressions) — the plan's decision NOT to add a `resumeData === undefined` guard to
  Step 5a is **correct and well-reasoned**: Step 5 (`isQaGateExit`) has no such guard and a granted
  WAIVED exits through it on resume, so Step 5a must mirror Step 5, not the task.83 Step-5b re-eval
  guard (different semantics). Verified against L1354 (no guard) vs L1388 (`resumeData === undefined`).
- Rollback is genuinely additive (per-doc flag flip needs no deploy; `git revert` has no data
  migration; predicate is inert if unwired). Triggers are concrete.

No issues.

---

## Summary of Recommendations

### Must Fix (Important) — 1
1. **I1** — Add a run-level `qaEarlyAccept` field to `pipeline-state.ts` and thread it through Phase 2,
   Phase 3, Files Summary, and the Migration success criteria (per Q2: full `code_review_blocking`
   mirror). Without it the plan's Step-5a snippet does not typecheck.

### Should Fix (Optional) — 3
1. **O1** — Update the `appendQaCycleLog` render ternary (L212) so `'early-accept'` shows distinctly,
   not as "fix applied"; add to the Phase 2 checklist.
2. **O2** — Reconcile the `terminalGateReason` for early-accept: the task promises a *distinct* note
   but the plan reuses `distilGateReason` (yields the plain PASS reason). Emit a distinct reason.
3. **O3** — Soften the registry item from "correct 97 → 99" (already applied) to "verify 99 + add the
   task.98 row".

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10 (I1 escape-hatch field gap; O1 render omission)
- Consistency: 8/10 (O2 task↔plan `terminalGateReason`; O3 stale registry claim)
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — after applying I1 (and ideally O1–O3). No critical
issues; the plan's line references are unusually accurate and the risk/rollback design is sound.

---

## Next Steps

1. Apply the I1 escape-hatch scope fix to the task doc (add `qaEarlyAccept` state field across
   Phase 2/3, Files Summary, Migration criteria).
2. Apply O1–O3 doc refinements.
3. Proceed to `/develop-task` (or `/develop`) — the plan is a faithful, executable guide.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standalone)
- **Review Date:** 2026-07-10
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.98.qa-loop-early-accept-decision-ledger/task.98.qa-loop-early-accept-decision-ledger.md`
- **Sources Consulted:** `qa-loop-check.ts`, `qa-loop-body-step.ts`, `pipeline-state.ts`,
  `create-develop-pipeline.ts`, `task-registry.md`, GitHub issue #392
</content>
</invoke>
