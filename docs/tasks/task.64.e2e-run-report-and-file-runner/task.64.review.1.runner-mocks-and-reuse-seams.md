---
type: review
task: task.64
review_number: 1
reviewed: 2026-07-01
review_depth: thorough
github_issue: 318
---

# Task Review Report: Task 64 — Closed-loop e2e (MVP): RunReport + file:// runner + baseline diff + nightly gate

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-01

**Reviewed:** 2026-07-01
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD (READY TO IMPLEMENT after applied fixes)

---

## Executive Summary

Task 64 is a well-scoped, well-grounded MVP: every "reuse seam" it builds on was verified to exist, and its architectural claims (strip-types purity, evals-dir placement, CI-layer gating, ADR 0001 observation-only) all hold. The review surfaced **one near-blocking technical gap** — the file runner's stubbing is entirely `mock.module`-based, which requires `--experimental-test-module-mocks` and (per the harness's own header) is only established under the Node test runner, yet the proposed Phase 4 script ran neither under `--test` nor with the flag. Three factual inaccuracies in the reuse-seam citations (`reviewSkip` location, `runPipeline` signature, volatile fields "on state") were also corrected.

**Critical Issues:** 1 🚨 (resolved)
**Important Issues:** 3 ⚠️ (resolved)
**Optional Improvements:** 2 💡 (1 resolved, 1 no-change-needed)

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8.4/10
**Recommendation:** READY TO IMPLEMENT (with the Phase 3 spike gate as the key de-risking checkpoint)

---

## User Decisions & Clarifications

### Q1 (Technical — the core risk): Runner-side `mock.module`
- **Decision:** **Spike-verify + add flag.** Add `--experimental-test-module-mocks` to the `e2e:file` script and add a Phase 3 spike gate that proves `mock.module` intercepts in a plain (non-`--test`) script *before* building Phase 4; if it only works under the test runner, fall back to dependency-injected stubs.
- **Impact:** Phase 3 gains a blocking exit gate; Phase 4's npm script gains the flag; the DI fallback is documented as a surfaced scope-change trigger rather than a silent failure.

### Q2 (Tracker): GitHub issue linkage
- **Decision:** **Sync to GitHub.** Created [#318](https://github.com/Gamaroff/syntact/issues/318) (labels `task`, `priority:medium`; milestone "Technical Tasks (standalone)"), added to project board 2, wrote `github_issue: 318` + body cross-reference.
- **Impact:** Closes the Important tracker-linkage gap.

### Q3 (Process): Review base branch
- **Decision:** **develop.** All review artifacts landed on `feature/task.64.e2e-run-report-and-file-runner` cut from `develop`.

---

## 1. Template Structure Compliance — PASS

All core sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes, Implementation Plan with 5 phases, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). OKF frontmatter conformant: `type: task` ✅, `description` ✅, `tags` is a list ✅, `status: planned` (valid vocabulary) ✅, `estimated_effort_hours: 8` present.

- **Optional:** No standalone "Progress Tracking" / "References" / "Change Log" sections — inline checkboxes and the Origin note substitute acceptably; not flagged for fix.

---

## 2. Technical Accuracy — ISSUES FOUND (all corrected)

Anti-hallucination sweep: **no invented libraries, paths, or APIs.** Every reuse seam verified present:
`classifyRunOutcome` + `NON_ACCEPT_TERMINAL_REASONS` (`run-outcome.ts:56`/`:26`, genuinely `@mastra/core`-free); the three fullspine functions (`buildStubDescriptor` L483, `seedOrigin` L612, `runPipeline` L679); `run-evals.ts`/`dataset-loaders.ts` (confusion-diff idiom); `harness.yml` (`vars.RUN_HARNESSES`, Node 22.x, secret-free); no pre-existing `e2e.yml`/`e2e:file`. Confirmed nothing is already implemented.

### Critical (resolved)
- 🚨 **Runner `mock.module` cannot work as specified.** The fixture's stubbing is 100% `mock.module` (`node:test`), which the harness header (L18-20) says **requires `--experimental-test-module-mocks`** and throws `mock.module is not a function` without it — and it is only established under the test runner. Phase 4's script `node --import tsx scripts/e2e/run-e2e-file.ts` had neither the flag nor `--test`.
  - **Fix applied (per Q1):** flag added to the script; Phase 3 spike gate added to prove interception before Phase 4, with a documented DI fallback.

