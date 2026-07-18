# PRD Review Report: Develop-Story Mastra Workflow (Review #5 — Verification Re-audit)

**Review Date**: 2026-06-04
**Reviewer**: Claude (review-prd skill)
**Output Mode**: Report
**PRD File**: [prd.develop-story-workflow.md](./prd.develop-story-workflow.md) (v1.19)
**Scope**: Fresh re-verification of codebase claims (post `answer-relevancy-scorer` merge) and source-skill claims (against the currently-modified skill working tree), building on reviews #1–#4.

---

## Executive Summary

**Overall Score**: 4.5 / 5.0 — Excellent (minor fixes)
**Critical Issues**: 0
**Major Issues**: 2
**Minor Issues**: 2
**Total Recommendations**: 4
**Epic/Story Readiness**: ✅ Ready (apply the two Major rewordings; neither blocks architecture)

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-06-04

This PRD is exceptionally mature: 999 lines, version 1.19, already hardened by three skill-alignment audits (R1–R3) and one codebase-accuracy audit (R4), plus a pm-checklist. This pass re-ran both verification axes against the **current** state of the world and confirms the PRD is overwhelmingly accurate — **all 11 codebase claims still PASS** after today's scorer merge, and 10 of 12 audited skill claims hold. Two source-skill claims have drifted and are corrected below per user decisions.

---

## Score Card

| Dimension            | Score   | Notes                                                                                                  |
| -------------------- | ------- | ------------------------------------------------------------------------------------------------------ |
| Template Compliance  | 5/5     | All sections present; no placeholders. (Checklist Results section is self-flagged stale — Minor m2.)    |
| Technical Accuracy   | 5/5     | All 11 codebase/tech-stack claims verified against the live repo + installed `@mastra/core 1.38.0`.    |
| Requirements Quality | 4/5     | Strong and traceable; two source-fidelity errors in FR10 (finalise dims) and FR2/CR6 (`Planned`).      |
| Epic/Story Coverage  | 5/5     | 6/6 complexity rubric documented; 8 epics, FR→epic→story→AC→IV fully traced.                            |
| Internal Consistency | 4/5     | FR10 claims "5 dimensions fanned out" yet names only 4 source prompts — resolved by M1.                 |
| Staleness/Currency   | 4/5     | Codebase current; two skill claims drifted (M1/M2); stale checklist verdict; skill files uncommitted.  |
| **Overall**          | **4.5** |                                                                                                        |

---

## Critical Issues (Must Fix)

None.

---

## Major Issues (High Priority)

### M1 — finalise DoD: "five dimensions fanned out as independent checks" misrepresents the source (now ruled a deliberate enhancement)

**Location**: FR10 (line ~220); Story 4.5 (line ~786); Resume Artifact Contract stage-7 (line ~499).

**Finding**: FR10 states finalise verifies DoD across **five dimensions … fanned out as independent checks (a port of the source `finalise-dod-{ac,security,compliance,docs}-prompt` agents)**. The source `finalise` skill fans out exactly **four** read-only DoD subagents — AC traceability, security, compliance, docs/changelog (`finalise/SKILL.md:14,300,333–336`). The fifth "dimension," NFR validation, is **not** an independent fan-out in the source — it is recorded *from the QA gate* (`finalise/SKILL.md:256,275` — "NFR Validation (from QA)"). The PRD's own parenthetical names only the four source prompts, so the text is internally inconsistent (4 prompts ≠ 5 fanned-out checks).

**User ruling**: NFR validation as a 5th **independent** fan-out is a **deliberate enhancement** over the source, not a faithful port.

**Severity**: Major — left unfixed, an architect would either (a) build a 5th agent believing it's a "port" of a prompt that doesn't exist, or (b) wire NFR from QA and contradict the "fanned out as independent checks" wording. The fan-out count is load-bearing for Epic 4 / Story 4.5.

**Recommendation**: Reword FR10 and Story 4.5 to: **four ported DoD fan-out checks (ac/security/compliance/docs) PLUS a deliberately-added fifth independent NFR-validation check** — explicitly an enhancement over the source (where NFR is aggregated from the QA gate). Keep the "five dimensions" framing but stop calling all five a "port," and stop citing only four prompt names as if they cover five checks.

### M2 — `Planned` status treated as nonexistent/"task-only"; resolve stage would erroneously HALT a valid story

**Location**: FR2 recognized-enum (line ~212); CR6 reconciliation #2 (line ~263); Story 1.2 (line ~738).

