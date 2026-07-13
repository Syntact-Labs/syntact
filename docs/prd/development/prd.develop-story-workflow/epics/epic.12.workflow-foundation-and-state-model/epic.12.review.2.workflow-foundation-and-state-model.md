# Epic Review Report: Epic 12 — Workflow Foundation & State Model

**Review Date**: 2026-06-11
**Reviewer**: Claude (review-epic skill)
**Output Mode**: Report (review #2 — re-review of `epic.12.review.1.*`)
**Epic File**: `docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/epic.12.workflow-foundation-and-state-model.md`

---

## Executive Summary

**Overall Score**: 3.4 / 5.0 — Fair (down from 4.7 at review.1)
**Critical Issues**: 1
**Major Issues**: 2
**Minor Issues**: 1
**Total Recommendations**: 4
**Story Writing Readiness**: ⚠️ Fix First — reconcile the epic against the codebase before any 12.x story is authored

> **Implementation Status**: ✅ Critical/Major recommendations (C1, MJ1, MJ2) implemented — 2026-06-11. The epic's Existing System Context now reflects the already-registered, pre-built reality; story tracking (Stories Overview, Story Completion, Epic Progress, frontmatter `status`, registry row 12) is aligned to the codebase; a visible Source PRD link was restored to the body. **mn1** (minor, cosmetic mermaid-metadata format) deferred.

The epic is still **structurally excellent** — template-complete, registry-accurate, well-cross-referenced, and both review.1 minors (m1 numbering-note staleness, m2 tool-on-agent attribution) are **confirmed applied**. The score has dropped not for any new structural defect but because the **codebase has moved well ahead of the epic since review.1 (2026-06-05)**, and the epic's status/system-context have not been reconciled.

The `develop-story-workflow` PRD was implemented **out of numeric order**: Stories **10.1** and **10.5** (and Epic 6/8/11 work) scaffolded Epic 12's foundation ahead of it, with **stubs that explicitly name and defer the full versions back to Epic 12**. As a result:

- The epic's load-bearing premise — *"zero workflows … `developStoryWorkflow` is the first workflow this repo will register"* — is now **factually false**: it is registered at `src/mastra/index.ts:22,48` (since commit `b390a0c`, story 10.1).
- All of Stories 12.1–12.4 still read **❌ Not Started** (status 📋 Planned, progress 20%), but **12.4 is effectively done**, **12.1 substantially exists**, and **12.2 / 12.3 exist as stubs** — so the per-story tracking misrepresents the actual remaining work.

None of this is a structural blocker, but it will **actively misdirect** whoever picks up the 12.x stories (they would build greenfield what already exists as stubs, or treat 12.4 as undone). Fix the System Context + tracking before story authoring.

> **Note**: per the user's scope decision, this review is **report-only** — the epic file is left unedited. Recommendations below are actionable but unapplied.

---

## Score Card

| Dimension              | Score      | Notes                                                                                                            |
| ---------------------- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| Template Compliance    | 5/5        | All brownfield-epic sections present; no placeholders; filename/dir match DOTS convention; m1/m2 applied         |
| Registry Integrity     | 5/5        | Registry row 12 still matches title, domain, status (`📋 Planned`), and location exactly; number globally unique |
| Architecture Alignment | 4/5        | Additive registration is correct and already shipped; one stale "zero workflows / no `workflows:` key" claim     |
| Scope Clarity          | 4/5        | Deliverables crystal-clear, but the epic is unaware its scope is partly pre-built by sibling stories             |
| Dependency Accuracy    | 4.5/5      | Epic 6 dep + 7/9/10/11 cross-refs correct; the implicit 10.1/10.5 "pre-built my foundation" relationship is undocumented |
| Story Coverage         | 1/5        | All 5 deliverables map 1:1 to stories, **but** the completion tracking is badly drifted from the codebase        |
| **Overall**            | **3.4/5**  |                                                                                                                |

---

## Critical Issues (Must Fix Before Story Work)

### C1 — "Existing System Context" premise is now false: `developStoryWorkflow` is already registered

**Issue**: The epic's central premise — repeated in the Epic Goal, Epic Description → Existing System Context, and Enhancement Details — is that the repo has **zero workflows** and that *"`developStoryWorkflow` is the first workflow this repo will register"* (future tense), with the constructor having *"no `tools:` or `workflows:` key."* As of the current `develop`, this is false:

- `src/mastra/index.ts:22` — `import { developStoryWorkflow } from './workflows/develop-story/develop-story-workflow';`
- `src/mastra/index.ts:48` — `workflows: { developStoryWorkflow },`

The workflow was first added by commit `b390a0c feat(story.10.1): wire developStoryWorkflow linear .then() spine (#103)` — i.e. **Story 10.1 built Epic 12's spine ahead of Epic 12**. The whole `src/mastra/workflows/develop-story/` tree (38 files: skeleton, `state.ts`, resolve/lite-mode steps, all 8 stages, the .dountil loops) now exists.

**Location**: `epic.12.…md` — Epic Goal (lines 30–35); Existing System Context (lines 41–46); Enhancement Details (line 59, "already ✅ verified"; line 62, "the first workflow this repo will register").
**Severity**: Critical (load-bearing factual inaccuracy that will misdirect every 12.x implementer).
**Recommendation**: Reconcile the Existing System Context to reflect that `developStoryWorkflow` is **already registered** (additively, by Story 10.1), and that its skeleton/state/Phase-0 steps exist **as partial/stub implementations that Epic 12's stories complete**. Reframe each 12.x story's starting point from "create" to "complete/replace the existing stub" (see MJ1 per-story table). Keep the "ported, not lifecycle-portable" ADR-0001 framing — that is still correct and valuable.
**Reference**: `src/mastra/index.ts:22,48`; `git log --diff-filter=A -- …/develop-story-workflow.ts` → `b390a0c (story.10.1)`.

---

## Major Issues (High Priority Fixes)

### MJ1 — Story-completion tracking is drifted: 12.4 done, 12.1 partial, 12.2/12.3 stubbed

**Issue**: The epic reports status `📋 Planned`, Epic Progress **[20%]**, and Stories **12.1–12.4 all ❌ Not Started**. The codebase contradicts every row. The stubs were authored by Story 10.1 and **explicitly defer the full work back to Epic 12**, so this is not "Epic 12 is silently done" — it is "Epic 12's stories have a non-empty, partially-built starting point the epic doesn't acknowledge."

| Story | Epic says | Codebase reality | Real remaining work |
| ----- | --------- | ---------------- | ------------------- |
| **12.1** skeleton + state schema | ❌ Not Started | `develop-story-workflow.ts` (152 ln) + `state.ts` (199 ln) **exist** (story 10.1). Steps are **real**, not the "placeholder no-ops" the AC describes. `state.ts` is an explicit *partial* port: *"Later stories extend this schema additively … Do NOT treat this as the complete state model."* | Complete the `stateSchema` to carry **every** State-Model field (auth/resume/approval/pipeline-progress); the AC's "placeholder no-op steps" wording is already over-satisfied. |
| **12.2** Phase-0 resolve tools | ❌ Not Started | `steps/resolve-story.ts` (61 ln) exists as a **STUB**: *"accepts a bare clone-relative (or absolute) path … no fuzzy matching, glob, GH-issue or Jira-key lookup. **Full resolution ships in Epic 12.2.**"* | Replace the stub with full ref-form resolution (glob/`grep -rl`/issue/Jira-key, rooted at `state.workingDir`, FR21) **and the terminal-status / missing-epic / unrecognized-status HALT semantics** (FR2, R3-2, R3-9) — none of which the stub has. This is the largest genuine remaining slice. |
| **12.3** lite-mode detection | ❌ Not Started | Split: the `hasSuccessCriteriaTable` / `acCount` FR17 signal **shipped in story 10.5** and is consumed by `shouldRunTraceabilityMapper` (`lite-mode-check.ts`). But `decideLiteMode` is **still the stub** (`lite ⟺ no approval gates`), **not** the FR3 three-condition rule. | Replace `decideLiteMode` with the three-condition rule (`risk_level` low/absent **AND** `<3` Tasks **AND** single module). The R3-24 signal half of the AC is already done. |
| **12.4** additive registration | ❌ Not Started | **DONE** — `index.ts:22,48` registers it additively; existing `weatherAgent` composition unchanged (CR1/NFR5 satisfied). | None — verify-and-close. |

**Location**: Stories Overview table (lines 106–112); Completion Tracking (lines 338–356); frontmatter `status` (line 5).
**Severity**: Major.
**Recommendation**: Update the Stories Overview statuses, the Story Completion list, Epic Progress %, and frontmatter `status` to match reality, **and** annotate each story with its actual starting point (existing stub vs greenfield). Add a short "Implementation note: foundation pre-built by Stories 10.1/10.5" callout so an implementer isn't blindsided. (Per the scope decision, not applied in this review.)
**Reference**: `src/mastra/workflows/develop-story/{develop-story-workflow.ts,state.ts}`; `steps/{resolve-story.ts,detect-lite-mode.ts,detect-lite-mode-step.ts,lite-mode-check.ts}`; commits `b390a0c (10.1)`, `9174ca3 (10.5)`.

### MJ2 — PRD reference no longer visible in the epic body (frontmatter-only)

**Issue**: The review-epic template-compliance rule requires a **clickable PRD reference in the rendered body**, not just the `prd_source` frontmatter field. A `grep` for `Source PRD` / `Parent PRD` / any markdown link to `prd.develop-story-workflow` finds the path **only** in the Change Log line and the YAML frontmatter — there is **no `**Source PRD**:` line or body link**. The 2026-06-10 Change Log entry confirms the regression cause: *"dropped stale `PRD source` metadata row (`prd_source` now resolvable)."* The GitHub-sync added a `📋 Parent PRD` link to **GitHub issue #48**, but the **local epic body** was left without one.

**Location**: `epic.12.…md` — frontmatter `prd_source` (line 10) present; body has no link; Change Log (line 365).
**Severity**: Major (per review-epic Step 2; readers of the rendered markdown can't navigate to the PRD).
**Recommendation**: Add a visible `**Source PRD**: [prd.develop-story-workflow](../../prd.develop-story-workflow.md)` (or equivalent relative link) near the top of the Epic Description / Background, mirroring the frontmatter `prd_source`. Restores body navigability without re-introducing a "stale metadata row."
**Reference**: review-epic SKILL Step 2 — "PRD reference visible in the body (Major)"; `prd_source` resolves to a real file (verified present).

---

## Minor Issues / Suggestions

### mn1 — Story-Flow mermaid metadata uses a `yaml` fence, not the `mermaid-architect` HTML-comment convention (carry-forward)

**Issue**: The Story Flow embeds the diagram metadata (title/type/assumptions) in a separate ` ```yaml ` fence rather than the `<!-- mermaid-architect: … -->` HTML-comment convention. Carried forward unchanged from review.1; still non-blocking. The diagram itself remains correct — all 5 nodes map 1:1 to real stories and the edges encode the sequencing (`12.5→12.1`, `12.1→{12.2,12.3,12.4}`, `Epic 6→12.2`) accurately.

**Note for a future pass**: once MJ1 is reconciled, the diagram could optionally annotate that 12.4 is complete and 12.2/12.3 start from stubs — but the dependency topology is unchanged, so this is cosmetic.
**Severity**: Minor.
**Recommendation**: Optional — align to the HTML-comment metadata format. No functional impact.

---

## Resolved Since review.1

| Prior finding | Status |
| ------------- | ------ |
| **m1** — "not-yet-generated relative Epic 7" stale numbering note | ✅ **Applied** — now reads *"relative Epic 7 as global **Epic 13 — Supervised Execution & Approvals**, since filed)"* (lines 22–23). |
| **m2** — `weather-tool` mis-attributed to composition root | ✅ **Applied** — now reads *"one agent (`weatherAgent`, which carries the `weather-tool`)"* (line 43); no `tools:` claim at the root. |

---

## Conflict Analysis

### Registry Conflicts

No conflicts. Registry row 12 (`docs/development/epic-registry.md:32`) still matches the epic exactly: title "Workflow Foundation & State Model", domain `development`, status `📋 Planned`, location `…/epics/epic.12.workflow-foundation-and-state-model/`. Number globally unique. No deliverable overlap with siblings — but note the registry `status` will also need updating when MJ1 is reconciled (the row currently agrees with the *stale* epic status, so registry and epic remain mutually consistent while both lag the codebase).

### Codebase Duplication

**This is the headline of review.2 and inverts review.1's finding.** review.1 stated *"No existing implementation found for `developStoryWorkflow`, the Phase-0 resolve tools, or the lite-mode detection tool."* That is **no longer true**:

- `developStoryWorkflow` — **exists** (`develop-story-workflow.ts`, registered `index.ts:48`).
- Phase-0 resolve — **exists as a stub** (`steps/resolve-story.ts`, deferring full work to "Epic 12.2").
- Lite-mode detection — **exists** (`steps/detect-lite-mode.ts` + `detect-lite-mode-step.ts`), core rule still stubbed.

These are not unauthorized duplicates — they are deliberate stubs the sibling stories created to unblock themselves, with in-code `[Source: story.10.1 …]` / "ships in Epic 12.2" markers. The action is **reconcile the epic to the stubs**, not remove the stubs.

### Architecture Violations

None. Additive registration is exactly the pattern the composition root endorses, and it is already in place without disturbing `weatherAgent` / scorers / composite store / logger / observability / editor (CR1/NFR5 hold). The State Model's "engine owns lifecycle; tools/agents pure" ADR-0001 framing is consistent with the implemented steps (pure helpers + `createStep` wrappers, e.g. `resolve-story.ts` vs `resolve-story-step.ts`).

---

## Architecture Audit

| Doc                                          | Status | Notes                                                                                                  |
| -------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------ |
| `.claude/backend-patterns.md`                | ⚠️     | Not present in repo — could not verify. (Mastra-only epic; no NestJS/API surface.)                      |
| `.claude/database-redis.md`                  | ⚠️     | Not present — could not verify. Epic touches no DB schema (durability is Epic 11, already shipped).     |
| `.claude/testing.md`                         | ⚠️     | Not present — could not verify. Co-located `.spec.ts` present for pure helpers (strip-types-safe).      |
| `docs/architecture/` (index + concepts)      | ✅     | Present; an additive Mastra workflow registration contradicts no routing/file-structure rule.           |
| `docs/standards/naming-conventions.md`       | ⚠️     | `docs/standards/` not present — could not verify. Epic/story filenames follow the DOTS convention.      |
| `package.json` (tech-stack claims)           | ✅     | `@mastra/core ^1.38.0`, `zod ^4`, ESM, Node ≥22.13 — all still match.                                   |
| `src/mastra/index.ts` (composition claims)   | ❌     | **Stale** — epic claims "zero workflows / no `workflows:` key"; the constructor now has `workflows: { developStoryWorkflow }` (line 48). See C1. |

---

## Story Coverage Matrix

| Epic Deliverable                                            | Story | Coverage | Implementation Reality (review.2)                                        |
| ---------------------------------------------------------- | ----- | -------- | ------------------------------------------------------------------------ |
| Mastra operator/API verification spike (gating, run first) | 12.5  | ✅       | ✅ Complete (verified 2026-05-30, re-verified 2026-06-04) — accurate     |
| Workflow skeleton + ported `stateSchema`                   | 12.1  | ✅       | ⚠️ Spine + partial `state.ts` already exist (story 10.1); epic says Not Started |
| Phase-0 resolve tools (story-ref → file + IDs + branch)    | 12.2  | ✅       | ⚠️ Stub exists, full resolution + HALTs are genuine remaining work       |
| Lite-mode detection tool                                   | 12.3  | ✅       | ⚠️ FR17 signal done (story 10.5); FR3 three-condition rule still stubbed  |
| Additive registration in `index.ts`                        | 12.4  | ✅       | ✅ Already done (story 10.1); epic says Not Started                       |

All five deliverables map 1:1 to stories (no unmapped deliverable, no out-of-scope story). No `story.12.*.md` files exist — the 12.x stories were never authored; the foundation was instead pre-built by sibling stories. The coverage *mapping* is fine; the *status* is drifted (MJ1).

---

## Internal Consistency Check

| Check                                              | Result                                                                                       |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `estimated_stories` (5) vs Stories Breakdown (5)   | ✅ Match                                                                                      |
| Epic Progress 20% vs **codebase** reality          | ❌ **Drifted** — 12.4 done + 12.1 substantially built + 12.2/12.3 stubbed ≫ 20% (see MJ1)     |
| Stories Overview vs Story Completion list          | ✅ Internally consistent (both say 12.5 ✅; 12.1–12.4 ❌) — but both are stale vs codebase     |
| `target_completion` frontmatter vs Timeline target | ✅ Match (2026-07-24)                                                                         |
| Terminal-status set vs PRD FR2                     | ✅ Match (`Ready for Review`, `accepted`, `cancelled`)                                        |
| Lifecycle enum vs PRD FR2                          | ✅ Match (Draft/Planned/Ready for Development/In Progress/Ready for Review/Accepted/Cancelled) |
| `Planned` routed-like-`Draft` rule vs PRD FR2      | ✅ Match                                                                                      |
| Lite three-condition rule vs PRD FR3               | ✅ Documented correctly in the epic — but the **implemented** `decideLiteMode` stub does not match it yet (MJ1, 12.3) |
| Story Flow mermaid nodes vs Stories Overview       | ✅ Match (no drift)                                                                           |

The epic remains internally self-consistent; the contradictions are all **epic-vs-codebase** (the doc froze at review.1 while the code advanced), not epic-vs-epic.

---

## Quality & Clarity Assessment

The writing quality, numbering discipline, FR-traceability, and FR21 re-rooting hygiene that earned review.1's 4.7 are all intact — and the two minors are fixed. The score drop is entirely the **drift** introduced by out-of-order implementation between 2026-06-05 and 2026-06-11.

**Epic Split Detection**: unchanged from review.1 — 5 stories, single domain, self-justified in the Scope note (lines 99–102). **No split recommended.** If anything, given 12.4 is done and 12.1/12.3 are mostly done, the epic is *smaller* in remaining scope than its 5-story count implies.

**Process observation (non-blocking)**: this epic is a cautionary example of a relative→global out-of-order PRD — relative Epic 1 (the foundation) was filed as global Epic 12 but **implemented after** its dependents (relative Epics 2–6 → globals 7–11). The dependents stubbed the foundation to proceed. The numbering note already warns about this hazard for *cross-references*; the same hazard bit *implementation order*. Worth a one-line PRD/registry note that foundation epics filed with high global numbers should be reconciled against sibling stubs before their own stories are authored.

---

## Recommended Actions (Prioritised)

1. ✅ **C1 (Critical)** — Reconcile the Existing System Context (and Epic Goal / Enhancement Details) to state that `developStoryWorkflow` is **already registered** (additively, story 10.1) and that the skeleton/state/Phase-0 steps exist as **partial/stub implementations Epic 12 completes**. Drop the "first workflow this repo will register" / "zero workflows" framing. *Implemented 2026-06-11 — added an "Implementation-state note" to Existing System Context.*
2. ✅ **MJ1 (Major)** — Update Stories Overview statuses, Story Completion list, Epic Progress %, and frontmatter `status` to match the codebase; annotate each 12.x story with its actual starting point (12.4 done; 12.1 partial; 12.2 stub→full resolution+HALTs; 12.3 stub→three-condition rule). Update the registry row `status` to match. *Implemented 2026-06-11 — table + tracking reconciled; `status`→🔄 In Progress in frontmatter and `epic-registry.md:32`.*
3. ✅ **MJ2 (Major)** — Add a visible `**Source PRD**:` link to the epic body (the 2026-06-10 sync removed it; it now lives only in frontmatter). *Implemented 2026-06-11 — link added at the top of Epic Description.*
4. ⏭️ **mn1 (Minor, optional)** — skipped — cosmetic only; Align the Story-Flow diagram metadata to the `<!-- mermaid-architect: … -->` comment convention. No functional impact; left for a future pass.

**Readiness**: ⚠️ **Fix First.** The epic is not broken, but authoring 12.x stories against the current (stale) text would misdirect the implementer. Reconcile C1 + MJ1 first; then the remaining real work is well-scoped (full resolve tool + HALTs in 12.2, the three-condition rule in 12.3, `stateSchema` completion in 12.1, verify-and-close 12.4).

---

## User Decisions Captured

- **Output mode**: Co-located report (this file, `review.2`).
- **Branch**: **Create epic branch** — review artifact written on `feature/epic.12.workflow-foundation-and-state-model` (created from `develop`). (review.1 stayed on `develop`; this run followed the Step 0a default.)
- **Scope**: **Report only** — the epic file is intentionally left unedited; all four recommendations are unapplied. An apply pass can be run separately.
- **Question Points QP1–QP3**: No clarifying questions raised — every finding is an unambiguous epic-vs-codebase factual drift with a clear corrective action; no user judgment was required to triage them.

---

## Epic Split Recommendation

Not applicable — single-domain, 5-story PRD transcription with an in-document story-count justification. Remaining scope is *smaller* than the count implies (12.4 done; 12.1/12.3 mostly done). Keep as one epic.
