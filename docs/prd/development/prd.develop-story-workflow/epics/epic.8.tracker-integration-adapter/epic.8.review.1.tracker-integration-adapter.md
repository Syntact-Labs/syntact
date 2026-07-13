# Epic Review Report: Epic 8 — Tracker Integration Adapter

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md`

---

## Executive Summary

**Overall Score**: 4.6 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 2
**Total Recommendations**: 3
**Story Writing Readiness**: ✅ Ready (the one Major issue is a documentation cross-reference fix, not a structural blocker — best applied before story authoring so downstream references resolve unambiguously)

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-06-05

This epic is a faithful, well-structured transcription of the `develop-story-workflow` PRD's relative Epic 3 — the provider-agnostic `TrackerAdapter` (GitHub / Jira / Bitbucket) the pipeline's tracker side-effects resolve to. Every cited requirement ID (FR14, FR15, FR16, NFR2, CR4, R3-3, R3-4, R3-7) resolves to a real, correctly-summarised PRD requirement, the upstream Epic 6 (provisioning state) and Story 6.4 (GitAuth) dependencies are confirmed present and globally numbered, and every codebase claim verifies against `src/mastra/index.ts` and `package.json` (`@mastra/core ^1.38.0`, `zod ^4.4.3`, **zero workflows**, and **no `octokit`/Jira/Bitbucket dependency yet** — exactly as the epic states). The single Major finding is the same relative→global numbering hazard the Epic 6 and Epic 7 reviews flagged: one downstream cross-reference still uses a **PRD-relative number** ("PRD relative Epic 5") that, read against the global registry, points at a **completely unrelated platform epic** (global Epic 5 = "Docs Reconciliation & Verification") rather than its true target, **global Epic 10 — Control Flow & Loops**.

---

## Score Card

| Dimension              | Score     | Notes                                                                                                              |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-epic sections present; no unfilled placeholders; filename/dir match DOTS convention exactly          |
| Registry Integrity     | 5/5       | Registry row 8 matches title, domain, status, and location exactly; number is globally unique                      |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s own stated intent; one "registers … one tool" composition-root nuance (m2)   |
| Scope Clarity          | 4.5/5     | Deliverables crystal-clear; explicit "adapter does **not** create issues" exclusion (FR14); no "Out of Scope" header (brownfield style) |
| Dependency Accuracy    | 3.5/5     | Epic 6 + Story 6.4 deps correct & global; but one downstream cross-ref uses a stale relative number that resolves to a wrong global epic |
| Story Coverage         | 5/5       | All 5 deliverables map 1:1 to the 5 stories; mermaid nodes match exactly; no story files yet (expected)             |
| **Overall**            | **4.6/5** |                                                                                                                   |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Stale relative cross-reference that resolves to the wrong global epic

**Issue**: The Integration points say the adapter's "calls are wired into the **pipeline stages (PRD relative Epic 5)**." That downstream epic is now filed with a concrete global number: relative Epic 5 = **global Epic 10 — Control Flow & Loops** (`docs/development/epic-registry.md:30`; the PRD's own globalization change-log row confirms "Epic 5 → **10** (Control Flow & Loops)" at `prd.develop-story-workflow.md:183`). This is worse than a cosmetic staleness: in the **global** registry "Epic 5" is **"Docs Reconciliation & Verification"** (a *platform*-domain epic, `epic-registry.md:25`) — entirely unrelated to pipeline stage wiring — so a reader who resolves the bare "Epic 5" against the registry lands on the wrong document. This is the same relative→global hazard the Epic 6 (M1) and Epic 7 (M1) reviews raised, and it contradicts how the PRD itself (line 183) and sibling Epic 12 now cross-reference downstream work using global numbers.
**Location**: `epic.8.tracker-integration-adapter.md`, Epic Description → Existing System Context → "Integration points" (line 53)
**Severity**: Major
**Recommendation**: Resolve the reference to the global number: "…its calls are wired into the pipeline stages (**global Epic 10 — Control Flow & Loops**)." This matches the PRD's globalized cross-references (`prd…:183`, `:674`) and the registry.
**Reference**: `docs/development/epic-registry.md:30` (Epic 10 — Control Flow & Loops), `:25` (Epic 5 — Docs Reconciliation, the unrelated collision target); `prd.develop-story-workflow.md:183` (relative→global map: 5 → 10).

---

## Minor Issues / Suggestions

### m1 — Numbering note's "not yet generated" framing is now stale

**Issue**: The numbering note states "the **not-yet-generated relative Epic 1** (Workflow Foundation) will take a subsequent global number," and that "Cross-references below use the global number for already-filed epics (Epic 6, Epic 7) and **PRD-relative numbers for epics not yet generated**." Generation is complete: the registry's Next Available Number is **14**, relative Epic 1 is filed as **global Epic 12 — Workflow Foundation & State Model** (`epic-registry.md:32`), and every sibling 6–13 exists. The future-tense framing and the "relative-numbers-for-ungenerated-epics" policy no longer hold — and that stale policy is precisely what licenses the M1 relative reference.
**Location**: `epic.8.tracker-integration-adapter.md`, Numbering note (lines 24–26)
**Severity**: Minor
**Recommendation**: Update the note: state that relative Epic 1 is now **global Epic 12**, and that all cross-references use global numbers (drop the "PRD-relative numbers for epics not yet generated" clause). Fixing this alongside M1 keeps the note and the body consistent. (Identical fix applied in the Epic 7 review, m1.)
**Reference**: `docs/development/epic-registry.md:13` (Next Available = 14), `:32` (Epic 12 — Workflow Foundation & State Model filed).

### m2 — "Composition root registers … one tool (`weather-tool`)" — the tool is registered on the agent

**Issue**: The Existing System Context states the composition root "registers one agent (`weatherAgent`), two scorers, **one tool (`weather-tool`)**, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor`." The `Mastra` constructor in `src/mastra/index.ts` has **no `tools:` key** — it registers `agents`, `scorers`, `storage`, `logger`, `observability`, and `editor`. `weatherTool` is registered on the **agent** (`src/mastra/agents/weather-agent.ts` → `tools: { weatherTool }`), not on the composition root. (Identical nuance flagged in the Epic 6, Epic 7, and Epic 12 reviews.) The load-bearing claims around it — two scorers and **zero workflows** — are accurate (`index.ts:16–17` two scorers; no `workflows:` key).
**Location**: `epic.8.tracker-integration-adapter.md`, Epic Description → Existing System Context (lines 42–43)
**Severity**: Minor
**Recommendation**: Reword so the tool is attributed to the agent, e.g. "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**." Keep the "zero workflows" framing — it is accurate and load-bearing for the "this epic adds the first tracker integration" thesis.
**Reference**: `src/mastra/index.ts` (no `tools:` key; `agents`/`scorers`/`storage`/`logger`/`observability`/`editor` only); `src/mastra/agents/weather-agent.ts` (`tools: { weatherTool }`).

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 8 (`docs/development/epic-registry.md:28`) matches the epic file exactly: title "Tracker Integration Adapter", domain `development`, status `📋 Planned`, location `…/epics/epic.8.tracker-integration-adapter/`. The number is globally unique. No title/deliverable overlap — Epic 8 owns the **provider-agnostic tracker glue** (the adapter seam + GitHub/Jira/Bitbucket implementations + stage wiring); the spine is Epic 12, the deterministic tools are Epic 7, the agents are Epic 9, the control-flow/stage wiring is Epic 10, and durability is Epic 11 — all distinct. The numbering note correctly resolves relative Epic 0 → global Epic 6 and relative Epic 2 → global Epic 7 (`epic-registry.md:26–27`).

