# Task Review Report: Task 54 — Gate-aware formatter detection in formatGeneratedArtifacts

**Reviewed:** 2026-06-29
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-29 (2 Important + 3 Optional).

---

## Executive Summary

Task 54 is a tightly-scoped, finding-driven follow-up to task.51 review finding I4 (`prettier`-always-wins
detection heuristic). It is **technically accurate with zero hallucinations** — every claim was verified
against the source (`detectFormatter` at `format-artifacts.ts:53–63` does return `prettier` before probing
biome; the strip-safe/injected-runner contract, file paths, and the latent-bug analysis all check out). The
work is well-understood and small (3h, low risk).

The review surfaced **two genuinely under-specified technical decisions** — both now resolved by the user —
that materially shape the implementation and the regression test:

1. **Signal precedence** when config signals conflict → **script-first** (the `format`/`format:check` npm
   script IS the gate and is authoritative; config-file presence and binary presence are fallbacks).
2. **Probe mechanism** for config files at the clone root → **via the injected `run` seam** (remote-safe,
   consistent with the existing `--version` binary probe), not local fs.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10 (well-scoped and accurate; readiness lifts to 9 once the two decisions are written into §3/§4)
**Recommendation:** READY TO IMPLEMENT (after applying the two clarifications below)

---

## User Decisions & Clarifications

### Q1: Output format
- **User Decision:** Comprehensive report.
- **Impact:** This file is saved alongside the task.

### Q2: Signal precedence when config signals conflict
- **User Decision:** **Script-first (the real gate).** Parse the `format`/`format:check` npm script first —
  whichever binary it invokes wins. Fall back to config-file presence (`biome.json(c)` vs `.prettierrc*`),
  then binary presence.
- **Impact:** §3 must lead with script-parsing as the primary signal, demoting config-file presence and
  binary presence to ordered fallbacks. A new success criterion covers the conflict case (script says biome,
  a stray `.prettierrc` present → biome still selected).

### Q3: Probe mechanism for config files
- **User Decision:** **Via the injected `run` seam** (e.g. `cat package.json`, `test -f biome.json`),
  consistent with how the existing `--version` binary probe works and safe for remote sandboxes.
- **Impact:** §3 must state detection probes through the runner (NOT local fs). §4 + Testing must note the
  spec's `fakeRunner` is extended to model the config-probe calls. No new injectable file-reader is added.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (acceptable for a finding-driven task)

### Optional
- The doc uses the lightweight finding-driven shape (Overview / Motivation / Approach / Success Criteria /
  Dependencies) rather than the full task template — no formal **Testing Strategy**, **Risk Assessment**,
  **Rollback Plan**, **Files Summary**, or **Progress Tracking**. This is consistent with how task.51 itself
  was treated (the task.51 review judged this "tolerable" for a small, merged infra finding) and is
  acceptable here. Adding a one-line Files Summary + a Testing note would make the scope self-documenting.
- `github_issue:` is empty and `epic: null` — no tracker linkage. Optional; offered during this review.

### File naming
- ✅ `task.54.gate-aware-formatter-detection.md` follows `task.{number}.{descriptive-name}.md`. Review report
  follows `task.54.review.1.{descriptive-name}.md`.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim verified against the live source:

- ✅ `detectFormatter()` (`format-artifacts.ts:53–63`) loops `['prettier', 'biome']` and returns the first
  whose `--version` exits 0 — so prettier wins before biome is probed. The bug is real and as described.
- ✅ Strip-safe contract is real (no `@mastra/core` import; injected `ArtifactFormatRunner`; co-located spec
  runs under `node --experimental-strip-types --test`). Any gate-aware change must preserve it.
- ✅ The "transitive prettier + biome gate" latency claim holds: the dogfood repo is eslint-prettier, so this
  path is never exercised and the suite stays green.
- ✅ `formatterArgv` / `isGeneratedArtifact` shapes and the six artifact infixes match the code.

### Important
- **2.1 — Detection mechanism unspecified (resolved by Q3).** §3 step 1 says "`biome.json` / `biome.jsonc`
  present → biome" and "`prettier` invoked in the `format` script → prettier" but never says **how** presence
  is probed. This is not cosmetic: the call sites (`create-pr-step.ts:170`, `commit-step.ts:162`,
  `qa-loop-body-step.ts:1262`) inject `run` as `runRepoCommand(sbx, …)` (executes in the sandbox) while
  `readDir` defaults to local `readdirSync`. Reading config via local fs would silently break for a remote
  sandbox whose clone root isn't locally mounted. **Resolution (Q3):** probe through the `run` seam.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (both resolved by user decisions)

