# Story Review Report: Story 14.3.1 — Relocate + genericize the develop-story spine step wrappers

**Reviewed:** 2026-06-15
**Review Depth:** Standard (with code-finding verification via Explore subagents)
**Story Status:** Draft → **Ready for Development** (promoted on this review)
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-15

---

## Executive Summary

Story 14.3.1 is a well-researched, accurately-sourced precursor extracted from the 14.4 develop-run halt. Independent code verification confirmed 8 of 9 factual claims exactly (18 spine wrappers, all-18 state-schema coupling, the 7 agent / 9 tool imports, the `pipeline/` structure, and the 57+12 proof bar). The one correction is material: `mastra` is **not** in the step `execute` context today, which makes the story's recommended D2 mechanism (registry-string lookup) non-viable as written. The four open decisions were settled in review (D1→a, D2→b, D3→defer); the story has been updated, the title corrected, a byte-equivalence canary added, and the status promoted.

**Critical Issues:** 0 🚨
**Important Issues:** 5 ⚠️ (all resolved or flagged-as-follow-up)
**Optional Improvements:** 3 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format** — **Comprehensive report.** Impact: this report saved; fixes applied to the story.

**Q2: D1 — state-field read mechanism** — **(a) Generic state param.** Impact: each relocated step declares `stateSchema: pipelineStateSchema` and reads story fields through `PipelineState & Partial<WorkItemStateExtension>` (new interface in `pipeline/state/`). Task 1 rewritten to lock this; Task 6 gained the stateSchema-narrowing byte-equivalence canary.

**Q3: D2 — story-agent static imports** — **(b) Defer to 14.4.** Impact: the 7 agent imports stay as known prose-only debt; no `mastra.getAgent(...)` rework in this story (verification showed `mastra` is absent from the step `execute` context). Task 4 rewritten accordingly.

**Q4: Relocation map + D3** — **Accept map + defer D3.** Impact: proposed homes confirmed; `tools/develop-story/*` imports left as-is and carried to 14.4 `descriptor.artifactNaming`.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND → fixed

