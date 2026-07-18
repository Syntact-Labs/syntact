# Epic Review Report: Epic 13 — Supervised Execution & Approvals

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/epic.13.supervised-execution-and-approvals.md`

---

## Executive Summary

**Overall Score**: 4.8 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 2
**Total Recommendations**: 2
**Story Writing Readiness**: ✅ Ready (both findings are documentation-accuracy nits in the numbering note / Existing-System-Context, not structural blockers — fix them before or alongside story authoring)

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-06-05

This epic is a faithful, well-structured transcription of the `develop-story-workflow` PRD's relative Epic 7 — the optional, strictly-additive human-in-the-loop layer. It is the strongest kind of pre-story epic: every cited requirement ID (FR5, FR6, FR7, FR9, FR10, FR12, FR12a, FR13, FR16, FR19, FR23, FR24, FR25, FR26, FR27, FR28, NFR1, NFR6, NFR7, NFR8, NFR10, CR2, D1, D2) was checked against the PRD and resolves to a real, correctly-summarised requirement; every global cross-reference (Epics 8/9/10/11/12 and Stories 9.1/9.3/9.4/9.5/12.5) is correct; and every load-bearing codebase claim is accurate against `src/mastra/index.ts` and `package.json` (`@mastra/core ^1.38.0`, `zod ^4.4.3`, Node ≥22.13, one agent, two scorers, composite LibSQL+DuckDB store, **zero workflows**, and the existing `SensitiveDataFilter`). The 8-story scope is at the `create-epic` ceiling but is explicitly and correctly justified as a PRD transcription, not a fresh small enhancement. The two minor findings are (1) a numbering-note framing that describes the PRD's *pre-globalization* state, and (2) the same "registers … one tool" composition-root nuance flagged in the Epic 6 and Epic 12 reviews.

> **Note on question points:** No clarifying questions were raised. Both findings are unambiguous documentation-accuracy nits with obvious fixes — there were no scope, dependency, or conflict ambiguities that required a user decision.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                              |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-`create-epic` sections present; no unfilled placeholders; filename/dir match the DOTS convention exactly. (`docs/templates/epic-template.md` does not exist in this repo; the brownfield format — used by all 8 siblings — is the de facto baseline.) |
| Registry Integrity     | 5/5       | Registry row 33 matches title, domain, status, and location exactly; number is globally unique; registry Next = 14. |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s own intent; HITL seam (step `suspend()`/`run.resume()`, not tool `requireApproval`) correctly chosen; one "registers … one tool" composition-root nuance (m2). |
| Scope Clarity          | 4.5/5     | Deliverables + success criteria crystal-clear; FR24 "no added latency when unset" bounds the scope precisely; Rollback covers runtime-disable. No explicit "Out of Scope" header (brownfield style, consistent with siblings). |
| Dependency Accuracy    | 4.5/5     | All global cross-refs (12/10/11 depends-on, 8/9 reuses) and FR/NFR/CR citations resolve correctly; one stale "the PRD numbers its epics relatively / defers globally-unique numbers to the registry" framing in the numbering note (m1). |
| Story Coverage         | 5/5       | All 8 deliverables map 1:1 to the 8 stories; mermaid Story-Flow nodes match the Stories Overview exactly; no story files yet (expected for a pre-story review). |
| **Overall**            | **4.8/5** |                                                                                                                   |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None.

---

## Minor Issues / Suggestions

### m1 — Numbering note describes the PRD's *pre-globalization* state

**Issue**: The numbering note states: "The PRD numbers its epics relatively (Epic 0…7) and **defers real, globally-unique numbers to `docs/development/epic-registry.md` at generation time**." That was true before the PRD was globalized, but the PRD body has **since been globalized** (commit `cdc9d14`, "generate develop-story-workflow Epics 8–13 + globalize epic numbering"). The PRD now carries **global** numbers in its own body — its section headers are `### Epic 13 — Supervised Execution & Approvals (opt-in)` (PRD line 684) and its detailed story breakdown uses **Story 13.1–13.8** (PRD lines 839–870), with the relative IDs explicitly retained "only … in Change Log rows" (PRD lines 642–643). So the PRD no longer *defers* globally-unique numbers to the registry — it embeds them. The epic's own global story numbers (13.1–13.8) actually **match** the PRD body; only the framing ("numbers its epics relatively") is stale. (This is the same class of staleness flagged as m1 in the Epic 12 review.)
**Location**: `epic.13.…md`, Numbering note (lines 16–21)
**Severity**: Minor
**Recommendation**: Reframe to past/historical tense and reflect the PRD's current state — e.g. "The PRD lists its epics in relative dependency order (Epic 0…7) but now carries each epic's **globally-unique** registry number in its own headers and story IDs (Epic 13 → Stories 13.1–13.8); the relative IDs survive only in the PRD's Change Log rows and in this epic's Stories-Overview `PRD ref` column for traceability." Epic 11's numbering note (line 32) is a good phrasing model.
**Reference**: PRD `prd.develop-story-workflow.md` lines 634–643 (current "Epic numbering" note: headers carry the global number, relative IDs kept only in Change Log rows) and lines 684, 839–870 (globalized Epic 13 / Story 13.x breakdown); `docs/development/epic-registry.md:33`.

