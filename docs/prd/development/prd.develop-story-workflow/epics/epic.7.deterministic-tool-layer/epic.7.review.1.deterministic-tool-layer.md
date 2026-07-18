# Epic Review Report: Epic 7 — Deterministic Tool Layer

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/epic.7.deterministic-tool-layer.md`

---

## Executive Summary

**Overall Score**: 4.6 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 2
**Total Recommendations**: 3
**Story Writing Readiness**: ✅ Ready (the one Major issue is a documentation-accuracy cross-reference fix, not a structural blocker — fix it before or alongside story authoring)

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-06-05

This epic is a faithful, well-structured transcription of the `develop-story-workflow` PRD's relative Epic 2 — the deterministic, shell-equivalent `createTool` layer the workflow spine wires in. Every cited requirement ID (FR20, FR21, FR22, R3-22, CR5, CR6) resolves to a real, correctly-summarised PRD requirement, the upstream Story 6.4 (GitAuth) dependency is confirmed present in Epic 6, and every codebase claim verifies against `src/mastra/index.ts`, `src/mastra/tools/weather-tool.ts`, and `package.json` (`@mastra/core ^1.38.0`, `zod ^4`, **zero workflows**; `weather-tool` is a `createTool` + zod scaffold). The single Major finding is the same relative→global numbering hazard the Epic 6 review flagged: the body still references downstream epics by **PRD-relative** numbers ("relative Epic 5", "relative Epic 6"), one of which **self-collides** with this document's own references to **global Epic 6** (Workspace Provisioning) — now that all sibling epics 6–13 are filed, those relative refs should resolve to global numbers.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                          |
| ---------------------- | --------- | ------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-epic sections present; no unfilled placeholders; filename/dir match DOTS convention exactly      |
| Registry Integrity     | 5/5       | Registry row 7 matches title, domain, status, and location exactly; number is globally unique                  |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s own stated intent; one "registers … one tool" composition-root nuance   |
| Scope Clarity          | 4.5/5     | Deliverables crystal-clear; explicit "no lock-file tool" exclusion (FR22); no "Out of Scope" header (brownfield style) |
| Dependency Accuracy    | 3.5/5     | Epic 6 + Story 6.4 deps correct & global; but two downstream cross-refs use stale, self-colliding relative numbers |
| Story Coverage         | 5/5       | All 5 deliverables map 1:1 to the 5 stories; mermaid nodes match exactly; no story files yet (expected)         |
| **Overall**            | **4.6/5** |                                                                                                                |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Self-colliding, stale relative cross-references to downstream epics

**Issue**: The Enhancement Details say "Tools are consumed by the **control-flow wiring (PRD relative Epic 5)** and the **resume gates (PRD relative Epic 6)**." Both downstream epics are now filed with concrete global numbers: relative Epic 5 = **global Epic 10 — Control Flow & Loops**, and relative Epic 6 = **global Epic 11 — Resume, Durability & Observability** (`docs/development/epic-registry.md:30–31`). The phrase "**PRD relative Epic 6**" is actively misleading because *this very document* references **global Epic 6** (Workspace Provisioning) many times (lines 22, 50, 80, and the Story Flow diagram) — so "Epic 6" now denotes two different epics in one file. This is the same self-collision pattern the Epic 6 review raised as Major (M1), and it contradicts how sibling Epic 12 resolves the same downstream refs (Epic 12 uses global numbers throughout its body).
**Location**: `epic.7.…md`, Epic Description → Enhancement Details → "How it integrates" (lines 63–64)
**Severity**: Major
**Recommendation**: Resolve both to global numbers: "…consumed by the control-flow wiring (**global Epic 10 — Control Flow & Loops**) and the resume gates (**global Epic 11 — Resume, Durability & Observability**)." This matches how the PRD itself now cross-references these stories (e.g. `prd…:266` uses "Stories 7.3/7.4" and "Story 11.3" — global numbers).
**Reference**: `docs/development/epic-registry.md:30` (Epic 10 — Control Flow & Loops), `:31` (Epic 11 — Resume, Durability & Observability); relative→global map per the Epic 12 numbering note (relative 2–6 → globals 7–11).

---

## Minor Issues / Suggestions

### m1 — Numbering note's "not yet generated" framing is now stale

**Issue**: The numbering note states "a later-generated **relative Epic 1 will take a subsequent global number**" and that "Cross-references below use the global number for the already-filed Epic 6 and **PRD-relative numbers for epics not yet generated**." Generation is complete: the registry's Next Available Number is **14**, relative Epic 1 is filed as **global Epic 12 — Workflow Foundation & State Model**, and every sibling 6–13 exists. The future-tense framing and the "relative-numbers-for-ungenerated-epics" policy no longer hold — and that stale policy is precisely what licenses the M1 relative refs.
**Location**: `epic.7.…md`, Numbering note (lines 23–25)
**Severity**: Minor
**Recommendation**: Update the note: state that relative Epic 1 is now **global Epic 12**, and that all cross-references use global numbers (drop the "for epics not yet generated" clause). Fixing this alongside M1 keeps the note and the body consistent.
**Reference**: `docs/development/epic-registry.md:13` (Next Available = 14), `:32` (Epic 12 filed).

### m2 — "Composition root registers … one tool (`weather-tool`)" — the tool is registered on the agent

**Issue**: The Existing System Context states the composition root "registers one agent (`weatherAgent`), two scorers, **one tool (`weather-tool`)**, …". The Mastra constructor in `src/mastra/index.ts` has **no `tools:` key** — it registers `agents`, `scorers`, `storage`, `logger`, `observability`, and `editor`. `weatherTool` is registered on the **agent** (`src/mastra/agents/weather-agent.ts:13` → `tools: { weatherTool }`). (Identical nuance flagged in the Epic 6 and Epic 12 reviews.) Note the *substantive* claim — that `weather-tool` is the `createTool` + zod scaffold these tools mirror — is **accurate** (`src/mastra/tools/weather-tool.ts:4` `createTool({ … inputSchema/outputSchema: z.object(…) })`).
**Location**: `epic.7.…md`, Epic Description → Existing System Context (line 41)
**Severity**: Minor
**Recommendation**: Reword so the tool is attributed to the agent, e.g. "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB store, …". Keep the "zero workflows" framing and the scaffold-shape note — both are accurate and load-bearing.
**Reference**: `src/mastra/index.ts` (no `tools:` key); `src/mastra/agents/weather-agent.ts:13`; `src/mastra/tools/weather-tool.ts:4`.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 7 (`docs/development/epic-registry.md:27`) matches the epic file exactly: title "Deterministic Tool Layer", domain `development`, status `📋 Planned`, location `…/epics/epic.7.deterministic-tool-layer/`. The number is globally unique. No title/deliverable overlap — Epic 7 owns the **deterministic shell-equivalent tools** (branch, commit/push, status/artifact verify, cycle-count/freshness, context resolver); the spine itself is Epic 12, the agents are Epic 9, the control-flow wiring is Epic 10, and durability is Epic 11 — all distinct.

### Codebase Duplication

No existing implementation found for any of the five planned tools (branch, commit/push, status/artifact-verification, QA-cycle counter/plan-freshness, always-load context resolver). The only registered tool is `weather-tool` (`src/mastra/tools/weather-tool.ts`), which the epic correctly cites as the reference scaffold rather than a duplicate. `src/mastra/index.ts` confirms **zero workflows** and no deterministic-tool layer present.

### Architecture Violations

None detected. The additive-registration approach is explicitly endorsed by the composition root's own comment in `src/mastra/index.ts` ("Later epics extend this constructor argument additively … without mutating the `agents` entry"). The FR21 re-rooting discipline (every tool takes `workingDir`/`repoRoot` from `requestContext`, never `process.cwd()`) is stated consistently in Existing System Context, every story, the Compatibility Requirements, and Risk Mitigation. The CR5 branch rules (epic branch `feature/epic.{n}.{name}` from `baseBranch`; story branch from the epic branch, never `develop`) match the PRD's normative CR5 (`prd…:265`).

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                              |
| -------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify. (No NestJS/API surface; epic is Mastra `createTool` only.)  |
| `.claude/database-redis.md`                  | ⚠️     | Not present in repo — could not verify. Tools touch git + filesystem in the clone, not the store.   |
| `.claude/testing.md`                         | ⚠️     | Not present in repo — could not verify. Epic's IV relies on cloned-repo fixtures + `tsc --noEmit`.  |
| `docs/architecture/` (index + concepts)      | ✅     | Present; FR20 default context paths (`docs/architecture/concepts/{coding-standards,tech-stack,source-tree}.md`) align with this tree's shape. |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present in repo — could not verify. CR6 artifact patterns are sourced from the PRD's normative CR6, which verifies. |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, `"type": "module"`, `node >=22.13.0` — all match the epic.    |
| `src/mastra/index.ts` (composition claims)   | ✅     | 1 agent, 2 scorers, composite store, logger, observability, editor, **0 workflows** — all match (see m2 for the tool nuance). |
| `src/mastra/tools/weather-tool.ts` (scaffold) | ✅     | `createTool({ … inputSchema/outputSchema: z.object(…) })` — confirms the "reference scaffold" claim. |

> The standard `.claude/*.md` architecture docs and `docs/standards/naming-conventions.md` referenced by the review-epic skill do not exist in this repository; per the anti-hallucination rules those rows are "could not verify" rather than asserting compliance. The epic's real dependencies — the installed Mastra API, the existing composition, the PRD's normative CR5/CR6, and the upstream Epic 6 stories — *were* verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS (with note).** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block (title / type / assumptions). All five story nodes map 1:1 to real stories (7.1–7.5) and every story is represented — no drift versus the Stories Overview table. The edges encode the dependency model correctly: `Epic 6 → {7.1…7.5}` (every tool depends on the per-run clone + FR21 re-rooting seam) and `Story 6.4 → 7.2` (commit/push consumes the GitAuth credential). Both external nodes (global Epic 6, Story 6.4) are correctly labelled.

**Note (non-blocking):** the metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. It conveys title/type/assumptions clearly; aligning the format is stylistic, not a fix.

---

## Story Coverage Matrix

| Epic Deliverable                                              | Story | Status     |
| ------------------------------------------------------------ | ----- | ---------- |
| Branch tool (guarded epic-branch ensure + story-branch create) | 7.1   | ✅ Covered |
| Commit & push tool (Conventional Commits + report exclusion) | 7.2   | ✅ Covered |
| Status & artifact-verification tools (CR6 patterns)          | 7.3   | ✅ Covered |
| QA-cycle counter + plan-freshness tools                      | 7.4   | ✅ Covered |
| Always-load context resolver (FR20)                          | 7.5   | ✅ Covered |

All five enumerated deliverables map 1:1 to the five stories. No deliverable is unmapped; no story implements an out-of-scope item (the "no lock-file tool" exclusion, FR22, is correctly *absent* from the story list). No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                              | Result                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `estimated_stories` (5) vs Stories Breakdown (5)   | ✅ Match                                                                                  |
| Epic Progress 0% vs completion (0 of 5 done)       | ✅ Match                                                                                  |
| Stories Overview statuses vs Story Completion list | ✅ Consistent (all ❌ Not Started)                                                        |
| `target_completion` frontmatter vs Timeline target | ✅ Match (2026-07-24)                                                                     |
| Story 7.1 epic-branch name vs CR5                  | ✅ Match (`feature/epic.{n}.{name}` from `baseBranch`, not hard-coded `develop`) — `prd…:265` |
| Story 7.2 commit format + Story 6.4 dep vs CR5/Epic 6 | ✅ Match (Conventional Commits; GitAuth resolver is Epic 6 Story 6.4)                  |
| Story 7.3/7.4 artifact patterns vs CR6            | ✅ Match (`.qa.{num}.`, `.gate.{num}.`, `.dod.{num}.`) — `prd…:266`                       |
| Story 7.4 plan-freshness behaviour vs R3-22       | ✅ Match (still-stale → proceed-with-latest + warn, no loop/HALT) — `prd…:772`            |
| Story 7.5 always-load behaviour vs FR20           | ✅ Match (`devLoadAlwaysFiles` from clone config, defaults, non-blocking skip) — `prd…:236` |
| Story Flow mermaid nodes vs Stories Overview      | ✅ Match (no drift)                                                                       |
| Downstream cross-refs (relative Epic 5/6) vs registry | ⚠️ Stale relative numbers — see M1/m1                                                  |

No *internal contradictions* found; the only consistency gap is the external relative→global cross-reference staleness (M1/m1).

---

## Quality & Clarity Assessment

The epic is precise and traceable. Strengths worth preserving:

- **Clean deterministic/reasoning boundary.** The Epic Goal states the thesis explicitly — "every consequential mechanical side-effect lives here so the pipeline's deterministic-vs-reasoning split is an explicit tool-vs-agent boundary" — and the five tools follow it without leaking agent reasoning.
- **Re-rooting hygiene.** FR21 ("take `workingDir`/`repoRoot` from `requestContext`; never `process.cwd()`") is repeated in Existing System Context, every story, Compatibility Requirements, and Risk Mitigation — the Primary Risk (operating on the framework cwd) is named and mitigated.
- **Faithful PRD traceability.** CR5, CR6, FR20, FR22, R3-22, and the Story 6.4 dependency all resolve to real PRD text; the "no lock-file tool" decision is correctly carried over from FR22.

**Epic Split Detection:** the epic carries **5 stories**, above the `create-epic` 1–3 guideline, but this is explicitly justified in the Scope note (lines 85–88): a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD. All five deliverables sit in a **single domain** (deterministic tooling), there is no `estimated_sprints` overrun signal, and the tools are independent siblings (parallelisable) rather than a sprawling chain. **No split recommended.**

---

## Recommended Actions (Prioritised)

1. ✅ **M1 (Major)** — Resolve the downstream cross-references (lines 63–64) from PRD-relative to global numbers: control-flow wiring → **global Epic 10**, resume gates → **global Epic 11**. Removes the self-collision with this doc's own global-Epic-6 references. *Implemented 2026-06-05.*
2. ✅ **m1 (Minor)** — Update the numbering note (lines 23–25): relative Epic 1 is now **global Epic 12**; drop the "PRD-relative numbers for epics not yet generated" policy (all siblings are filed) and state that cross-references use global numbers. *Implemented 2026-06-05.*
3. ✅ **m2 (Minor)** — Reword the Existing System Context (line 41) so `weather-tool` is attributed to the agent rather than the composition root, which registers no `tools:` key. Keep the (accurate) `createTool`+zod scaffold note. *Implemented 2026-06-05.*

None is a story-writing blocker. The epic is **✅ Ready** for story authoring; M1 is a documentation-accuracy fix best applied before stories so downstream references read unambiguously.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file).
- **Branch:** Stay on `develop` — review artifacts written on the current branch at the user's instruction (Step 0a branch creation deliberately skipped).
- **Question Points QP1–QP3:** No clarifying questions raised — all three findings are unambiguous factual/cross-reference corrections with clear fixes and no decision for the user to make; the 5-story count is already self-justified in the epic's Scope note.

---

## Epic Split Recommendation

Not applicable — single-domain, 5-story PRD transcription with an in-document justification for the story count and independent (parallelisable) tools. Keep as one epic.
