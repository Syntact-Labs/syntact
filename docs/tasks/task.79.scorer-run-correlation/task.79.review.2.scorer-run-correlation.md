# Task Review Report: Task 79 — Run-correlate observer scorer scores (re-review)

> **Implementation Status**: ✅ Re-verified — all code claims confirmed against live source; 1 clarity fix applied — 2026-07-06

**Reviewed:** 2026-07-06
**Review Depth:** Thorough (2 parallel verification agents: codebase claim-check + architecture alignment)
**Task Status:** Planned → Ready for Development (promoted; frontmatter `status: in progress`)
**Overall Assessment:** GOOD — READY TO IMPLEMENT

---

## Executive Summary

This is the second review of task.79, invoked by the `develop-task` pipeline (Step 2). review.1 already
found and fixed the one critical trap (top-level `resourceId:` is a silent no-op under `@mastra/core`
1.45.0's modern agent path) and applied 6 recommendations. This pass **re-verified every technical claim
against live source** and found the task accurate and implementable. No new critical or important defects.
One clarity imprecision was corrected in-document.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (clarity — resolved)
**Optional Improvements:** 1 💡 (noted)

**Implementation Readiness:** 9/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## Verification Results (all claims re-checked against live code)

| Claim | Verified? | Evidence |
|-------|-----------|----------|
| `review-agent` call site | ✅ exact | `review-story-step.ts:130`, inside `generateStructured(` @128 |
| `qa-story-agent` call site | ✅ exact | `qa-loop-body-step.ts:1114`, inside `generateStructured(` @1112 |
| `finalise-agent` call site | ✅ exact | `finalise-step.ts:180`, inside `generateStructured(` @178 |
| Agents have no `memory` instance | ✅ confirmed | review/qa/finalise agent constructors — none set `memory:` (task's spike caveat is correct) |
| `scorer-store.ts` SELECT omits `resourceId` | ✅ confirmed | reads `[scorerId, entityId, source, score]` @24 |
| `scorer-aggregate.ts` global keying | ✅ confirmed | grouped by `(scorerId, entityId, source)` — global, not per-run |
| `live-report.ts` join points | ✅ confirmed | `modelAggregatesFromSorted`@454, `aggregateByScenario`@469, `renderByModel`@773 |
| `LiveRunRow` carries `runId` + `modelTiers` | ✅ confirmed | `runId`@98, `modelTiers`@120, fingerprint via `modelFingerprint()`@382 |
| `@mastra/core` version 1.45.0 | ✅ confirmed | node_modules package.json |
| Architecture alignment | ✅ aligned | server-only; pure-core vs I/O split respected; ADR 0003/0004 content-neutral |

**Hallucinations detected: 0.**

---

## Issues

### ⚠️ Important (resolved) — "runId already reachable" could be misread

The task §3 step 1 said the runId "is already reachable in each step's Mastra `execute({ ..., runId })`
context (see `provision-step.ts`, which already destructures `runId`)". This is **true** (Mastra provides
`runId` in the execute context), but a careless reader could infer it is *already destructured* in the
three scored-agent steps. It is **not** — verification confirmed none of review/qa/finalise steps
destructure `runId` today (each destructures only `{ state, setState, requestContext, suspend,
resumeData, ... }`).

**Fix applied:** §3 now states explicitly that Mastra provides `runId` but the three steps do **not**
destructure it today, and that each step must **add** `runId` to its `execute` destructuring. Also
corrected the provision-step reference to its real path
`src/mastra/pipeline/workspace/steps/provision-step.ts` (the bare filename was ambiguous).

### 💡 Optional (noted, not blocking) — aggregate key includes `source`

The task narrates the existing global aggregate as keyed "by scorer + agent". The live keying is actually
`(scorerId, entityId, source)` — `source` is also part of the group key. This is a narration nuance, not
an implementation instruction, and does not affect the run-correlated aggregate being added. Left as-is;
the implementer will see the real key when extending `scorer-aggregate.ts`.

---

## Architecture Notes (from alignment agent — carry into implementation)

- **Server-only, platform-separation respected.** All touched code is the evals CLI + pipeline steps; no
  client bundle. Put `resourceId` into `scorer-store.ts`'s SELECT (the I/O module); keep the new
  run/model aggregate in the pure, `@libsql`-free `scorer-aggregate.ts` so it loads under
  `--experimental-strip-types`. Preserve the existing dynamic import of `scorer-store.ts` inside
  `live-report` `main()` that keeps `@libsql/client` out of the pure module's static graph.
- **evals/ import convention deviates locally.** New specs and modules in `src/mastra/evals/` use explicit
  `.ts` extensions on relative imports (e.g. `./scorer-aggregate.ts`) for the strip-types runner — follow
  the **local** evals convention, not the global "no extensions" coding-standard.
- **Test co-location.** New specs must be `.spec.ts` siblings using `node:test` + `node:assert`, matching
  `scorer-aggregate.spec.ts` / `live-report.spec.ts`.
- **Null tolerance (SC3).** `readScorerRows` never throws and degrades to `[]`. The extended SELECT must
  keep that tolerance; legacy rows with NULL/empty `resourceId` fall back to the global bucket and must
  never be miscounted into a model group.
- **The one empirical gate** remains the memory-less `resourceId` write (agents have no `Memory`
  instance). The task's SC1 forced-sampling spike (sampling=1.0 + await the fire-and-forget write, assert
  the column) is the correct guard and MUST run first; documented fallback is a `RuntimeContext` carrying
  `MASTRA_RESOURCE_ID_KEY`.

---

## Implementation Readiness Assessment

**Score:** 9/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 10/10 (all claims re-verified against live source) |
| Implementation Clarity | 9/10 (clarity fix applied) |
| Consistency | 9/10 |
| Risk Management | 9/10 |

**Confidence:** High. **Recommendation:** ✅ READY TO IMPLEMENT.

---

## Next Steps

1. Implement §3 step 1 (add `runId` to each of the 3 steps' `execute` destructuring; pass
   `memory: { resource: runId }`) and run the memory-less spike **first** — it gates the rest.
2. Extend `scorer-store.ts` SELECT to read `resourceId`; add a run-keyed aggregate to
   `scorer-aggregate.ts`.
3. Wire the two-hop `resourceId → LiveRunRow.runId → modelTiers` join in `live-report` `byModel`.
4. Add specs for run-join + legacy-row fallback (SC3).
5. Acceptance run with sampling forced to 1.0; assert `resourceId == runId`; capture runId + matched
   resourceId in the implementation report (SC1).

---

## Review Metadata

- **Reviewer:** review-task skill (Claude, Opus 4.8) — invoked by develop-task pipeline Step 2
- **Review Date:** 2026-07-06
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.79.scorer-run-correlation/task.79.scorer-run-correlation.md`
- **Verified against:** `@mastra/core` 1.45.0; call sites in `src/mastra/pipeline/{steps,loops,workspace/steps}`;
  `src/mastra/evals/{live-report,scorer-store,scorer-aggregate}.ts`; `docs/architecture/concepts/coding-standards.md`
