# Epic Review Report: Epic 7 — Deterministic Tool Layer

**Review Date**: 2026-06-07
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/epic.7.deterministic-tool-layer.md`
**Prior Review**: `epic.7.review.1.deterministic-tool-layer.md` (2026-06-05, 4.6/5 — all 3 recommendations implemented)

---

## Executive Summary

**Overall Score**: 4.8 / 5.0 — Excellent
**Critical Issues**: 0
**Major Issues**: 0
**Minor Issues**: 2
**Total Recommendations**: 2
**Story Writing Readiness**: ✅ Ready (both findings are freshness/wiring notes that make implementation *easier*, not blockers)

> **Implementation Status**: ✅ All 2 recommendations implemented — 2026-06-07

This is a re-review (review.2) of an epic already reviewed on 2026-06-05. **All three review.1 recommendations are confirmed implemented in the current epic body**: the downstream cross-references now read **global Epic 10** / **global Epic 11** (M1, lines 65–67), the numbering note now states relative Epic 1 = **global Epic 12** and uses global numbers throughout (m1, lines 23–27), and `weather-tool` is now attributed to the agent rather than the composition root (m2, line 41). Every requirement ID (FR20/FR21/FR22, R3-22, CR5, CR6) and the upstream Story 6.4 dependency continue to resolve correctly.

The only **new** findings stem from real-world progress: since review.1, **Epic 6 (now 🔄 In Progress) has begun materializing the codebase** the epic describes as "to be filed." `src/mastra/tools/develop-story/` and `src/mastra/workflows/develop-story/` now exist, including the **Story 6.4 GitAuth resolver** (`auth/git-auth.ts`) and the **concrete FR21 re-rooting seam** (`repo-root.ts` → `repoRoot(requestContext)`). This is good news for Epic 7's dependencies — but it makes the "zero workflows / single existing tool scaffold" framing in Existing System Context drift toward stale, and it means Epic 7's stories should be pointed at the **concrete** seam + resolver rather than re-deriving them. Both are Minor.

> The dependency strengthened, not weakened: `git-auth.ts:2` explicitly states the resolver is "for clone (Story 6.2) and **the future push tool (Story 7.2)**" — Epic 7's Story 7.2 contract is already anticipated by the implemented Epic 6 code.

---

## Score Card

| Dimension              | Score     | Δ vs review.1 | Notes                                                                                                          |
| ---------------------- | --------- | ------------- | ------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | =             | All brownfield-epic sections present; no placeholders; filename/dir match DOTS exactly. (Caveat: `docs/templates/epic-template.md` is absent from the repo — judged against the sibling brownfield-epic structure, not a literal template diff.) |
| Registry Integrity     | 5/5       | =             | Registry row 7 matches title, domain, status (`📋 Planned`), location exactly; number globally unique (`epic-registry.md:27`). |
| Architecture Alignment | 4.5/5     | =             | Additive approach still endorsed by `index.ts`'s own comment; small dock because the FR21 framing should now target the concrete `repoRoot()` seam (m2). |
| Scope Clarity          | 4.5/5     | =             | Deliverables crystal-clear; explicit "no lock-file tool" exclusion (FR22); no "Out of Scope" header (brownfield style). |
| Dependency Accuracy    | 5/5       | ▲ +1.5        | M1 fixed (global Epic 10/11); Epic 6 + Story 6.4 deps correct, global, **and now implemented** (`git-auth.ts`). |
| Story Coverage         | 5/5       | =             | All 5 deliverables map 1:1 to the 5 stories; mermaid nodes match exactly; still no story files (expected, pre-story). |
| **Overall**            | **4.8/5** | ▲ +0.2        |                                                                                                                |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

None. (review.1's M1 — self-colliding relative cross-references — is **confirmed resolved**; lines 65–67 now read "global Epic 10 — Control Flow & Loops" and "global Epic 11 — Resume, Durability & Observability".)

---

## Minor Issues / Suggestions

### m1 — Existing System Context is drifting stale as Epic 6 materializes

**Issue**: The Existing System Context (lines 41–46) frames the repo as having only `weatherAgent` + a single `weather-tool` scaffold and **zero workflows**. Since review.1 (2026-06-05), Epic 6 (now `🔄 In Progress` per `epic-registry.md:26`) has begun building out the very subsystem this epic plugs into:

- `src/mastra/tools/develop-story/` — `auth/git-auth.ts` (+spec), `auth/secret-backend.ts` (+spec), `repo-root.ts` (+spec), `tracker/creds.ts` (+spec)
- `src/mastra/workflows/develop-story/` — `input-schema.ts`, `state.ts`, `repo-url.ts` (+spec), and `steps/` (`provision-step.ts`, `bind-sandbox-step.ts`, `parse-repo-url-step.ts`, `rematerialize-gate-step.ts`, `resolve-credentials-step.ts`)

So "that single existing tool is the reference scaffold these deterministic tools mirror" understates the available scaffolding — the `develop-story` tool tree is now a closer, more idiomatic reference than `weather-tool`.

**Important nuance — the *literal* claim still holds**: the epic's precise wording is "the constructor has no `tools:` or `workflows:` key," and `src/mastra/index.ts` still registers no `tools:`/`workflows:` key (the develop-story workflow exists on disk but is not yet wired into the composition root). So "zero workflows registered" is **accurate**; only the surrounding "single existing tool / nothing else built yet" framing is going stale.

**Location**: `epic.7.…md`, Epic Description → Existing System Context (lines 41–46)
**Severity**: Minor
**Recommendation**: Add a sentence acknowledging that Epic 6 has begun materializing `src/mastra/tools/develop-story/` and `src/mastra/workflows/develop-story/`, and that these (not `weather-tool` alone) are the closest scaffolds for the Epic 7 tools. Keep the accurate "constructor has no `tools:`/`workflows:` key → zero workflows registered" framing — qualify it as *registered at the composition root*, not *exists on disk*.
**Reference**: `src/mastra/tools/develop-story/` and `src/mastra/workflows/develop-story/` (present); `src/mastra/index.ts` (still no `tools:`/`workflows:` key); `epic-registry.md:26` (Epic 6 → In Progress).

### m2 — Point the FR21 re-rooting and Story 7.2 push at the concrete seams Epic 6 now provides

**Issue**: The epic states (correctly, abstractly) that every tool "reads the per-run `workingDir` / `repoRoot` from `requestContext` (FR21)" and that Story 7.2 "consumes the credential resolver from global Story 6.4 (Epic 6), **already filed**." Epic 6 has since turned both abstractions into concrete, importable code:

- **FR21 seam**: `src/mastra/tools/develop-story/repo-root.ts` exports `repoRoot(requestContext)` — documented as "The single FR21 re-rooting seam: every repository-path read resolves through here, never `process.cwd()`." Epic 7's five tools should **call this helper** rather than each independently doing `requestContext.get('workingDir')` — otherwise the "single seam" guarantee is silently duplicated five times.
- **Story 7.2 credential**: `src/mastra/tools/develop-story/auth/git-auth.ts` is implemented (not merely "filed") and its header already names "the future push tool (Story 7.2)" as a consumer.

This is the duplication-prevention angle review-epic exists to catch (a concrete shared helper now exists; the new stories should extend it, not reinvent it).

**Location**: `epic.7.…md`, Existing System Context "Integration points" (lines 51–54) and Story 7.2 (lines 140–141); Risk Mitigation (lines 266–272)
**Severity**: Minor
**Recommendation**: (1) In Integration points / Risk Mitigation, name the concrete seam — tools resolve the working dir via `repoRoot(requestContext)` from `tools/develop-story/repo-root.ts` (reuse, don't re-derive). (2) In Story 7.2, upgrade "already filed" → "already implemented at `src/mastra/tools/develop-story/auth/git-auth.ts`," so the story author wires to the real module. Neither changes scope; both reduce the chance of parallel re-implementation.
**Reference**: `src/mastra/tools/develop-story/repo-root.ts:22` (`repoRoot(requestContext)`); `src/mastra/tools/develop-story/auth/git-auth.ts:1–2` (GitAuth resolver, names Story 7.2).

---

## review.1 Recommendation Verification

| review.1 finding | Fix expected | Current epic state | Verdict |
| ---------------- | ------------ | ------------------ | ------- |
| **M1** — self-colliding relative cross-refs (control-flow / resume gates) | Resolve to global Epic 10 / Epic 11 | Lines 65–67: "consumed by the control-flow wiring (**global Epic 10 — Control Flow & Loops**) and the resume gates (**global Epic 11 — Resume, Durability & Observability**)" | ✅ Implemented |
| **m1** — numbering note "not yet generated" framing stale | State relative Epic 1 = global Epic 12; use global numbers throughout | Lines 23–27: "the later-generated relative Epic 1 took a subsequent global number — **Epic 12**… All sibling epics (globals 6–13) are now filed, so cross-references below use **global** numbers throughout" | ✅ Implemented |
| **m2** — `weather-tool` mis-attributed to composition root | Attribute the tool to the agent | Line 41: "registers one agent (`weatherAgent`, **which carries the `weather-tool`**), two scorers, a composite LibSQL+DuckDB store…" | ✅ Implemented |

All three review.1 recommendations are present in the epic body. The `epic-registry.md` relative→global map (Epic 10/11/12 at rows 30–32) confirms the corrected references are accurate.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 7 (`epic-registry.md:27`) matches the epic exactly: title "Deterministic Tool Layer", domain `development`, status `📋 Planned`, location `…/epics/epic.7.deterministic-tool-layer/`. Number globally unique; Next Available is **14**. No title/deliverable overlap — Epic 7 owns the deterministic shell-equivalent tools; the spine is Epic 12, agents Epic 9, control-flow Epic 10, durability Epic 11, tracker adapter Epic 8 — all distinct rows.

### Codebase Duplication

**No existing implementation found for any of the five planned Epic 7 tools** (branch, commit/push, status/artifact-verification, QA-cycle counter/plan-freshness, always-load context resolver). The `develop-story` tool/workflow tree now on disk is **Epic 6** scope (provisioning, repo-url parsing, sandbox bind, credential/secret resolution, re-rooting) — adjacent and depended-upon, **not** overlapping. The relationship is "extend/consume," not "duplicate" (see m2). `weather-tool` remains the only composition-root-relevant tool; `git-auth.ts` / `repo-root.ts` are the upstream Epic 6 utilities Epic 7 builds on.

### Architecture Violations

None detected. The additive-registration approach is still explicitly endorsed by `src/mastra/index.ts:12–14` ("Later epics extend this constructor argument additively … without mutating the `agents` entry"). The FR21 re-rooting discipline is now not only stated but **codified** in `repo-root.ts` (`repoRoot()` throws if `workingDir` is unset, never falls back to `process.cwd()`) — the epic aligns with this; m2 only asks it to reference the helper by name. CR5 branch rules (epic branch `feature/epic.{n}.{name}` from `baseBranch`; story branch from epic branch, never `develop`) match the PRD's normative CR5 (verified in review.1 at `prd…:265`).

---

## Architecture Audit

| Doc / Source                                  | Status | Notes                                                                                              |
| --------------------------------------------- | ------ | -------------------------------------------------------------------------------------------------- |
| `.claude/backend-patterns.md`                 | ⚠️     | Not present in repo — could not verify. (No NestJS/API surface; epic is Mastra `createTool` only.)  |
| `.claude/database-redis.md`                   | ⚠️     | Not present in repo — could not verify. Tools touch git + filesystem in the clone, not the store.   |
| `.claude/testing.md`                          | ⚠️     | Not present in repo — could not verify. (Epic 6's co-located `.spec.ts` files use Node's native test runner; Epic 7 IV relies on cloned-repo fixtures + `tsc --noEmit`.) |
| `docs/templates/epic-template.md`             | ⚠️     | **Not present in repo** — template-compliance judged against the sibling brownfield-epic structure, not a literal template diff. All expected sections present. |
| `docs/standards/naming-conventions.md`        | ⚠️     | `docs/standards/` not present — could not verify. CR6 artifact patterns sourced from the PRD's normative CR6 (verified in review.1). |
| `package.json` (tech-stack claims)            | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, `"type": "module"`, `node >=22.13.0` — all match the epic.    |
| `src/mastra/index.ts` (composition claims)    | ✅     | 1 agent, 2 scorers, composite store, logger, observability, editor; **no `tools:`/`workflows:` key** — literal "zero workflows registered" claim holds (see m1). |
| `src/mastra/agents/weather-agent.ts`          | ✅     | `tools: { weatherTool }` at line 13 — confirms the corrected m2 attribution (tool on the agent).    |
| `src/mastra/tools/weather-tool.ts` (scaffold) | ✅     | `createTool({ … inputSchema/outputSchema: z.object(…) })` — confirms the "reference scaffold" claim. |
| `src/mastra/tools/develop-story/repo-root.ts` | ✅ (new) | Concrete FR21 seam `repoRoot(requestContext)` — Epic 7 tools should consume it (m2).               |
| `src/mastra/tools/develop-story/auth/git-auth.ts` | ✅ (new) | Story 6.4 GitAuth resolver, implemented; header names Story 7.2 as consumer — dependency strengthened. |

> The standard `.claude/*.md` docs, `docs/standards/naming-conventions.md`, and `docs/templates/epic-template.md` referenced by the review-epic skill do not exist in this repository; per the anti-hallucination rules those rows are "could not verify" rather than asserting compliance. The epic's real dependencies — the installed Mastra API, the existing composition, the now-implemented Epic 6 utilities, and the PRD's normative CR5/CR6 — *were* verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS (unchanged).** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block (title / type / assumptions). All five story nodes (7.1–7.5) map 1:1 to the Stories Overview — no drift. Edges encode the dependency model correctly: `Epic 6 → {7.1…7.5}` (every tool depends on the per-run clone + FR21 re-rooting seam) and `Story 6.4 → 7.2` (commit/push consumes the GitAuth credential). Both external nodes (global Epic 6, Story 6.4) are correctly labelled — and both are now confirmed present in the codebase, so the diagram's assumptions are backed by real modules.

**Note (non-blocking, carried from review.1):** the metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. Stylistic, not a fix.

---

## Story Coverage Matrix

| Epic Deliverable                                              | Story | Status     |
| ------------------------------------------------------------ | ----- | ---------- |
| Branch tool (guarded epic-branch ensure + story-branch create) | 7.1   | ✅ Covered |
| Commit & push tool (Conventional Commits + report exclusion) | 7.2   | ✅ Covered |
| Status & artifact-verification tools (CR6 patterns)          | 7.3   | ✅ Covered |
| QA-cycle counter + plan-freshness tools                      | 7.4   | ✅ Covered |
| Always-load context resolver (FR20)                          | 7.5   | ✅ Covered |

All five enumerated deliverables map 1:1 to the five stories. No deliverable is unmapped; no story implements an out-of-scope item (the "no lock-file tool" exclusion, FR22, is correctly absent from the story list). No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                              | Result                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `estimated_stories` (5) vs Stories Breakdown (5)   | ✅ Match                                                                                  |
| Epic Progress 0% vs completion (0 of 5 done)       | ✅ Match                                                                                  |
| Stories Overview statuses vs Story Completion list | ✅ Consistent (all ❌ Not Started)                                                        |
| `target_completion` frontmatter vs Timeline target | ✅ Match (2026-07-24)                                                                     |
| `last_reviewed` frontmatter (2026-06-05)           | ⚠️ Will be stale after this review — Step 10 offers to bump to 2026-06-07                |
| Story 7.1 epic-branch name vs CR5                  | ✅ Match (`feature/epic.{n}.{name}` from `baseBranch`, not hard-coded `develop`)          |
| Story 7.2 commit format + Story 6.4 dep vs CR5/Epic 6 | ✅ Match (Conventional Commits; GitAuth resolver = `git-auth.ts`, now implemented)     |
| Story 7.3/7.4 artifact patterns vs CR6            | ✅ Match (`.qa.{num}.`, `.gate.{num}.`, `.dod.{num}.`)                                    |
| Story 7.4 plan-freshness behaviour vs R3-22       | ✅ Match (still-stale → proceed-with-latest + warn, no loop/HALT)                         |
| Story 7.5 always-load behaviour vs FR20           | ✅ Match (`devLoadAlwaysFiles` from clone config, defaults, non-blocking skip)            |
| Downstream cross-refs (Epic 10/11) vs registry    | ✅ Match (global numbers — review.1 M1 resolved; `epic-registry.md:30–31`)                |
| Existing System Context vs current codebase       | ⚠️ Framing drifting stale — Epic 6 tool/workflow tree now present (m1)                    |

No internal contradictions. The only gaps are external freshness items (m1/m2) and the routine `last_reviewed` bump.

---

## Quality & Clarity Assessment

The epic remains precise and traceable; review.1's strengths persist and have, if anything, been validated by Epic 6's implementation:

- **Clean deterministic/reasoning boundary** — the Epic Goal's thesis ("every consequential mechanical side-effect lives here … an explicit tool-vs-agent boundary") still holds across all five tools.
- **Re-rooting hygiene, now codified** — FR21 ("take `workingDir`/`repoRoot` from `requestContext`; never `process.cwd()`") is repeated throughout the epic **and** is now realized in `repo-root.ts`'s `repoRoot()` (which throws rather than falling back to cwd). m2 simply asks the epic to point at that concrete seam.
- **Faithful PRD traceability** — CR5, CR6, FR20, FR22, R3-22, and the Story 6.4 dependency all resolve to real PRD text (verified in review.1); the "no lock-file tool" decision (FR22) is correctly carried over.

**Epic Split Detection:** the epic carries 5 stories, above the `create-epic` 1–3 guideline, but this is explicitly justified in the Scope note (lines 87–90): a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD. All five deliverables sit in a single domain (deterministic tooling), there is no `estimated_sprints` overrun signal, and the tools are independent siblings (parallelisable). **No split recommended.**

---

## Recommended Actions (Prioritised)

1. ✅ **m1 (Minor)** — Refresh Existing System Context: acknowledge that Epic 6 has materialized `src/mastra/tools/develop-story/` and `src/mastra/workflows/develop-story/`; qualify "zero workflows" as *registered at the composition root* (still accurate) rather than *nothing built on disk*. *Implemented 2026-06-07.*
2. ✅ **m2 (Minor)** — Point the FR21 framing (Integration points) at the concrete `repoRoot(requestContext)` seam in `tools/develop-story/repo-root.ts`, and upgrade the Story 6.4 reference from "already filed" → "now implemented at `tools/develop-story/auth/git-auth.ts`," so story authors reuse the existing modules instead of re-deriving them. *Implemented 2026-06-07.*

Neither is a story-writing blocker. The epic is **✅ Ready** for story authoring. Both are accuracy/wiring refinements best folded in before stories so the story authors target the real, now-existing seams.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file, `review.2`).
- **Branch:** Created epic branch `feature/epic.7.deterministic-tool-layer` from `develop` (Step 0a — user chose to create the branch this time, unlike review.1 which stayed on `develop`).
- **Question Points QP1–QP3:** No clarifying questions raised — both findings are unambiguous freshness/wiring corrections with clear fixes and no decision for the user to make; the 5-story count remains self-justified in the epic's Scope note.

---

## Epic Split Recommendation

Not applicable — single-domain, 5-story PRD transcription with an in-document justification for the story count and independent (parallelisable) tools. Keep as one epic.
