---
title: PRD Codebase-Accuracy & Traceability Review (Review #4)
domain: development
feature: develop-story-workflow
type: review
of: prd.develop-story-workflow.md
prd_version_reviewed: 1.17
status: Resolved
resolved_in_prd_version: 1.18
resolved: 2026-06-04
created: 2026-06-04
author: gamaroff@gmail.com
reviewer: Claude (review-prd skill)
---

# PRD Review Report: Develop-Story Mastra Workflow

**Review Date**: 2026-06-04
**Reviewer**: Claude (`review-prd` skill)
**Output Mode**: Co-located report
**PRD File**: `prd.develop-story-workflow.md` (v1.17)

> **Scope note.** This is a different lens from Reviews #1–#3 (the *skill-alignment* audits, all
> Resolved). Those checked PRD ⇄ `/develop-story` skill fidelity. **This review verifies the PRD's
> claims against the actual `test-mastra` codebase** (Grep/Glob/`package.json`/installed
> `node_modules`), checks requirements traceability, and detects staleness. It does **not** re-open
> the R1–R3 findings.

---

## Executive Summary

**Overall Score**: 3.5 / 5.0 — **Good / Fair boundary**
**Critical Issues**: 3
**Major Issues**: 2
**Minor Issues**: 6
**Total Recommendations**: 11
**Epic/Story Readiness**: ⚠️ **Fix First** — the *brownfield baseline* (existing-state description, CR1, NFR5) is factually wrong and would mislead implementation and IV.

> **Implementation Status**: ✅ All 11 recommendations implemented in PRD v1.18 — 2026-06-04. ✅ The non-doc follow-up (M1) is now also **resolved in PRD v1.19**: the Story 1.5 operator/export spike was re-run against installed `@mastra/core 1.38.0` — all operators present; **one API drift caught and folded in (`createRunAsync()` → `workflow.createRun()`)**, `structuredOutput`→`await result.object` confirmed unchanged. Dependency stays at `^1.38.0`.

**Headline finding.** The PRD's **forward-looking spec is excellent** — FR0–FR28, the 8-stage spine,
the loops, the resume/re-materialize contract, the supervised-execution layer, and the multi-repo
reframing are thorough, testable, and internally traceable. The problem is entirely in the
**brownfield "what exists today" layer**: the *Current Project State*, **CR1**, and **NFR5** describe a
scaffold (3 agents, 3 workflows, 5 scorers, 4 tools) that **does not exist** in the repo, and the
`@mastra/core` "pinned to exactly 1.36.0" claim is **false** (installed and specced as `^1.38.0`). For
a *brownfield* PRD whose whole job is to bolt onto an existing system, getting the existing system
wrong is the central risk.

---

## Score Card

| Dimension            | Score   | Notes |
| -------------------- | ------- | ----- |
| Template Compliance  | 5/5     | All template sections present, frontmatter complete, change log current, no placeholders. |
| Technical Accuracy   | 2/5     | Existing-state baseline, CR1, NFR5, and version-pin claims contradict the codebase (verified). FR behaviour-specs themselves are sound. |
| Requirements Quality | 4/5     | FRs testable with IVs; NFRs SMART; deliberate/justified leakage. CR1's *content* is factually wrong (drags the score). |
| Epic/Story Coverage  | 4/5     | 6-signal rubric applied; 8 epics; every FR has an owning inline epic/story with ACs+IVs. No epic/story *files* exist yet (pre-shard) → external traceability N/A. |
| Internal Consistency | 4/5     | A few drifts: FR2↔Story 1.2 (`cancelled`), "no diagram" vs an existing companion diagram, Story 1.5 cites phantom workflows. |
| Staleness/Currency   | 2/5     | Version moved 1.36→1.38 (re-verification owed); existing-state never matched the live repo; "mirror these files" targets are gone; checklist run against v1.13. |
| **Overall**          | **3.5/5** | Good spec, stale/inaccurate brownfield baseline. |