### Important
- **Title used colon form** `# Story 14.3.1: …`. Canon is the bracket form `# [Story 14.3.1] …` (the colon-dot form is stripped by `normaliseStorySummary` on push, but the local doc title would show the wrong format). **✅ Fixed.**
- **`github_issue:` is blank** in frontmatter. GitHub is the active tracker (parent epic is [#163](https://github.com/Gamaroff/syntact/issues/163)). ⏭️ **Flagged — not auto-synced.** No tracker issue was created; run `/sync-github-story` (or `develop-story` will create it) when you want it linked. Left unwritten to respect manual-sync norms while the story was still being scoped.

### Optional
- Missing template stub sections (Dev Agent Record, QA Results). **✅ Added** empty stubs.

---

## 2. Epic Alignment

**Status:** ALIGNED (with one cross-doc consistency follow-up)

The story correctly implements the FR1/FR3 unblock-the-factory intent and inherits the NFR1/NFR3/NFR4/NFR5 + CR1/CR2 proof bar verbatim. Dependencies on 14.1–14.3 are satisfied **in code** — `pipeline/{state,workspace,tracker,gates,loops,tools}` all exist.

### Important (follow-up — epic-doc edit, not applied here)
- **epic.14 body does not register 14.3.1** in its story list, and still lists 14.1–14.3 as "❌ Not Started" despite their `pipeline/` deliverables existing on disk. This is the known [docs-truth-pass-decay](docs-truth-pass-decay.md) pattern. **Recommend** a small epic edit to (a) insert 14.3.1 into the sequence between 14.3 and 14.4 and (b) reconcile 14.1–14.3 status against live state. Left for a separate epic-doc pass (out of the story file's scope).

---

## 3. Technical Accuracy

**Status:** ACCURATE (one recommendation corrected)
**Hallucinations Detected:** 0

Every technical claim in the story was independently verified and held up:

| Claim | Result |
|-------|--------|
| 18 spine `createStep` wrappers in `workflows/develop-story/steps/`, assembled at `develop-story-workflow.ts:97-159` | ✅ PASS |
| All 18 import `developStoryStateSchema` from `../state` | ✅ PASS |
| 7 steps import story agents (exact list) | ✅ PASS |
| 9 steps import story tools | ✅ PASS |
| `pipeline/{state,workspace,tracker,gates,loops,tools}` exist; no `pipeline/steps/` yet | ✅ PASS |
| Gate helpers + `resume-run.ts` still type-import `DevelopStoryState` (14.4 scope) | ✅ PASS |
| Base `pipelineStateSchema` exists; all named story-extension fields present | ✅ PASS |
| 57 specs + 12 harnesses across the tree | ✅ PASS (only 4 specs actually co-located in `steps/`) |

### Important (corrected)
- **D2 recommendation rested on an unverified assumption.** The story recommended "(a) registry-string lookup via `mastra.getAgent(...)` if `mastra` injection is clean." Verification: the step `execute` signature is `{ state, setState, requestContext, suspend, resumeData, bail }` — **`mastra` is not present**, and agents are invoked via static import (`await reviewAgent.generate(...)`). So (a) is not viable without a wrapper change. **✅ Resolved** by settling D2→(b) defer.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (gaps closed in review)

ACs map cleanly to tasks; the proof bar (57 specs + 12 harnesses, assertions unedited; `tsc --noEmit`; Task 7 grep) is concrete and measurable. Rollback plan is sound (single PR, no durable-state change).

### Important (closed)
- **No explicit proof that narrowing each step's declared `stateSchema` to base preserves suspend/resume payloads.** This is the single highest-risk facet of D1-a: if a step's declared schema participates in persistence/validation at the step boundary, narrowing it could change IV3 payloads. The workflow-level schema is unchanged (AC4), so this is likely safe — but it must be proven, not assumed. **✅ Added** the stateSchema-narrowing canary subtask to Task 6.

### Optional
- AC1's "co-located … specs moving alongside" is technically correct but worth knowing only ~4 specs live in `steps/`; the bulk of the 57/12 suite stays put and merely re-points imports. Non-blocking.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT

No internal contradictions. The story's claims about 14.4 (§Layering invariant, AC2, Task 3 scope) match 14.4's actual content, including 14.4 review IT-1's correction that gate steps **and** `resume-run.ts` are the complete inbound-seam set (correctly left to 14.4 Task 3, not pulled into 14.3.1). The only cross-doc inconsistency is the stale epic story-list status noted in §2.

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 9/10
- Acceptance Criteria: 9/10 (measurable: grep-clean, byte-identical, suite-green)
- Tasks/Subtasks: 8/10 (now lock the settled mechanisms)
- Dev Notes: 9/10 (verified findings with `git grep` evidence; settled-decision table added)
- Testing Guidance: 9/10

**Overall Clarity:** 9/10

### Scope/Split assessment
6 tasks, 18-file move, ~13h, high-risk byte-equivalence proof — under one sprint and **tightly coupled** (one PR is required for the revert-to-rollback property). **No split recommended.** Splitting the precursor out of 14.4 (rather than further) was the correct call: 14.4's own implementation report flagged it as "well beyond the two-new-files framing."

---

## 7. Previous Story Context

**Status:** CONSISTENT

Strong continuity with the 14.4 halt analysis and review report. 14.3.1 is the discovered precursor; its scope precisely fills the gap 14.4 surfaced (spine wrappers never relocated by 14.1–14.3). The review's key reframe — that **only D1 unblocks the factory**, while D2/D3 are deferrable prose-debt — strengthens the boundary between 14.3.1 (relocate + state-decouple) and 14.4 (agent/tool decouple via descriptor).

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 5
1. ✅ Fix title to bracket form — **applied**.
2. ✅ Settle D1 → generic state param; lock in Task 1 — **applied**.
3. ✅ Settle D2 → defer (mastra not in execute context); lock in Task 4 — **applied**.
4. ✅ Add stateSchema-narrowing byte-equivalence canary to Task 6 — **applied**.
5. ⏭️ Register 14.3.1 in the epic.14 story list + reconcile 14.1–14.3 status — **follow-up (epic-doc edit)**; ⏭️ link `github_issue` via `/sync-github-story` when ready.

### Consider (Optional) — 3
1. ✅ Add Dev Agent Record + QA Results stubs — **applied**.
2. Clarify AC1 spec-count nuance (only ~4 specs co-located) — left as-is.
3. Effort estimate (13h) is plausible but slightly light given the D1 type-gymnastics + global proof bar; watch during develop.

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 8/10 (title + stubs fixed; `github_issue` still unlinked)
- Epic Alignment: 8/10 (deps met in code; epic-body registration stale)
- Technical Accuracy: 9/10 (findings verified; D2 recommendation corrected)
- Completeness: 8/10 (D1 canary now explicit)
- Consistency: 8/10 (epic status staleness only)
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Floor gate:** Not triggered (Technical Accuracy ≥ 6 and Completeness ≥ 6).

**Confidence Level for Successful Implementation:** Medium-High. The single live risk is D1-a byte-equivalence at the step-schema boundary — now an explicit Task 6 canary rather than a silent assumption.

**Recommendation:** ✅ **READY TO IMPLEMENT** — score 8/10, zero criticals, all open decisions settled.

---

## Next Steps

1. Run `/develop` (or the `develop-story` pipeline) on 14.3.1 — implement D1-a, relocate per the accepted map, keep D2/D3 imports as recorded debt.
2. Treat the **Task 6 stateSchema-narrowing canary** as a gating check, not a formality.
3. Separately: link `github_issue` (`/sync-github-story`) and reconcile the epic.14 story list (insert 14.3.1, refresh 14.1–14.3 status).
4. On merge, unblock 14.4 (`createDevelopPipeline` factory + descriptor).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-15
- **Review Depth:** Standard + code verification
- **Story File:** `story.14.3.1.relocate-genericize-spine-steps.md`
- **Parent Epic:** `epic.14.pipeline-framework-extraction.md`
- **Architecture/Code Consulted:** `develop-story-workflow.ts`, `workflows/develop-story/steps/*`, `pipeline/{state,gates,workspace,loops}`, story 14.4 + its review/implementation reports
