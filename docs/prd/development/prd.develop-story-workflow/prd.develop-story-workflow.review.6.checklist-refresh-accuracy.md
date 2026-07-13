# PRD Review Report: Develop-Story Mastra Workflow (Review #6)

**Review Date**: 2026-06-04
**Reviewer**: Claude (review-prd skill)
**Output Mode**: Co-located report
**PRD File**: [`prd.develop-story-workflow.md`](./prd.develop-story-workflow.md) (v1.20, 999 lines)
**Focus**: Fresh codebase re-verification + **pm-checklist re-run against v1.20** (the recurring deferred item) + new accuracy/consistency findings not covered by Reviews #1–#5.

---

## Executive Summary

**Overall Score**: **4.5 / 5.0 — Excellent**
**Critical Issues**: 0
**Major Issues**: 3
**Minor Issues**: 4
**Total Recommendations**: 7
**Epic/Story Readiness**: ✅ **Ready** (minor fixes recommended; none block architecture handoff)
> **Implementation Status**: ✅ All 3 Major recommendations implemented in PRD v1.21 — 2026-06-04 (Minor m1/m2/m3 deferred).

This is the 6th review of a heavily-iterated PRD. Reviews #1–#3 (skill-alignment, ~71 findings) and #4–#5 (codebase-accuracy + verification re-audit) are all applied. Rather than re-tread those dimensions, this review **(a)** re-verified all 11 codebase claims against the live repo (all still PASS), **(b)** executed the long-deferred `pm-checklist` re-run against v1.20 (the one substantive open item across #4/#5), and **(c)** found three net-new defects the prior reviews missed.

**Headline results:**

