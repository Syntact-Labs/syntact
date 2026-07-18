# Epic Review Report: Epic 9 — Functional Agents

**Review Date**: 2026-06-05
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/epic.9.functional-agents.md`

---

## Executive Summary

**Overall Score**: 4.4 / 5.0 — Good (top of band)
**Critical Issues**: 0
**Major Issues**: 1
**Minor Issues**: 3
**Total Recommendations**: 4
**Story Writing Readiness**: ✅ Ready (the one Major issue is a pervasive documentation cross-reference fix, not a structural blocker — best applied before story authoring so the many downstream wiring references resolve to the correct global epics)

> **Implementation Status**: ✅ Critical/Major + all Minor recommendations implemented — 2026-06-05 (M1, m1, m2 applied to the epic file; m3 is a story-authoring note, intentionally left for the 9.7 story author).

This epic is a faithful, high-fidelity transcription of the `develop-story-workflow` PRD's relative Epic 4 — the six **functional agents** (`reviewAgent`, `developAgent`, `qaStoryAgent`, `qaFixAgent`, `finaliseAgent`, `commitAgent`) plus the **seven structured-output analysis agents** that replace the source skill's Explore subagents. Every codebase claim verifies **exactly** against `src/mastra/index.ts` and `package.json` (1 agent `weatherAgent`, 2 scorers, the LibSQL+DuckDB composite store, `PinoLogger`/`Observability`/`MastraEditor`, **zero workflows**; `@mastra/core ^1.38.0`, `zod ^4.4.3`, Node `>=22.13.0`). Every cited requirement ID (FR5–FR8, FR10, FR13, FR19–FR21, FR27, FR28, NFR9, CR5, R3-11, R3-12, R3-18, D1) resolves to real PRD text, and every source-skill artifact the agents port (`finalise-dod-{ac,security,compliance,docs}-prompt.md`, the qa-gate schema + canonical `story.[epic].[story].gate.[number].[name].yml` filename) exists on disk.

The single Major finding is the **most extensive instance of the relative→global numbering hazard** the Epic 6/7/8 reviews each flagged once: epic.9 carries **13 relative cross-references** in prose (6× "relative Epic 5", 6× "relative Epic 7", 1× "relative Epic 1") plus **2 relative mermaid nodes** — every one of which now points at a filed epic with a concrete global number (Epic 5→**10**, Epic 7→**13**, Epic 1→**12**, Epic 6→**11**). Uniquely among the batch, epic.9 uses the bare tokens "Epic 6" and "Epic 7" in **two senses within the same document** (global Epic 6 = Workspace Provisioning / global Epic 7 = Deterministic Tool Layer, *and* relative Epic 6 = Resume/Durability / relative Epic 7 = Supervised Execution), and the Story-Flow diagram even renders **two "Epic 7" nodes** (`E7` global vs `E7r` relative). The epic disciplines this with explicit `relative`/`(global)` qualifiers, so a careful reader can disambiguate — but the underlying convention ("use global numbers for already-filed epics") is now self-violated because all four "relative" targets are filed, and the PRD source itself globalized to the same numbers on this very date (v1.24).

---

## Score Card

| Dimension              | Score     | Notes                                                                                                                          |
| ---------------------- | --------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5       | All brownfield-epic sections present; no unfilled placeholders; filename/dir match the DOTS convention exactly                  |
| Registry Integrity     | 5/5       | Registry row 9 matches title, domain, status, and location exactly; number is globally unique                                  |
| Architecture Alignment | 4.5/5     | Additive approach matches `index.ts`'s own stated intent; sandbox/NFR9 discipline consistent; one "registers … one tool" nuance (m2) |
| Scope Clarity          | 4.5/5     | Deliverables crystal-clear; explicit "no agent holds tracker/commit tools" + restricted-write-surface exclusions; 9.7 bundles 7 agents (m3) |
| Dependency Accuracy    | 3.0/5     | Upstream Epic 6/7 deps correct **and** globally numbered; but 13 prose refs + 2 mermaid nodes use stale relative numbers that resolve to wrong/colliding global epics |
| Story Coverage         | 4.5/5     | All 7 deliverables map 1:1 to 7 stories; mermaid S91–S97 match exactly; 9.7's 7-agent density is the only softness; no story files yet (expected) |
| **Overall**            | **4.4/5** |                                                                                                                               |

---

## Critical Issues (Must Fix Before Story Work)

None.

---

## Major Issues (High Priority Fixes)

### M1 — Pervasive stale relative cross-references that resolve to wrong / colliding global epics

**Issue**: Epic generation for the whole `develop-story-workflow` PRD is **complete** — the registry's Next Available Number is **14** and every sibling 6–13 is filed (`docs/development/epic-registry.md:26–33`). The four downstream/foundation epics that epic.9 still calls "relative" now have concrete global numbers:

| epic.9 says | true global epic | colliding global epic if the "relative" qualifier is dropped |
| ----------- | ----------------- | ------------------------------------------------------------- |
| relative **Epic 5** (Control Flow & Loops) | **Epic 10** (`epic-registry.md:30`) | global Epic 5 = **Docs Reconciliation & Verification** (platform, `:25`) — unrelated |
| relative **Epic 7** (Supervised Execution) | **Epic 13** (`:33`) | global Epic 7 = **Deterministic Tool Layer** — *which epic.9 also references in its true global sense* |
| relative **Epic 1** (Workflow Foundation)  | **Epic 12** (`:32`) | global Epic 1 = **Mastra Runtime Foundation** (platform, `:21`) — unrelated |
| relative **Epic 6** (Resume/Durability)    | **Epic 11** (`:31`) | global Epic 6 = **Workspace Provisioning** — *which epic.9 also references in its true global sense* |

This is the same hazard the Epic 6 (M1), Epic 7 (M1), and Epic 8 (M1) reviews each raised, but **epic.9 is the worst case in the batch**: it has **13 relative prose references** — lines **61** ("relative Epic 5"), **63, 150, 199, 219** ("relative Epic 7"), **226, 254, 271** ("relative Epic 5"), **330** ("relative Epic 7"), **398** ("relative Epic 5") plus the numbering note at **25** — and **2 relative mermaid nodes** (`E5` line 347, `E7r` line 348). Because epic.9 simultaneously uses **global** "Epic 6" and "Epic 7" (with a `(global)` qualifier — lines 57–58, 105, and mermaid `E6`/`E7`), the bare numbers "6" and "7" each carry two meanings in one document; the diagram literally shows two "Epic 7" nodes. The PRD source already resolved this on **2026-06-05** by globalizing every body reference (v1.24 change-log row, `prd.develop-story-workflow.md:183`; full map at `:638–641`: "Epic 5 → **10**, Epic 7 → **13**, Epic 1 → **12**, Epic 6 → **11**"), so epic.9's relative downstream refs now contradict both the registry and the PRD it transcribes.

**Location**: `epic.9.functional-agents.md` — numbering note (line 25); Existing System Context (lines 61, 63); Story 9.1/9.3/9.4 clarifications-gate refs (lines 150, 199, 219); Story 9.4/9.5/9.6 deterministic-wiring notes (lines 226, 254, 271); Story Flow assumptions (line 330); mermaid nodes `E5`/`E7r` (lines 347–348); Risk Mitigation (line 398).
**Severity**: Major
**Recommendation**: Globalize every downstream reference to match the PRD body and registry: **relative Epic 5 → "global Epic 10 — Control Flow & Loops"**, **relative Epic 7 → "global Epic 13 — Supervised Execution & Approvals"**, **relative Epic 1 → "global Epic 12 — Workflow Foundation & State Model"**, **relative Epic 6 → "global Epic 11 — Resume, Durability & Observability"**. Rename the mermaid nodes' labels accordingly (the node IDs `E5`/`E7r` can stay; only the bracketed labels change). Keep the existing `(global)` qualifiers on the Epic 6/7 upstream refs — once the relative refs become global there is no remaining collision, and the qualifier can optionally be dropped for brevity.
**Reference**: `docs/development/epic-registry.md:30` (Epic 10), `:33` (Epic 13), `:32` (Epic 12), `:31` (Epic 11), `:25` (Epic 5 = Docs Reconciliation — collision target), `:21` (Epic 1 = Mastra Runtime Foundation — collision target); `prd.develop-story-workflow.md:183` + `:638–641` (relative→global map).

---

## Minor Issues / Suggestions

### m1 — Numbering note's "not-yet-generated" framing and relative-numbering policy are now stale

**Issue**: The numbering note (lines 24–28) states that "the **not-yet-generated** relative Epic 1 (Workflow Foundation), Epic 5 (Control Flow & Loops), Epic 6 (Resume…), and Epic 7 (Supervised Execution) **will take subsequent global numbers**," and sets the policy "Cross-references below use the global number for already-filed epics (Epic 6, Epic 7, Epic 8) and **PRD-relative numbers for epics not yet generated**." Generation is complete: all four are filed as Epics 12, 10, 11, 13 (`epic-registry.md:30–33`; Next Available = 14). The future-tense framing and the relative-numbering policy no longer hold — and that stale policy is exactly what licenses the M1 references. (Identical finding to Epic 7 m1 and Epic 8 m1.)
**Location**: `epic.9.functional-agents.md`, Numbering note (lines 24–28)
**Severity**: Minor
**Recommendation**: Rewrite the closing of the note: state that relative Epic 1 → **Epic 12**, Epic 5 → **Epic 10**, Epic 6 → **Epic 11**, Epic 7 → **Epic 13** are now all filed, and that **all** cross-references use global numbers. Drop the "PRD-relative numbers for epics not yet generated" clause. Apply this together with M1 so the note and body stay consistent.
**Reference**: `docs/development/epic-registry.md:13` (Next Available = 14), `:30–33` (Epics 10–13 filed).

### m2 — "Composition root registers … one tool (`weather-tool`)" — the tool is registered on the agent

**Issue**: Existing System Context (lines 45–46) says the composition root "registers one agent (`weatherAgent`), two scorers, **one tool (`weather-tool`)**, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor`." The `Mastra` constructor in `src/mastra/index.ts` has **no `tools:` key** — it registers `agents`, `scorers`, `storage`, `logger`, `observability`, and `editor`. `weatherTool` is registered on the **agent** (`src/mastra/agents/weather-agent.ts` → `tools: { weatherTool }`), not on the composition root. The load-bearing claims around it — two scorers and **zero workflows** — are accurate. (Identical nuance flagged in the Epic 6/7/8/12 reviews.)
**Location**: `epic.9.functional-agents.md`, Existing System Context (lines 45–46)
**Severity**: Minor
**Recommendation**: Reword so the tool is attributed to the agent, e.g. "registers one agent (`weatherAgent`, which carries the `weather-tool`), two scorers, a composite LibSQL+DuckDB store, `PinoLogger`, `Observability`, and `MastraEditor` — and **zero workflows**." Keep the (accurate, load-bearing) "zero workflows" framing — it underpins the "this epic adds the pipeline's first reasoning nodes" thesis.
**Reference**: `src/mastra/index.ts` (no `tools:` key); `src/mastra/agents/weather-agent.ts` (`tools: { weatherTool }`).

