# Epic Review Report: Epic 9 — Functional Agents (Re-Review)

**Review Date**: 2026-06-08
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`
**Prior Review**: `epic.9.review.1.functional-agents.md` (2026-06-05, scored 4.4/5 — Good)

---

## Executive Summary

**Overall Score**: 4.7 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 2 (1 new, 1 carried-forward story-authoring heads-up)
**Total Recommendations**: 2
**Story Writing Readiness**: ✅ Ready

> **Implementation Status**: ✅ n1 + `last_reviewed` bump implemented — 2026-06-08. m3 ⏭️ skipped (by design — story-authoring decision deferred to the Story 9.7 author).

This is the **second** review of Epic 9. The first review (2026-06-05) raised one Major (M1 — pervasive stale relative→global cross-references) and three Minor findings (m1 numbering-note staleness, m2 `weather-tool` attribution, m3 Story-9.7 bundling). **M1, m1, and m2 are confirmed correctly applied** in the current epic text; **m3 was deliberately deferred** to story authoring and remains an open (non-blocking) heads-up.

The score rises from **4.4 → 4.7** for two reasons, both on the Dependency-Accuracy axis: (1) the M1/m1 globalization fixes are in place — every downstream reference now reads "global Epic 10/11/12/13", with no remaining relative-number collisions; and (2) the upstream foundations this epic depends on have **materially started landing since review.1** — `src/mastra/workspace/develop-story/` (provision / sandbox / re-materialize), `src/mastra/tools/develop-story/` (auth / tracker / repo-root), and `src/mastra/workflows/develop-story/steps/` now exist on disk, and the registry marks Epic 6 as **🔄 In Progress**. The `workingDir` / sandbox / `requestContext` and status-tool seams that Epic 9's agents bind to are no longer purely prospective.

The single **new** finding (n1, Minor) is a side-effect of that progress: a `src/mastra/workflows/develop-story/` directory now exists on disk, so the epic's repeated "**zero workflows**" phrasing — accurate at the composition-root level (the `Mastra` constructor still has **no `workflows:` key**) — benefits from a one-clause precision note so a future reader who greps the repo isn't misled. This is a clarity refinement, not a defect, and is **not** a story-writing blocker.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                                                  |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-epic sections present; no unfilled placeholders; filename/dir match the DOTS convention exactly (unchanged from review.1) |
| Registry Integrity     | 5/5       | Registry row 9 matches title, domain, status, location exactly; number globally unique; Next Available = 14                            |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s stated intent; sandbox/NFR9 discipline consistent; "zero workflows" wording now needs a precision note (n1) |
| Scope Clarity          | 4.5/5     | Deliverables crystal-clear; explicit tracker/commit-tool and restricted-write exclusions; 9.7 bundles 7 agents (m3, carried forward)   |
| Dependency Accuracy    | 4.8/5     | M1/m1 globalization **confirmed applied** (all refs → global Epic 10/11/12/13); upstream Epic 6/7/8 deps now real and landing on disk  |
| Story Coverage         | 4.5/5     | All 7 deliverables map 1:1 to 7 stories; mermaid S91–S97 match exactly; no story files yet (expected for pre-story epic)               |
| **Overall**            | **4.7/5** | Up from 4.4 (review.1) — all Major/Minor fixes applied + upstream deps materializing                                                   |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None. **review.1's sole Major (M1) is confirmed fixed** — see Re-Verification of Prior Findings below.

---

## Minor Issues / Suggestions

### n1 (NEW) — "Zero workflows" wording predates the now-on-disk `workflows/develop-story/` package

**Issue**: The Existing System Context states the composition root "registers one agent … a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**" (lines 50–53), and the design leans on the "this epic adds the pipeline's first reasoning nodes" thesis. At review.1 (2026-06-05) this was literally true *and* there was no `workflows/` directory at all. Since then, Epic 6/7/8 work has landed an entire **`src/mastra/workflows/develop-story/`** package on disk — `state.ts`, `input-schema.ts`, `repo-url.ts`, and `steps/` (`parse-repo-url`, `provision`, `bind-sandbox`, `resolve-credentials`, `resolve-tracker`, `rematerialize-gate`). The epic's claim is **still accurate as scoped**: the `Mastra` constructor in `src/mastra/index.ts` has **no `workflows:` key** (verified — only `agents: { weatherAgent }`, `scorers`, `storage`, `logger`, `observability`, `editor`), so *zero workflows are registered at the composition root*. But a reader who greps the repo now finds a `workflows/` directory, creating a momentary contradiction with the bare phrase "zero workflows".

**Location**: `epic.9.functional-agents.md`, Existing System Context (lines 50–53); the "purely additive to `src/mastra/index.ts`" framing (line 79) is also affected but remains correct.
**Severity**: Minor
**Recommendation**: Add a one-clause precision so the statement survives sibling progress — e.g. change "and **zero workflows**" to "and **zero registered workflows** (the `develop-story` workflow *package* now exists on disk from Epics 6/7/8, but nothing is wired into the constructor yet)." The load-bearing point — that Epic 9 is the first to add **reasoning-node agents**, additively, with no rewrite of the existing composition — is unchanged and should be kept.
**Reference**: `src/mastra/index.ts` (no `workflows:` key); `src/mastra/workflows/develop-story/` (package skeleton present); `docs/development/epic-registry.md:26` (Epic 6 = 🔄 In Progress).

### m3 (CARRIED FORWARD) — Story 9.7 bundles seven analysis agents into one story

**Issue**: Unchanged from review.1. Story 9.7 groups surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, resume-detector, **and** the PR-body summariser into a single story; four carry substantial individual contracts (loop-audit's two-mode R3-12 failure contract, test-triage's counts/≤10-cap/`truncated_count`/`next_file` FR7/R3-18 surface, resume-detector's `blockingIssues[]` FR13 halt gate, and the PR-body summariser's out-of-band diff read + `Closes #N` template FR8). No story files exist yet, so nothing has fragmented — this remains a forward-looking note.
**Location**: `epic.9.functional-agents.md`, Story 9.7 (lines 279–305)
**Severity**: Minor
**Recommendation**: No epic change required. When 9.7 is authored, consider splitting (e.g. the six in-context structured-output agents as one story and the out-of-band PR-body summariser as a sibling; or per-contract sub-stories for the four with halt/fallback logic) and record the decision in the story file. Carried verbatim from review.1 m3.