- ✅ **pm-checklist re-run complete** — `READY FOR ARCHITECT` **holds at v1.20**. No category verdict flips vs the stale v1.13 grid. Epic 7 / FR24–FR28 (never assessed by the old checklist) confirmed complete, testable, additive. The three standing quality items (business KPIs, MVP-validation statement, timeline) carry forward **unaddressed but non-blocking**.
- ✅ **Review #5's "skill files uncommitted" process note is now CLOSED** — the reconciliation landed in commit `7a105f5 docs(skills): reconcile develop-story workflow skills with PRD audits`; working tree is clean. The PRD's v1.16 SF-1/SF-2/SF-3 reconciliation claims now reference committed reality.
- ❌ **New (Major):** Story 1.1 IV1 still says *"existing **three** workflows still load and run"* — a phantom-scaffold remnant the codebase-accuracy audit (#4) missed; contradicts NFR5 and the verified codebase (zero workflows).
- ❌ **New (Major):** The `@mastra/core/workspace` export claim is **partially inaccurate** — `WorkspaceFilesystem` is type-only and `WorkspaceFilesystemResolver` is not re-exported from the public subpath. The PRD repeats "the subpath exports [all 5]" as a load-bearing verification in 4 places.
- ⚠️ **New (Minor):** The companion diagram (`prd.diagram.1`, v2.0, 2026-05-30) was never audited and predates all v1.13–1.20 reshaping; carries at least one stale marker ("three hooks" vs the corrected 2-hook model). Flagged for a separate `mermaid-architect` refresh per user decision.

---

## Score Card

| Dimension            | Score   | Notes |
| -------------------- | ------- | ----- |
| Template Compliance  | 5/5     | All brownfield sections present; YAML frontmatter complete; change log current (18 entries). The embedded Checklist Results was the only stale section — superseded by §"Fresh pm-checklist" below. |
| Technical Accuracy   | 4/5     | 11/11 codebase claims re-verified PASS. Two real defects: workspace-export claim (Major M2) and Story 1.1 IV1 phantom "three workflows" (Major M1). |
| Requirements Quality | 5/5     | FR0–FR28 testable & WHAT-focused (intentional, declared leakage); NFR1–NFR10 SMART; CR1–CR6 specific & complete. |
| Epic/Story Coverage  | 5/5     | Full FR→epic→story→AC→IV traceability; 6/6 complexity rubric documented → 8 epics; cross-epic dependency map present; FR24–FR28 → Stories 7.1–7.8. |
| Internal Consistency | 4/5     | One phantom remnant (Story 1.1 IV1 vs NFR5); one PRD↔diagram drift ("three hooks"). All other R-tagged reconciliations consistent. |
| Staleness/Currency   | 4/5     | Codebase/version claims all current (`@mastra/core 1.38.0`, `createRun()` rename folded in). Embedded checklist was 7 versions stale (v1.13); diagram predates reshaping. Both addressable now. |
| **Overall**          | **4.5/5** | **Excellent — proceed to epic/story work; apply minor fixes in parallel.** |

---

## Critical Issues (Must Fix)

None.

---

## Major Issues (High Priority)

### M1 — Story 1.1 IV1 references "three workflows" that do not exist (phantom-scaffold remnant)

**Location**: `prd.develop-story-workflow.md:734`
**Severity**: Major (technical accuracy + internal consistency)

Story 1.1's integration verification reads:

> **IV1:** existing **three workflows** still load and run.

But the live repo registers **zero** workflows (verified: no `workflows:` key in `src/mastra/index.ts`, no `src/mastra/workflows/` directory), and the PRD itself states this correctly in **NFR5** (`prd…:248`):

> "There are currently no registered workflows; the new `developStoryWorkflow` is the first."

This is a direct internal contradiction. It is a leftover from the pre-v1.18 phantom scaffold (3 agents / 3 workflows / 5 scorers) that Review #4's C1/C3 corrected in *Current Project State*, CR1, and NFR5 — but **Story 1.1 IV1 was not swept** in that pass, so it survived into v1.20. (Codebase-accuracy audit #4 found and fixed the prose claims; it missed this one in the Epic-1 story details.)

**Recommendation**: Reword to match NFR5 and the verified codebase:

> **IV1:** the existing `weatherAgent` registration and the composite-store/logger/observability/editor composition still load and run unchanged (the new `developStoryWorkflow` is the first registered workflow).

---

### M2 — `@mastra/core/workspace` export claim is partially inaccurate

**Location**: 4 spots — Change Log v1.5 (`:190`), Change Log v1.19 (`:185`), Story 1.5 AC (`:727`), Story 1.5 follow-up (`:729`)
**Severity**: Major (accuracy of a load-bearing verification claim; design impact negligible)

The PRD repeatedly asserts, as a verification that **downgrades the integration risk to "low residual"**:

> "the `@mastra/core/workspace` subpath still exports `Workspace`/`LocalFilesystem`/`LocalSandbox`/`WorkspaceFilesystem`/`WorkspaceFilesystemResolver`."

Verified against installed `@mastra/core 1.38.0` (`node_modules/@mastra/core/dist/workspace/`):

| Symbol | Actual export status |
| --- | --- |
| `Workspace` | ✅ exported value |
| `LocalFilesystem` | ✅ exported value |
| `LocalSandbox` | ✅ exported value |
| `WorkspaceFilesystem` | ⚠️ **type-only** export (`export type { WorkspaceFilesystem, … }`), not a class/value |
| `WorkspaceFilesystemResolver` | ❌ **not re-exported** from the `workspace/index.d.ts` barrel — exists only as a type in `dist/workspace/workspace.d.ts`; not importable from `@mastra/core/workspace` |

**Design impact is negligible** — the three load-bearing *values* (`Workspace`, `LocalFilesystem`, `LocalSandbox`) are all present and instantiable, and the PRD's filesystem resolver is passed as an **inline function** (`({ requestContext }) => new LocalFilesystem({ basePath: … })`, `prd…:317`), so `WorkspaceFilesystemResolver` is satisfied structurally and never needs to be imported by name. **But** the *claim itself* is the PRD's evidence for "exports confirmed present" — and the Story 1.5 follow-up (`:729`) goes further: "the constructor accepts `filesystem?: TFilesystem | WorkspaceFilesystemResolver`", implying the architect can reference that type by name, which they cannot from the public subpath. Per your decision, treat as a correction.

**Recommendation**: Reword the 4 spots to name only the public values and note the nuance, e.g.:

> "the `@mastra/core/workspace` subpath exports the three load-bearing values `Workspace`, `LocalFilesystem`, and `LocalSandbox`; `WorkspaceFilesystem` is a type-only export and `WorkspaceFilesystemResolver` is not re-exported from the subpath barrel (the resolver is supplied structurally as an inline `({ requestContext }) => new LocalFilesystem(…)` function, so no named import is required)."

This keeps the verification posture honest — and pre-empts an architect importing a non-existent named export.

---

### M3 — Embedded Checklist Results section is stale (v1.13); superseded by this review's fresh pass

**Location**: `prd.develop-story-workflow.md:866–937` (Checklist Results)
**Severity**: Major (staleness of a decision-bearing "READY FOR ARCHITECT" verdict)

The in-PRD Checklist Results were validated against **v1.13**; its own banner (`:870`) admits it "predates Reviews #1–#4 (PRD now v1.18)" — itself now **two further versions behind** (PRD is v1.20). The "READY FOR ARCHITECT / ~92%" verdict has been carried, self-flagged, across Reviews #4 (m5, annotated), #5 (m2, explicitly ⏭️ DEFERRED), and into #6. Per your decision this review **re-ran pm-checklist against v1.20** — see the *Fresh pm-checklist (v1.20)* section below.

**Result of the fresh pass: the verdict HOLDS** — `READY FOR ARCHITECT`, ~93%, no category flips. So this is a documentation-sync, not a readiness problem: the stale section should be **replaced with (or re-pointed to)** the fresh result so the next reader isn't gated on a v1.13 verdict.

**Recommendation**: Replace lines 868–937 with the fresh v1.20 result below (or, minimally, re-stamp the banner to v1.20 and update the three category notes). Add a change-log entry recording the re-run.

---

## Minor Issues / Suggestions

### m1 — Companion diagram (`prd.diagram.1`) is unaudited and stale

**Location**: `prd.diagram.1.develop-story-workflow.md` (v2.0, created & updated 2026-05-30)
**Severity**: Minor

No prior review audited the companion diagram, and at v2.0/2026-05-30 it predates **all** of Reviews #1–#5's reshaping (v1.13–1.20, all dated 2026-06-04). Concrete stale marker found: line 435 says it replaces "the old skill's lock file, `.summaries/*.json`, and **three hooks**" — but the PRD was corrected (Review #1 G1) to the **2-hook** model (`PreCompact`/`Stop`); the third (`PostToolUse:Skill`) was *removed from the source skill* (commit `5218669 refactor(develop-pipeline): remove obsolete PostToolUse skill-return hook`) and the PRD's Integration Approach (`:396`) now says it "is not ported at all." Other content may also have drifted (e.g. stage labels, the `createRunAsync`→`createRun` rename does **not** appear, which is good, but the artifact predates it).

**Recommendation** (per your decision: separate refresh): run a `mermaid-architect` review pass over `prd.diagram.1`, bump it to track v1.20, and at minimum correct "three hooks → two hooks (`PreCompact`/`Stop`)". Out of scope for this PRD-text review.

### m2 — Goals still lack quantified business success metrics / KPIs

**Location**: `prd.develop-story-workflow.md:151–162` (Goals)
**Severity**: Minor (carried-forward HIGH from pm-checklist; non-blocking)

Every Goal is a capability statement; there is no quantified post-ship value metric. The pm-checklist has flagged this as HIGH since v1.14 and it remains unaddressed at v1.20.

**Recommendation**: Add 2–3 measurable KPIs to Goals, e.g. *unattended end-to-end completion rate*, *mean wall-clock per story*, *human-touch rate with `approvalGates: []`*. Does not block architecture.

### m3 — MVP-validation approach and delivery sequencing not stated explicitly

**Location**: Goals / MVP scope (no dedicated section)
**Severity**: Minor (carried-forward MEDIUM from pm-checklist)

"How we know the MVP works" lives implicitly in per-story IVs/fixtures; there is no explicit MVP-validation/learning-goals statement, and no rough epic delivery sequence/timeline beyond the dependency order.

**Recommendation**: Add a short "how we validate the MVP" paragraph promoting the per-story IVs into stated learning goals, plus a one-line E0→E7 sequencing expectation. Non-blocking.

### m4 — (Positive / housekeeping) Record that the skill-reconciliation item is now closed

**Severity**: Informational

Review #5's standing process note — "develop-story/review-story/qa/finalise SKILL.md modified & uncommitted; re-verify PRD fidelity once they land" — is **resolved**: commit `7a105f5` landed the reconciliation and the working tree is clean. The PRD's v1.16 reconciliation entries (validate-and-apply sub-mode, WAIVED loop-exit, doc-link re-point) now describe committed skill behaviour. No action needed; noted so a 7th review doesn't re-raise it.

---

## Technical Accuracy Audit

All 11 codebase claims re-verified against the live repo (post `answer-relevancy-scorer` merge) on 2026-06-04:

| Claim in PRD | Verification Result | Status |
| --- | --- | --- |
| 1 agent (`weatherAgent`) registered, no others | `src/mastra/index.ts:16` `agents: { weatherAgent }` | ✅ Verified |
| 2 scorers (`weatherScorer`, `answerRelevancyScorer`) | `index.ts:17`; both scorer files exist | ✅ Verified |
| 0 workflows registered, no `workflows/` dir | no `workflows:` key; dir absent | ✅ Verified |
| 1 tool (`weather-tool.ts`), wired into agent not instance | `agents/weather-agent.ts:13`; no `tools:` on instance | ✅ Verified |
| Composition root: composite store / PinoLogger / Observability / MastraEditor | `index.ts:25–57` all present | ✅ Verified |
| `@mastra/core ^1.38.0` (installed 1.38.0), not pinned 1.36.0 | `package.json:27`; installed `1.38.0` | ✅ Verified |
| ESM + Node ≥22.13 | `package.json:15` `"type":"module"`; `:23` `>=22.13.0` | ✅ Verified |
| `zod ^4` | `package.json:35` `^4.4.3` | ✅ Verified |
| `@mastra/core/workspace` exports the named symbols | 3 values present; `WorkspaceFilesystem` type-only; `WorkspaceFilesystemResolver` not re-exported | ⚠️ **PARTIAL (M2)** |
| `createRun()` async; `createRunAsync()` removed | `dist/workflows/workflow.d.ts:254` `createRun(): Promise<Run>`; `createRunAsync` absent | ✅ Verified |
| Concept docs populated (not placeholders) | `coding-standards.md` 88 / `tech-stack.md` 72 / `source-tree.md` 68 lines | ✅ Verified |
| Normative docs exist; git-strategy = Gitflow v3.1, `feature/epic.*` | `docs/development/{git-strategy(892L,v3.1),documentation-standards,naming-conventions}.md` | ✅ Verified |
| `document-status-lifecycle.md` location is `.agents/skills/*/references/` (not `docs/`) | confirmed; **PRD already states this correctly** at CR6 `:264` | ✅ Verified (accurate) |
| Source skill 2-hook (`PreCompact`/`Stop`), not 3 | `.agents/skills/develop-story/SKILL.md:14,135` | ✅ Verified |

**Net**: 10/11 fully verified; 1 partial (M2). The `document-status-lifecycle.md` "is it under docs/?" question — a prior reviewer might flag it — is **already handled accurately** by the PRD (CR6 explicitly says it ships inside the skills tree, not `docs/`). No finding there.

---

## Requirements Traceability (spot-check — full matrix validated by #1–#3)

Internal FR→epic→story→AC→IV traceability was exhaustively validated and applied across Reviews #1–#3 and re-confirmed here by spot-check. New/reshaped requirements all trace cleanly:

| Requirement | Epic | Story | Status |
| --- | --- | --- | --- |
| FR24–FR26 (gates) | E7 | 7.1–7.4 | ✅ Fully traced |
| FR27 (review-clarifications) | E7 | 7.7 (+ 4.1 output) | ✅ Fully traced |
| FR28 (qa-clarifications + waiver) | E7 | 7.8 (+ 4.3/4.4 output) | ✅ Fully traced |
| FR10 (5-dim finalise) | E4 | 4.5 | ✅ Fully traced (4 ported + 1 added; see decision §C below) |
| FR2 (`Planned` enum, R3-2/R3-9/R3-20) | E1 | 1.2 | ✅ Fully traced |
| FR17 (mapper gate) | E5 | 5.5 | ✅ Fully traced |

No untraced FRs found.

---

## Staleness Assessment

| PRD Claim / Artifact | Current State | Status |
| --- | --- | --- |
| `@mastra/core` version + `createRun` rename | `^1.38.0` installed; `createRun()` confirmed | ✅ Current |
| Composition-root description (Current Project State) | matches live `index.ts` | ✅ Current |
| Source-skill reconciliation (SF-1/2/3, v1.16) | committed in `7a105f5`; tree clean | ✅ Current (was the #5 open item) |
| Story 1.1 IV1 "three workflows" | repo has **zero** workflows | ❌ **Stale (M1)** |
| Checklist Results section | validated v1.13; PRD now v1.20 | ❌ **Stale (M3)** — fresh pass below |
| `prd.diagram.1` companion | v2.0/2026-05-30; predates v1.13–1.20 | ⚠️ **Drifted (m1)** |

---

## Fresh pm-checklist (v1.20) — replaces the stale v1.13 section

_Re-run in comprehensive mode against v1.20 on 2026-06-04. Brownfield, headless (no-UI) port; user-research/UX/market categories **N/A by design**._

**Executive summary**: ~93% complete · MVP scope **Just Right** · **READY FOR ARCHITECT** (verdict holds).

| # | Category | Status | Note |
| --- | --- | --- | --- |
| 1 | Problem Definition & Context | **PARTIAL** | Problem/why/who clear; no quantified business KPIs (1.2). User-research **N/A**. |
| 2 | MVP Scope Definition | **PASS** | Strong Out-of-Scope; Epic 7 correctly fenced as opt-in/additive (`approvalGates:[]` ⇒ FR19). MVP-validation (2.3) implicit. |
| 3 | User Experience Requirements | **N/A** | Headless; Studio/`mastra api` form is the only surface. |
| 4 | Functional Requirements | **PASS** | FR0–FR28 complete, testable, dependency-aware; ACs+IVs per story. |
| 5 | Non-Functional Requirements | **PASS** | NFR1–NFR10 + CR1–CR6 cover perf/security/reliability/constraints. |
| 6 | Epic & Story Structure | **PASS** | 8 epics per functional area; deps mapped; scaffolding/testability early (E0/E1). |
| 7 | Technical Guidance | **PASS** | Integration Approach + Architect Prompt + Risk Assessment; high-risk areas flagged. |
| 8 | Cross-Functional Requirements | **PASS** | zod state + LibSQL snapshots + TTL; 3-provider tracker adapter; ops section. |
| 9 | Clarity & Communication | **PASS** | Well-structured, consistent, versioned change log; companion diagram exists. |

**Brownfield quality checks**: Measurability **PASS** (1 business-KPI gap), Implementation-leakage **PASS** (deliberate/declared), Traceability **PASS** (strong), SMART NFRs **PASS**.

**Top issues**: BLOCKERS — none. HIGH — business KPIs absent (Cat 1.2). MEDIUM — explicit MVP-validation statement; delivery sequencing/timeline. LOW — no formal sign-off; C4 conditionally deferred.

**Delta vs v1.13**: No category verdict flips. Epic 7 / FR24–FR28 (never assessed by the v1.13 pass) confirmed complete/testable/additive. Reshaped status-lifecycle (`Planned` enum, dual-field sync) and corrected 5-dimension finalise **improve** consistency/clarity. The three HIGH/MEDIUM quality items carry forward **verbatim — none closed v1.13→v1.20**.

**Final decision**: **READY FOR ARCHITECT** — comprehensive, traceable, true-MVP scoped; standing items are non-blocking quality improvements.

---

## Recommended Actions (Prioritised)

1. ✅ **[Major · M1]** Fix Story 1.1 IV1 (`:734`): replaced "existing three workflows still load and run" with the `weatherAgent`/composition wording (the new workflow is the first). _Applied in v1.21._
2. ✅ **[Major · M2]** Corrected the `@mastra/core/workspace` export claim in 4 spots (Change Log v1.5/v1.19, Story 1.5 AC + follow-up): name the 3 public values, note `WorkspaceFilesystem` type-only + `WorkspaceFilesystemResolver` not re-exported (resolver supplied structurally). _Applied in v1.21._
3. ✅ **[Major · M3]** Re-ran pm-checklist against v1.20 (verdict holds) and re-stamped the stale Checklist Results banner to v1.20; added the change-log entry. _Applied in v1.21._
4. ⏭️ **[Minor · m1]** Schedule a `mermaid-architect` refresh of `prd.diagram.1` (fix "three hooks → two"; track v1.20). _Deferred — separate task, per decision._
5. ⏭️ **[Minor · m2]** Add 2–3 quantified business KPIs to Goals (`:151–162`). _Deferred._
6. ⏭️ **[Minor · m3]** Add an explicit MVP-validation/learning-goals statement + rough E0→E7 sequencing. _Deferred._
7. ✅ **[Info · m4]** Noted in the v1.21 change log that the #5 skill-reconciliation item is closed by commit `7a105f5`.

---

## User Decisions Captured

- **Output mode**: Co-located report (review #6, consistent with the review.1–5 series).
- **pm-checklist**: **Run now** against v1.20 — done; verdict holds (see Fresh pm-checklist section). Resolves the recurring deferred item.
- **Workspace-export claim**: **Correct the claim (Major M2)** — preserve verification credibility.
- **Companion diagram**: **Flag for separate refresh (Minor m1)** — keep review #6 focused on PRD text.

---

## PRD Split Recommendation

None. The 6/6 complexity rubric (`:611`) justifies the 8-epic structure; epics share requirements/users/deployment lifecycle and are not independent products. Split was explicitly assessed and declined in Reviews #4 and #5; this review concurs.

---

## Coverage Note (what this review did NOT re-tread)

Per the consolidated read of Reviews #1–#5, the following dimensions are settled and were **not** re-audited here to avoid redundant churn: PRD⇄skill behavioural fidelity (8-stage spine, state model, resume/artifact contract, QA-loop exit, gate-file schema, DoD fan-out, status lifecycle, autonomous defaults, tracker write-then-verify, Jira priority/transition parity — ~71 findings, all applied); source-skill internal contradictions (R2-D3, M1/M2 rulings); template compliance and internal FR traceability (validated 4–5/5 repeatedly). Two evolving decisions are intentional and were **not** re-raised as defects: the **5th finalise dimension (NFR validation) is a deliberate enhancement** over the 4-prompt source (#5/M1 ruling), and **qa-fix autonomous-on-ambiguity (D1)** is a deliberate divergence from the source's halt-and-ask.
