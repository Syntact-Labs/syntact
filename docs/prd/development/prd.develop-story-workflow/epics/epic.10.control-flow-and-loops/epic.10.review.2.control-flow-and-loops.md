# Epic Review Report: Epic 10 — Control Flow & Loops

**Review Date**: 2026-06-09
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/epic.10.control-flow-and-loops.md`
**Prior Review**: `epic.10.review.1.control-flow-and-loops.md` (2026-06-05) — all 4 r1 recommendations confirmed implemented

---

## Executive Summary

**Overall Score**: 4.8 / 5.0 — Excellent (one Major fix away from clean Excellent)
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 1
**Total Recommendations**: 2
**Story Writing Readiness**: ⚠️ Fix First — update the "Existing System Context" to reflect the post-Epic 9 codebase before writing Stories 10.1–10.5, so stories aren't written against a stale baseline description.
> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-06-09

---

## Score Card

| Dimension              | Score     | Notes                                                                                             |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | Brownfield format maintained; all review-1 fixes correctly applied; no placeholders remaining.    |
| Registry Integrity     | 5/5       | Row 10 accurate (title, domain, status, path); all cross-referenced epics 6/7/8/9/11/12/13 present. |
| Architecture Alignment | 4/5       | Technical wiring plan is sound; composition-root description is factually stale post-Epic 9.      |
| Scope Clarity          | 5/5       | Crystal-clear deliverables (one per story), explicit IVs, all success criteria measurable.        |
| Dependency Accuracy    | 5/5       | All relative→global cross-ref fixes from r1 applied; E7+E9+E12 dependency statement correct.     |
| Story Coverage         | 5/5       | 5 deliverables → 5 stories, fully mapped; ACs trace to named PRD FRs (FR3/5/6/7/9/17/20/21, NFR1). |
| **Overall**            | **4.8/5** |                                                                                                   |

> Template compliance assessed against the **de-facto create-epic brownfield format** (consistent with
> all eight sibling epics in this PRD). `docs/templates/epic-template.md` is not present in this repo;
> the create-epic brownfield standard is the operative baseline.

---

## Review 1 Recommendations — Verification

All four recommendations from `epic.10.review.1.control-flow-and-loops.md` are confirmed applied:

| r1 Rec | Status | Verification |
| ------ | ------ | ------------ |
| M1 — sweep relative Epic 1/6/7 → global 12/11/13 | ✅ Applied | Numbering note (lines 14–31) reworded; integration-points (lines 56–68), Stories Guidelines (line 104), Story Flow YAML (lines 256–263), mermaid nodes (`E1`/`Er6`/`Er7`) all use global numbers. |
| m1 — restate dependency as "E10 depends on E7+E9, structurally on E12" | ✅ Applied | Line 68 reads exactly this. |
| m2 — clarify `weather-tool` is carried by `weatherAgent`, not root-registered | ✅ Applied | Lines 46–48 now read "one agent (`weatherAgent`, which carries the `weather-tool`)". |
| m3 — add `last_reviewed: 2026-06-05` | ✅ Applied | Frontmatter line 12 confirmed. |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — "Existing System Context" composition-root description is stale (post-Epic 9)

> **⚠️ Superseded (2026-06-18 audit).** This review's "14 agents" figure was accurate at the time
> (2026-06-09) but is itself now a pre-gating snapshot. Since task.4 (F9), `weatherAgent` is registered
> only behind the `ENABLE_REFERENCE_AGENTS` flag, so `src/mastra/index.ts` registers **13 agents by
> default** (12 `develop-story` agents + `loopAuditAgent`). Retained as a historical record; the current
> count of record is in `docs/architecture/concepts/source-tree.md`.

**Issue**: Lines 46–50 describe the composition root as having **"one agent (`weatherAgent`)"** with
**"zero workflows."** Since this epic and review 1 were written (2026-06-05), Epic 9 (Functional
Agents) has been completed and merged. The actual `src/mastra/index.ts` as of 2026-06-09 now
registers **14 agents** — weatherAgent plus 13 Epic 9 agents:

```
reviewAgent, developAgent, qaStoryAgent, qaFixAgent, finaliseAgent, commitAgent,
surfaceMapAgent, loopAuditAgent, testTriageAgent, traceabilityMapperAgent,
trackerPollAgent, resumeDetectorAgent, prBodySummariserAgent
```

Additionally, `src/mastra/workflows/develop-story/` now exists with:
- `state.ts` — partial `developStoryStateSchema` (repo + workspace + sandbox fields; explicitly
  marked "Do NOT treat this as the complete state model")
- `input-schema.ts` — workflow input schema
- `steps/` — 6 foundation steps: `bind-sandbox-step`, `parse-repo-url-step`, `provision-step`,
  `rematerialize-gate-step`, `resolve-credentials-step`, `resolve-tracker-step`

No workflow is yet registered in the `Mastra({...})` constructor (the `workflows:` key is absent
from `src/mastra/index.ts`), so "zero **registered** workflows" remains technically accurate — but the
workflow directory, skeleton files, and Phase -1/Phase 0 steps are all present.

A story implementor reading "one agent" will have incorrect baseline context for Story 10.1.

**Location**: `epic.10.control-flow-and-loops.md`, lines 46–52 ("Existing System Context" paragraph)

**Severity**: Major

**Recommendation**: Replace the opening description of the composition root with the current state.
Concretely, update lines 46–52 to read:

```
- Current relevant functionality: `syntact` is a working Mastra application (ESM, Node ≥22.13,
  `@mastra/core ^1.38.0`, `zod ^4`). As of the Epic 9 completion, the composition root
  (`src/mastra/index.ts`) registers **14 agents** (weatherAgent + 13 Epic 9 functional and
  analysis agents: reviewAgent, developAgent, qaStoryAgent, qaFixAgent, finaliseAgent,
  commitAgent, surfaceMapAgent, loopAuditAgent, testTriageAgent, traceabilityMapperAgent,
  trackerPollAgent, resumeDetectorAgent, prBodySummariserAgent), two scorers, a composite
  LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor`. The
  `src/mastra/workflows/develop-story/` directory exists with `state.ts`, `input-schema.ts`,
  and 6 Phase -1/Phase 0 steps (bind-sandbox, parse-repo-url, provision, rematerialize-gate,
  resolve-credentials, resolve-tracker) delivered by Epics 6, 8, and the Epic 12 skeleton —
  but **no workflow is registered** in the `Mastra({…})` constructor yet. This epic is the
  first to exercise the workflow control-flow operators (`.then` / `.branch` / `.dountil`) on
  the `developStoryWorkflow` skeleton; all required operators were verified present and
  compatibly shaped against `@mastra/core 1.38.0` (relative Story 1.5).
```