### Codebase Duplication

No existing implementation found for the tracker adapter or any provider client. `grep` across `src/` for `TrackerAdapter` / `resolveTracker` / `octokit` / `trackerOverride` returns nothing, and `package.json` carries **no `octokit`, Jira, or Bitbucket dependency** — confirming the epic's claim that the GitHub/Jira clients are *new* dependencies and Bitbucket rides `fetch`. The only registered tool is `weather-tool`, which the epic correctly cites as the existing scaffold, not a duplicate. `src/mastra/index.ts` confirms **zero workflows** and no tracker integration present — this epic adds the first one.

### Architecture Violations

None detected. The additive-registration approach is explicitly endorsed by the composition root's own comment in `src/mastra/index.ts` ("Later epics extend this constructor argument additively … without mutating the `agents` entry"). The CR4 re-keying discipline (provider selection from the **input `repoUrl` host + per-run `jiraBaseUrl`**, never the local `git remote`) is stated consistently in Existing System Context, Story 8.1, Compatibility Requirements, and Risk Mitigation, and matches the PRD's normative CR4 (`prd…:264`). The non-blocking + bounded-retry contract (FR16 / NFR2) is uniform across every story and the epic-wide IV.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                  |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify. (No NestJS/API surface; epic talks to external tracker REST/GraphQL only.) |
| `.claude/database-redis.md`                  | ⚠️     | Not present in repo — could not verify. The adapter touches tracker REST/GraphQL APIs, not the LibSQL/DuckDB store. |
| `.claude/testing.md`                         | ⚠️     | Not present in repo — could not verify. Epic's IV relies on host/transition fixtures + `tsc --noEmit`.  |
| `docs/development/epic-registry.md`          | ✅     | Row 8 matches the epic exactly; relative→global map (5 → 10, 1 → 12) confirms the M1/m1 findings.        |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present in repo — could not verify. Method names (`openPR`, `postPRComment`, `transitionStatus`) are sourced from the PRD's normative FR14. |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, `"type": "module"`, `node >=22.13.0`; **no octokit/Jira/Bitbucket dep yet** — all match the epic. |
| `src/mastra/index.ts` (composition claims)   | ✅     | 1 agent, 2 scorers, composite store, logger, observability, editor, **0 workflows** — all match (see m2 for the tool nuance). |
| `prd.develop-story-workflow.md` (req IDs)    | ✅     | FR14/FR15/FR16/NFR2/CR4/R3-3/R3-4/R3-7 all resolve to real, correctly-summarised PRD text (lines 230–232, 249, 264, 204/219). |

