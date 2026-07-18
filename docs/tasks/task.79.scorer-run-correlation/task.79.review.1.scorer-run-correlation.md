# Task Review Report: Task 79 — Run-correlate observer scorer scores

> **Implementation Status**: ✅ All 6 recommendations implemented — 2026-07-06

**Reviewed:** 2026-07-06
**Review Depth:** Thorough (3 parallel codebase/library verification agents)
**Task Status:** Planned
**Overall Assessment:** GOOD (after fixes)

---

## Executive Summary

task.79 is a well-scoped, low-risk follow-up to task.78 that closes the scorer run-correlation gap.
The reader/join half of the plan is accurate and directly implementable. The **emit half rested on one
incorrect assumption** — that a top-level `resourceId:` on `.generate()` populates
`mastra_scorers.resourceId` — which is **false for `@mastra/core` 1.45.0's modern agent path** and fails
*silently*. That trap, plus a sampling/async-write flaw in SC1's verifiability, were the only blockers;
both are now fixed in-document.

**Critical Issues:** 1 🚨 (resolved)
**Important Issues:** 3 ⚠️ (resolved)
**Optional Improvements:** 2 💡 (resolved)

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8.5/10 (post-fix)
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

**Q1 — Correlation mechanism** (Critical): _memory.resource + verify memory-less_
→ Task now mandates `memory: { resource: <runId> }` and requires a spike confirming it populates the
column despite the agents having no `Memory` instance configured (fallback: `MASTRA_RESOURCE_ID_KEY`
requestContext).

**Q2 — SC1 verifiability under sampling** (Important): _Force sampling to 1.0 for verify_
→ SC1 now requires a temporary sampling override to 1.0 + polling the async write for the acceptance run.

**Q3 — Tracker linkage** (Important): _Sync to GitHub_
→ Created issue [#355](https://github.com/Gamaroff/syntact/issues/355), added to board (Priority P2),
wrote `github_issue: 355` + body link to frontmatter.

**Q4 — Output format:** _Comprehensive report_ (this file).

---

## 1. Template Structure Compliance

**Status:** PASS (calibrated to repo convention)

The repo uses a deliberately lightweight task format for infrastructure tasks — siblings task.78 and
task.80 both omit the heavyweight Implementation Plan / Files Summary / Rollback sections. task.79
conforms to that norm, so those are **not** flagged as Critical gaps.

- OKF frontmatter: `type: task` ✅, `description` ✅, `tags` (list) ✅.
- **Fixed (Optional):** added missing `updated:` field (task.78 carries it).
- **Fixed (Important):** added `github_issue` + body cross-reference (was unlinked).

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND → resolved. **Hallucinations Detected:** 0.

Every technical claim in the task traces to real code. Verification highlights:

- Three scored agents + call sites confirmed exact: `review-agent` → `review-story-step.ts:130`,
  `qa-story-agent` → `qa-loop-body-step.ts:1114`, `finalise-agent` → `finalise-step.ts:180`. None
  currently pass any resource/thread/memory option.
- `runId` is reachable in each step's Mastra `execute({ ..., runId })` context (`provision-step.ts`
  already destructures it).
- `LiveRunRow.runId` exists (`live-report.ts:98`); `byModel` groups by model fingerprint
  (`live-report.ts:382`); join point is `aggregateByScenario`/`modelAggregatesFromSorted`
  (`live-report.ts:454-481`).

### 🚨 Critical (resolved) — the one incorrect assumption

**Correlation via top-level `resourceId` is a silent no-op.** In `@mastra/core` 1.45.0, the scorer
persistence chain (`Agent#runScorers → runScorer → onScorerRun → validateAndSaveScore →
ScoresLibSQL.saveScore`) writes `resourceId` verbatim — but the modern path's
`#getAgentExecutionResourceId` derives it from `memory.resource` / requestContext **only**, ignoring a
bare top-level `resourceId:` option (that is honoured only on the legacy v1 path). A naïve
`resourceId: runId` would compile, run, throw nothing, and correlate nothing.