**Reference**: `src/mastra/index.ts` (verified 2026-06-09 — 14 agents in `agents:{...}`, no
`workflows:` key); `src/mastra/workflows/develop-story/` (directory listing confirmed).

---

## Minor Issues / Suggestions

### m1 — `prd_source` field is an informal identifier, not a repo-relative path

**Issue**: The frontmatter `prd_source: "prd.develop-story-workflow.md (relative Epic 5)"` is not a
literal repo-relative path — the `(relative Epic 5)` suffix makes it non-resolvable by tools that
interpret the field as a file path. The file `docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md`
clearly exists and the intent is unambiguous, but any automation that resolves this field literally
will fail.

**Location**: frontmatter, line 10

**Severity**: Minor

**Recommendation**: Change to the clean repo-relative path:
```yaml
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md"
```
The "relative Epic 5" traceability is already captured in the numbering note at the top of the epic
body, so no information is lost.

**Reference**: `docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md` (file confirmed present).

---

## Conflict Analysis

### Registry Conflicts

None. `epic-registry.md` row 10 — `| 10 | Control Flow & Loops | development | 📋 Planned | …/epic.10.control-flow-and-loops/ |` — matches the epic's `epic_number`, `title`, `domain`, `status`, and path exactly. Epic number 10 is unique across all 13 registry rows. All cross-referenced dependency and successor epics (6, 7, 8, 9, 11, 12, 13) exist as registry rows.

### Codebase Duplication

No duplication of the **control-flow layer** this epic plans to introduce. No `developStoryWorkflow` is registered in `src/mastra/index.ts`; no `.then()`/`.branch()`/`.dountil()` wiring exists for the story pipeline. The workflow skeleton files (`state.ts`, `input-schema.ts`, steps) are the Epic 12/6/8 foundations this epic assembles — not competing implementations.

### Architecture Violations

None in the technical wiring plan. All relevant codebase claims verified:

- **14 agents registered** (weatherAgent + 13 Epic 9 agents) — confirmed in `src/mastra/index.ts`
- **2 scorers** (weatherScorer, answerRelevancyScorer) — confirmed
- **No registered workflow** (`workflows:` key absent from `Mastra({...})` constructor) — confirmed
- **`@mastra/core ^1.38.0`**, **`zod ^4.4.3`**, **Node ≥22.13.0** — confirmed in `docs/architecture/concepts/tech-stack.md`
- **Additive-only** registration strategy — confirmed via `// Single composition root. Later epics extend this constructor argument additively` comment in `index.ts`
- **No agent-callable deterministic tools** — Epic 7 tools exist in `src/mastra/tools/develop-story/` but none are wired into any agent's `tools:{}` property; side-effects remain in step code ✅

