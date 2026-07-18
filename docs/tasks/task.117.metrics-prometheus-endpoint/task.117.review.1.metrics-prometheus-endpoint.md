---
type: review
task-ref: task.117.metrics-prometheus-endpoint.md
review-number: 1
reviewed: 2026-07-16
depth: thorough
---

# Task Review Report: Task 117 — Wire a GET /metrics Prometheus endpoint

> **Implementation Status**: ✅ All applied recommendations implemented — 2026-07-16 (4 Important + 3 Optional fixes applied to the task doc and its plan; see "Changes Made" below).

**Reviewed:** 2026-07-16
**Review Depth:** Thorough (every cited file path, line number, and Mastra type verified against the live codebase by three parallel Explore agents)
**Task Status:** Planned
**Overall Assessment:** GOOD

---

## Executive Summary

This is an unusually strong task document. Its central factual premise — that `state.startedAt` is a
declared-but-never-written field, leaving `PIPELINE_MAX_DURATION_MS` as dead code — was **verified true** by
exhaustive search: all seven `startedAt` occurrences in step files are `ensureReportForStory` arguments, and
no `setState` anywhere writes the field. Citations are exceptionally precise (§6 at contract lines 177-183 is
exact; `requiresAuth` really does default to `true`; the factory choke point, hook precedent, and state
schema line numbers all check out). No hallucinations were found — every file, type, and API named exists.

The issues that surfaced are refinements, not corrections of a flawed plan. The most important were two
design gaps where the plan would record a **synthetic `0`** into a histogram when the source signal was
genuinely absent (duration for pre-stamp terminals; qa-cycles for pre-QA terminals) — each of which would
pollute the exact `histogram_quantile` alert (§3) and p95 derivation (§5) the metrics exist to serve. Both
are now closed by making the histogram inputs nullable and skipping the observation on `null`.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️ (all resolved)
**Optional Improvements:** 3 💡 (all resolved)

**User Clarifications:** 8 questions asked and answered across 2 batches
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Decisions Log

```
Branch setup:
  - Started on: develop
  - Now on:     feature/task.117.metrics-prometheus-endpoint
  - Base:       develop
  - Epic branch: N/A
  - Auto-skip:  false
```

`develop` was 0 ahead / 0 behind `origin/develop`, so the branch was cut from current HEAD with no
stash/reset (the 24 unrelated modified files in the working tree were left untouched).

---

## User Decisions & Clarifications

### Question Point 1 — Design correctness (histogram zero-observations)