### m3 — Story 9.7 bundles seven analysis agents (four with non-trivial individual contracts) into one story

**Issue**: Story 9.7 ("Analysis agents (structured output) ×7") groups surface-map, loop-audit, test-triage, traceability-mapper, tracker-poll, resume-detector, **and** the PR-body summariser into a single story. Four of the seven carry substantial, individually-specified behaviour: **loop-audit** has a two-mode caller-failure contract (initial parse-failure → deterministic inline fallback; per-iteration parse-failure → HALT, R3-12), **test-triage** has a counts schema + ≤10-bullet cap + `truncated_count` + `next_file` three-strikes hint (FR7/R3-18), **resume-detector** has a `blockingIssues[]` halt gate (FR13), and the **PR-body summariser** reads the branch diff out-of-band and templates a `Closes #N` body (FR8). This is more deliverable surface than any single sibling story and is likely to fragment during story authoring. This is a forward-looking heads-up, not an epic defect — the grouping is deliberate and the agents share the "pure structured output" shape.
**Location**: `epic.9.functional-agents.md`, Story 9.7 (lines 274–300)
**Severity**: Minor
**Recommendation**: No epic change required now. Flag for the story author: when 9.7 is written, consider splitting it (e.g. the six in-context structured-output agents as one story and the out-of-band PR-body summariser — with its diff read and `git-strategy.md` template — as a sibling; or per-contract sub-stories for the four with halt/fallback logic). Note the decision in the story file rather than the epic.

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 9 (`docs/development/epic-registry.md:29`) matches the epic file exactly: title "Functional Agents", domain `development`, status `📋 Planned`, location `…/epics/epic.9.functional-agents/`. The number is globally unique. No title/deliverable overlap with any sibling — Epic 9 owns the **LLM reasoning nodes** (six functional agents + the analysis agents); the spine is Epic 12, the deterministic tools are Epic 7, the tracker glue is Epic 8, the agent→stage wiring is Epic 10, durability is Epic 11, and supervised gates are Epic 13 — all distinct. The numbering note correctly resolves relative Epic 0 → global Epic 6, relative Epic 2 → global Epic 7, and relative Epic 3 → global Epic 8 (`epic-registry.md:26–28`); only the *downstream* relative refs are stale (M1/m1).

