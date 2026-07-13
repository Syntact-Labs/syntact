---
id: task.56.review.1
title: "Review Report: Task 56 — Deterministic Format Gate"
type: review
task-ref: task.56.deterministic-format-gate.md
reviewed: 2026-06-29
review-depth: standard
---

# Task Review Report: Task 56 — Deterministic Format Gate

**Reviewed:** 2026-06-29
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All review recommendations implemented — 2026-06-29

---

## Executive Summary

Task 56 is a tightly-scoped, well-grounded plan to add a self-healing Format Gate to the QA loop as a
structural twin of the existing Lint Gate (task.34). Almost every technical reference checks out against
the live codebase. The one material issue was in the plan's Phase 2/3 code sketches, which imported and
called `detectFormatter` with the wrong shape (treated as exported + synchronous + `cwd/config` arg +
`null` return). That has been corrected. The remaining items are low-severity verification notes.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (resolved)
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Question Point — Output & Technical

**Q1: Output format?**
- **User Decision:** Comprehensive report (this file).
- **Impact:** Full report saved; review runs on `feature/task.56.deterministic-format-gate`.

**Q2: How to reconcile the `detectFormatter` import/call mismatch in the plan sketches?**
- **User Decision:** Fix plan sketches — export `detectFormatter`, `await` it with the injected runner,
  map `'none'` → SKIP, and type `extractFormatCommands` for `FormatterKind`.
- **Impact:** Plan + task documents edited (see "Changes Made"); `format-artifacts.ts` promoted to a
  *modified* file (one-line export).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Overview, Motivation (problems + benefits), Technical Background
(current vs target + decision flow), Scope (in/out), Breaking Changes, Implementation Plan (4 phases),
Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan.

- Filename convention `task.56.deterministic-format-gate.md` ✅ (dots structural, hyphens in name).
- OKF frontmatter: `type: task` ✅, `description` ✅, `tags` is a YAML list ✅, `github_issue: 293` ✅,
  `estimated_effort_hours: 8` ✅.
- Tracker linkage verified: issue **#293** exists, OPEN, title matches; body cross-reference link
  `[#293](…/issues/293)` is consistent with frontmatter. ✅
- No unfilled placeholders / TBD markers found.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (1 Important — resolved)
**Hallucinations Detected:** 0

Verified-accurate references (all confirmed against the tree):

| Claim | Verified |
|---|---|
| `gates/lint-gate.ts` precedent — `LintGateVerdictSchema`, `LintRunner`, `MAX_OUTPUT_CHARS=4000`, `buildGateFromLintVerdict` | ✅ |
| `QaGate` type-only import `'../../agents/shared/qa-gate-output.ts'` | ✅ (matches lint-gate.ts; file exists) |
| `runRepoCommand` at `workspace/sandbox.ts:56` | ✅ |
| `buildQaFixInstructions` at `instruction-templates.ts:336` (plan says 336–391) | ✅ |
| Lint Gate wiring ~L773 + `skipJudge` synthesis path in `qa-loop-body-step.ts` | ✅ |
| `runStaticGate` / `runTestRunnerGate` / `runLintGate` gate stack | ✅ |
| `failOnLint` resolution via `resolveLintPolicy(state.workItemDod, …)` | ✅ (helper exists) |
| `format-gate.ts` does not yet exist | ✅ (confirms the "no format gate" motivation) |

### Important (resolved)

- **`detectFormatter` shape mismatch.** The plan's Phase 2 import (`import { detectFormatter }`) and
  Phase 3 call (`detectFormatter(/* cwd/config */)`, synchronous) did not match reality:
  - `detectFormatter` is **internal** (not exported) in `format-artifacts.ts:107`.
  - It is **async**: `detectFormatter(run: ArtifactFormatRunner): Promise<FormatterKind>`.
  - It takes an **injected runner**, not `cwd/config`.
  - It returns `FormatterKind = 'prettier' | 'biome' | 'none'` — **`'none'`, not `null`**, while
    `extractFormatCommands` was typed `detected: '…' | null`.
  - **Evidence:** `grep export` on `format-artifacts.ts` shows no export of `detectFormatter`; signature
    at `:107`; sole call site `:172` uses `await detectFormatter(run)`; type at `:30`.
  - **Resolution (per Q2):** plan sketches corrected to `await detectFormatter(fmtRunner)`, signature
    typed `FormatterKind`, `'none'` → SKIP; task Phase 2 + Files Summary now require **exporting**
    `detectFormatter` (one-line change) and list `format-artifacts.ts` as modified.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Four phases are concrete and checkbox-driven, with explicit file paths, the precedent module to copy
