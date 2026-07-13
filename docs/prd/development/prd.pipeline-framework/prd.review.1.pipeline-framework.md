# PRD Review Report: Pipeline Framework Extraction

**Review Date**: 2026-06-13
**Reviewer**: Claude (review-prd skill)
**Output Mode**: Report
**PRD File**: prd.pipeline-framework.md

---

## Executive Summary

**Overall Score**: 4.6 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 5
**Total Recommendations**: 5
**Epic/Story Readiness**: ✅ Ready for epic/story work
> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-06-13 (PRD v1.1)

This is an unusually accurate, well-grounded PRD. Every load-bearing quantitative claim was
verified against the live `src/mastra/` tree and the surrounding docs and **all checked out**:
the file counts, the dependency versions, the loop bounds, the gate/tool/tracker inventory, the
ADR and sibling-PRD references, and the epic-registry next number. The remaining findings are
precision/wording nits, not substance. No blocker stands between this PRD and `/create-epic`.

---

## Score Card

| Dimension            | Score   | Notes                                                                                              |
| -------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| Template Compliance  | 4.5/5   | All brownfield sections, 6-signal rubric, change log, frontmatter present. One status/decision nit.|
| Technical Accuracy   | 4.5/5   | All counts/versions/constants verified. Two wording imprecisions ("source files", "tracker harnesses"). |
| Requirements Quality | 5/5     | 8 FRs capability-focused; 6 NFRs SMART with concrete bars; CR1–CR4 complete and specific.          |
| Epic/Story Coverage  | 4.5/5   | All 8 FRs trace to inline stories with AC + IV; rubric documented. Story 1.6/Task 7 linkage noted. |
| Internal Consistency | 4.5/5   | Minor: counts framing, frontmatter status vs final decision.                                       |
| Staleness/Currency   | 5/5     | Created/updated 2026-06-13 (today); claims verified against current tree.                           |
| **Overall**          | **4.6/5** |                                                                                                  |

---

## Critical Issues (Must Fix)

None.

---

## Major Issues (High Priority)

None.

---

## Minor Issues / Suggestions

### M1 — "189 source files" conflates test files with source

**Location**: Intro → Existing Project Overview (line 30); Current Project State (line 49); Change Log (line 129); Complexity prose throughout.
**Severity**: Minor
**Finding**: The PRD says "189 TypeScript **source** files" and "**183 of the 189 source files** … live beneath `*/develop-story/`". Verified counts:
- `find src/mastra -name '*.ts'` → **189** total (this number **includes** the 56 specs + 12 harnesses).
- Non-test source (`! -name '*.spec.ts' ! -name '*.harness.ts'`) → **121**, of which **115** are under `develop-story/`.
- All `.ts` under `develop-story/` → **183**.

So the **183/189 ratio is correct for all `.ts` files**, but calling all 189 "source files" while *separately* counting "56 specs and 12 harnesses" is internally inconsistent (the 68 test files are double-counted in spirit). The 96%-coupled thesis holds robustly either way (115/121 = 95% non-test; 183/189 = 96.8% all-`.ts`).
**Recommendation**: Reword to "**189 `.ts` files** (121 non-test source + 56 specs + 12 harnesses); **183 of the 189** live under `*/develop-story/`" — or state both ratios. Avoid the word "source" for the 189 figure.

### M2 — "tracker harnesses" implies a file that doesn't exist

**Location**: CR4 (line 198); Story 1.3 IV2 (line 486 — "proven by the tracker harnesses (CR4)"); Architect Prompt integration-testing list (line 610).
**Severity**: Minor
**Finding**: There is **no** `*.harness.ts` named for tracker or workspace. The 12 harness files are: `approval-gate-step`, `approval-transport`, `bug-report`, `deny-teardown`, `file-edit-tools`, `on-halt-gate-step`, `pre-finalise-gate`, `qa-clarifications-gate`, `resume-gate`, `resume-represent`, `resume-run`, `review-clarifications-gate`. Tracker behaviour **is** genuinely covered — by **3 harnesses that import the adapters** (`approval-transport`, `on-halt-gate-step`, `pre-finalise-gate`) plus **8 tracker specs** (`github-adapter`, `jira-adapter`, `bitbucket-adapter`, `publish-tracker-adapter`, `resolve-tracker`, `tracker-hooks`, `creds`, `with-retry`). So the proof bar is real; only the label "tracker harnesses" is inaccurate.
**Recommendation**: Reword to "proven by the tracker specs and the gate/transport harnesses that exercise the adapters (`approval-transport`, `on-halt-gate-step`, `pre-finalise-gate`)". Same fix in the Architect Prompt's harness enumeration ("tracker, … workspace" → name the actual coverage).

### M3 — Frontmatter `status: Draft` contradicts the embedded final decision

**Location**: Frontmatter (line 6) vs Checklist Results → Final Decision (line 579, "READY FOR EPIC CREATION").
**Severity**: Minor
**Recommendation**: Set `status: Approved` (or `Ready`) to match the embedded decision, or soften the Final Decision to "ready pending sign-off". Pick one source of truth.