**Fix applied:** §3 now mandates `memory: { resource: <runId> }`, documents the write-path evidence, and
adds a memory-less verification caveat (agents have no `Memory` configured) with a requestContext
fallback.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND → resolved.

- **Fixed (Important):** the per-model surfacing is a **two-hop join**
  (`mastra_scorers.resourceId` = runId → `LiveRunRow.runId` → `modelTiers`/fingerprint) because
  `byModel` groups *many* runs per fingerprint. The original plan implied a single runId→model key; §3
  now states the two hops and that per-model means are computed at join time in `live-report`, not by
  keying the scorer aggregate on model.
- **Fixed (Optional):** §3 now flags that the three steps are **shared with develop-task agents** — the
  wiring flows there too (harmless: no scorers → no rows), so a developer won't gate it by `kind` or
  mistake it for the out-of-scope "scorers on task agents."

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND → resolved.

### ⚠️ Important (resolved) — SC1 was not deterministically verifiable

Scorers ratio-sample at **0.2** and write **fire-and-forget async** after `.generate()` returns, so a
single acceptance run may persist zero rows — making SC1 ("new runs persist rows whose resourceId==runId")
flaky. **Fix applied:** SC1 now requires forcing sampling to 1.0 for the acceptance run + polling the
async write, and recording the runId/resourceId match in the implementation report.

SC3 was strengthened to require legacy (`resourceId` NULL/empty) rows fall back to the global bucket
**and** not be miscounted into a model group.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE (section added).

A `## Risks` section was added (matching task.78's style):
1. **Silent no-op** (highest) — mitigated by the §3 mechanism + SC1 assertion.
2. **Scorer DB location** — `live-report` reads `file:./mastra.db` relative to cwd; re-confirm LIVE runs
   persist correlated rows into the same DB the report reads.
3. **Rollback** — purely additive; clean `git revert`; legacy rows already degrade gracefully (SC3).

---

## Summary of Recommendations (all applied)

### Must Fix (Critical) — 1
1. ✅ Mandate `memory: { resource: runId }` (not top-level `resourceId`); document the 1.45.0 write path.

### Should Fix (Important) — 3
1. ✅ Make SC1 deterministic (force sampling 1.0 + poll async write).
2. ✅ Make the per-model join's two hops explicit (runId→model lives outside the scorer DB).
3. ✅ Link a tracker issue (#355) + frontmatter/body.

### Consider (Optional) — 2
1. ✅ Note shared-steps flow to develop-task pipeline (don't gate by kind).
2. ✅ Add `updated:` frontmatter; add `Risks` section.

---

## Implementation Readiness Assessment

**Score:** 8.5/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 9/10 (post-fix; was 5 — the silent-no-op trap) |
| Implementation Clarity | 8/10 |
| Consistency | 8/10 |
| Risk Management | 9/10 |

**Confidence:** High. **Recommendation:** ✅ READY TO IMPLEMENT.

**Justification:** All call sites, the runId source, the write path, and the join point are verified
against real code. The single correctness trap and the SC1 verifiability gap are fixed. The one residual
unknown — whether `memory.resource` populates the column with no `Memory` instance configured — is
explicitly bounded to a first-step spike with a documented fallback.

---

## Next Steps

1. Implement §3 step 1 (emit `memory.resource = runId`) and run the memory-less spike **first** — it
   gates the rest of the approach.
2. Extend `scorer-store.ts` SELECT + add run-keyed aggregate; wire the two-hop join in `live-report`.
3. Add specs for run-join + legacy-row fallback (SC3).
4. Acceptance run with sampling forced to 1.0; assert `resourceId == runId`; capture in impl report.

---

## Review Metadata

- **Reviewer:** review-task skill (Claude, Opus 4.8)
- **Review Date:** 2026-07-06
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.79.scorer-run-correlation/task.79.scorer-run-correlation.md`
- **Verified against:** `@mastra/core` 1.45.0, `@mastra/libsql`; call sites in
  `src/mastra/pipeline/{steps,loops}`; `src/mastra/evals/{live-report,scorer-store,scorer-aggregate}.ts`;
  `run-report.ts`; `scripts/e2e/run-e2e-live.ts`.
