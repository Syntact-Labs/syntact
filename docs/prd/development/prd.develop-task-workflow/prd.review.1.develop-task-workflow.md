---
title: PRD Review Report — Develop-Task Workflow
domain: development
feature: develop-task-workflow
type: prd-review
review_index: 1
review_date: 2026-06-13
reviewer: Claude (review-prd skill)
prd_file: prd.develop-task-workflow.md
---

# PRD Review Report: Develop-Task Workflow

**Review Date**: 2026-06-13
**Reviewer**: Claude (review-prd skill)
**Output Mode**: Co-located report
**PRD File**: `docs/prd/development/prd.develop-task-workflow/prd.develop-task-workflow.md`

---

## Executive Summary

**Overall Score**: 4.8 / 5.0 — **Excellent** (up from 4.6 after the FR9 fix was applied + grounded)
**Epic/Story Readiness**: ✅ Ready (all findings resolved; epic.14 must land before story *development*)
> **Implementation Status**: ✅ All 4 actionable recommendations applied (M1 + 3 Minor) and the FR9 fix codebase-grounded to PRD v1.2 — 2026-06-13. The 5th recommendation (optional Mermaid metadata header) was intentionally skipped to match sibling-PRD precedent.
**Critical Issues**: 0
**Major Issues**: 1 (**M1 — ✅ resolved**, PRD v1.2)
**Minor Issues**: 4 (3 resolved, 1 intentionally skipped)
**Total Recommendations**: 5

This is a tightly-scoped, validation-shaped brownfield PRD: it adds a second `WorkItemDescriptor`
(`taskDescriptor`) on top of the `createDevelopPipeline` factory that the sibling PRD
`prd.pipeline-framework` (epic.14) delivers. The PRD is unusually accurate — every quantitative
codebase claim verified **exactly**, and every forward dependency on epic.14's not-yet-built layer is
correctly framed as planned (not asserted as present). Cross-PRD consistency with
`prd.pipeline-framework` is excellent: the descriptor shape, base schema name, factory signature, and
target file layout all match the sibling PRD verbatim.

The single substantive issue is a **traceability gap on FR9** (the task status lifecycle + the
writable-surface guard have no dedicated, testable AC). User confirmed this is a real gap to close.

---

## Score Card

| Dimension            | Score       | Notes                                                                                  |
| -------------------- | ----------- | -------------------------------------------------------------------------------------- |
| Template Compliance  | 5.0 / 5     | All brownfield sections present; CR1–CR4 complete; complexity rubric scored; no placeholders. |
| Technical Accuracy   | 4.5 / 5     | All quantitative claims exact; forward deps correctly framed; one minor path-citation slip. |
| Requirements Quality | 4.5 / 5     | FRs capability/mechanism-focused, NFRs SMART, CRs specific; FR3/FR6 mildly prescriptive (acceptable for a porting PRD). |
| Epic/Story Coverage  | 5.0 / 5     | Rubric documented (1/6 → single epic, justified); all FRs traced incl. FR9 (resolved v1.2). |
| Internal Consistency | 4.5 / 5     | Excellent cross-PRD alignment; ADR-0002 ambiguity resolved.                            |
| Staleness/Currency   | 5.0 / 5     | Authored today; forward-looking deps correctly attributed to epic.14, not stale.       |
| **Overall**          | **4.8 / 5** | (as-reviewed 4.6; FR9 fix lifts Epic/Story Coverage 4.0 → 5.0)                          |

---

## Critical Issues (Must Fix)

None.

---

## Major Issues (High Priority)

### M1 — FR9 (status lifecycle + writable-surface guard) lacks a dedicated testable AC  — ✅ RESOLVED (PRD v1.2)

**Location**: PRD §Requirements FR9 (lines 202–206); Story 1.4 AC2 (lines 558–561)
**Severity**: Major
**User decision**: Confirmed — **real gap, add explicit AC.**

FR9 carries two substantive obligations: (a) the task **status lifecycle**
(`📋 Planned → 🔄 In Progress → ⏸️ Paused → ✅ Completed → ❌ Cancelled`, plus the
`Ready for Development` pre-state), and (b) a **writable-surface guard** — "working-dir writes
allowed; task-doc paths refused by the generic file-edit tools." The PRD itself calls this "the
FR6-equivalent write-surface guard for tasks" — i.e. a correctness/safety property, not just metadata.