### M4 — Story 1.6 ⇄ Task 7 deliver the same ADR (intentional — linkage should be explicit)

**Location**: Story 1.6 (lines 397–419, "Implemented via Task 7 in the plan") and `docs/tasks/task.7.adr-porting-map/` (status 📋 Planned).
**Severity**: Minor (confirmed intentional by author during review)
**Finding**: Both produce `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`. **User decision (this review): keep both** — Task 7 is the executable vehicle; Story 1.6 is the PRD-level requirement frame.
**Recommendation**: Make the linkage bidirectional and unambiguous so neither is worked twice: add a one-line note in Story 1.6 ("Deliverable executed by Task 7; this story is the requirement frame and acceptance gate") and a reciprocal pointer in `task.7` frontmatter/overview back to epic.14 Story 1.6. When `/create-epic` runs, ensure Story 1.6's AC reads as "verify ADR 0002 (delivered by Task 7) satisfies the porting-template criteria" rather than re-authoring it.

### M5 — Story numbering presents 1.6 before 1.1 (deliberate but reads oddly)

**Location**: Epic Details, story order (line 397 onward).
**Severity**: Minor (cosmetic)
**Finding**: Stories appear 1.6 → 1.1 → 1.2 → … → 1.5. The PRD explains this ("sequenced first by convenience; doc-only"). Acceptable, but a reader scanning the epic sees a non-monotonic list.
**Recommendation**: Either renumber the ADR story to 1.0 / keep it as 1.6 but add an explicit "Execution order" line at the top of Epic Details listing the intended sequence (1.6 → 1.1 → 1.2 → 1.3 → 1.4 → 1.5). Low priority.

---

## Technical Accuracy Audit

