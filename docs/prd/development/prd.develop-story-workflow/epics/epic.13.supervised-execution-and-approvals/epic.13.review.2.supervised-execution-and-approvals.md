# Epic Review Report: Epic 13 — Supervised Execution & Approvals

**Review Date**: 2026-06-11
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/epic.13.supervised-execution-and-approvals.md`
**Prior Review**: `epic.13.review.1.supervised-execution-and-approvals.md` (2026-06-05, 4.8/5 — both minor recs applied)

---

## Executive Summary

**Overall Score**: 4.4 / 5.0 — Good
**Critical Issues**: 0
**Major Issues**: 2
**Minor Issues**: 1
**Total Recommendations**: 3
**Story Writing Readiness**: ⚠️ Fix First — reframe the now-stale "Existing System Context" baseline and rescope Story 13.1 against the schema Epic 12 already shipped, then proceed. Stories 13.2–13.8 are genuinely net-new and ready.

> **Implementation Status**: ✅ Both Major recommendations (M1, M2) implemented — 2026-06-11. m1 (registry sibling-status staleness) is out-of-file housekeeping, deferred to a separate registry pass.

This is a re-review (review.2). Since review.1 (2026-06-05), the structure, requirement citations, and cross-references remain excellent and both review.1 recs are confirmed applied in the current text (the numbering note now reads in past tense; the Existing System Context now attributes `weather-tool` to the agent). **The material change is the codebase, not the epic**: **Epic 12 is now ✅ Complete** (merged PR #133, `1c6c2a5`), and as part of it the repo gained the `developStoryWorkflow` spine, ~14 registered agents, and — critically — the **pre-typed approval schema this epic's Story 13.1 was written to add**. The two Major findings both flow from that drift: the epic's present-tense baseline is now contradicted by HEAD, and Story 13.1's schema deliverables are already implemented. Neither is a structural defect — they are staleness created by healthy upstream progress — but both will mislead a story author if left unaddressed.

> **User decisions captured (this review):**
> 1. **Baseline drift** → *Reframe to current HEAD* (describe the actual built baseline).
> 2. **Story 13.1 scope** → *Note pre-built schema* (record that the input field + four State fields are already typed by Epic 12; 13.1's net-new work is the gate registry + wiring).

---

## Score Card

| Dimension              | Score     | Notes                                                                                                              |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-`create-epic` sections present; no unfilled placeholders; filename/dir match the DOTS convention. (`docs/templates/epic-template.md` still absent; brownfield format is the de facto baseline across all 8 siblings.) |
| Registry Integrity     | 5/5       | Registry row 33 (`epic-registry.md:33`) matches title/domain/status/location exactly; number globally unique. (Cross-epic registry staleness is noted as m1 — it concerns *sibling* rows, not Epic 13's own entry.) |
| Architecture Alignment | 5/5       | HITL seam (step `suspend()`/`run.resume()`, not tool `requireApproval`) still correctly chosen. Now **independently confirmed by code**: `state.ts` types `suspendedFor: enum('durability','approval')`, the `approvalLog` `{gate,decision,at,by?}` shape, and the `approvalGates` enum exactly as the epic specifies. |
| Scope Clarity          | 3.5/5     | Deliverables + success criteria clear, but **Story 13.1's scope no longer matches reality** — its "add the input field + four State fields" ACs are already satisfied in code (M2). Needs the verify+wire reframe. |
| Dependency Accuracy    | 4/5       | All global cross-refs + FR/NFR/CR citations still resolve. Docked because the **Existing System Context describes a baseline that no longer exists** (M1) — the upstream deps are built/complete, not pending. |
| Story Coverage         | 5/5       | All 8 deliverables map 1:1 to the 8 stories; mermaid Story-Flow nodes (S131–S138) match the Stories Overview; no Epic 13 story files yet (expected pre-story). |
| **Overall**            | **4.4/5** |                                                                                                                   |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — "Existing System Context" baseline is stale and contradicted by HEAD

> **⚠️ Superseded (2026-06-18 audit).** This review's "~14 agents" figure was accurate at the time but is
> now a pre-gating snapshot. Since task.4 (F9), `weatherAgent` is registered only behind the
> `ENABLE_REFERENCE_AGENTS` flag, so `src/mastra/index.ts` registers **13 agents by default**
> (12 `develop-story` agents + `loopAuditAgent`). Retained as a historical record; the current count of
> record is in `docs/architecture/concepts/source-tree.md`.

**Issue**: The Epic Description → Existing System Context states, in present tense, that the composition root "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers (`weatherScorer`, `answerRelevancyScorer`), a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**." At HEAD this is **false**: `src/mastra/index.ts` now registers **~14 agents** (`weatherAgent`, `reviewAgent`, `developAgent`, `qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent`, plus the 7 Story-9.7 analysis agents) and `workflows: { developStoryWorkflow }` (line 48). The "**zero workflows**" claim — which review.1 explicitly called out as "the load-bearing claim… the premise this epic depends on" — is no longer true, because Epic 12 (✅ Complete, merged PR #133) and the functional-agent / control-flow / durability work (Epics 9/10/11) have since been built. A story author opening this epic today and then opening the repo will see an immediate contradiction.
**Location**: `epic.13.…md`, Epic Description → Existing System Context (lines 49–63)
**Severity**: Major
**Recommendation** *(per user decision: reframe to current HEAD)*: Rewrite the Existing System Context to describe the **actual current baseline** — `syntact` is a working Mastra app whose composition root now registers the functional agents (review/develop/qa-story/qa-fix/finalise/commit + analysis agents) and the **`developStoryWorkflow` spine** built by the upstream epics; the four approval State fields are already typed on its `stateSchema` (see M2). Frame Epic 13 as layering the opt-in supervision surface onto that **now-built** spine rather than one "the upstream epics build." Keep the genuinely-still-true premises (no NestJS surface, LibSQL+DuckDB composite store, `SensitiveDataFilter` auto-applied, no new DB entities/migration). Also lightly disambiguate the recurring "existing workflows unaffected" IV phrasing — it now means *the weatherAgent path and the autonomous `developStoryWorkflow` happy-path stay unaffected*, since `developStoryWorkflow` is itself a registered workflow this epic extends.
**Reference**: `src/mastra/index.ts` lines 22 (`import { developStoryWorkflow }`), 30–46 (agents map), 48 (`workflows: { developStoryWorkflow }`); `docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/epic.12.workflow-foundation-and-state-model.md:5` (`status: "✅ Complete"`); merge `1c6c2a5`.

### M2 — Story 13.1's schema deliverables are already implemented by Epic 12

**Issue**: Story 13.1 ACs state the `inputSchema` "carries `approvalGates`" and "the four State Model approval fields (`approvalGates`, `suspendedFor`, `pendingApproval`, `approvalLog`) **are added** to the existing `stateSchema`." Both are **already present in code**, shipped by the now-complete Epic 12:
- `src/mastra/workflows/develop-story/input-schema.ts:35-38` — `approvalGates: z.array(z.enum(['review-clarifications','qa-clarifications','pre-finalise','on-halt'])).default([])`, matching the epic's spec exactly.
- `src/mastra/workflows/develop-story/state.ts:239-265` — all four fields typed, with the deliberate inline comment: *"Approvals (new — supervised execution). TYPED here so Epic 13 attaches suspend/resume gate behaviour without re-shaping state. No Epic 12 step reads/writes these."* The `suspendedFor` enum, `pendingApproval` object, and `approvalLog` entry shape all match the epic's design.

What does **not** yet exist (verified by grep): the **gate registry** mapping gate-name → owning stage (`NONE FOUND`), and any `suspend()` gate behaviour in the workflow (`src/mastra/workflows/` has no `suspend(` call). So Story 13.1's genuinely net-new work is the **gate registry + input/state wiring against the pre-typed fields**, not adding the fields. Left as-is, the "add fields" wording risks a story author re-declaring or re-shaping schema Epic 12 intentionally froze.
**Location**: `epic.13.…md`, Story 13.1 Acceptance Criteria (lines 152–162)
**Severity**: Major
**Recommendation** *(per user decision: note pre-built schema)*: Add a note (or revise the ACs) on Story 13.1 stating that the `approvalGates` input field and the four `stateSchema` approval fields are **already typed by Epic 12** (`input-schema.ts:35`, `state.ts:239-265`), so 13.1's remaining work is: **verify** the pre-typed fields match the gate contract, **add the gate registry** (gate → owning stage), and **wire** the input echo into state — explicitly *not* re-adding or re-shaping the schema. Model the wording on Story 13.7/13.8's existing "the agent already gains the structured-clarifications output… produced regardless but only surfaced when the gate is active" notes.
**Reference**: `src/mastra/workflows/develop-story/input-schema.ts:35-38`; `src/mastra/workflows/develop-story/state.ts:6` (`approvalGateEnum`), `:237-265` (the four fields + the "TYPED here so Epic 13 attaches… No Epic 12 step reads/writes these" comment).

---

## Minor Issues / Suggestions

### m1 — Epic registry has stale *sibling* statuses (context, not Epic 13's own row)

**Issue**: `docs/development/epic-registry.md` lists **Epic 12 as "🔄 In Progress"** (`:32`) although its epic file is `status: "✅ Complete"` (merged PR #133), and lists **Epics 9/10/11 as "📋 Planned"** (`:29-31`) although substantial implementation exists (Epic 10 has accepted stories 10.1–10.5 with full QA/DoD/sprint-review artifacts; Epic 9 functional agents are registered in `index.ts`; Epic 11 resume infra — `resume-run.ts`, resume-detector gate — is in `src/`). Epic 13's **own** row (`:33`) is accurate. This does not break Epic 13, but it makes Epic 13's dependency-readiness narrative read pessimistically — its upstream dependencies are far closer to "ready" (Epic 12 done) than the registry implies.
**Location**: `docs/development/epic-registry.md` lines 29–32 (sibling rows; not the Epic 13 file)
**Severity**: Minor
**Recommendation**: Refresh the registry sibling statuses to match the epic files / merged work (Epic 12 → ✅ Complete; Epics 9/10/11 → 🔄 In Progress where code exists). This is registry housekeeping outside Epic 13's file — recommend handling it separately (e.g. via `epic-registry-manager`) rather than as an Epic 13 edit.
**Reference**: `docs/development/epic-registry.md:29-33`; Epic 12 file `status: "✅ Complete"`; `src/mastra/index.ts` (Epic 9/10 artifacts); `src/mastra/workspace/develop-story/resume-run.ts` (Epic 11).

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 33 matches the epic file exactly (title "Supervised Execution & Approvals", domain `development`, status `📋 Planned`, the co-located epic dir). The number is globally unique. No title/deliverable overlap with any sibling — Epic 13 uniquely owns the opt-in approval/HITL layer. The relative-vs-global `PRD ref` 7.x convention (vs global Epic 7 = Deterministic Tool Layer) is correctly disclosed in the numbering note and is not a conflict (see review.1 for the full treatment). The only registry issue is the *sibling-status staleness* in m1, which is not an Epic 13 conflict.

### Codebase Duplication

**Partial pre-implementation, by design (see M2).** The approval **schema** already exists — `input-schema.ts:35` (`approvalGates`) and `state.ts:239-265` (the four State fields) — shipped intentionally by the now-complete Epic 12 with a comment reserving the *behaviour* for Epic 13. The approval **behaviour** does **not** exist: **no gate registry** found (grep `gateRegistry|gateOwner|ownerStage` → none), and **no `suspend()` call in `src/mastra/workflows/`** (the `resume-gate*` / `detect-lite-mode*` files found are Epic 10/11 resume-detection + lite-mode routing, *not* approval gates; `clarification.ts` is the Epic 9 agent helper). So Stories 13.2–13.8 — the gate primitive, the four concrete gates, transport/audit, and deny-teardown — are genuinely net-new. `developStoryWorkflow` is now registered (`index.ts:48`), confirming the spine exists.

### Architecture Violations

None. The HITL-seam decision (step-native `suspend()`/`run.resume()` over tool `requireApproval`) remains correct and is now *corroborated by the shipped schema*: `suspendedFor: enum('durability','approval')`, the `pendingApproval` object, and the `approvalLog` entry shape in `state.ts` are exactly the durability-composing design the epic describes (CR2/NFR6 — no new entities, reuse the LibSQL snapshot store, no migration). The `SensitiveDataFilter` claim (NFR8) holds — auto-applied via `Observability` (`index.ts:77` comment confirms `sensitiveDataFilter` defaults to true).

---

## Architecture Audit

| Doc                                               | Status | Notes                                                                                                  |
| ------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                     | n/a    | Mastra workflow/agent epic, not a NestJS API epic — no endpoints/controllers/versioning.               |
| `.claude/database-redis.md`                       | ✅     | "No new entities; reuse the existing LibSQL snapshot store with no migration" (CR2/NFR6) holds; confirmed by the pre-typed fields riding the existing `stateSchema`. |
| `.claude/testing.md`                              | ✅     | Each story carries a harness-verifiable IV against approve/deny fixtures + `tsc --noEmit`.              |
| `docs/architecture/routing-and-file-structure.md` | n/a    | Headless workflow — no Expo Router / frontend routing surface.                                         |
| `docs/standards/naming-conventions.md`            | ✅     | Gate names kebab-case; State fields camelCase (verified in `state.ts`); file/dir follow DOTS.          |

*(Anti-hallucination note: `.claude/backend-patterns.md` and the routing doc were not deeply audited — this epic introduces no NestJS endpoint or frontend route. The load-bearing codebase claims — composition root, registered workflow, the four pre-typed approval fields, `SensitiveDataFilter`, deps — were verified directly against `src/`.)*

---

## Story Coverage Matrix

| Epic Deliverable                                            | Story | Status                                                        |
| ---------------------------------------------------------- | ----- | ------------------------------------------------------------- |
| `approvalGates` input + gate registry + four State fields   | 13.1  | ⚠️ Defined — **schema half already shipped by Epic 12**; registry + wiring net-new (M2) |
| Step-suspend gate primitive (`resumeSchema` + deny→`bail`)  | 13.2  | ✅ Defined (net-new — no `suspend()` in workflows yet)        |
| `pre-finalise` gate (FR25)                                  | 13.3  | ✅ Defined (net-new)                                          |
| `on-halt` gate (FR26)                                       | 13.4  | ✅ Defined (net-new)                                          |
| Approval transport + audit (FR16/NFR7)                      | 13.5  | ✅ Defined (net-new)                                          |
| Deny/abort teardown + resume-detector awareness (FR13/FR23) | 13.6  | ✅ Defined (net-new)                                          |
| `review-clarifications` gate (FR27)                         | 13.7  | ✅ Defined (net-new)                                          |
| `qa-clarifications` gate + waiver (FR28)                    | 13.8  | ✅ Defined (net-new)                                          |

All 8 deliverables map 1:1 to the 8 stories and the mermaid Story-Flow nodes. No Epic 13 story files exist yet — expected pre-story. The single caveat is Story 13.1, whose schema deliverable is already realized (M2).

---

## Mermaid Diagram Validation (Step 5.5)

**Verdict: pass (unchanged from review.1).** The single metadata-headed `flowchart TD` (Story Flow) is syntactically valid; all 8 story nodes map to real stories; the dependency edges (`E12 → 13.1 → 13.2 → {13.3, 13.4, 13.7, 13.8} → 13.5 → 13.6`) match the "no forward dependencies / each gate is a thin application of the 13.2 primitive" narrative; the dotted external-dependency edges from E8/E9/E10/E11 mirror the prose. No drift between diagram and Stories Overview. The diagram still adds sequencing information beyond the table, so it earns its place. `mermaid-architect` not separately spawned — the inline validation is unambiguous. *(If M1's reframe lands, the `E12 → S131` edge label could optionally note that E12 also pre-typed the schema — not required.)*

---

## Recommended Actions (Prioritised)

1. ✅ **(Major — M1)** Reframe the Existing System Context (lines 49–63) to the **current HEAD baseline** — the `developStoryWorkflow` spine + functional agents are now registered (Epic 12 ✅ Complete), the four approval State fields are already typed, and Epic 13 layers supervision onto that built spine. Lightly disambiguate "existing workflows unaffected" to mean the weatherAgent + autonomous `developStoryWorkflow` happy-path. *(User decision: reframe to current HEAD.)*
2. ✅ **(Major — M2)** Add a note to Story 13.1 (lines 152–162) that the `approvalGates` input field and the four `stateSchema` approval fields are **already typed by Epic 12** (`input-schema.ts:35`, `state.ts:239-265`); 13.1's net-new work is **verify-fields + add gate-registry + wire**, not add-schema. *(User decision: note pre-built schema.)*
3. **(Minor — m1)** Refresh stale *sibling* statuses in `docs/development/epic-registry.md` (Epic 12 → ✅ Complete; Epics 9/10/11 → 🔄 In Progress where code exists). Handle as separate registry housekeeping, **not** an Epic 13 file edit.

*(Carried-forward from review.1: both prior recs — numbering-note tense (m1) and tool-on-agent attribution (m2) — are confirmed applied in the current epic text. Closed.)*

---

## Epic Split Assessment

**No split recommended (unchanged).** Exactly 8 stories (at the `create-epic` ceiling, >8 trigger not met), a single feature domain (opt-in supervised-execution / HITL), explicitly justified as a faithful PRD transcription, with a risk-minimizing order and no forward dependencies. Coherent as a single unit.

---

## User Decisions Captured

- **Output mode**: Co-located report (this file, `review.2`).
- **Branch**: epic feature branch `feature/epic.13.supervised-execution-and-approvals` created from `develop` for this review's artifacts (working tree was clean).
- **Baseline drift (QP)**: *Reframe the Existing System Context to current HEAD* — describe the actual built baseline.
- **Story 13.1 scope (QP)**: *Note the pre-built schema* — record that Epic 12 already typed the input field + four State fields; 13.1's net-new work is the registry + wiring.