### Important
- **3.1 — Precedence on conflicting signals undefined (resolved by Q2).** §3 step 1 lists biome-config-file
  presence and a prettier-in-script signal as peers, with no rule for when they conflict (both `biome.json`
  and `.prettierrc` present; or the `format:check` script invokes a binary that contradicts a config file).
  For a task literally named "gate-aware," the authoritative signal must be the gate itself — the
  `format`/`format:check` npm script. **Resolution (Q2):** script-first, then config-file presence, then
  binary presence.

### Notes (no severity — implementation detail to carry into §3/Testing)
- The new config probe needs the spec's `fakeRunner` extended to model the probe calls (`cat package.json`,
  `test -f biome.json`, etc.) in addition to the existing `--version` probes. Today the fake only branches on
  `args[0] === '--version'`.
- Script-parsing should tolerate either binary appearing anywhere in the `format`/`format:check` value
  (e.g. `"biome format --write ."`, `"prettier --check ."`), and gracefully no-op to the fallback chain when
  `package.json` is absent/unparseable (keeps the non-blocking contract).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Overview, Motivation, Approach, and Success Criteria are internally aligned and trace cleanly to I4.
- Success Criteria are measurable. Two additions recommended (applied as fixes):
  - A criterion for the **conflict case** (script invokes biome while a stray `.prettierrc` is present →
    biome selected) — directly exercises the Q2 precedence decision.
  - The regression test (already required) should assert detection probes via the **runner**, not fs.

### Optional
- The §4 line "the known-limitation note added to task.51 §3 (Option A) can be removed once this lands"
  describes a cross-task cleanup. Keep it as a closing checklist item; verify the note still exists in
  task.51 §3 at implementation time before removing (docs drift quickly per project memory).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (inherited from task.51's non-blocking posture)

- The change is confined to `detectFormatter` (one internal function) plus a spec. The non-blocking contract
  (no sandbox / no formatter / non-zero exit / thrown error all no-op) is preserved by construction, so there
  is effectively nothing to roll back beyond reverting the commit. Low risk is correctly assessed.
- **One risk to keep in view:** the added config probes introduce extra `run` calls per format pass. They
  must stay best-effort — a failed/throwing probe must fall through to the existing binary-presence behaviour,
  never fail or block the run. Worth an explicit assertion in the spec.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2

1. **Write the precedence decision into §3** — lead with script-first gate detection
   (`format`/`format:check` → config-file presence → binary presence), per Q2. _Finding 3.1._
2. **Write the probe mechanism into §3** — detection probes config through the injected `run` seam, not
   local fs; note the `fakeRunner` extension, per Q3. _Finding 2.1._

### Consider (Optional) — 3

1. Add a success criterion for the conflict case (script=biome + stray `.prettierrc` → biome).
2. Add a one-line Files Summary (`format-artifacts.ts`, `format-artifacts.spec.ts`) + Testing note for scope
   self-documentation.
3. Optionally backfill a `github_issue` link (offered during this review).

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 7/10 (lightweight but acceptable)
- Technical Accuracy: 10/10 (zero hallucinations, all paths verified)
- Implementation Clarity: 7/10 → 9/10 after the two clarifications are written in
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — accurate and well-scoped; the only gaps were the two
ambiguities now resolved (Q2 precedence, Q3 probe seam). With those written into §3/§4 the task is fully
actionable.

---

## Next Steps

1. Apply the two Important fixes (script-first precedence + run-seam probing) to §3, and the conflict-case
   success criterion to §4.
2. Implement gate-aware `detectFormatter`; extend `format-artifacts.spec.ts` with the biome-gated +
   transitive-prettier regression test (and a conflict-case assertion).
3. At implementation time, re-verify the task.51 §3 known-limitation note still exists before removing it.
4. Run via `/develop-task` (or directly), then `npm run harness`/co-located spec to confirm green.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-29
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.54.gate-aware-formatter-detection/task.54.gate-aware-formatter-detection.md
- **Sources Consulted:** `src/mastra/pipeline/workspace/format-artifacts.ts`,
  `format-artifacts.spec.ts`, task.51 review (finding I4 / §5.1 / Q3), call sites in
  `create-pr-step.ts`, `commit-step.ts`, `qa-loop-body-step.ts`