---

## Re-Verification of Prior Findings (review.1)

| Prior finding | review.1 status | review.2 verification |
| ------------- | --------------- | --------------------- |
| **M1** (Major) — stale relative cross-refs resolving to wrong/colliding global epics | Implemented 2026-06-05 | ✅ **Confirmed fixed.** Body refs now read "global Epic 10" (line 64), "global Epic 13" (lines 66, 153), "global Epic 11", "global Epic 12"; mermaid nodes relabelled to "global Epic 10 — Control Flow & Loops" / "global Epic 13 — Supervised Execution". No relative-number collision remains. |
| **m1** (Minor) — numbering note "not-yet-generated" framing stale | Implemented 2026-06-05 | ✅ **Confirmed fixed.** Numbering note (lines 24–31) now states the relative epics are "**all filed**" and the epic "uses **global numbers throughout**" with the full relative→global map (0→6, 2→7, 3→8, 1→12, 5→10, 6→11, 7→13). |
| **m2** (Minor) — `weather-tool` mis-attributed to composition root | Implemented 2026-06-05 | ✅ **Confirmed fixed.** Line 50 now reads "one agent (`weatherAgent`, **which carries the `weather-tool`**) … and **zero workflows**." Matches `src/mastra/agents/weather-agent.ts` (`tools: { weatherTool }`) and `src/mastra/index.ts` (no `tools:` key). |
| **m3** (Minor) — Story 9.7 seven-agent bundling | Deferred (by design) | ➡️ **Still open** as a story-authoring heads-up — carried forward unchanged (see Minor Issues above). |

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 9 (`docs/development/epic-registry.md:29`) matches the epic exactly: title "Functional Agents", domain `development`, status `📋 Planned`, location `…/epics/epic.9.functional-agents/`. Number is globally unique; Next Available = **14**. All sibling rows the epic cites are filed: Epic 6 Workspace Provisioning (`:26`, now **🔄 In Progress**), Epic 7 Deterministic Tool Layer (`:27`), Epic 8 Tracker Integration Adapter (`:28`), Epic 10 Control Flow & Loops (`:30`), Epic 11 Resume/Durability (`:31`), Epic 12 Workflow Foundation (`:32`), Epic 13 Supervised Execution (`:33`). No title/deliverable overlap — Epic 9 uniquely owns the LLM reasoning nodes.

### Codebase Duplication

**No existing implementation found for any of the thirteen agents.** `src/mastra/agents/` contains only `weather-agent.ts`; there is no `reviewAgent`/`developAgent`/`qaStoryAgent`/`qaFixAgent`/`finaliseAgent`/`commitAgent` or any analysis agent. A grep for the agent names across `src/` returned a single match in `src/mastra/workflows/develop-story/steps/rematerialize-gate-step.ts` — confirmed to be **prose-only** (a comment: "before the resume-detector"), describing the deterministic FR12a re-materialize gate that *precedes* the (not-yet-built) resume-detector agent, **not** an implementation of it. The epic correctly cites `weatherAgent` as the reference pattern to mirror, not a duplicate.