> The standard `.claude/*.md` architecture docs and `docs/standards/naming-conventions.md` referenced by the review-epic skill do not exist in this repository; per the anti-hallucination rules those rows are "could not verify" rather than asserting compliance. The epic's real dependencies — the installed Mastra API, the existing composition, the absent provider SDKs, the PRD's normative FR14/FR15/FR16/NFR2/CR4 and R3 risk clauses, and the upstream Epic 6 / Story 6.4 — *were* verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS (with note).** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block (title / type / assumptions). All five story nodes (S81–S85) map 1:1 to real stories (8.1–8.5) and every story is represented — no drift versus the Stories Overview table. The edges encode the dependency model exactly as the prose states it: `Epic 6 → 8.1` and `Story 6.4 → 8.1` (the seam needs provisioning state + the GitAuth token), `8.1 → {8.2, 8.3, 8.4}` (the three providers are independent siblings behind the interface), and `{8.2, 8.3, 8.4} → 8.5` (wiring is the terminal integration). Both external nodes (global Epic 6, Story 6.4) are correctly labelled with global numbers.

**Note (non-blocking):** the metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. It conveys title/type/assumptions clearly; aligning the format is stylistic, not a fix. (Same note as the Epic 7 review.)

---

## Story Coverage Matrix

| Epic Deliverable                                                       | Story | Status     |
| ---------------------------------------------------------------------- | ----- | ---------- |
| `TrackerAdapter` interface + `resolveTracker()` auto-detection (FR15/CR4) | 8.1   | ✅ Covered |
| GitHub implementation (octokit REST + GraphQL Projects, board moves)   | 8.2   | ✅ Covered |
| Jira implementation (REST + ADF + ordered-candidate transitions)       | 8.3   | ✅ Covered |
| Bitbucket implementation (REST v2 PRs + comments)                      | 8.4   | ✅ Covered |
| Wire adapter calls into stages, non-blocking (FR16/NFR2)               | 8.5   | ✅ Covered |