**Q1 — Duration `0s` on absent `startedAt`.** Decision: **Skip the observation.** Record the terminal/token
counters but do not observe `run_duration_seconds` when `startedAt` is absent (a `0` would be a lie that
skews §5's p95).

**Q2 — §2 Source-signal column vs implementation.** Decision: **Update the Source-signal column** for the
tokens row to cite `requestContext` (with `state.tokenUsage` fallback). Only names/types/units/labels are the
frozen versioned interface; the prose column must stay truthful.

**Q3 — Roadmap staleness.** Decision: **Add `production-roadmap.md` to Phase 5.** Update A10 (route now
wired) and annotate R4/A9 (the `PIPELINE_MAX_DURATION_MS` half was inert until task.117).

**Q4 — qa_cycles `0` on pre-QA terminals.** Decision: **Observe only runs that reached QA.** Skip the
`qa_cycles` observation when `qaCycleCount = 0`, so §3's `histogram_quantile(0.9, …)` is not dragged toward
`le="1"` by a flood of pre-QA terminals.

### Question Point 2 — Documentation accuracy

**Q5 — Resume-path rationale.** Decision: **Correct the rationale.** The `??` preserve guard defends the
fresh-run *replay* case, not `run.resume()` (which re-enters at the suspended step and never replays the
spine — `resume-run.ts:81-83`). Guard stays; explanation fixed.

**Q6 — Cardinality math.** Decision: **Fix the math, keep the point.** The plan counted two histograms as
counters; corrected to `label-sets × (buckets + _sum + _count)` while preserving the real claim (no unbounded
labels).

**Q7 — Minor nits.** Decision: **Fix all three** — softened the unverifiable "23 sites" figure, corrected
`usage-accounting.ts:217` → `:216`. (The "5-vs-8" nit was found on re-check to be a **false alarm**: the
task's "reason (8)" refers correctly to the 8-value `reason` *label* vocabulary, not to
`NON_ACCEPT_TERMINAL_REASONS` — no change needed.)

**Q8 — `assignee: TBD`.** Decision: **Leave TBD** — consistent with other standalone pipeline-developed
tasks; assignee is set at pickup.

---

## 1. Template Structure Compliance

**Status:** PASS

All eleven required sections are present and well-formed (Overview → Rollback Plan → Progress Tracking →
References → Notes). Filename convention correct (`task.117.metrics-prometheus-endpoint.md`, dots as
structural separators). A co-located plan file (`task.117.plan.metrics-prometheus-endpoint.md`) carries the
detailed implementation guide.

**OKF frontmatter:** `type: task` present ✅; `description` present ✅; `tags` is a YAML list ✅;
`github_issue: 447` present and verified (issue #447 is OPEN, titled `[Task 117] Wire a GET /metrics
Prometheus endpoint`, carries `priority:high` matching frontmatter and the "Technical Tasks (standalone)"
milestone). Body cross-reference link `[#447]` matches frontmatter. No consistency issues.

**Effort estimate:** `estimated_effort_hours: 16`. Rubric recompute (19 success criteria, 27 plan checkboxes,
12 files, integration keywords present, high-risk phase) → ~13h → snaps to bucket **16**. Exact match — no
finding.

**Placeholders:** only `assignee: TBD` (intentional, left per Q8).

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was cross-checked against the live codebase and `@mastra/core` type definitions:

| Claim | Verdict |
|---|---|
| `state.startedAt` declared at `pipeline-state.ts:268`, "written once at run start", never written | **VERIFIED** — 7 `startedAt` occurrences, all `ensureReportForStory` args; zero `setState` writes |
| `elapsedSinceStart` returns `NaN` on absent `startedAt` | **VERIFIED** — defined at `:216` (task said `:217`; fixed) |
| `PIPELINE_MAX_DURATION_MS` bound at `develop-loop-body-step.ts:306` / `qa-loop-body-step.ts:717`, inert | **VERIFIED** — both always receive `undefined` |
| Single `onFinish/onError` choke point at `create-develop-pipeline.ts:114-123`; `workflowId` at `:103-104` | **VERIFIED** |
| `createCleanupHooks` (`cleanup.ts:141`), token read `:203-205` | **VERIFIED** |
| `registerApiRoute` from `@mastra/core/server`; `requiresAuth` defaults to `true` | **VERIFIED** verbatim |
| `WorkflowFinishCallbackResult.workflowId` / `requestContext` / `state` all present | **VERIFIED** |
| `src/mastra/index.ts` has no `server:` key; no existing metrics registry or `server/` dir | **VERIFIED** |
| `scripts/pipeline.ts` runs in-process, never starts HTTP server (Risk 1 premise) | **VERIFIED** |

Two accuracy slips (both fixed): the `:217` line-number, and the resume-path rationale (the `??` guard was
justified by `run.resume()`, which never replays the spine — the guard actually defends fresh-run replay).
The "23 sites that assign terminalReason" figure was not reproducible (grep yields 17 / 51 / 53 depending on
the count) and is not load-bearing — softened to "the many sites".

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (after fixes)

Five phases, each with explicit file paths (all verified to exist or be valid new paths), risk levels,
dependencies, and code shapes. The plan file goes further — concrete `RunObservation` interface, exposition
rules, escaping, outcome-derivation ordering, and a house-pattern-matching hook.

The one substantive gap was the **synthetic-`0` histogram observation** for runs whose source signal is
genuinely absent. `durationSecondsFrom` returned `0` on `NaN`, and `qaCycles` fell back to `?? 0`. Both would
have injected false low-bucket population into histograms that §3's alerts and §5's p95 read directly. Fixed:
histogram inputs are now `number | null`, `null` skips the observation, and counters still increment. Unit +
harness assertions for both skip paths were added to the Testing Strategy.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (after fixes)

- **§2 Source-signal divergence** — the contract's tokens row cited `state.tokenUsage`, but the hook
  deliberately reads `requestContext` (since `state.tokenUsage` is unwritten on halt/abort/deny). Phase 5 now
  instructs correcting that column while keeping the frozen interface untouched.
- **Cardinality math** — the plan double-counted: it treated `run_duration_seconds` and `qa_cycles` as
  counters. Corrected to reflect histogram series expansion while preserving the "no unbounded labels" claim.
- **Roadmap staleness** — `production-roadmap.md` claims A10 "✅ done (task.105)" and R4 "✅ mitigated" partly
  on `PIPELINE_MAX_DURATION_MS`, which this task reveals was half-inert. Now in scope for Phase 5.

Testing Strategy is thorough (unit / harness / contract / manual / regression), including the
literal-string metric-name assertion that protects the external consumer from silent renames.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE — exemplary

The risk section is a model: probability/impact/mitigation/rollback for each of seven risks, honest about the
one real breaking change (`PIPELINE_MAX_DURATION_MS` dormant → live) with a five-step migration path, and
correctly identifying process-locality (Risk 1) as the load-bearing operational property. The tiered rollback
plan (immediate / partial / forward-fix) maps cleanly to the additive design. No gaps found.

One upstream note (not a task.117 defect): the contract's `{4,5,6}` qa-cycle tail is internally inconsistent
with its own `MAX_QA_CYCLES = 5` — task.117 faithfully copies the contract's bucket choice, so this is a
contract-side item to raise separately, not a change to make here.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

None.

### Should Fix (Important) — 4 (all applied)

1. **Skip the duration observation when `startedAt` is absent** — do not record a synthetic `0`. _Per Q1._
2. **Skip the qa_cycles observation when `qaCycleCount = 0`** — keep pre-QA terminals out of §3's p90. _Per Q4._
3. **Correct §2's tokens Source-signal column** to `requestContext` (state fallback). _Per Q2._
4. **Update `production-roadmap.md`** — A10 route wired; R4/A9 duration-half inert until task.117. _Per Q3._

### Consider (Optional) — 3 (all applied)

1. **Correct the resume-path rationale** for the `??` guard (replay, not resume). _Per Q5._
2. **Fix the cardinality math** (histograms ≠ counters). _Per Q6._
3. **Soften "23 sites"; fix `:217`→`:216`.** _Per Q7._

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10
- Implementation Clarity: 9/10
- Consistency: 9/10
- Risk Management: 10/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, no critical issues, and all Important/Optional
findings have been applied to the task doc and plan.

**Justification:** The plan rests on a verified-true premise with precise citations and a clean, additive,
well-tested design. The one design hole (synthetic-zero histogram pollution) is now closed; the remaining
findings were documentation-accuracy refinements.

---

## Next Steps

1. Implement per the (now-updated) five-phase plan.
2. Pay attention to the two skip paths — they are the subtle-wrong-vs-loud-broken failures the plan calls out.
3. Verify the mounted route path live (`mastra dev` + `curl`) before writing contract §6; report it back for
   Rebirth's scrape config and NetworkPolicy.
4. Hand off to QA when complete.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-16
- **Task File:** `docs/tasks/task.117.metrics-prometheus-endpoint/task.117.metrics-prometheus-endpoint.md`
- **Sources verified:** `pipeline-state.ts`, `usage-accounting.ts`, `run-outcome.ts`, `create-develop-pipeline.ts`,
  `cleanup.ts`, `parse-repo-url-step.ts`, `resume-run.ts`, `pr-title.ts`, `scripts/pipeline.ts`,
  `@mastra/core` server + workflow type defs, `docs/deployment/observability-metrics-contract.md`,
  `docs/production/production-roadmap.md`, `docs/tasks/task-registry.md`, GitHub issue #447
- **Method:** 3 parallel Explore agents (startedAt/budget claims; factory hooks + Mastra API; contract claims)