### Codebase Duplication

No existing implementation found for any of the thirteen agents. `src/mastra/agents/` contains only `weather-agent.ts`; there is no `reviewAgent`/`developAgent`/`qaStoryAgent`/`qaFixAgent`/`finaliseAgent`/`commitAgent` or any analysis agent, and **no `workflows/` directory** exists. The epic correctly cites `weatherAgent` as the **reference pattern** (instructions + tools + `structuredOutput`) to mirror, not a duplicate. The `structuredOutput` → `await result.object` read path the epic relies on is corroborated by the PRD's Story 12.5 re-verification against the installed `@mastra/core 1.38.0` (`prd…:189`). The four `finalise-dod-*` prompt ports and the qa-gate schema/filename the agents reproduce exist under `.agents/skills/finalise/references/` and `.agents/skills/qa-gate/` respectively.

### Architecture Violations

None detected. The additive-registration approach is explicitly endorsed by the composition root's own comment in `src/mastra/index.ts` ("Later epics extend this constructor argument additively … without mutating the `agents` entry"). The two load-bearing safety invariants are stated consistently across Goal, Enhancement Details, Compatibility Requirements, Risk Mitigation, and the epic-wide IV: (1) **all develop/QA tool execution is confined to the per-run sandbox bound to `workingDir`** (NFR9) — the host never execs target-repo code; (2) **no agent holds the deterministic tracker/commit tools** as agent-callable — consequential side-effects stay in deterministic step code wired in Epic 10. The restricted story-doc write surfaces (FR5 review = fixes + status; FR6 develop = Tasks / Dev Agent Record / Status only; ACs / Dev Notes / Testing read-only) are repeated faithfully.

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                  |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify. No NestJS/API surface; the agents are Mastra reasoning nodes.   |
| `.claude/database-redis.md`                  | ⚠️     | Not present in repo — could not verify. Agents read/write story docs + artifacts in the clone, not the store. |
| `.claude/testing.md`                         | ⚠️     | Not present in repo — could not verify. Each story's IV relies on throwaway-harness fixtures + `tsc --noEmit`. |
| `docs/development/epic-registry.md`          | ✅     | Row 9 matches the epic exactly; relative→global map (5→10, 7→13, 1→12, 6→11) confirms the M1/m1 findings. |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present in repo — could not verify. Agent names (`reviewAgent`, …) are sourced from the PRD's normative FRs. |
| `docs/development/git-strategy.md`           | ✅     | Present — backs the Story 9.6 (`commitAgent`, CR5 Conventional-Commit) and 9.7 (PR-body summariser, FR8) references. |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4.4.3`, `"type": "module"`, `node >=22.13.0` — all match the epic.        |
| `src/mastra/index.ts` (composition claims)   | ✅     | 1 agent, 2 scorers, composite LibSQL+DuckDB store, logger, observability, editor, **0 workflows** — all match (see m2 for the tool nuance). |
| `.agents/skills/{finalise,qa-gate}` (ports)  | ✅     | `finalise-dod-{ac,security,compliance,docs}-prompt.md` and the qa-gate schema + `story.[epic].[story].gate.[number].[name].yml` filename all exist. |
| `prd.develop-story-workflow.md` (req IDs)    | ✅     | FR5–FR8/FR10/FR13/FR19–FR21/FR27/FR28/NFR9/CR5/R3-11/R3-12/R3-18/D1 all resolve to real PRD text.       |

> The standard `.claude/*.md` architecture docs and `docs/standards/naming-conventions.md` referenced by the review-epic skill do not exist in this repository; per the anti-hallucination rules those rows are "could not verify" rather than asserting compliance. The epic's real dependencies — the installed Mastra API, the existing composition, the absent agent modules, the source-skill prompt/schema ports, `git-strategy.md`, and the PRD's normative requirements — *were* verified directly.

---

## Mermaid Diagram Validation

**Verdict: PASS (with notes).** The Story Flow embeds one `flowchart TD` Value-Stream diagram preceded by a YAML metadata block (title / type / assumptions). All seven story nodes **S91–S97 map 1:1** to the real stories 9.1–9.7 and every story is represented — no drift versus the Stories Overview table. The edges encode the epic's dependency model correctly: both upstream context nodes (`E6` = global Epic 6 provisioning/sandbox, `E7` = global Epic 7 status tools) fan into the agents that need them (`E6 → all build-against-clone agents`; `E7 → 9.1, 9.3`), all seven agents flow into the downstream wiring node, and the clarifications dashed edges (`9.1/9.3/9.4 ⇢ E7r`) match the prose.

**Notes (non-blocking):**
1. The relative downstream nodes `E5` ("relative Epic 5 — Control Flow & Loops") and `E7r` ("relative Epic 7 — Supervised Execution") carry the M1 staleness — globalize their **labels** to "Epic 10" and "Epic 13". Note the diagram currently renders **two "Epic 7" nodes** (`E7` global vs `E7r` relative), the clearest visual symptom of the M1 collision.
2. The metadata header uses a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. It conveys title/type/assumptions clearly; aligning the format is stylistic, not a fix. (Same note as the Epic 7/8 reviews.)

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

All seven enumerated deliverables map 1:1 to the seven stories. No deliverable is unmapped; no story implements an out-of-scope item — the explicit exclusions ("no agent is given the deterministic tracker/commit tools as agent-callable"; ACs / Dev Notes / Testing read-only) are correctly *absent* from the story ACs and stated in Enhancement Details + the epic-wide IV. No story `.md` files exist yet — expected for a pre-story epic review.

---

## Internal Consistency Check

| Check                                                       | Result                                                                                          |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `estimated_stories` (7) vs Stories Breakdown (7)            | ✅ Match                                                                                         |
| Epic Progress 0% vs completion (0 of 7 done)                | ✅ Match                                                                                         |
| Stories Overview statuses vs Story Completion list          | ✅ Consistent (all ❌ Not Started)                                                               |
| `target_completion` frontmatter (2026-08-07) vs Timeline target | ✅ Match (2026-08-07)                                                                        |
| Filename / directory vs DOTS convention + `title`           | ✅ Match (`epic.9.functional-agents/epic.9.functional-agents.md`; title "Functional Agents")     |
| Story 9.1 promotion bar vs Risk Mitigation                  | ✅ Match (≥8/10, 0 critical; `NEEDS REVISION` HALTs — lines 146–147 vs 396)                       |
| Story 9.3 gate schema/filename vs qa-gate skill             | ✅ Match (`gate ∈ {PASS,CONCERNS,FAIL,WAIVED}`, `story.[epic].[story].gate.[number].[name].yml`)  |
| Story 9.5 acceptance gate vs FR10                           | ✅ Match (all five DoD dimensions **AND** latest gate `PASS`/`WAIVED`; FAIL or gap halts)         |
| Story 9.7 loop-audit failure contract vs R3-12              | ✅ Match (initial parse fail → deterministic fallback; per-iteration fail → HALT)                 |
| Upstream Epic 6/7 cross-refs (global)                       | ✅ Correct and globally numbered (lines 57–58, 105; mermaid `E6`/`E7`)                            |
| Downstream cross-refs (relative Epic 5/6/1/7)               | ⚠️ Stale relative numbers → wrong/colliding global epics — see M1/m1                              |

No *internal contradictions* found; the only consistency gap is the external relative→global cross-reference staleness (M1/m1).

---

## Quality & Clarity Assessment

The epic is precise, traceable, and unusually disciplined about its safety invariants. Strengths worth preserving:

- **Sandbox confinement stated everywhere.** NFR9 ("develop/QA tool execution confined to the per-run sandbox bound to `workingDir`; the host never execs target-repo code") is repeated in the Goal, Existing System Context, every relevant story's ACs + IV, Compatibility Requirements, and Risk Mitigation — the Primary Risk (an agent running untrusted target-repo code in the host) is named and mitigated.
- **Pure-reasoning-node thesis.** The "no agent holds the deterministic tracker/commit tools as agent-callable — side-effects stay deterministic, wired in Epic 10" rule is stated consistently and is the load-bearing boundary between this epic (build + harness the agents) and Epic 10 (wire them).
- **Restricted write-surface fidelity.** The subtle FR5/FR6 clauses survive intact: review applies critical + important fixes and promotes status; develop touches only Tasks / Dev Agent Record / Status; ACs / Dev Notes / Testing stay byte-for-byte read-only — each story's IV asserts the read-only sections explicitly.
- **High-fidelity source-skill port.** Easy-to-drop details are preserved and verifiable: the five DoD fan-outs (four `finalise-dod-*` ports + the deliberate **new** NFR fan-out), the marker-keyed idempotent DoD PR comment, the loop-audit two-mode failure contract (R3-12), test-triage's ≤10-bullet cap + `truncated_count` + `next_file` (R3-18), and the gate-file schema fields.

**Epic Split Detection:** the epic carries **7 stories**, above the `create-epic` 1–3 guideline — the most in the batch — but this is explicitly justified in the Scope note (lines 108–113): a faithful transcription of an already-approved, `create-prd`-sized multi-epic PRD, not a fresh small enhancement. All seven deliverables sit in a **single domain** (Mastra reasoning agents), there is no `estimated_sprints` overrun field, and the seven stories are **independent siblings** (each built and harness-verified against fixtures, none calling another) rather than a dependency chain. **No epic split recommended.** The only granularity concern is *within* Story 9.7 (m3), which is a story-authoring decision, not an epic-level split.

---

## Recommended Actions (Prioritised)

1. ✅ **M1 (Major)** — Globalized all 13 relative prose cross-references **and** the 2 mermaid node labels (node IDs `E5`/`E7r` renamed to `E10`/`E13` and their edges updated): relative Epic 5 → **global Epic 10 (Control Flow & Loops)**, relative Epic 7 → **global Epic 13 (Supervised Execution & Approvals)**, relative Epic 1 → **global Epic 12 (Workflow Foundation & State Model)**, relative Epic 6 → **global Epic 11 (Resume, Durability & Observability)**. Removed the misdirection to the unrelated global Epics 5/1 and the in-document "Epic 6"/"Epic 7" double-meaning. *Implemented 2026-06-05.*
2. ✅ **m1 (Minor)** — Rewrote the numbering note: relative Epic 1/5/6/7 are now stated as global Epics 12/10/11/13; dropped the "PRD-relative numbers for epics not yet generated" policy (all siblings 6–13 filed; Next Available = 14). *Implemented 2026-06-05.*
3. ✅ **m2 (Minor)** — Reworded Existing System Context so `weather-tool` is attributed to the agent (`weatherAgent`, which carries the `weather-tool`) rather than the composition root, which registers no `tools:` key. Kept the (accurate) "zero workflows" framing. *Implemented 2026-06-05.*
4. ⏭️ **m3 (Minor)** — skipped (by design) — Story 9.7's seven-agent bundling is a story-authoring decision, not an epic edit; left as a heads-up for the 9.7 story author.

None is a story-writing blocker. The epic is **✅ Ready** for story authoring; M1 is a documentation-accuracy fix best applied **before** stories so the many downstream wiring references (the targets of Story 9.x → Epic 10/13 hand-offs) resolve unambiguously.

---

## User Decisions Captured

- **Output mode:** Co-located report (this file).
- **Branch:** Stay on `develop` — review artifacts written on the current branch at the user's instruction (Step 0a epic-branch creation deliberately skipped, consistent with the Epic 6/7/8/12 review reports already uncommitted on `develop`).
- **Question Points QP1–QP3:** No clarifying questions raised — all four findings are unambiguous factual / cross-reference corrections (M1, m1, m2) or a forward-looking story-authoring heads-up (m3) with clear fixes and no decision for the user to make; the 7-story count is already self-justified in the epic's Scope note. The epic already carries a tracker issue (`github_issue: 45`), so no tracker-sync offer was needed (Step 11.6 skipped).

---

## Epic Split Recommendation

Not applicable at the epic level — single-domain, 7-story PRD transcription with an in-document justification for the story count and seven independent (parallelisable) sibling agents. Keep as one epic. The only granularity question is internal to Story 9.7 (m3), to be resolved when that story is authored.