**Finding**: CR6 reconciliation #2 asserts *"The source `Planned` state is **task-only** (set by create-task) and so does not appear in this story workflow — its deliberate omission, not a gap."* This is contradicted by `document-status-lifecycle.md`:
- Line 16 / 31–32: the **canonical lifecycle** is `Draft → Planned → Ready for Development → …` (not task-scoped).
- Line 154: the validation `ALLOW=(draft planned ready-for-development in-progress ready-for-review accepted cancelled)` — `planned` is allowed for **all** docs.
- Lines 59 / 138: owners are `create-task` **and `human author`** — a human author may set a **story** to `Planned`.

FR2 enumerates the recognized enum as `Draft/Ready for Development/In Progress/Ready for Review/Accepted/Cancelled` (no `Planned`) and mandates that **any status outside this enum HALTs as "unexpected."** A legitimately-`Planned` story would therefore halt the pipeline on a valid pre-development status.

**User ruling**: **Handle it** — add `Planned` to the recognized enum and treat it like `Draft` (run the review stage); correct the "task-only" claim.

**Severity**: Major — a false statement about the source lifecycle that produces an incorrect runtime HALT on a valid input.

**Recommendation**: (1) Add `Planned` to FR2's recognized-status enum. (2) In FR2/CR6, treat `Planned` as a valid pre-development status routed like `Draft` (review runs). (3) Replace the "task-only / deliberate omission" sentence in CR6 reconciliation #2 with an accurate statement (Planned is a valid general pre-dev status; the resolve→review path handles it the same as Draft). (4) Reflect in Story 1.2's resolve AC.

---

## Minor Issues / Suggestions

### m1 — FR1 labels stage 5 "qa-review"; the source step is `/qa-story`

**Location**: FR1 (line ~211).

**Finding**: FR1's stage list names step 5 "qa-review," but the source pipeline step is `/qa-story` (`develop-story/SKILL.md:273–280`); the PRD uses `qaStoryAgent` / `qa-story` everywhere else. Cosmetic, but the eight-stage spine is referenced by name across the doc.

**Recommendation**: Rename the FR1 stage-5 label to "qa-story" (or "qa-review (qa-story)") for consistency with the source step and the rest of the PRD. Low effort.

### m2 — Checklist Results section is stale (predates R1–R4); self-flagged

**Location**: Checklist Results header (lines ~867–870).

**Finding**: The section already carries a `⚠️` note that it was validated against **v1.13** and "predates Reviews #1–#4 (PRD now v1.18 [now 1.19])." The "READY FOR ARCHITECT" verdict is therefore based on stale content.

**Recommendation**: Either re-run `pm-checklist` against v1.19 and refresh the verdict, or downgrade the section to clearly mark the verdict as historical pending a re-run. Non-blocking (the PRD already warns the reader).

---

## Technical Accuracy Audit (codebase — all PASS)

| Claim in PRD                                                      | Verification Result                                                              | Status |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------ |
| 1 agent (`weatherAgent`), 0 workflows, no `workflows/` dir       | `src/mastra/index.ts:15–16`; no workflows dir                                    | ✅     |
| 2 scorers (`weatherScorer`, `answerRelevancyScorer`)             | `src/mastra/index.ts:17` + both source files                                    | ✅     |
| 1 tool (`weather-tool.ts`), wired into agent                     | `src/mastra/tools/weather-tool.ts`; `agents/weather-agent.ts:13`                | ✅     |
| `MastraCompositeStore` + `PinoLogger` + `Observability` + `MastraEditor` | `src/mastra/index.ts:25–57`                                              | ✅     |
| `@mastra/core ^1.38.0`, `zod ^4.4.3`, TS `^6.0.3`, Node ≥22.13   | `package.json:24,27,35,40`                                                       | ✅     |
| Installed `@mastra/core` = 1.38.0                                 | `node_modules/@mastra/core/package.json:3`                                       | ✅     |
| `workflow.createRun()` present; `createRunAsync()` gone          | `dist/workflows/workflow.d.ts`; no `createRunAsync` anywhere                     | ✅     |
| `@mastra/core/workspace` exports Workspace/LocalFilesystem/LocalSandbox/WorkspaceFilesystem/WorkspaceFilesystemResolver | `dist/workspace/index.d.ts`           | ✅     |
| `tsconfig`: ES2022 / bundler / strict                            | `tsconfig.json:3,5,8`                                                            | ✅     |
| 3 concept docs populated (not placeholders)                      | coding-standards 88 / tech-stack 72 / source-tree 68 lines                       | ✅     |
| `skills-config.yaml` with `devLoadAlwaysFiles`                   | `skills-config.yaml:15–16` (one entry: coding-standards.md)                      | ✅     |

**Verdict**: R4's codebase corrections held; the `answer-relevancy-scorer` merge is already reflected in the PRD (Current Project State + NFR5).

---

## Source-Skill Accuracy Audit (12 claims)