### Architecture Violations

None detected. The additive-registration approach is explicitly endorsed by the composition root's own comment in `src/mastra/index.ts` ("…extend this constructor argument additively … without mutating the `agents` entry"). The two load-bearing safety invariants — (1) all develop/QA tool execution confined to the per-run sandbox bound to `workingDir` (NFR9); (2) no agent holds the deterministic tracker/commit tools as agent-callable — remain consistent across Goal, Enhancement Details, Compatibility Requirements, Risk Mitigation, and the epic-wide IV. The tracker tooling that landed (`src/mastra/tools/develop-story/tracker/`) belongs to Epic 8 and is invoked from deterministic steps, not exposed to any agent — consistent with the epic's boundary rule (ADR 0001).

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                            |
| -------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify. No NestJS/API surface; agents are Mastra reasoning nodes.               |
| `.claude/database-redis.md`                  | ⚠️     | Not present in repo — could not verify. Agents read/write story docs + artifacts in the clone, not the store.   |
| `.claude/testing.md`                         | ⚠️     | Not present in repo — could not verify. Each story's IV relies on throwaway-harness fixtures + `tsc --noEmit`.  |
| `docs/development/epic-registry.md`          | ✅     | Row 9 exact; all cited siblings (6–13) filed; relative→global map confirms M1/m1 are correctly resolved.        |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present — could not verify. Agent names sourced from the PRD's normative FRs.             |
| `docs/development/git-strategy.md`           | ✅     | Present — backs Story 9.6 (`commitAgent`, CR5) and 9.7 (PR-body summariser, FR8).                               |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4`, `"type": "module"`, `node >=22.13.0` — all match.                            |
| `src/mastra/index.ts` (composition claims)   | ✅     | 1 agent, 2 scorers, composite LibSQL+DuckDB store, logger, observability, editor; **no `workflows:` key** — "zero registered workflows" holds (see n1 for the on-disk-package nuance). |
| `src/mastra/{workspace,tools,workflows}/develop-story/` (upstream deps) | ✅ | Epic 6/7/8 scaffolding present on disk — the `workingDir`/sandbox/status-tool seams Epic 9 binds to are real and progressing. |
| `prd.develop-story-workflow.md` (req IDs)    | ✅     | FR5–FR8/FR10/FR13/FR19–FR21/FR27/FR28/NFR9/CR5/R3-11/R3-12/R3-18/D1 resolve to real PRD text (unchanged).       |

> The standard `.claude/*.md` architecture docs and `docs/standards/naming-conventions.md` do not exist in this repository; per the anti-hallucination rules those rows are "could not verify" rather than asserting compliance. The epic's real dependencies — the installed Mastra API, the existing composition, the absent agent modules, the now-landing Epic 6/7/8 scaffolding, the source-skill ports, `git-strategy.md`, and the PRD's normative requirements — were verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS.** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block. All seven story nodes **S91–S97 map 1:1** to stories 9.1–9.7 — no drift versus the Stories Overview table. The M1 staleness review.1 flagged in the diagram is **resolved**: the downstream nodes now read "global Epic 10 — Control Flow & Loops" and "global Epic 13 — Supervised Execution", the two-"Epic 7"-nodes collision is gone, and the clarifications dashed edges (`9.1/9.3/9.4 ⇢ Epic 13`) match the prose.

**Note (non-blocking, stylistic, unchanged from review.1):** the metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. It conveys title/type/assumptions clearly; aligning the format is stylistic, not a fix.

---

## Story Coverage Matrix

| Epic Deliverable                                                            | Story | Status     |
| --------------------------------------------------------------------------- | ----- | ---------- |
| `reviewAgent` — validate-and-apply + `Draft → Ready for Development` (FR5/FR19) | 9.1   | ✅ Covered |
| `developAgent` — sandboxed code edits toward ACs (FR6/FR20/NFR9)             | 9.2   | ✅ Covered |
| `qaStoryAgent` — gate result conforming to the QA gate-file schema           | 9.3   | ✅ Covered |
| `qaFixAgent` — targeted fixes per the gate (D1/FR28)                          | 9.4   | ✅ Covered |
| `finaliseAgent` — five-dimension DoD verification + acceptance (FR10/R3-11)   | 9.5   | ✅ Covered |
| `commitAgent` — Conventional-Commit message (CR5)                            | 9.6   | ✅ Covered |
| Analysis agents ×7 (structured output) — surface-map … PR-body summariser     | 9.7   | ✅ Covered (dense — see m3) |

All seven enumerated deliverables map 1:1 to the seven stories. No deliverable is unmapped; no story implements an out-of-scope item. No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                                       | Result                                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `estimated_stories` (7) vs Stories Breakdown (7)            | ✅ Match                                                                                         |
| Epic Progress 0% vs completion (0 of 7 done)                | ✅ Match                                                                                         |
| Stories Overview statuses vs Story Completion list          | ✅ Consistent (all ❌ Not Started)                                                               |
| `target_completion` frontmatter (2026-08-07) vs Timeline target | ✅ Match (2026-08-07)                                                                        |
| Filename / directory vs DOTS convention + `title`           | ✅ Match (`epic.9.functional-agents/epic.9.functional-agents.md`; title "Functional Agents")     |
| Downstream cross-refs (Epic 10/11/12/13)                    | ✅ All global, no collisions (M1/m1 fixes confirmed)                                             |
| Upstream cross-refs (Epic 6/7 global)                       | ✅ Correct, globally numbered, and now real on disk                                              |
| `last_reviewed` frontmatter (2026-06-05) vs this re-review  | ⚠️ Stale — bump to 2026-06-08 (Step 10)                                                          |

No internal contradictions found. The only items needing a touch are n1 (clarity) and the `last_reviewed` date bump.

---

## Quality & Clarity Assessment

The epic remains precise, traceable, and unusually disciplined about its safety invariants — and review.1's fixes have only sharpened it. Strengths preserved:

- **Sandbox confinement stated everywhere** (NFR9 — host never execs target-repo code) across Goal, Existing System Context, every relevant story's ACs + IV, Compatibility Requirements, and Risk Mitigation.
- **Pure-reasoning-node thesis** ("no agent holds the deterministic tracker/commit tools — side-effects stay deterministic, wired in global Epic 10") stated consistently; the now-landed Epic 8 tracker tooling lives in deterministic step code, corroborating the boundary.
- **Restricted write-surface fidelity** (FR5 review = fixes + status; FR6 develop = Tasks / Dev Agent Record / Status only; ACs / Dev Notes / Testing read-only) intact in every story IV.
- **High-fidelity source-skill port** — five DoD fan-outs, marker-keyed idempotent DoD PR comment, loop-audit two-mode failure contract (R3-12), test-triage's ≤10-cap + `truncated_count` + `next_file` (R3-18), gate-file schema fields.

**Epic Split Detection:** the epic carries 7 stories (above the `create-epic` 1–3 guideline) but this is explicitly justified in the Scope note as a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD. All seven deliverables sit in a single domain (Mastra reasoning agents) and are independent siblings. **No epic split recommended** — unchanged from review.1. The only granularity question is internal to Story 9.7 (m3), to be resolved when that story is authored.

---

## Recommended Actions (Prioritised)

1. ✅ **n1 (Minor, new)** — Added a one-clause precision to the "zero workflows" phrasing in Existing System Context: now reads "zero **registered** workflows" and notes the `develop-story` package exists on disk (Epics 6/7/8) but is unwired in the `Mastra` constructor. The "first reasoning-node agents, additive, no rewrite" thesis preserved. *Implemented 2026-06-08.*
2. ⏭️ **m3 (Minor, carried forward)** — skipped (by design). No epic change — heads-up for the Story 9.7 author to consider splitting the seven analysis agents; record the decision in the story file.
3. ✅ **Housekeeping** — Bumped `last_reviewed` to `2026-06-08`. *Implemented 2026-06-08.*

None is a story-writing blocker. The epic is **✅ Ready** for story authoring.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file, `review.2`).
- **Branch:** Create epic branch — review.2 artifacts written on `feature/epic.9.functional-agents` (created from `develop`; working tree was clean, no stash needed). Note: review.1 deliberately stayed on `develop`; the user chose the epic branch for this re-review.
- **Question Points QP1–QP3:** No clarifying questions raised — every finding is an unambiguous factual confirmation (M1/m1/m2 re-verified), a precise optional clarity nuance (n1), a carried-forward story-authoring heads-up (m3), or a date bump. No decision for the user to make. The epic already carries a tracker issue (`github_issue: 45`), so Step 11.6 (tracker-sync offer) does not apply.

---

## Epic Split Recommendation

Not applicable at the epic level — single-domain, 7-story PRD transcription with an in-document justification for the story count and seven independent (parallelisable) sibling agents. Keep as one epic. The only granularity question is internal to Story 9.7 (m3), to be resolved when that story is authored.