### Important (resolved)
- ⚠️ **`reviewSkip` mis-attributed.** Task listed it under `pipeline-state.ts`; it actually lives on `work-item-extension.ts:71` (`z.boolean().optional()`, Story 10.2). Corrected + noted `buildRunReport` must read it defensively (may be `undefined`).
- ⚠️ **`runPipeline` signature/return wrong.** Real signature is `runPipeline(label, repoUrl, descriptor)` (descriptor is the **3rd** arg) returning the full `RunResult` `{ status, result?, state? }`, not `runPipeline(descriptor, …)` → `{ status, state }`. Corrected in Technical Background and Phase 4.
- ⚠️ **Volatile fields aren't on state.** `finishedAt`, `durationMs`, `tokenUsage` do **not** exist on the state schema (only `startedAt`). Documented that the runner computes timing, and `tokenUsage` is `null` for the fully-stubbed `file` variant.

---

## 3. Implementation Plan Completeness — COMPLETE (strengthened)

Phases are specific and file-scoped with concrete checkboxes. The one gap — Phase 4 being unbuildable until the `mock.module` question is settled — is now sequenced correctly via the Phase 3 spike gate.

- Per-gate persistence: task correctly anticipated that individual static/lint/test/format verdicts aren't persisted; verified true (only `lastQaGate` + `developHalted`/`qaHalted`/`developStatus`). No schema over-reach.

---

## 4. Consistency & Completeness — CONSISTENT

Files Summary matches the phase file lists; Testing Strategy covers unit (strip-types), harness regression, runner smoke (including a deliberate hand-break), and CI dispatch. Scope's in/out split is clean and the task→task.65/66/67 handoff via the `RunReport` schema is coherent. Task size is appropriate for one PR (~8h).

---

## 5. Risk & Rollback — ADEQUATE (framing corrected)

Rollback (revert PR; fixture + harness revert together) is realistic and clean. The extraction risk was **understated** as "verbatim / byte-identical" — corrected to reflect that `mock.module` registrations and the top-level `await import(...)` they gate must move together preserving order. `npm run harness` green remains the acceptance gate; the Phase 3 spike is the added de-risking checkpoint.

### Optional
- 💡 **Naming proximity (resolved):** existing `src/mastra/evals/report.ts` (aggregate dashboard, imports `@mastra/core`, NOT strip-types-safe) sits beside the new `run-report.ts`. Added a Phase 1 note to keep them distinct via a header comment.
- 💡 **ADR 0001 provenance (no change needed):** the "scorers stay observe-only" phrase is ADR 0003's gloss citing ADR 0001, not a verbatim ADR 0001 sentence — but it is consistent with ADR 0001's invariants. Left as-is.

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. ✅ Resolve runner-side `mock.module` (flag + Phase 3 spike gate; DI fallback). — applied

### Should Fix (Important) — 3
1. ✅ Correct `reviewSkip` location to `work-item-extension.ts:71`. — applied
2. ✅ Correct `runPipeline` signature/return. — applied
3. ✅ Note volatile fields computed by runner; `tokenUsage: null` for `file`. — applied

### Consider (Optional) — 2
1. ✅ Distinguish `run-report.ts` from existing `report.ts`. — applied
2. ➖ ADR 0001 phrase provenance — no change needed.

---

## Implementation Readiness Assessment

**Score:** 8.4/10

- Template Compliance: 9/10
- Technical Accuracy: 8/10 (was 7 pre-fix)
- Implementation Clarity: 9/10 (was 7 pre-fix)
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level:** High — contingent on the Phase 3 spike confirming `mock.module` works outside `--test`.

**Recommendation:** ✅ **READY TO IMPLEMENT.** No critical issues remain open; the single real risk (runner mocking) is now sequenced behind a blocking spike gate with a defined fallback.

---

## Next Steps
1. Implement Phase 1–2 (pure schema/diff modules; strip-types specs).
2. Phase 3: extract fixture, keep `npm run harness` green, then run the **spike gate** — if `mock.module` fails outside `--test`, surface the DI fallback before Phase 4.
3. Phase 4–5: runner, baseline, nightly `e2e.yml`.

---

## Review Metadata
- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-01
- **Task File:** docs/tasks/task.64.e2e-run-report-and-file-runner/task.64.e2e-run-report-and-file-runner.md
- **Architecture Docs Consulted:** decisions/adr.0001, adr.0003; concepts/coding-standards, source-tree, tech-stack, agent-loops
- **Reuse seams verified:** run-outcome.ts, develop-task-fullspine.harness.ts, pipeline-state.ts, work-item-extension.ts, run-evals.ts, dataset-loaders.ts, harness.yml, package.json
</content>
</invoke>