---

## Architecture Audit

| Doc / File                                          | Status | Notes                                                                                          |
| --------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| `src/mastra/index.ts` (composition root)            | ⚠️     | Now 14 agents — "Existing System Context" must be updated (M1). Technical wiring plan valid.    |
| `src/mastra/workflows/develop-story/` (skeleton)   | ✅     | `state.ts`, `input-schema.ts`, 6 steps confirmed; no registered workflow — correct baseline.   |
| `docs/architecture/concepts/tech-stack.md`          | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, Node ≥22.13 — all match epic claims.                   |
| `docs/development/epic-registry.md`                 | ✅     | Row 10 accurate; all cross-referenced epics (6/7/8/9/11/12/13) present.                        |
| `docs/architecture/concepts/coding-standards.md`    | ✅     | Additive registration, no default exports, ESM-only — all consistent with epic's wiring plan.  |

---

## PRD Requirements Traceability (spot-verified — carried forward from r1)

All FR/NFR citations in the stories were verified against `prd.develop-story-workflow.md` in review 1 and remain unchanged:

| Citation | Verdict |
| -------- | ------- |
| FR3 (lite-mode rule) | ✅ Story 10.5 |
| FR5 (review skip-vs-run matrix) | ✅ Story 10.2 |
| FR6 (bounded develop loop, stall detection) | ✅ Story 10.3 |
| FR7 (three-strikes escalation) | ✅ Story 10.3 |
| FR9 (bounded QA loop, PASS+empty exit) | ✅ Story 10.4 |
| FR17 (traceability mapper gate) | ✅ Story 10.5 |
| FR20 (always-load context) | ✅ Story 10.3 |
| FR21 (`state.workingDir` re-root) | ✅ Story 10.1 |
| NFR1 (loop bounds) | ✅ Stories 10.3/10.4 |
| R3-1, R3-5, R3-8, R3-13, R3-19, R3-25 | ✅ All cited correctly |

---

## Mermaid Diagram Validation

**Verdict: pass** (upgraded from "pass with notes" in r1 — the M1 label fix was applied).

- Syntax valid `flowchart TD`. 
- All 5 story nodes (S101–S105) map to real stories; chain S101→S105 matches Stories Overview order.
- Dependency edges (E6/E1/E7/E9 → S101) align with the epic's integration points.
- `Er6`/`Er7` labels now correctly show Epic 11/13 (M1 from r1 fixed).
- HALT-site dotted edges (S103/S104 -.HALT sites.-> Er7) and successor edge (S105 --> Er6) are logically sound.
- YAML metadata block (title, type, assumptions) uses global epic numbers throughout ✅.
- No orphan nodes; no table-vs-diagram drift.

---

## Story Coverage Matrix

| Epic Deliverable                                          | Story | Status     |
| --------------------------------------------------------- | ----- | ---------- |
| Linear `.then()` spine (Phase -1 → Phase 0 → stages 1→8) | 10.1  | ✅ Covered |
| Conditional review-skip `.branch()`                       | 10.2  | ✅ Covered |
| Bounded develop loop (`.dountil` MAX_ITER=5) + 3-strikes  | 10.3  | ✅ Covered |
| Bounded QA loop (`.dountil` ≤5 cycles)                    | 10.4  | ✅ Covered |
| Lite-mode routing (traceability-mapper gate)               | 10.5  | ✅ Covered |

Five deliverables, five stories — no gaps, no scope creep.

---

## Recommended Actions (Prioritised)

1. ✅ **[Major] M1** — Updated "Existing System Context" (lines 46–52) to reflect 14 registered agents and the existing workflow skeleton directory.
2. ✅ **[Minor] m1** — Changed `prd_source` frontmatter to the clean repo-relative path `docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md`.

---

## User Decisions Captured

- **Output Mode**: Co-located report — this file.
- **Branch Setup**: Created `feature/epic.10.control-flow-and-loops` from `develop`.
- **QP2 (Stale context)**: User confirmed M1 should be applied — update "Existing System Context" to reflect post-Epic 9 state.
- **QP3 (Post-review update)**: User confirmed `last_reviewed` and `**Review**` line should be updated.

---

## Epic Split Assessment

5 stories, single feature domain (workflow control flow), PRD-faithful transcription. No split recommended (consistent with r1 assessment).
