# Task Review Report: Task 94 — Restore develop-task finalise NFR parity

**Reviewed:** 2026-07-09
**Review Depth:** Thorough
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-07-09

---

## Executive Summary

Task 94 is technically excellent: every file:line reference in the root-cause section was verified
against the live codebase and is accurate, and the shared-code trace (serialize → persist → load →
`checkNfrValidation`) is sound. The one substantive problem is in the **diagnosis**, not the code
references: the root cause enumerates two `null`-return branches for `loadFinaliseGate`, one of which
(`parseGateYaml` throws, swallowed by `catch`) is **unreachable** — `parseGateYaml` never throws. The
observed `nfr:NEEDS_MANUAL_REVIEW` is most consistent with an **un-enumerated third path** (a non-null
gate whose `nfr_validation` parsed to `undefined`), which the task's proposed Phase-1 logging would not
have caught. Correcting this sharpens Phase 1 and Phase 2; it does not block implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (after folding in finding #1 — done)

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report file. → this document.
**Q2 — Apply fixes:** All important + optional. → applied to the task doc (see Changes Made).
**Q3 — Tracker sync:** Create GitHub issue now. → created [#383](https://github.com/Gamaroff/syntact/issues/383),
added to Syntact project board (priority P2), `github_issue: 383` written to frontmatter.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

- **Optional** — No explicit `Testing Strategy`, `Rollback Plan`, or `Files Summary` sections at review
  time. Testing was folded into SC4/Phase 4; rollback is trivially "revert logging". **Fixed:** added
  `Testing Strategy` and `Rollback Plan` sections.
- **Important** — `github_issue: null` (no tracker linkage). **Fixed:** created and linked #383.
- OKF frontmatter conforms: `type: task` present, `description` present, `tags` a YAML list. ✅

---

## 2. Technical Accuracy

**Status:** ACCURATE (references) — **Hallucinations Detected: 0**

Every claim was verified:

| Claim in task | Verified |
|---|---|
| `serializeGateYaml` emits `nfr_validation:` block; required schema field | ✅ `qa-gate-output.ts:57-62`, `:287-291` |
| `createQaLoopBodyStep(qaStoryAgent, qaFixAgent)` shared factory | ✅ `qa-loop-body-step.ts:365` |
| `qaTaskAgent` re-exports `qaAgentOutputSchema` verbatim | ✅ `qa-task-agent.ts:17` |
| `persistGateOnce → writeGateFile → serializeGateYaml` | ✅ `qa-loop-body-step.ts:545-547`, `:220-237` |
| `out.dimensions.nfr = checkNfrValidation(gate)` | ✅ `finalise-step.ts:280` |
| `checkNfrValidation` → `NEEDS_MANUAL_REVIEW` on falsy `nfr_validation` | ✅ `finalise-output.ts:382-385` |
| `loadFinaliseGate` / `GATE_FILE_RE` | ✅ `finalise-deterministic.ts:116-135`, `:40` |
| verdict-only `lastQaGate` fallback | ✅ `finalise-step.ts:262-266` |
| `--keep-branches` dogfood flag | ✅ `dogfood-cycle-core.ts:102-104` |

### ⚠️ Important — Finding #1: root-cause branch #2 is unreachable; Phase 1 misses the real path

- **Location:** Root-cause analysis, list items (1)/(2); SC1; Phase 1.
- **Issue:** The task asserts `loadFinaliseGate` returned `null`, one branch being *"`parseGateYaml`
  throws and is swallowed by the bare `catch { return null }`"*. Verified against `finalise-deterministic.ts:85-110`:
  `parseGateYaml` **never throws** — it returns `null` only when there is no `gate:` line, and
  `parseNfrValidation` (`:64-76`) returns `undefined` (never throws) on a regex mismatch. The `try/catch`
  at `:132-135` can only catch a `readFileSync` fault (a race), which cannot occur because `best` was
  just enumerated by `readDir`.
- **Evidence:** `parseGateYaml` uses only `.exec()` / `matchAll` and `if (nfr) result.nfr_validation = nfr;`
  (`:106-107`) — a mismatched NFR block yields a **non-null** gate with `nfr_validation` **absent**, and
  `checkNfrValidation` then returns `NEEDS_MANUAL_REVIEW` on that non-null gate. This third path is not
  instrumented by the task's proposed Phase-1 logging (no `catch` fires, no file is absent). Concrete
  trigger: `esc()` (`qa-gate-output.ts:254`) escapes only `\` and `"` — not newlines/control chars — so a
  DeepSeek-authored `notes` value can desync the single-line `parseNfrValidation` regex.
- **Recommendation (applied):** rewrote the root cause into three branches (marking #2 disproved),
  added a branch-3 warn at `finalise-step.ts:280` to SC1/Phase 1, and made SC2/Phase 2 classification
  three-way.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

- Phases are specific and file-anchored. Phase 2 correctly gates on a live `--keep-branches` repro.
- **Fixed:** Phase 1 now instruments the likely (branch-3) path; Phase 2 classification is three-way and
  asserts `workItemDirAbs === storyDirAbs`; SC3 names `esc()` as the concrete hardening target and
  requires a raw-newline `notes` regression fixture.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- SC4's task-named round-trip is genuinely new: the existing `finalise-deterministic.spec.ts:125` covers
  a **story-named** gate; there is no task-named (`task.N.gate.M.qa-task.yml`) → `nfr:PASS` case yet.
- **Optional** — `estimated_effort_hours: 4` was light: Phase 2 **and** Phase 4 each need a live
  multi-LLM `--kind all` cycle plus investigation. **Fixed:** bumped to 6.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Advisory-only change (acceptance stays gate-authoritative via `acceptByGate`); Phase 1 is safe to land
  alone. **Fixed:** added an explicit Rollback Plan (pure-logging revert; round-trip fix behind the new
  fixture).

---

## Summary of Recommendations

### Must Fix (Critical) — 0
_None._

### Should Fix (Important) — 2
1. **Correct the root-cause diagnosis** (branch #2 unreachable; instrument branch #3). — _applied_
2. **Link a GitHub issue.** — _applied (#383)_

### Consider (Optional) — 3
1. Add Testing Strategy / Rollback Plan sections. — _applied_
2. Bump effort 4h → 6h. — _applied_
3. Name `esc()` + raw-newline fixture in SC3b. — _applied_

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 8/10
- Technical Accuracy: 10/10 (references) / 6/10 (diagnosis, pre-fix)
- Implementation Clarity: 8/10
- Consistency: 9/10
- Risk Management: 9/10

**Confidence:** High. **Recommendation:** ✅ READY TO IMPLEMENT — the code references are exact and the
plan, once the branch-3 correction is folded in (done), points instrumentation at the actual failure.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standalone)
- **Review Date:** 2026-07-09
- **Task File:** `docs/tasks/task.94.finalise-task-path-nfr-gate-load-parity/task.94.finalise-task-path-nfr-gate-load-parity.md`
- **Sources consulted:** `finalise-deterministic.ts`, `finalise-step.ts`, `finalise-output.ts`,
  `qa-gate-output.ts`, `qa-loop-body-step.ts`, `qa-task-agent.ts`, `finalise-deterministic.spec.ts`,
  `scripts/e2e/dogfood-cycle-core.ts`