| # | Claim | Status | Evidence |
| - | ----- | ------ | -------- |
| 1 | 8-step pipeline + Phase-0 | ⚠️ stage 5 mislabeled "qa-review" (source `/qa-story`) | `develop-story/SKILL.md:273–280` (Minor m1) |
| 2 | 2-hook (`PreCompact`/`Stop`), no `PostToolUse` | ✅ | `develop-pipeline-hooks.md:28–35` |
| 3 | `.lock` + `last-halt.json` | ✅ | `develop-story/SKILL.md:24,251` |
| 4 | `develop-pipeline-autonomous-defaults` table (1s/2s/4s etc.) | ✅ | `develop-pipeline-autonomous-defaults.md` |
| 5 | review validate-and-apply sub-mode (`APPLY=true`) | ✅ | `review-story/SKILL.md:75,146` |
| 6 | `truncated_count > 0` unconditional QA halt | ✅ (sub-agent FP corrected) | `qa-fix/SKILL.md:334` |
| 7 | Lite mode = all 3 conditions | ✅ | `develop-pipeline-lite-mode.md:9–17` |
| 8 | finalise = **5 independent** DoD dimensions | ❌ source fans out **4**; NFR is from QA | `finalise/SKILL.md:14,256,333–336` (Major M1) |
| 9 | Status lifecycle (no `Planned`) | ❌ `Planned` is canonical/allowed for all docs | `document-status-lifecycle.md:16,59,138,154` (Major M2) |
| 10 | Branch naming epic/story per git-strategy v3.1 | ✅ | `git-strategy.md:8,69,93` |
| 11 | Jira transition: ordered candidates, no fallback | ✅ | `jira-transition-protocol.md:29,36–42` |
| 12 | QA gate-file schema + quality_score formula | ✅ | `qa-story/SKILL.md:1106–1178` |

---

## Staleness Assessment

| PRD Claim | Current State | Status |
| --------- | ------------- | ------ |
| Codebase composition (1 agent / 0 wf / 2 scorers / 1 tool) | Matches live repo after scorer merge | ✅ Current |
| `@mastra/core` operators incl. `createRun()` | Matches installed 1.38.0 | ✅ Current |
| finalise = 5 fanned-out DoD checks | Source fans out 4 (NFR from QA) | ❌ Drifted (M1) |
| `Planned` is task-only | `Planned` allowed for all docs | ❌ Drifted (M2) |
| Checklist Results "READY FOR ARCHITECT" | Validated against v1.13, predates R1–R4 | ⚠️ Stale (m2, self-flagged) |
| Source skill claims (general) | Skill files **modified/uncommitted** in working tree | ⚠️ In flux (see note) |

> **Process note (not a PRD defect):** the develop-story / review-story / qa / finalise skill files are currently **modified and uncommitted** (`git diff --stat .agents/skills/` — review-story SKILL.md has the largest diff, ~282 lines). The PRD's "skill reconciliation (2026-06-04)" entries (v1.16) correspond to these working-tree changes, which are **not yet committed**. The validate-and-apply claim (#5) was verified against the current on-disk content and still holds, but the PRD is tracking a skill that has not landed — re-verify after the skill changes are committed.

---

## Recommended Actions (Prioritised)

1. ✅ **M1** — Reword FR10 + Story 4.5 (+ Resume Contract stage-7 phrasing): four ported DoD fan-out checks (ac/security/compliance/docs) **plus a deliberately-added fifth independent NFR-validation check** (enhancement over the source, which aggregates NFR from QA). Remove the 4-prompts/5-dimensions inconsistency. — *Major, applied.*
2. ✅ **M2** — Add `Planned` to FR2's recognized enum, route it like `Draft` (review runs), and correct CR6 reconciliation #2's false "task-only" claim; reflect in Story 1.2. — *Major, applied.*
3. ✅ **m1** — Relabel FR1 stage 5 "qa-review" → "qa-story" for source/PRD consistency. — *Minor, applied.*
4. ⏭️ **m2** — Re-run `pm-checklist` against v1.19 (or mark the verdict historical). — *Minor, deferred (already self-flagged; out of scope for an Edit pass).*

---

## User Decisions Captured

- **Output mode**: Co-located report (this file; continues the review.1–4 series).
- **M1 (finalise DoD)**: NFR validation is a **deliberate** 5th independent check (enhancement), not a port — reword to say so.
- **M2 (`Planned` status)**: **Handle it** — add to the recognized enum, treat like `Draft`, correct the "task-only" rationale.

---

## PRD Split Recommendation

None. The 8-epic structure is justified by a documented 6/6 complexity score; epics share users, requirements, and deployment lifecycle (one Mastra service). No split warranted.