(`lint-gate.ts`), and the exact wiring location (after the Lint Gate, before the LLM judge). The
self-heal commit-scope risk is called out with a named mitigation (task.18 allowlist / task.51
`formatGeneratedArtifacts`, exclude the work-item dir). Phase risk levels are appropriate (Phase 3 =
Medium for the commit-scope interaction; others Low).

### Optional

- 💡 **`failOnFormat` resolver path.** The plan says "mirror `failOnLint` resolution"; the live mechanism
  is the `resolveLintPolicy(state.workItemDod, …)` helper (no `resolveFormatPolicy` exists). Implementer
  should add a sibling resolver or an inline `dod-json.failOnFormat ?? false` read — the plan's guidance
  ("grep `failOnLint` … add a sibling lookup, default false") is directionally correct but understates
  that a helper, not a raw field read, is the current shape.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary now matches the phases (format-artifacts.ts reconciled).
- Testing Strategy maps cleanly to Success Criteria: unit specs for PASS/SKIP/HEALED/FAIL via an injected
  fake runner, resolver fixtures, `buildGateFromFormatVerdict` shape, plus a QA-loop wiring spec for the
  HEALED stage-scope and the `failOnFormat` skip-judge path.
- Mermaid decision flow is syntactically valid and matches the prose target architecture
  (SKIP / PASS / HEALED / FAIL + advisory-vs-`failOnFormat` branch).

### Optional

- 💡 **Biome check-command semantics.** The resolver fallback uses `['npx','biome','format','.']` as the
  *check*. Confirm during implementation that bare `biome format .` (no `--write`) exits non-zero on
  unformatted input in the target biome version; if not, the check leg needs `--check`/CI semantics.
  Low impact — prettier path is the dogfood `task.1` case and is correct (`--check`).
- 💡 **`STY-` vs `FMT-` issue id.** The doc waffles between `STY-${cycleNum}` and `FMT-`. Pick one for
  `buildGateFromFormatVerdict` to keep grep-ability; the task already notes `STY-`/non-NFR prefix bands
  fine via severity. Cosmetic.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Both Medium risks (self-heal commit-scope leakage; `format:write` non-convergence) have concrete,
  precedent-backed mitigations and a degrade-to-advisory fallback. The single write + re-check (no loop)
  is the right bounded design.
- Rollback plan is realistic and layered: full revert of the wiring commit (module is inert un-wired),
  partial (advisory-only), and forward-fix for resolver misses. Triggers are clearly enumerated.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

_None._

### Should Fix (Important) — 1 (✅ applied)

1. ✅ Correct the `detectFormatter` import/call/return shape in the plan + task and require its export.

### Consider (Optional) — 3

1. Clarify `failOnFormat` uses a `resolveLintPolicy`-style helper, not a raw field read.
2. Verify biome's check-command exit semantics (`biome format .` vs a `--check` analog).
3. Settle on a single `STY-`/`FMT-` issue-id prefix.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (one shape mismatch, now fixed)
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the one important accuracy gap is
resolved in-document. The optional items are implementation-time verifications, not blockers.

---

## Next Steps

1. Implement Phase 1–4 per the corrected plan; export `detectFormatter` as part of Phase 2.
2. During Phase 2, confirm the biome check-command semantics (Optional #2).
3. Run `npm run harness` for the new `format-gate.spec.ts` + QA-loop wiring spec.
4. The end-to-end dogfood `task.1` proof remains under task.53/#288, after this lands.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-29
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.56.deterministic-format-gate/task.56.deterministic-format-gate.md
- **Sources Consulted:** lint-gate.ts, format-artifacts.ts, sandbox.ts, qa-loop-body-step.ts,
  instruction-templates.ts, qa-gate-output.ts, GitHub issue #293
</content>
</invoke>