| Claim in PRD                                                       | Verification Result                                                                                     | Status        |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------- |
| 189 TypeScript files under `src/mastra/`                           | `find src/mastra -name '*.ts'` → 189 (incl. 56 specs + 12 harnesses; 121 non-test)                      | ⚠️ Imprecise (M1) |
| 183 of 189 coupled to `*/develop-story/`                           | 183 `.ts` under `develop-story/` (115 non-test of 121)                                                  | ✅ Verified    |
| 4 `develop-story` roots: tools/workflows/workspace/agents          | `agents/`, `tools/`, `workflows/`, `workspace/develop-story` all present                                | ✅ Verified    |
| 56 co-located specs                                               | `find … -name '*.spec.ts'` → 56                                                                          | ✅ Verified    |
| 12 integration harnesses                                          | `find … -name '*.harness.ts'` → 12                                                                       | ✅ Verified    |
| `@mastra/core ^1.38.0`, `zod ^4`, Node ≥22.13, ESM, strip-types    | package.json: `^1.38.0`, `zod ^4.4.3`, `"node": ">=22.13.0"`, `"type":"module"`, strip-types test script | ✅ Verified    |
| `developStoryWorkflow` registered in `index.ts`                   | `src/mastra/index.ts:48` `workflows: { developStoryWorkflow }`                                          | ✅ Verified    |
| `MAX_ITER=5`, `MAX_QA_CYCLES=5`                                    | `develop-loop-check.ts:9` = 5; `qa-loop-check.ts:9` = 5                                                  | ✅ Verified    |
| Four approval gates / on-halt machinery exist                     | `approval-gate-step.ts`, `approval-gates.ts`, `on-halt-gate-step.ts`, resume/rematerialize gate steps    | ✅ Verified    |
| Generic tools run-command/file-edit/run-tests/repo-root/commit/branch | All present under `tools/develop-story/` (commit = `commit-push-tool.ts`+`commit.ts`)               | ✅ Verified    |
| Tracker adapters github/jira/bitbucket + creds/hooks/retry         | All present under `tools/develop-story/tracker/`                                                        | ✅ Verified    |
| `SYNTACT_SANDBOX_PROVIDER` env var                                | `workspace/develop-story/sandbox.ts:21,27`                                                              | ✅ Verified    |
| ADR 0001 exists at cited path                                     | `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`                 | ✅ Verified    |
| ADR 0002 to be created (FR8 / Story 1.6)                          | No `adr.0002.*` file yet — correctly described as a deliverable                                         | ✅ Verified    |
| Sibling PRD `prd.develop-story-workflow`                          | `docs/prd/development/prd.develop-story-workflow/` exists                                               | ✅ Verified    |
| Remediation plan finding **F10**                                  | `pipeline-review-remediation-plan.md:101` (F10) + line 44 (epic.14 row)                                 | ✅ Verified    |
| Epic-registry next number = 14                                    | Registry table runs 1→13; 14 is the next free number                                                    | ✅ Verified    |
| `pipeline/` and `pipelines/` are NEW (don't exist yet)            | Neither directory exists under `src/mastra/`                                                            | ✅ Verified    |
| Referenced Tasks 2/3/6/7 exist                                    | `task.2.workspace-file-edit-tools`, `task.3.qa-bug-report-artifacts`, `task.6.ci-typecheck-lint`, `task.7.adr-porting-map` | ✅ Verified |

---

## Requirements Traceability Matrix

> No child epic/story files exist yet (epic.14 not created). Stories below are the inline
> definitions in the PRD's Epic Details. All 8 FRs trace to at least one inline story with AC + IV.

| Requirement | Inline Story            | AC(s)        | IV Present? | Status          |
| ----------- | ----------------------- | ------------ | ----------- | --------------- |
| FR1 (pipeline/ layer) | 1.1 / 1.2 / 1.3 | 1.1.1, 1.2.1, 1.3.1 | Yes | ✅ Fully traced |
| FR2 (WorkItemDescriptor) | 1.4         | 1.4.1        | Yes (IV1–3) | ✅ Fully traced |
| FR3 (createDevelopPipeline) | 1.4      | 1.4.2        | Yes (IV1–3) | ✅ Fully traced |
| FR4 (re-express develop-story) | 1.4   | 1.4.3        | Yes (IV1–3) | ✅ Fully traced |
| FR5 (.extend base state) | 1.1        | 1.1.1, 1.1.2 | Yes (IV1–3) | ✅ Fully traced |
| FR6 (agent templates)    | 1.5        | 1.5.1, 1.5.2 | Yes (IV1–3) | ✅ Fully traced |
| FR7 (relocate tools)     | 1.2        | 1.2.1, 1.2.3 | Yes (IV1–3) | ✅ Fully traced |
| FR8 (ADR 0002 porting map)| 1.6 (+Task 7) | 1.6.1–1.6.3 | Yes (IV1–3) | ✅ Fully traced (see M4) |
| NFR1–NFR6                 | Epic Integration Reqs + per-story IV | — | Yes | ✅ Traced |
| CR1–CR4                   | 1.4 (CR1), 1.1 (CR2), all (CR3), 1.3 (CR4) | — | Yes | ✅ Traced |

---

## Staleness Assessment

| PRD Claim                                  | Current Codebase State                                  | Status      |
| ------------------------------------------ | ------------------------------------------------------- | ----------- |
| Counts (189/183/56/12)                     | Match the live tree as of 2026-06-13                    | ✅ Current   |
| `pipeline/` not yet built                  | Confirmed absent                                        | ✅ Current   |
| ADR 0002 not yet authored                  | Confirmed absent                                        | ✅ Current   |
| Stack versions                             | Match package.json                                      | ✅ Current   |
| created/updated 2026-06-13                 | Authored today; no drift                                | ✅ Current   |

No staleness detected.

---

## Mermaid Diagram Validation

**System Topology** (lines 251–288): flowchart TB with `Composition root`, `pipelines/` (descriptors),
the factory node, and `pipeline/` (6 subsystems). **Verdict: pass.** Syntax is valid (balanced
`subgraph`/`end`, well-formed edges, `classDef deferred` + `class TD deferred`). Architecturally
consistent with the prose: descriptors depend on the generic layer only via `createDevelopPipeline`
+ the descriptor contract, never the reverse; the deferred task descriptor is correctly dashed. No
violations (no descriptor→subsystem edge bypassing the factory). No change required.

---

## Requirements Quality Summary

| Check                  | Result                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Measurability          | PASS — NFRs carry concrete bars (56 specs, 12 harnesses, `tsc --noEmit` clean, additive-only). |
| Implementation Leakage | PASS — Mastra/zod/LibSQL are the existing stack (capability), not new prescriptions.            |
| Traceability to Goals  | PASS — every FR maps to a stated Goal.                                                          |
| NFR SMART Criteria     | PASS — each NFR is specific, measured, condition-bound ("after each story").                    |
| CR Completeness        | PASS — CR1 (API), CR2 (state), CR3 (consistency), CR4 (integration) all present and specific.   |
| **Total**              | **5/5 passed**                                                                                  |

---

## Recommended Actions (Prioritised)

1. ✅ **M1** — Reworded the "189 source files" framing to distinguish 121 non-test source from 68 test files (states both ratios). *(Minor, accuracy)*
2. ✅ **M2** — Replaced "tracker harnesses" (CR4, Story 1.3 IV2, Architect Prompt) with the accurate coverage: 8 tracker specs + the gate/transport harnesses that import the adapters. *(Minor, accuracy)*
3. ✅ **M4** — Made the Story 1.6 ⇄ Task 7 linkage explicit; Story 1.6 AC1 reframed as a verify/accept gate over Task 7's output (per the keep-both decision). *(Minor, coordination)*
4. ✅ **M3** — Reconciled frontmatter `status: Draft` → `Approved` with the embedded decision (PRD v1.1). *(Minor, consistency)*
5. ✅ **M5** — Added an explicit execution-order line to Epic Details. *(Minor, cosmetic)*

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **ADR 0002 ownership**: Keep both Task 7 (executable vehicle) and Story 1.6 (requirement frame) — intentional. Review records the linkage rather than flagging a conflict (see M4).

---

## PRD Split Recommendation

Not applicable. Single epic (1/6 complexity signals), deliberate deferral of the develop-task
descriptor to prd.B / epic.15. Epic count and scope are correct for the complexity. No split needed.
