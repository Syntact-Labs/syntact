# Epic Review Report: Epic 12 — Workflow Foundation & State Model

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/epic.12.workflow-foundation-and-state-model.md`

---

## Executive Summary

**Overall Score**: 4.7 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 2
**Total Recommendations**: 2
**Story Writing Readiness**: ✅ Ready (both findings are documentation-accuracy nits, not structural blockers — fix them before or alongside story authoring)

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-06-05

This epic is a faithful, well-structured transcription of the `develop-story-workflow` PRD's relative Epic 1 — the Mastra workflow spine the whole pipeline attaches to. Every cited requirement ID (FR2, FR3, FR17, FR21, R3-2, R3-9, R3-24, CR1, NFR5) resolves to a real, correctly-summarised PRD requirement, and every load-bearing codebase claim is accurate against `src/mastra/index.ts` and `package.json` (`@mastra/core ^1.38.0`, `zod ^4.4.3`, Node ≥22.13, one agent, two scorers, composite LibSQL+DuckDB store, **zero workflows**). It also handles the relative→global numbering hazard markedly better than its sibling Epic 6 — cross-references to Epics 6/7/9/10/11 all use the correct **global** numbers consistently. The two minor findings are a single stale "not-yet-generated" phrase (Epic 13 has since been filed) and the same "registers … one tool" composition-root nuance flagged in the Epic 6 review.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                          |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-epic sections present; no unfilled placeholders; filename/dir match DOTS convention exactly      |
| Registry Integrity     | 5/5       | Registry row 12 matches title, domain, status, and location exactly; number is globally unique                 |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s own stated intent; one "registers … one tool" composition-root nuance   |
| Scope Clarity          | 4.5/5     | Deliverables and success criteria crystal-clear; durability correctly deferred to Epic 11; no "Out of Scope" header (brownfield style) |
| Dependency Accuracy    | 4.5/5     | Epic 6 dependency + Epic 7/9/10 cross-refs all use correct global numbers; one stale "not-yet-generated" phrase |
| Story Coverage         | 5/5       | All 5 deliverables map 1:1 to the 5 stories; mermaid nodes match exactly; no story files yet (expected)         |
| **Overall**            | **4.7/5** |                                                                                                                |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None.

---

## Minor Issues / Suggestions

### m1 — Stale "not-yet-generated relative Epic 7" in the numbering note

**Issue**: The numbering note says "Relative *Epic 1* was reserved as global **Epic 12** (and **the not-yet-generated relative Epic 7** as global **Epic 13**)". Generation is now complete: the registry's Next Available Number is **14**, and global **Epic 13 — Supervised Execution & Approvals** is filed (`docs/development/epic-registry.md:33`; the commit `cdc9d14` is titled "generate develop-story-workflow Epics 8–13"). The "not-yet-generated" present-tense framing is therefore stale — relative Epic 7 *has* been generated as global Epic 13.
**Location**: `epic.12.…md`, Numbering note (lines 20–21)
**Severity**: Minor
**Recommendation**: Drop the staleness. Either remove "not-yet-generated" so it reads "…and relative Epic 7 as global **Epic 13 — Supervised Execution & Approvals**", or reframe the whole parenthetical in the past tense to describe the reservation as a completed historical decision.
**Reference**: `docs/development/epic-registry.md:33` (Epic 13 filed); registry Next Available Number = 14.

### m2 — "Composition root registers … one tool (`weather-tool`)" — the tool is registered on the agent

**Issue**: The Existing System Context states the composition root "registers one agent (`weatherAgent`), two scorers, **one tool (`weather-tool`)**, a composite LibSQL+DuckDB store, …". The Mastra constructor in `src/mastra/index.ts` has **no `tools:` key** — it registers `agents`, `scorers`, `storage`, `logger`, `observability`, and `editor`. `weatherTool` is registered on the **agent** (`src/mastra/agents/weather-agent.ts:13` → `tools: { weatherTool }`), not at the composition root. (This is the identical nuance flagged as a Minor in the Epic 6 review.)
**Location**: `epic.12.…md`, Epic Description → Existing System Context (line 41)
**Severity**: Minor
**Recommendation**: Reword to attribute the tool to the agent, e.g. "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB store, …". The "zero workflows" / "first registered workflow" framing — the load-bearing claim for this epic — stays accurate and is the point worth preserving.
**Reference**: `src/mastra/index.ts` (no `tools:` key in the `new Mastra({…})` constructor); `src/mastra/agents/weather-agent.ts:13`.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 12 (`docs/development/epic-registry.md:32`) matches the epic file exactly: title "Workflow Foundation & State Model", domain `development`, status `📋 Planned`, location `…/epics/epic.12.workflow-foundation-and-state-model/`. The epic number is globally unique. No title/deliverable overlap with any sibling — Epic 12 owns the workflow **spine + state schema + Phase-0 resolve/lite-mode/registration**; Epic 7 (Deterministic Tool Layer), Epic 9 (Functional Agents), Epic 10 (Control Flow), and Epic 11 (Durability) own distinct, non-overlapping slices that *attach to* this spine.

### Codebase Duplication

No existing implementation found for `developStoryWorkflow`, the Phase-0 resolve tools, or the lite-mode detection tool. `grep` for `tools`/`workflows` in `src/mastra/index.ts` confirms **zero workflows registered** — the epic's central premise ("`developStoryWorkflow` is the first workflow this repo will register") is accurate.

### Architecture Violations

None detected. The additive-registration approach is explicitly endorsed by the composition root's own comment in `src/mastra/index.ts`: *"Later epics extend this constructor argument additively … without mutating the `agents` entry."* The epic's CR1/NFR5 compatibility claim (existing `weatherAgent` composition loads/runs unchanged) aligns with that intent.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                              |
| -------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify against it. (No NestJS/API surface; epic is Mastra-only.)    |
| `.claude/database-redis.md`                  | ⚠️     | Not present in repo — could not verify. Epic touches no DB schema (durability deferred to Epic 11). |
| `.claude/testing.md`                         | ⚠️     | Not present in repo — could not verify. Epic's IV relies on fixtures + `tsc --noEmit`, reasonable.  |
| `docs/architecture/` (index + concepts)      | ✅     | Present; no routing/file-structure rule contradicted by an additive Mastra workflow registration.   |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present — could not verify. Epic/story filenames follow the DOTS convention.  |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, `"type": "module"`, `node >=22.13.0` — all match the epic.    |
| `src/mastra/index.ts` (composition claims)   | ✅     | 1 agent, 2 scorers, composite store, logger, observability, editor, **0 workflows** — all match (see m2 for the tool nuance). |

> The standard `.claude/*.md` architecture docs and `docs/standards/naming-conventions.md` referenced by the review-epic skill do not exist in this repository. Per the anti-hallucination rules, those rows are marked "could not verify" rather than asserting compliance or violation. The epic's actual dependencies — the installed Mastra API surface and the existing composition — *were* verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS (with note).** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block (title / type / assumptions). All five nodes map 1:1 to real stories (12.5, 12.1, 12.2, 12.3, 12.4) and every story is represented — no drift versus the Stories Overview table. The edges encode the stated sequencing correctly: `12.5 → 12.1` (gating spike first), `12.1 → {12.2, 12.3, 12.4}` (skeleton fans out), and `Epic 6 → 12.2` (resolve depends on the per-run clone, FR21). The external `Epic 6` node is correctly labelled as a global dependency.

**Note (non-blocking):** the metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. It still conveys title/type/assumptions clearly; aligning the format is a stylistic nicety, not a fix.

---

## Story Coverage Matrix

| Epic Deliverable                                            | Story  | Status                |
| ---------------------------------------------------------- | ------ | --------------------- |
| Mastra operator/API verification spike (gating, run first) | 12.5   | ✅ Covered (Complete) |
| Workflow skeleton + ported `stateSchema`                   | 12.1   | ✅ Covered            |
| Phase-0 resolve tools (story-ref → file + IDs + branch)    | 12.2   | ✅ Covered            |
| Lite-mode detection tool                                   | 12.3   | ✅ Covered            |
| Additive registration in `index.ts`                        | 12.4   | ✅ Covered            |

All five enumerated deliverables map 1:1 to the five stories. No deliverable is unmapped; no story implements an out-of-scope item. No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                              | Result                                                                                         |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `estimated_stories` (5) vs Stories Breakdown (5)   | ✅ Match                                                                                        |
| Epic Progress 20% vs completion (1 of 5 done)      | ✅ Match (1/5 = 20%; Story 12.5 ✅)                                                             |
| Stories Overview statuses vs Story Completion list | ✅ Consistent (12.5 ✅; 12.1–12.4 ❌)                                                           |
| `target_completion` frontmatter vs Timeline target | ✅ Match (2026-07-24)                                                                           |
| Terminal-status set vs PRD FR2                     | ✅ Match (`Ready for Review`, `accepted`, `cancelled`) — `prd…:217`                             |
| Lifecycle enum vs PRD FR2                          | ✅ Match (`Draft`/`Planned`/`Ready for Development`/`In Progress`/`Ready for Review`/`Accepted`/`Cancelled`) |
| `Planned` routed-like-`Draft` rule vs PRD FR2      | ✅ Match — neither an "unexpected status" nor a terminal halt                                   |
| Lite three-condition rule vs PRD FR3               | ✅ Match (`risk_level` low/absent AND `<3` Tasks AND single module)                             |
| Story Flow mermaid nodes vs Stories Overview       | ✅ Match (no drift)                                                                             |

No internal contradictions found.

---

## Quality & Clarity Assessment

The epic is precise and traceable. Strengths worth preserving:

- **Numbering discipline.** The numbering note pre-empts the relative→global confusion that produced the two Major findings in the Epic 6 review, and the body consistently uses global numbers for filed epics (6/7/9/10/11). Only the single "not-yet-generated" phrase (m1) lags reality.
- **Verification rigour.** Story 12.5 records the actual API drift it found (`createRunAsync()` → `workflow.createRun()` async; `structuredOutput` → `await result.object`; loop caps in code, not `maxIterations`) and the workspace-subpath export shape, with a clear "re-run on any `@mastra/core` bump" instruction.
- **Re-rooting hygiene.** The FR21 re-root at `state.workingDir` is stated repeatedly and correctly in Phase-0 resolve, the Compatibility Requirements, and the Risk Mitigation — the epic is unambiguous that resolve must never read the framework repo's own `docs/`.

**Epic Split Detection:** the epic carries **5 stories**, above the `create-epic` 1–3 guideline, but this is explicitly justified in the Scope note (lines 88–91): it is a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD, not a fresh small enhancement. All five deliverables sit in a **single domain** (workflow foundation), there is no `estimated_sprints` overrun signal, and the stories form a clean linear-with-fan-out dependency chain. **No split recommended.**

---

## Recommended Actions (Prioritised)

1. ✅ **m1 (Minor)** — Update the numbering note (lines 20–21): drop "not-yet-generated" and resolve relative Epic 7 to its filed global identity (**Epic 13 — Supervised Execution & Approvals**), or recast the parenthetical in the past tense. *Implemented 2026-06-05.*
2. ✅ **m2 (Minor)** — Reword the Existing System Context (line 41) so `weather-tool` is attributed to the agent (`weatherAgent` carries it) rather than the composition root, which registers no `tools:` key. *Implemented 2026-06-05.*

Neither is a story-writing blocker. The epic is **✅ Ready** for story authoring as-is; apply both fixes opportunistically.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file).
- **Branch:** Stay on `develop` — review artifacts written on the current branch at the user's instruction (Step 0a branch creation deliberately skipped).
- **Question Points QP1–QP3:** No clarifying questions raised — both findings are unambiguous factual corrections with clear fixes and no decision for the user to make; the 5-story count is already self-justified in the epic's Scope note.

---

## Epic Split Recommendation

Not applicable — single-domain, 5-story PRD transcription with an in-document justification for the story count. Keep as one epic.