---

## Critical Issues (Must Fix)

### C1 — "Current Project State" describes a scaffold that does not exist
**Location**: `prd.develop-story-workflow.md` lines 28–35 (Existing Project Overview)
**Severity**: Critical
**Evidence** (verified against repo):
- PRD claims **three agents** (`testAgent`, `weatherAgent`, `standupAgent`). Actual `src/mastra/index.ts:16` registers **one**: `{ weatherAgent }`.
- PRD claims **three workflows** (`weatherWorkflow`, `textProcessingWorkflow`, `dailyStandupWorkflow`). Actual: **zero** workflows registered; no `src/mastra/workflows/` directory exists.
- PRD claims **five scorers from two modules** (`weather-scorer.ts`, `standup-scorer.ts`). Actual: **two** scorers (`weatherScorer`, `answerRelevancyScorer`) from `weather-scorer.ts` + `answer-relevancy-scorer.ts` (`index.ts:17`). No `standup-scorer.ts`.
- PRD claims **four tools** under `src/mastra/tools/`. Actual: **one** (`weather-tool.ts`).
- `grep -rE "standupAgent|testAgent|dailyStandupWorkflow|textProcessingWorkflow|weatherWorkflow|standup-scorer" src/` → **no matches anywhere**.
- Conversely, the PRD **omits** infrastructure that *does* exist: a `MastraCompositeStore` (LibSQL default + DuckDB observability domain), `PinoLogger`, `Observability` (storage + optional platform exporter), and `MastraEditor` (`index.ts:25–57`).

**Recommendation**: Rewrite the Existing Project Overview to match the live composition root: one agent (`weatherAgent`), zero registered workflows, two scorers, one tool, plus the composite LibSQL+DuckDB store, Pino logger, observability stack, and editor. (The richer scaffold likely traces to the now-removed `mastra-setup` PRD — see S3.)

### C2 — CR1 names five non-existent symbols as "must keep working"
**Location**: line 248 (CR1 — Existing API/registration compatibility)
**Severity**: Critical
**Evidence**: CR1 asserts "existing `weatherWorkflow`, `textProcessingWorkflow`, `dailyStandupWorkflow`, `testAgent`, `weatherAgent`, and `standupAgent` keep working with no signature changes." Five of those six do not exist (per C1). A compatibility requirement keyed to phantom symbols is untestable and will produce a false-green IV.
**Recommendation**: Restate CR1 against real registered symbols — "the existing `weatherAgent`, the `weatherScorer`/`answerRelevancyScorer` scorers, and the composite-store/logger/observability/editor composition keep working with no signature changes; the new workflow attaches additively to `src/mastra/index.ts`."

### C3 — NFR5 references three workflows and three agents that don't exist
**Location**: line 239 (NFR5); inherited by Story 1.4 line 735 ("CR1/NFR5 verified") and Story 1.5 Context line 714
**Severity**: Critical
**Evidence**: NFR5 requires "the three existing workflows and three existing agents MUST continue to load and run unchanged." Repo has **zero** workflows and **one** agent. The additive-registration guarantee is sound; the *counts/names* are wrong.
**Recommendation**: Reword to the real surface: "Registration MUST be additive — the existing `weatherAgent` and the registered scorers MUST continue to load and run unchanged; no existing registration entry is mutated." Fix the dependent assertions in Story 1.4/1.5 to match.

---

## Major Issues (High Priority)