### m2 — "Existing System Context … registers … one tool (`weather-tool`)" — the tool is registered on the agent

**Issue**: The Existing System Context states the composition root "registers one agent (`weatherAgent`), two scorers (`weatherScorer`, `answerRelevancyScorer`), **one tool (`weather-tool`)**, a composite LibSQL+DuckDB store, …". The `new Mastra({…})` constructor in `src/mastra/index.ts` (lines 15–57) has **no `tools:` key** — it registers `agents`, `scorers`, `storage`, `logger`, `observability`, and `editor`. `weatherTool` is registered on the **agent** (`src/mastra/agents/weather-agent.ts:13` → `tools: { weatherTool }`), not at the composition root. (Identical nuance to Epic 6 m-finding and Epic 12 m2.)
**Location**: `epic.13.…md`, Epic Description → Existing System Context (lines 47–48)
**Severity**: Minor
**Recommendation**: Reword to attribute the tool to the agent, e.g. "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers (`weatherScorer`, `answerRelevancyScorer`), a composite LibSQL+DuckDB store, …". The load-bearing "**zero workflows**" claim — the premise this epic depends on — stays accurate and is the point worth preserving.
**Reference**: `src/mastra/index.ts` lines 15–57 (no `tools:`/`workflows:` key in the constructor); `src/mastra/agents/weather-agent.ts:13`.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 33 (`docs/development/epic-registry.md:33`) matches the epic file exactly: title "Supervised Execution & Approvals", domain `development`, status `📋 Planned`, location `…/epics/epic.13.supervised-execution-and-approvals/`. The epic number is globally unique (registry Next Available Number = 14; Epic 13 is the highest filed). No title/deliverable overlap with any sibling — Epic 13 uniquely owns the **opt-in approval/HITL layer** (`approvalGates`, the gate primitive, the four shipped gates, transport/audit, deny-teardown). It *depends on* Epic 12 (spine + stateSchema), Epic 10 (HALT sites), Epic 11 (suspend/resume + audit) and *reuses* Epic 8 (tracker) and Epic 9 (the agents' structured-clarifications output) — all distinct, non-overlapping slices.

> **Relative-vs-global numbering (not a conflict):** Epic 13's Stories-Overview `PRD ref` column cites the PRD-**relative** IDs 7.1–7.8. Global **Epic 7** (Deterministic Tool Layer) also has stories 7.1–7.5, so a "PRD ref 7.x" reference is superficially collision-prone. This is **not** a defect: every sibling epic uses the same convention (Epic 9 → 4.x, Epic 10 → 5.x, Epic 11 → 6.x, Epic 12 → 1.x), Epic 11's note states it explicitly, and Epic 13's numbering note discloses it. The PRD itself preserves the relative IDs only in Change Log rows. Fixing m1's framing (above) is sufficient; optionally add a one-line caveat to the column header that 7.x is the *relative* ID and global Epic 7 is a different epic.

### Codebase Duplication

**No existing implementation found** for `developStoryWorkflow`, `approvalGates`, `approvalLog`, `suspendedFor`, or `pendingApproval` (`grep` over `src/` returns nothing). `src/mastra/index.ts` registers **zero workflows** — confirming the epic's premise that this supervision layer is net-new and attaches to a spine the upstream epics build. The cited `SensitiveDataFilter` (NFR8) **does** exist and is auto-applied by `Observability` (`src/mastra/index.ts:45`), so the "existing `SensitiveDataFilter`" claim is accurate.

### Architecture Violations

None found. The epic's central architectural decision — using the workflow step's native `suspend()`/`run.resume()` as the HITL seam rather than tool-level `requireApproval` — is explicitly justified (every consequential side-effect runs in deterministic step code, not agent-mediated tool calls) and matches the PRD's FR24 rationale verbatim. The "no new entities / four State fields ride the existing `stateSchema` / reuse the LibSQL snapshot store with no migration" claim aligns with CR2/NFR6 and the additive `src/mastra/index.ts` composition.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                  |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                | n/a    | This is a Mastra workflow/agent epic, not a NestJS API epic — no endpoints, controllers, or versioning. |
| `.claude/database-redis.md`                  | ✅     | "No new entities; reuse the existing LibSQL snapshot store with no migration" (CR2/NFR6) is consistent with the no-destructive-migration rule. |
| `.claude/testing.md`                         | ✅     | Each story carries a harness-verifiable Integration Verification against approve/deny fixtures + `tsc --noEmit`. |
| `docs/architecture/routing-and-file-structure.md` | n/a | Headless workflow — no Expo Router / frontend routing surface. |
| `docs/standards/naming-conventions.md`       | ✅     | Gate names kebab-case (`pre-finalise`, `on-halt`, `review-clarifications`, `qa-clarifications`); State fields camelCase; file/dir follow the DOTS convention. |

*(Anti-hallucination note: `.claude/backend-patterns.md` and `docs/architecture/routing-and-file-structure.md` were not deeply audited because this epic introduces no NestJS endpoint or frontend route; the codebase claims that were load-bearing — composition root, deps, `SensitiveDataFilter`, zero workflows — were verified directly.)*

---

## Story Coverage Matrix

| Epic Deliverable                                           | Story    | Status                          |
| --------------------------------------------------------- | -------- | ------------------------------- |
| `approvalGates` input + gate registry + four State fields | 13.1     | ✅ Defined (no file yet)        |
| Step-suspend gate primitive (`resumeSchema` + deny→`bail`)| 13.2     | ✅ Defined                      |
| `pre-finalise` gate (FR25)                                | 13.3     | ✅ Defined                      |
| `on-halt` gate (FR26)                                     | 13.4     | ✅ Defined                      |
| Approval transport + audit (FR16/NFR7)                    | 13.5     | ✅ Defined                      |
| Deny/abort teardown + resume-detector awareness (FR13/FR23)| 13.6    | ✅ Defined                      |
| `review-clarifications` gate (FR27)                       | 13.7     | ✅ Defined                      |
| `qa-clarifications` gate + waiver (FR28)                  | 13.8     | ✅ Defined                      |

All 8 deliverables map 1:1 to the 8 stories; the mermaid Story-Flow nodes (S131–S138) match the Stories Overview exactly. No story files exist yet — expected and correct for a pre-story epic review.

---

## Mermaid Diagram Validation (Step 5.5)

**Verdict: pass.** The single `flowchart TD` (Story Flow) is syntactically valid and metadata-headed (YAML `title`/`type`/`assumptions` block precedes it). All 8 story nodes are present and each maps to a real story; the dependency edges (`E12 → 13.1 → 13.2 → {13.3, 13.4, 13.7, 13.8} → 13.5 → 13.6`) match the "No Forward Dependencies / each gate is a thin application of the 13.2 primitive" narrative, and the dotted external-dependency edges from E8/E9/E10/E11 correctly mirror the prose ("reuses … optional comment surface", "structured clarifications", "HALT sites", "suspend/resume + re-materialize"). No drift between diagram and Stories Overview; the diagram adds sequencing information beyond the table, so it earns its place. `mermaid-architect` was not separately spawned — the inline validation is unambiguous.

---

## Recommended Actions (Prioritised)

1. ✅ **(Minor — m1)** Reframe the numbering note (lines 16–21) to reflect the PRD's post-globalization state: the PRD now carries global numbers in its headers and story IDs (Epic 13 / Stories 13.1–13.8), with relative IDs kept only in Change Log rows and this epic's `PRD ref` column. Model on Epic 11's note. — **applied 2026-06-05**
2. ✅ **(Minor — m2)** Reword the Existing System Context (lines 47–48) to attribute `weather-tool` to the agent, not the composition root. — **applied 2026-06-05**

*(Optional, not counted as an issue)*: add a one-line caveat to the Stories-Overview `PRD ref` column header noting that 7.x is the PRD-relative ID and global Epic 7 is the separate Deterministic Tool Layer epic.

---

## Epic Split Assessment

**No split recommended.** The epic carries exactly **8 stories** (at, not over, the `create-epic` 1–3 guideline ceiling, with the >8 split trigger not met) and all deliverables sit in a **single** feature domain (opt-in supervised-execution / HITL). The epic preemptively and correctly justifies the count (a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD, not a fresh small enhancement — lines 122–126). The risk-minimizing story order (input/registry → primitive → concrete gates → transport → teardown) has no forward dependencies, so the epic is coherent as a single unit.

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).
- **Branch**: User elected to **stay on `develop`** for this review rather than create `feature/epic.13.supervised-execution-and-approvals` (existing uncommitted epic 6–12 review work is present on `develop`).
- **Question points**: none raised — no blocking ambiguities or scope/dependency/conflict decisions required user input.