All five enumerated deliverables map 1:1 to the five stories. No deliverable is unmapped; no story implements an out-of-scope item — the FR14 exclusion ("the adapter does **not** create epic/story issues") is correctly *absent* from the story list and stated explicitly in the Enhancement Details. No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                                  | Result                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `estimated_stories` (5) vs Stories Breakdown (5)       | ✅ Match                                                                                 |
| Epic Progress 0% vs completion (0 of 5 done)           | ✅ Match                                                                                 |
| Stories Overview statuses vs Story Completion list     | ✅ Consistent (all ❌ Not Started)                                                       |
| `target_completion` frontmatter (2026-07-31) vs Timeline target | ✅ Match (2026-07-31)                                                           |
| Story 8.1 detection source vs FR15/CR4                 | ✅ Match (input `repoUrl` host + per-run `jiraBaseUrl`, `trackerOverride` precedence) — `prd…:231/264` |
| Story 8.2 board/transition behaviour vs R3-3/R3-4/R3-7 | ✅ Match (P2 GitHub-Projects-only; post-condition verify + retry-once; case-insensitive "Done"; no-board warning comment) — `prd…:230` |
| Story 8.3 Jira transitions vs FR14                     | ✅ Match (ordered candidate list, first-available, **no fallback**; priority never auto-set) — `prd…:230` |
| Story 8.4 / 8.5 non-blocking vs FR16/NFR2              | ✅ Match (forced failure logs and returns without throwing; ≤3 attempts) — `prd…:232/249` |
| Story Flow mermaid nodes vs Stories Overview           | ✅ Match (no drift)                                                                      |
| Downstream cross-ref ("PRD relative Epic 5") vs registry | ⚠️ Stale relative number → wrong global epic — see M1/m1                              |

No *internal contradictions* found; the only consistency gap is the external relative→global cross-reference staleness (M1/m1).

---

## Quality & Clarity Assessment

The epic is precise and traceable. Strengths worth preserving:

- **Single-seam discipline.** The Epic Goal and Enhancement Details state the thesis explicitly — "the adapter is the only seam that talks to a tracker; the pipeline stages call it and proceed regardless of the result" — and the five stories follow it: define the seam (8.1), one provider per story (8.2–8.4), wire it (8.5).
- **Non-blocking contract everywhere.** FR16 + NFR2 ("a failure logs and returns without throwing", bounded `withRetry`) is repeated in Existing System Context, every story's IV, the Compatibility Requirements, the Risk Mitigation, and the epic-wide IV — the Primary Risk (a tracker failure halting/corrupting the pipeline) is named and mitigated.
- **Faithful, high-fidelity PRD port.** The subtle, easy-to-drop clauses survive intact: Jira **must not** auto-set priority (R3-3), ordered-candidate transitions with **no fallback** (FR14), case-insensitive "Done" + no-board **warning comment** (R3-7), post-condition verify + retry-once (R3-4), and detection keyed off the **input contract** not the `git remote` (CR4). Each resolves to real PRD text.

**Epic Split Detection:** the epic carries **5 stories**, above the `create-epic` 1–3 guideline, but this is explicitly justified in the Scope note (lines 93–96): a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD. All five deliverables sit in a **single domain** (tracker integration), there is no `estimated_sprints` overrun signal, and the three provider stories are independent siblings (parallelisable) behind one interface rather than a sprawling chain. **No split recommended.**

---

## Recommended Actions (Prioritised)

1. ✅ **M1 (Major)** — Resolve the downstream cross-reference (line 53) from "PRD relative Epic 5" to the global number: "the pipeline stages (**global Epic 10 — Control Flow & Loops**)." Removes the misdirection to the unrelated global Epic 5 (Docs Reconciliation). *Implemented 2026-06-05.*
2. ✅ **m1 (Minor)** — Update the numbering note (lines 24–26): relative Epic 1 is now **global Epic 12**; drop the "PRD-relative numbers for epics not yet generated" policy (all siblings 6–13 are filed; Next Available = 14) and state that cross-references use global numbers. *Implemented 2026-06-05.*
3. ✅ **m2 (Minor)** — Reword the Existing System Context (lines 42–43) so `weather-tool` is attributed to the agent rather than the composition root, which registers no `tools:` key. Keep the (accurate) "zero workflows" framing. *Implemented 2026-06-05.*

None is a story-writing blocker. The epic is **✅ Ready** for story authoring; M1 is a documentation-accuracy fix best applied before stories so the wiring reference (Story 8.5's target) reads unambiguously.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file).
- **Branch:** Stay on `develop` — review artifacts written on the current branch at the user's instruction (Step 0a epic-branch creation deliberately skipped, consistent with the Epic 6/7/12 review reports).
- **Question Points QP1–QP3:** No clarifying questions raised — all three findings are unambiguous factual/cross-reference corrections with clear fixes and no decision for the user to make; the 5-story count is already self-justified in the epic's Scope note. The epic already carries a tracker issue (`github_issue: 44`), so no tracker-sync offer was needed.

---

## Epic Split Recommendation

Not applicable — single-domain, 5-story PRD transcription with an in-document justification for the story count and three independent (parallelisable) provider stories behind one interface. Keep as one epic.