### M1 — `@mastra/core` version-pin claim is false; Story 1.5 re-verification is owed
**Location**: lines 269, 273, 630, 716, 582, 856, 868, 935, 939 (every "pinned 1.36.0 / verified against 1.36.0" assertion)
**Severity**: Major
**Evidence**:
- `package.json` specs `@mastra/core: ^1.38.0` — **caret present** (not pinned).
- Installed `node_modules/@mastra/core/package.json` → **`1.38.0`**.
- PRD repeatedly states it is "**pinned to exactly `1.36.0`** (caret removed after Story 1.5 verification)" and that all operators were "verified against installed **1.36.0**".
- Story 1.5's own IV (line 716) says: "re-run this check if the pin is bumped before implementation completes." The pin has effectively been bumped **two minor versions** (1.36 → 1.38), so the verification guarantee no longer holds against what is installed.
- *Positive*: a presence check confirms `@mastra/core/workspace` still ships `filesystem`/`gitignore`/`glob` and `LocalSandbox`/`Workspace` symbols in installed 1.38.0, so the workspace-exports claim (Story 1.5 follow-up) remains plausibly true — but the **runtime-shape verification owed by Epic 0 should target 1.38.0, not 1.36.0.**

**Recommendation**: Either (a) re-pin `@mastra/core` to `1.36.0` to make the PRD true, or (b) update every "pinned 1.36.0 / verified against 1.36.0" reference to `^1.38.0` and **re-run the Story 1.5 operator spike against 1.38.0**, recording the result. Given a caret is in `package.json` today, (b) reflects reality; do not leave the PRD asserting a pin that isn't there.