But no story has an AC that *verifies* either obligation. Story 1.4 AC2 only asserts that
`statusLifecycle` and `writableSections` appear as **fields in the descriptor shape** — it tests
field-presence, not enforcement. There is no AC asserting that the file-edit tools actually refuse a
`docs/tasks/task.{id}.*` write, nor that the lifecycle transitions are honoured.

**Resolution applied (PRD v1.1 → v1.2)** — and **codebase-grounded** on a second pass:

A follow-up verification (`workspace-path-guard.ts` + `task.2`) revealed the FR6 path-level
write-surface guard is **already work-item-agnostic and already covers tasks**:
`isWritableRepoPath()` refuses both `STORY_DOC_RE` and `TASK_DOC_RE` paths plus the shared
`(story|task)\.…\.(gate|qa|bug|implementation|review)` artifact family, and its spec
(`workspace-path-guard.spec.ts`) already asserts rejection of `task.2.workspace-file-edit-tools.md`
and `task.2.gate.1.x.yml`. This guard was delivered and **accepted by `task.2` (2026-06-12)** and is
part of the existing 56-spec baseline.

So the original AC4 draft ("the task analogue of the develop-story FR6 guard") **over-claimed** — it
framed inherited, already-generic machinery as new task-descriptor work. FR9 and Story 1.4 AC4/IV4
were re-scoped to split the two cleanly:

- **(a) Inherited — regression only:** the generic `workspace-path-guard` already refuses
  `task.{id}.*` paths; AC4(a) asserts this still holds through the task pipeline with **no guard code
  added/modified** (CR4).
- **(b) New — descriptor surface:** the genuinely task-specific part is `taskDescriptor.writableSections`
  (the task-doc *section* allowlist — status, change log, implementation notes; the story-section
  allowlist `isWritableStorySection` in `develop-output.ts` is currently hardcoded and gets
  parameterized by **epic.14 Story 14.5**) plus the task `statusLifecycle`. AC4(b) asserts the
  deterministic task-doc/dev-record tool applies the **task** sections + lifecycle, with NFR7 escalation
  if the generic doc tool can't consume them unmodified.

FR9 is now **fully traced AND codebase-grounded** — the enforcement substrate provably exists; epic.15
supplies only descriptor values. IV4 confirms the story write surface (`workspace-path-guard`,
`isWritableStorySection`, story dev-record/story-edit tools, `developStoryStateSchema`) is untouched.
**Status: ✅ Resolved.**

---

## Minor Issues / Suggestions

### m1 — Path-citation shorthand inconsistency (`resolve-story-step.ts`)

**Location**: §Existing Project Overview → Analysis Source (line 40)
**Severity**: Minor

The PRD cites "the story descriptor axes (`workflows/develop-story/state.ts`,
`steps/resolve-story-step.ts`, `tools/develop-story/tracker/`)." The middle path is wrong: the file
actually lives at `src/mastra/workflows/develop-story/steps/resolve-story-step.ts` — the
`workflows/develop-story/` prefix was dropped, while the two sibling citations keep their prefix.
(Both `state.ts` and the `tracker/` dir verified at their cited locations.)

**Recommendation**: Change `steps/resolve-story-step.ts` →
`workflows/develop-story/steps/resolve-story-step.ts` for consistency. (Note: post-epic.14 all three
relocate under `pipelines/develop-story/…`, so this is a transitional citation either way.)

### m2 — ADR 0002 ownership ambiguity

**Location**: §Analysis Source (lines 43–44)
**Severity**: Minor
**User decision**: Confirmed — **task.7 (standalone) is the canonical owner.**

The PRD attributes ADR 0002 (skill→workflow porting map) to "Task 7 / epic.14 Story 1.6." A standalone
`docs/tasks/task.7.adr-porting-map/` exists on disk and is the owner.

**Recommendation**: Drop the "/ epic.14 Story 1.6" alternate attribution; cite `task.7` as the sole
author of ADR 0002.

### m3 — Dogfood-candidate availability is an implicit sequencing risk

**Location**: FR11 (lines 211–213); Story 1.5 AC1 (lines 583–586)
**Severity**: Minor (informational)

