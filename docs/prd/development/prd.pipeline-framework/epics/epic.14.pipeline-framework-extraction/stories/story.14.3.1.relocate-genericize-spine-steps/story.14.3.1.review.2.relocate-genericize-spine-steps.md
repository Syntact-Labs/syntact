# Story Review Report: Story 14.3.1 — Relocate + genericize the develop-story spine step wrappers

**Reviewed:** 2026-06-15
**Review Depth:** Targeted (decision-correction re-review, triggered by an empirical finding)
**Story Status:** Ready for Development (unchanged — this is a correction, not a downgrade)
**Overall Assessment:** GOOD — implementable; one settled decision corrected to be sound

> **Implementation Status**: ✅ All review.2 recommendations implemented — 2026-06-15

---

## Executive Summary

review.1 (8/10) settled decision **D1-a** as "each relocated step declares the bare `stateSchema:
pipelineStateSchema` and reads story fields through a *type-only* `WorkItemStateExtension`." During the
14.3.1 develop run (the pipeline's Step 3), that mechanism was **empirically disproven** against the
pinned `@mastra/core` 1.38.0: a step **reads** undeclared workflow-state fields fine, but its `setState`
**writes** to fields outside its own `stateSchema` are silently dropped. 6 relocated steps write
story-extension fields, so bare-base would break the pipeline and fail byte-equivalence (NFR4/IV1/IV3).
The story's own Task 6 D1 canary anticipated this ("must be reworked"). This review.2 reworks D1 to the
**extended pipeline-owned schema** mechanism, settles the forced scope expansion, and sharpens the canary.

**Critical Issues:** 1 (D1 unsound) — resolved 🚨→✅
**Important Issues:** 1 (scope: 6 supporting modules unlisted) — resolved ⚠️→✅
**Optional Improvements:** 0

**Implementation Readiness:** 8/10
**Recommendation:** ✅ READY TO IMPLEMENT (status retained)

---

## Evidence

**Framework behavior (pinned `@mastra/core` 1.38.0, zod 4.4.3) — empirically verified via a throwaway probe + dist reading:**
- `validateInputs` defaults to `true` (`chunk-DV4HM5AG.js`, `engine.options?.validateInputs ?? true`); no override exists anywhere in this repo.
- `validateStepStateData` parses each `setState` payload against the step's **own** `stateSchema` and replaces it with the parsed (stripped) value (`chunk-DV4HM5AG.js:11026–11032`), committed at `13290–13298`.
- Probe result — a step with a NARROW base `stateSchema` that reads & writes an extension field:

  | Step's declared `stateSchema` | Reads ext field | `setState` to ext field persists? |
  |---|---|---|
  | narrow base (no ext) | ✅ sees the value | ❌ **dropped** (next step saw the prior value) |
  | wide (includes ext) | ✅ | ✅ persists |

- The step↔workflow `stateSchema` subset check is **type-only/structural** (`SubsetOf<TStepState,TState>`, `workflows/types.d.ts:665`; `.then/.branch/.dountil` at `workflow.d.ts:183,222–230`) — no runtime object-identity compare, so a structurally-identical fresh schema object is safe.
- zod 4.4.3 `base.extend(ext.shape)` is byte-identical to inline `base.extend({...})` (same key order, defaults, `.describe`).

**Write surface — 6 relocated writer steps** (the reason bare-base is unsound):
`detect-lite-mode-step`→`hasSuccessCriteriaTable`/`acCount`; `create-branch-step`→`storyBranch`;
`review-skip-check-step`→`reviewSkip`; `review-story-step`→`reviewClarificationAnswers`;
`develop-loop-body-step`→`mapperContext`; `qa-loop-body-step`→`qaResumePoint`/`qaStoryGateDraft`/`qaClarificationAnswers`.
(`resolve-story-step` also writes extension fields but stays story-side per AC3 with the full schema.)

---

## Corrections Applied (this review.2)

1. ✅ **D1 reworked** — "Extended pipeline-owned schema": every relocated step declares
   `stateSchema: workItemPipelineStateSchema` (a single named export in `pipeline/state/`,
   `= pipelineStateSchema.extend(workItemStateExtensionSchema.shape)`, value-identical to
   `developStoryStateSchema`). `WorkItemStateExtension` changed from a type-only interface to a **zod
   schema** (`workItemStateExtensionSchema`) + composed schema; `state.ts` composes from it (single
   source). Reads typecheck cast-free; writes persist. UNIFORM (all steps) chosen over MIXED.
   Old bare-base + `Partial<WorkItemStateExtension>` casts marked REJECTED with dist citations.
2. ✅ **AC2 reworded** — binding test is the Task 7 grep (no `workflows/develop-story`/`pipelines/`
   import); stateSchema is `workItemPipelineStateSchema` from `pipeline/state/`, not the bare base.
   AC3 (`resolve-story-step` exception) unchanged.
3. ✅ **Relocation Map expanded** with the 6 AC2-forced supporting modules: `input-schema`→`pipeline/state/`;
   `repo-url`(+spec)→`pipeline/tools/`; `pre-finalise-payload`/`qa-clarifications-payload`/
   `review-clarifications-payload`(+specs)→`pipeline/gates/payloads/`; `resolve-story`(+spec)→`pipeline/steps/`.
   `pre-finalise-payload` param retyped to `WorkItemPipelineState`.
4. ✅ **Task 6 canary sharpened** to 3 checks: (a) CR2 `Object.keys(shape)` order + defaults/`.describe`
   diff; (b) write-persistence check (the check bare-base failed); (c) suspend/resume round-trip.
5. ✅ **Writer count corrected 5→6** (added `develop-loop-body`→`mapperContext`).
6. ✅ **Known Debt + constraint added**: `pipeline/state/work-item-extension.ts` value-imports
   `qaGateSchema` from `agents/develop-story/qa-gate-output` (zod-only; not grep-matched; D2/D3-class,
   cleared in 14.4). "writer steps must spread whole prior state into `setState`" added to Technical
   Constraints (partial setState is silently lossy under the wide schema).

---

## Scoring Breakdown

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 9/10 | Structure intact; Change Log v0.4 added |
| Epic Alignment | 9/10 | Serves 14.4's actual constraint (import direction + factory sets workflow schema) |
| Technical Accuracy | 8/10 | D1 now matches verified framework behavior; dist-cited |
| Completeness | 8/10 | Scope now lists all forced module moves; canary covers the write path |
| Consistency | 8/10 | AC2/D1/relocation-map/Task 6 reconciled |
| Quality & Clarity | 8/10 | Mechanism + rejected alternative both documented |

**Overall:** 8/10 — **GO**

---

## Verdict Justification

Score 8/10, zero unresolved Critical issues after the D1 rework. The corrected mechanism is the
**strongest** byte-equivalence option (each step's schema is value-identical to `developStoryStateSchema`),
satisfies the AC2 grep (no `workflows/develop-story` import), and unblocks the 14.4 factory. Story remains
**Ready for Development**.

---

## Next Steps

Re-run `/develop-story` on this story to implement the corrected design (Phase 2): create
`pipeline/state/work-item-extension.ts`, refactor `state.ts`, relocate the 17 steps + 6 supporting modules,
repoint importers, and run the verification suite (tsc, 57 specs assertions-unedited, 12 harnesses, Task 7
grep, the 3-part D1 canary, suspend/resume round-trip).

---

## Review Metadata

- **Reviewer:** Review-Story (targeted decision-correction re-review)
- **Review Date:** 2026-06-15
- **Trigger:** empirical `@mastra/core` 1.38.0 finding during the 14.3.1 develop run (Step 3 halt)
- **Story File:** `story.14.3.1.relocate-genericize-spine-steps.md`
- **Parent Epic:** `epic.14.pipeline-framework-extraction.md`
- **Prior review:** `story.14.3.1.review.1.relocate-genericize-spine-steps.md`