### M2 — Code Organization "mirror these files" points at non-existent files
**Location**: line 570
**Severity**: Major (misleads the implementer's pattern reference)
**Evidence**: "Naming/structure follow the existing repo ... mirroring `daily-standup-workflow.ts` and `test-agent.ts`." Neither file exists (`find src -name daily-standup-workflow.ts -o -name test-agent.ts` → none). The only existing exemplars are `weather-agent.ts`, `weather-tool.ts`, `weather-scorer.ts`, and `index.ts`.
**Recommendation**: Point the convention reference at files that exist (`agents/weather-agent.ts`, `tools/weather-tool.ts`, `index.ts`).

---

## Minor Issues / Suggestions

- **m1 — FR2 ↔ Story 1.2 `cancelled` drift.** FR2 (line 204) and CR6 reconciliation #2 add `cancelled` as a terminal status the resolve stage halts on, but Story 1.2's AC (line 727) lists only "`Ready for Review` or `accepted`". Add `cancelled` to the Story 1.2 halt set for consistency.
- **m2 — "No diagram" contradicts an existing companion diagram.** Lines 591–593 ("No diagram justified at PRD stage") and the checklist line 888 ("Diagram deliberately deferred to architecture") are contradicted by a co-located, populated `prd.diagram.1.develop-story-workflow.md` (type: diagram, v2.0). Replace "deferred" with a reference to the companion diagram file.
- **m3 — Story 1.5 Context cites phantom workflows.** Line 714 frames the spike around "the existing workflows (`weatherWorkflow`, `textProcessingWorkflow`, `dailyStandupWorkflow`) use only `.then()`/`.commit()`" — those don't exist. The spike result stands; reword the framing (e.g. "no workflow in this repo previously exercised `.branch`/`.dountil`/`suspend`…").
- **m4 — `document-status-lifecycle.md` referenced normatively without a path.** FR2/CR6/R3-20 cite it as the canonical status lifecycle. It **exists**, but only as an agent-skills reference (`.agents/skills/*/references/document-status-lifecycle.md`) — *not* in `docs/development/` alongside the PRD's other normative docs (`git-strategy.md`, `documentation-standards.md`, `naming-conventions.md`, all verified present). Add the path, or note that the lifecycle ships inside the agent-skills toolchain rather than `docs/`.
- **m5 — Checklist Results validated against a stale version.** Line 856 records the pm-checklist run "against v1.13 on 2026-06-04", but the PRD is now **v1.17** after Reviews #1–#3 reshaped many FRs. The "~92% / READY FOR ARCHITECT" verdict predates those changes. Re-run pm-checklist against v1.17 or annotate the version delta.
- **m6 — Traceability is internal-only (not a defect, a scope note).** No `epics/` subdir or `story.*.md` files exist yet (expected — Handoff defers to `create-epics-from-shards`). The checklist's "Traceability: Strong" (line 896) therefore refers to goal→FR→*inline* story cross-refs, not to child epic/story artifacts. Steps 5–6 of this review (epic/story alignment against files) are **N/A** until sharding.

---

## Technical Accuracy Audit

| Claim in PRD | Verification Result | Status |
| --- | --- | --- |
| `testAgent` registered | Not found in `src/` (grep) | ❌ Not Found |
| `standupAgent` registered | Not found in `src/` (grep) | ❌ Not Found |
| `weatherAgent` registered | `index.ts:16` | ✅ Verified |
| `weatherWorkflow` / `textProcessingWorkflow` / `dailyStandupWorkflow` | No workflows registered; no `workflows/` dir | ❌ Not Found |
| 5 scorers from `weather-scorer.ts` + `standup-scorer.ts` | 2 scorers; `weather-scorer.ts` + `answer-relevancy-scorer.ts` (`index.ts:17`) | ❌ Inaccurate |
| 4 tools under `src/mastra/tools/` | 1 tool (`weather-tool.ts`) | ❌ Inaccurate |
| `@mastra/core` pinned to exactly `1.36.0` | `package.json` → `^1.38.0`; installed `1.38.0` | ❌ Inaccurate |
| `zod ^4.4.3` | `package.json` → `^4.4.3` | ✅ Verified |
| `@mastra/libsql ^1.11.1` / `@mastra/duckdb ^1.4.0` | matches `package.json` | ✅ Verified |
| TypeScript `^6.0.3` | `devDependencies.typescript` → `^6.0.3` | ✅ Verified |
| `@mastra/core/workspace` exports `Workspace`/`LocalSandbox`/filesystem | present in installed 1.38.0 dist | ✅ Verified (against 1.38, not 1.36) |
| Arch concept docs populated (`coding-standards`/`tech-stack`/`source-tree`) | all present under `docs/architecture/concepts/` | ✅ Verified |
| `git-strategy.md` / `documentation-standards.md` / `naming-conventions.md` / `epic-registry.md` | all present under `docs/development/` | ✅ Verified |
| `jira-transition-protocol.md` (FR14/Story 3.3) | `.agents/skills/qa-task/references/jira-transition-protocol.md` | ✅ Verified |
| `document-status-lifecycle.md` (FR2/CR6) | exists under `.agents/skills/*/references/`, not `docs/` | ⚠️ Partial (no path given) |
| `develop-story` source skill | `.agents/skills/develop-story/SKILL.md` (+ `.claude/` mirror) | ✅ Verified |
| Mirror files `daily-standup-workflow.ts` / `test-agent.ts` (line 570) | neither exists | ❌ Not Found |

---

## Requirements Traceability Matrix (sample)

> No child epic/story **files** exist yet; FRs trace to **inline** epics/stories in *Epic Details*.

| Requirement | Epic | Story (inline) | AC/IV present | Status |
| --- | --- | --- | --- | --- |
| FR0 (Phase -1 provision) | Epic 0 | Story 0.2 | Yes / Yes | ✅ Traced |
| FR4/FR8/FR11 (branch/PR/commit) | Epic 2 | Stories 2.1/2.2, 5.x | Yes / Yes | ✅ Traced |
| FR9 (QA loop) | Epic 5 | Story 5.4 | Yes / Yes | ✅ Traced |
| FR12/FR12a/FR13 (resume) | Epic 6 | Stories 6.2/6.3, 0.5 | Yes / Yes | ✅ Traced |
| FR24–FR28 (gates) | Epic 7 | Stories 7.1–7.8 | Yes / Yes | ✅ Traced |
| CR1 / NFR5 (compat) | Epic 1 | Story 1.4 | Yes — but **verifies false symbols** (C2/C3) | ⚠️ Traced-but-wrong |

---

## Staleness Assessment

| PRD Claim | Current Codebase State | Status |
| --- | --- | --- |
| 3 agents / 3 workflows / 5 scorers / 4 tools scaffold | 1 agent / 0 workflows / 2 scorers / 1 tool | ❌ Stale |
| `@mastra/core` pinned to `1.36.0`, verified against 1.36.0 | `^1.38.0` installed; verification owed | ❌ Stale |
| Mirror `daily-standup-workflow.ts` / `test-agent.ts` | files removed/never existed | ❌ Stale |
| pm-checklist verdict (against v1.13) | PRD now v1.17 after R1–R3 | ⚠️ Drifted |
| Arch concept docs "now populated" | populated (verified) | ✅ Current |
| Workspace/sandbox primitives available | present in installed 1.38.0 | ✅ Current |

**S3 — sibling `mastra-setup` PRD context.** `src/mastra/index.ts` comments cite "Epic 1/2/3, FR12/FR13"
that **don't match this PRD's** epic/FR numbering (here Epic 2 = Tool Layer, FR12 = suspend/resume) —
they belong to a `mastra-setup` PRD (git: `1770d2b docs(mastra-setup): reconcile PRD status…`) that is
**no longer present under `docs/`**. The richer scaffold this PRD's baseline describes is that PRD's
intended output, never realised in the live repo. Not an action item for *this* PRD beyond C1, but it
explains the drift.

---

## Requirements Quality Summary

| Check | Result |
| --- | --- |
| Measurability | PASS — NFRs quantified (≤5 iters/cycles, <2s warm resume, ≤3 retries @1s/2s/4s, `tsc --noEmit`). |
| Implementation Leakage | PASS (deliberate) — FRs name Mastra operators; justified as a faithful port onto a locked framework. |
| Traceability to Goals | PASS — goals → FRs → inline stories cross-referenced; CR5/CR6 cited at each expression. |
| NFR SMART Criteria | PASS — NFR1/2/3 specific+measurable+bounded; NFR4–10 binary/fixture-testable. |
| CR Completeness | PARTIAL — all six CRs present, but **CR1's content is factually wrong** (C2). |
| **Total** | **4/5 passed** (CR1 accuracy is the failing check). |

---

## Recommended Actions (Prioritised)

1. ✅ **[Critical]** Rewrite *Current Project State* to the live composition root (C1).
2. ✅ **[Critical]** Fix CR1 — remove the five phantom symbols; state real ones (C2).
3. ✅ **[Critical]** Fix NFR5 + dependents (Story 1.4/1.5) — real agent/workflow counts (C3).
4. ✅ **[Major]** Reconcile the `@mastra/core` version story — updated all refs to `^1.38.0` (M1). **Follow-up resolved (v1.19):** re-ran the Story 1.5 operator/export spike against installed 1.38.0; all operators present; one drift folded in (`createRunAsync()`→`createRun()`); `result.object` unchanged.
5. ✅ **[Major]** Fix the Code Organization mirror reference to existing files (M2).
6. ✅ **[Minor]** Add `cancelled` to Story 1.2's halt set (m1).
7. ✅ **[Minor]** Replace "no diagram / deferred" with a reference to `prd.diagram.1.…` (m2).
8. ✅ **[Minor]** Reword Story 1.5 Context to drop phantom-workflow framing (m3).
9. ✅ **[Minor]** Note `document-status-lifecycle.md`'s skills-tree location (m4).
10. ✅ **[Minor]** Annotate the pm-checklist version delta (m5).
11. ✅ **[Note]** Acknowledged traceability is internal-only until sharding (m6).

---

## User Decisions Captured

- **Output mode**: Co-located report (this file).

---

## PRD Split Recommendation

**None.** 8 epics is the expected outcome of a 6/6 complexity score for a genuinely multi-area feature;
the epics share users, deployment lifecycle, and requirements. No split warranted.