Story 1.5 requires running a "real technical task (candidate `task.8` or `task.9`)" end-to-end. Both
`task.8.per-role-model-config` and `task.9.scorers-evals-production-agents` exist. The dogfood needs a
task that is simultaneously **unblocked** and **still un-implemented** at Story 1.5 time — if both
candidates are developed (via the `/develop-task` skill or manually) before epic.15 Story 1.5 runs,
there is no fresh task left to dogfood.

**Recommendation**: No PRD change required, but consider adding a one-line note to Story 1.5 reserving
a dogfood candidate (or widening the candidate pool to "any unblocked, undeveloped task at story
time") so the proof isn't starved by parallel task development.

### m4 — System Topology Mermaid block has no `mermaid-architect` metadata header

**Location**: §System Topology (lines 315–353)
**Severity**: Minor (Mermaid validation: **pass with notes**)

The diagram is syntactically valid, uses a `classDef`/`class` to highlight the new node, and its
actors (composition root, descriptors, factory, shared `pipeline/` subsystems) match the surrounding
prose with no architectural violations. It lacks the `<!-- mermaid-architect: … -->` metadata header,
but the sibling `prd.pipeline-framework` uses the identical convention, so this is consistent with
project precedent.

**Recommendation**: Optional — add the metadata header for convention completeness, or leave as-is to
match the sibling PRD.

---

## Technical Accuracy Audit

| Claim in PRD                                                  | Verification Result                                                                 | Status        |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ------------- |
| "56 co-located specs and 12 integration harnesses"           | `find src/mastra -name '*.spec.ts'` = **56**; `*.harness.ts` = **12**              | ✅ Exact       |
| "8 tracker specs"                                            | `src/mastra/tools/develop-story/tracker/` has **8** `.spec.ts`                      | ✅ Exact       |
| `MAX_ITER=5`, `MAX_QA_CYCLES=5`                              | `develop-loop-check.ts:2`, `qa-loop-check.ts:2` — both `= 5`                        | ✅ Verified    |
| "all four Epic 13 approval gates"                            | `approval-gates.ts`: `review-clarifications, qa-clarifications, pre-finalise, on-halt` | ✅ Exact (4)   |
| `developStoryWorkflow` + `resumeDevelopStoryRun`            | `workflows/develop-story/develop-story-workflow.ts`; `workspace/develop-story/resume-run.ts:64` | ✅ Verified |
| `developStoryWorkflow` registered in `index.ts`             | `src/mastra/index.ts:22` (import), `:48` (`workflows: { developStoryWorkflow }`)    | ✅ Verified    |
| ADR 0001 (lifecycle & side-effect ownership)                | `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` | ✅ Verified |
| ADR 0002 "planned (Task 7)"                                 | Not yet authored; `task.7.adr-porting-map` exists as the planned owner               | ✅ Correctly framed as planned |
| `/develop-task` skill + references                          | `.agents/skills/develop-task/` (SKILL.md + 30 references) via `.claude/skills` symlink | ✅ Verified |
| `docs/tasks/task-registry.md`, task.8 / task.9              | Registry exists ("Next Available Task Number: 12"); `task.8`, `task.9` dirs exist   | ✅ Verified    |
| Sibling `prd.pipeline-framework` (epic.14, WorkItemDescriptor) | `docs/prd/development/prd.pipeline-framework/`; FR2 defines the contract            | ✅ Verified    |
| Registry: epic.13, epic.14 exist; next = epic.15            | `epic-registry.md`: 13 & 14 registered; "Next Available Epic Number: 15"            | ✅ Verified    |
| `createDevelopPipeline`, `WorkItemDescriptor`, `pipelineStateSchema` | **Do not exist in code yet** — epic.14 deliverables, PRD frames as such      | ✅ Correctly framed as future |
| `src/mastra/pipeline/`, `pipelines/develop-story/`, `pipelines/develop-task/` | Do not exist yet — epic.14 creates the layout (move-only refactor)    | ✅ Correctly framed as future |
| `steps/resolve-story-step.ts` (Analysis Source shorthand)   | Actually `workflows/develop-story/steps/resolve-story-step.ts`                      | ⚠️ Minor path slip (m1) |

**Net**: Every verifiable claim is accurate; every reference to epic.14's not-yet-built layer is
correctly attributed to epic.14 as a prerequisite. One trivial path-citation shorthand slip (m1).

---

## Cross-PRD Consistency Check (`prd.pipeline-framework` / epic.14)

| This PRD's assumption                                        | `prd.pipeline-framework` source                                              | Match |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ----- |
| `WorkItemDescriptor` shape `{ kind, artifactNaming, branchStrategy, statusLifecycle, writableSections, resolveStep, agents{review,develop,qa,qaFix,finalise,commit} }` | FR2 (line 146) + Story 1.4 AC1 (line 516) — identical shape | ✅ Exact |
| `developTaskStateSchema = pipelineStateSchema.extend({…})`  | Story 1.1: `developStoryStateSchema = pipelineStateSchema.extend({…})` (line 449) | ✅ Same base + pattern |
| `developTaskWorkflow = createDevelopPipeline(taskDescriptor)` | FR3/FR4: `createDevelopPipeline(descriptor)` factory; story is `createDevelopPipeline(storyDescriptor)` | ✅ Same signature |
| `pipelines/develop-story/` is "from epic.14 — unchanged"    | epic.14 is a move-only refactor relocating develop-story into `pipelines/`    | ✅ Consistent |
| Shared `pipeline/` layer reused unmodified                  | epic.14 FR1 establishes `src/mastra/pipeline/`                                | ✅ Consistent |

The two PRDs are a coherent pair: epic.14 specifies the contract and the layout; epic.15 consumes them
without divergence. NFR7 (escalate contract gaps to epic.14, don't patch locally) is the correct seam.

---

## Requirements Traceability Matrix

| Requirement | Story            | AC(s)                | IV?  | Status                          |
| ----------- | ---------------- | -------------------- | ---- | ------------------------------- |
| FR1 (taskDescriptor exists) | 1.4 | AC2                  | Yes  | ✅ Traced                        |
| FR2 (createDevelopPipeline) | 1.4 | AC2                  | Yes  | ✅ Traced                        |
| FR3 (task.{id}.* naming)    | 1.3 | AC1                  | Yes (IV3) | ✅ Traced                   |
| FR4 (branch from develop)   | 1.2 | AC2                  | Yes  | ✅ Traced                        |
| FR5 (resolve step)          | 1.2 | AC1                  | Yes  | ✅ Traced                        |
| FR6 (state .extend)         | 1.1 | AC1, AC2             | Yes  | ✅ Traced                        |
| FR7 (standalone tracker)    | 1.3 | AC2                  | Yes (IV2) | ✅ Traced                   |
| FR8 (review/qa agents)      | 1.4 | AC1                  | Yes  | ✅ Traced                        |
| FR9 (status lifecycle + writable-surface guard) | 1.4 | AC2 + **AC4** (enforcement) | Yes (IV4) | ✅ **Traced (resolved v1.2; path guard inherited from task.2, descriptor supplies sections+lifecycle)** |
| FR10 (cold-resume + registration) | 1.4 | AC3            | Yes (IV2) | ✅ Traced                   |
| FR11 (dogfood)              | 1.5 | AC1                  | Yes  | ✅ Traced                        |
| NFR1 (56 specs/12 harnesses green) | all | IV1 (every story) | Yes  | ✅ Traced                        |
| NFR2 (tsc clean)            | all | IV2/IV3              | Yes  | ✅ Traced                        |
| NFR3 (reuse loops/gates)    | 1.4 | IV2                  | Yes  | ✅ Traced                        |
| NFR4 (new specs + harness)  | 1.1–1.5 | per-story ACs + 1.5 AC2 | Yes | ✅ Traced                    |
| NFR5 (additive index.ts)    | 1.4 | AC3                  | Yes (IV1) | ✅ Traced                   |
| NFR7 (contract unmodified)  | 1.4 | AC2                  | Yes (IV3) | ✅ Traced                   |
| CR1–CR4                     | 1.1–1.4 | distributed across ACs/IVs | Yes | ✅ Traced                  |

**All traced.** FR9 was the one partial at review time (field-presence only); resolved in PRD v1.2 via
Story 1.4 AC4/IV4 (see M1). Every FR/NFR/CR now maps to a story, AC, and IV.

---

## Staleness Assessment

| PRD Claim                                       | Current Codebase State                                  | Status        |
| ----------------------------------------------- | ------------------------------------------------------- | ------------- |
| PRD `created`/`updated` = 2026-06-13            | Authored today                                          | ✅ Current     |
| develop-story = "one production pipeline today" | Confirmed — only `developStoryWorkflow` registered      | ✅ Current     |
| epic.14 "in progress"; `pipeline/` layer planned | No `pipeline/`/`pipelines/` dirs yet — epic.14 not landed | ✅ Accurately framed (dependency note present, line 151-153) |
| Existing suite = 56 specs / 12 harnesses        | Exact match today                                       | ✅ Current     |

No staleness. The PRD's forward-looking claims are explicitly gated behind the epic.14 prerequisite
(dependency note at lines 151–153 and the Epic 1 prerequisite block at lines 458–470).

---

## Requirements Quality Summary

| Check                  | Result                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Measurability          | PASS — NFRs carry concrete bars (56/12 + new specs/harness, `tsc --noEmit` clean, additive-only). |
| Implementation Leakage | PASS (with note) — Mastra/zod/octokit/jira.js are the existing-stack *capability*, not new prescriptions. FR3/FR6 prescribe mechanism (`.extend()`, exact var names) but that is the porting deliverable itself — acceptable by design. |
| Traceability to Goals  | PASS — every FR maps to a stated Goal (descriptor, factory wiring, production parity, dogfood, contract validation). |
| NFR SMART Criteria     | PASS — each NFR specific, measured, achievable, relevant, condition-bound ("after each story"). |
| CR Completeness        | PASS — CR1 (API), CR2 (state), CR3 (consistency), CR4 (integration) all present and specific.   |
| **Total**              | **5 / 5 passed**                                                                                |

---

## Recommended Actions (Prioritised)

1. ✅ **[Major] Close the FR9 traceability gap** — added Story 1.4 **AC4/IV4**, then codebase-grounded
   them (PRD v1.2): the path-level guard is **inherited unchanged** from task.2 (already refuses
   `task.{id}.*` paths — regression assertion), and the new descriptor surface is `writableSections`
   (task-doc sections) + `statusLifecycle`, applied by the deterministic task-doc tool with NFR7
   escalation. *(M1 — user confirmed: real gap → resolved + grounded.)*
2. ✅ **[Minor] Fix ADR 0002 attribution** — now cites `task.7` (`task.7.adr-porting-map`) as sole
   owner; dropped "/ epic.14 Story 1.6." *(m2 — user confirmed.)*
3. ✅ **[Minor] Fix path-citation shorthand** — `steps/resolve-story-step.ts` →
   `workflows/develop-story/steps/resolve-story-step.ts`. *(m1)*
4. ✅ **[Minor] Note dogfood-candidate reservation** — Story 1.5 AC1 widened to "any unblocked,
   undeveloped remediation task … reserved so the dogfood is not starved by parallel task
   development." *(m3)*
5. ⏭️ skipped — **[Minor, optional] Mermaid metadata header** — intentionally left as-is to match the
   sibling `prd.pipeline-framework` precedent (the report flagged this as optional). *(m4)*

---

## User Decisions Captured

| Question Point | Decision |
| -------------- | -------- |
| Output mode (Step 0) | Co-located report |
| FR9 trace gap (M1) | **Real gap — add explicit AC** (flagged Major) |
| ADR 0002 owner (m2) | **task.7 (standalone)** — correct PRD to drop alternate attribution |

---

## PRD Split Recommendation

None. The complexity rubric (1/6 → single epic) is correctly applied and justified: the natural
sibling functional area (the framework extraction) is already its own PRD/epic (epic.14). 5 stories,
one epic, one coherent deliverable. No split warranted.

---

## Final Verdict

✅ **Ready for epic creation — all findings resolved (PRD v1.2).** Recommendations #1 (FR9, now
codebase-grounded) and #2–#4 are applied; #5 (Mermaid header) was intentionally skipped to match
sibling-PRD precedent. Story *development* remains gated on epic.14 landing the `createDevelopPipeline`
factory and `pipeline/` layer (the PRD states this correctly). One forward dependency to carry into
`/create-epic`: FR9's `writableSections` parameterization relies on epic.14 Story 14.5 making the
deterministic doc tool's section allowlist descriptor-driven — if it lands story-hardcoded, that is the
NFR7 finding FR9/AC4(b) anticipates.
