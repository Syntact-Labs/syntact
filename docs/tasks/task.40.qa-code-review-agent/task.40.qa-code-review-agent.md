---
id: task.40
title: "Diff-level code-review agent in the Mastra QA loop (pipeline parity)"
status: accepted
category: testing
priority: High
created: 2026-06-25
updated: 2026-06-25
completed_date: 2026-06-25
pr_number: 253
estimated_effort_hours: 16
risk_level: medium
epic: null
assignee: unassigned
github_issue: 252
---

# Task 40 — Diff-level code-review agent in the Mastra QA loop (pipeline parity)

**GitHub Issue**: [#252](https://github.com/Gamaroff/syntact/issues/252)

**Review**: ✅ All review findings from `task.40.review.1.qa-code-review-agent.md` addressed (0 critical, 0 important; 16/16 integration seams verified present, 0 hallucinations) — 2026-06-25. Readiness 9/10, READY TO IMPLEMENT.

> Detailed implementation guide: [task.40.plan.qa-code-review-agent.md](task.40.plan.qa-code-review-agent.md)
>
> Sibling work already shipped: the `/qa-task` + `/qa-story` **skills** gained this same lens (advisory + opt-in blocking) via `agent-skills/shared/resources/qa-code-review-prompt.md`. This task brings the **autonomous Mastra pipeline** to parity.

## 1. Overview

**One-sentence description.** Add a new analysis-tier `qaCodeReviewAgent` to the Mastra QA loop that adversarially reviews the work item's **diff** for correctness bugs + reuse/simplification/efficiency cleanups — advisory by default, with deterministic opt-in blocking — so the hands-free `developTaskWorkflow` / `developStoryWorkflow` QA reaches parity with the `/qa-task` and `/qa-story` skills.

**Scope.** New module-singleton agent + output schema, a `dod-json` opt-in flag + resolver, a gating predicate, and the QA-loop wiring (scoped diff capture → run → inject into the judge → advisory comment → opt-in `top_issues` append). Plus the required test-system updates (the agent fires in the loop, so the task.37 full-spine harness must mock it).

**Key deliverables.**
1. `qaCodeReviewAgent` (review tier) + `qaCodeReviewOutputSchema`, mirroring the `traceabilityMapperAgent` analysis-helper pattern.
2. QA-loop integration in `qa-loop-body-step.ts` (gated, diff-scoped, judge-informing, advisory-posting) with opt-in blocking via `codeReviewBlocking`.
3. Test-system parity: a 6th `mock.module` + scenario in the task.37 full-spine harness, task.38 contract coverage, and unit `.spec.ts` for the deterministic pieces.

**Expected outcome.** The autonomous pipeline surfaces correctness bugs in the change it never previously read, and (when a doc opts in) routes high-confidence bugs to qa-fix — without weakening the deterministic static/test/lint gates or changing default gate behaviour.

## 2. Motivation

**Current problems.**
- The pipeline's QA judges (`qaStoryAgent` / `qaTaskAgent`, review tier) read only the work-item **document** + tool-fetched context (test runs, artifact state); they run deterministic static/test/lint gates but **never adversarially read the diff for logic errors**. A hands-free run can return a clean gate on code no agent reviewed for correctness.
- The skills (`/qa-task`, `/qa-story`) just closed this exact gap. The two QA surfaces now **diverge**: a developer running the skill gets diff-level review; the autonomous pipeline does not.
- Demonstrated this session: a `/qa-task` PASS was issued on a ~600-line harness without bug-hunting it — the same blind spot exists in the pipeline judge.

**Benefits.**
- **Parity** — both QA surfaces apply the same code-review lens (the same canonical reviewer logic).
- **Catches correctness bugs** the document-anchored judge structurally cannot see.
- **Opt-in enforcement** — a doc can make high-confidence bugs gate-blocking (routed to qa-fix) without forcing it on every run.
- **Reuses proven seams** — the lint-scope diff capture, the traceability-mapper integration, the `failOnLint` opt-in precedent — so the change is small and low-novelty.

## 3. Technical Background

**Current architecture.** `qa-loop-body-step.ts` runs, per cycle: deterministic pre-judge gates (static → test-runner → lint; a FAIL synthesizes a `QaGate` and sets `skipJudge=true`), then — when `!skipJudge` — the traceability mapper (gated, injected as a prompt preamble) and the LLM judge (`qaStoryAgent` → `gate`), then the truncated-findings check and gate-exit/qa-fix routing. The judge sees the doc + mapper context; it does not see the diff. `top_issues[]` entries are `{ id, severity, finding, suggested_action, suggested_owner }` (`qa-gate-output.ts`). Opt-in deterministic blocking already exists for lint (`work-item-dod.ts` `failOnLint` + `resolveLintPolicy`; `buildGateFromLintVerdict` synthesizes the `top_issues` entry). The changed-file diff is already computed deterministically by the lint-scope block (`runRepoCommand(sandbox,'git',['diff','--name-only',`${baseBranch}...HEAD`])` + `gates/lint-scope.ts` helpers).

**Target architecture.** Inside the `!skipJudge` block, add a new `qaCodeReviewAgent` (analysis-tier module singleton, like `traceabilityMapperAgent`): gate it with `shouldRunCodeReview(state)`, feed it the **scoped diff** (reusing the lint-scope seam + `DEFAULT_CHANGED_FILE_CAP`), run it via `generateStructured`, persist a serialized summary to `state.codeReviewContext` (cycles ≥2 reuse it), inject a findings summary into the judge preamble, and post an advisory per-cycle PR/issue comment. After the judge returns `gate`, if `resolveCodeReviewPolicy(...).codeReviewBlocking`, deterministically append each `bug` + high-confidence finding to `gate.top_issues` (mirroring `buildGateFromLintVerdict`'s shape); the unchanged `isQaGateExit` router (in `loops/qa-loop-check.ts`) then sees the non-empty `top_issues` and routes to qa-fix. (`decideGate` in `qa-gate-output.ts` computes the gate decision but is not the loop router — don't conflate them.) The deterministic static/test/lint gates are untouched — code review is an **LLM-judge extension** in the `!skipJudge` path, never a "deterministic gate".

**Canonical reviewer logic.** The reviewer persona/scope/output contract lives in `agent-skills/shared/resources/qa-code-review-prompt.md` — a file in the **separate `agent-skills` repo**, not vendored into syntact. The Mastra agent embeds an equivalent in its `instructions` with a header comment that pins this canonical source as a **cross-repo pointer** (name the repo, not a bare relative path, so it doesn't read as a local file). Cross-repo DRY is not achievable from syntact, so the header comment is the alignment mechanism.

## 4. Scope

**In scope.**
- ✅ `qaCodeReviewAgent` + `qaCodeReviewOutputSchema` (`agents/shared/`), registered in `src/mastra/index.ts`.
- ✅ `codeReviewBlocking` `dod-json` field + `resolveCodeReviewPolicy` (`work-item-dod.ts`); `shouldRunCodeReview` (`lite-mode-check.ts`).
- ✅ QA-loop wiring in `qa-loop-body-step.ts` (gate, scoped diff, run, persist, inject, advisory comment, opt-in blocking append) + `wireQaCodeReviewComment` (`tracker-stage-wiring.ts`).
- ✅ Test-system updates: task.37 full-spine harness 6th mock + scenario; task.38 contract coverage; unit `.spec.ts` for schema/resolver/predicate/mapping.

**Out of scope.**
- ❌ Changing the deterministic static/test/lint gates.
- ❌ Changing default gate behaviour (advisory-by-default; an unset `codeReviewBlocking` is byte-equivalent to today).
- ❌ Editing the agent-skills repo (the skills' lens already shipped; this is the pipeline side).
- ❌ A `qaFix`-side code-review (the existing qa-fix loop consumes the appended `top_issues` unchanged).

## 5. Breaking Changes

None — additive. No public API, schema-removal, or default-behaviour change. `WorkItemDoDSchema` gains an **optional** field; `qaCodeReviewOutputSchema` is new; the QA loop gains a gated call.

> **Required co-change (not breaking, but mandatory):** because `qaCodeReviewAgent` fires inside the QA loop, the task.37 **full-spine harness** must `mock.module` it (a 6th mock) or it will make a live call and break the zero-token guarantee. This is part of Phase 4 of this task, not a separate follow-up.

## 6. Implementation Plan

> Detailed implementation guide: [task.40.plan.qa-code-review-agent.md](task.40.plan.qa-code-review-agent.md)

### Phase 1 — Agent + output schema (Risk: Low)
- [x] Add `qaCodeReviewOutputSchema` to `agents/shared/analysis-outputs.ts` (`findings[]` of `{ id, category:'bug'|'cleanup', severity, confidence, file_line, finding, suggested_action, suggested_owner:'dev' }` + `truncated_count`).
- [x] Create `agents/shared/qa-code-review-agent.ts` (`new Agent({ id:'qa-code-review-agent', name, instructions, model: reviewModelConfig, tools:{} })`, re-export the schema). Instructions = the `qa-code-review-prompt.md` reviewer logic, with a "keep aligned with agent-skills" header comment (cross-repo pointer).
- [x] Register `qaCodeReviewAgent` additively in `src/mastra/index.ts`.

### Phase 2 — Opt-in policy + gating predicate (Risk: Low)
- [x] `work-item-dod.ts`: add `codeReviewBlocking: z.boolean().optional()` to `deterministicConstraints`; add `resolveCodeReviewPolicy(workItemDod, fallback)` mirroring `resolveLintPolicy`.
- [x] `steps/lite-mode-check.ts`: add `shouldRunCodeReview(state)` (standard mode; skip lite) mirroring `shouldRunTraceabilityMapper`.

### Phase 3 — QA-loop wiring (Risk: Medium)
- [x] Add `codeReviewContext` + `lastCodeReview` to the work-item state schema in `src/mastra/pipeline/state/work-item-extension.ts` (mirror `mapperContext`) — done first, before the `state.*` reads.
- [x] In `qa-loop-body-step.ts` `!skipJudge` block: gate via `shouldRunCodeReview`; capture the scoped diff via the lint-scope seam (`changedLintFiles` + `DEFAULT_CHANGED_FILE_CAP`); run `qaCodeReviewAgent` via `generateStructured(..., jsonStructuredOutput(qaCodeReviewOutputSchema))`; persist to `state.codeReviewContext` (reuse on cycles ≥2); inject a findings summary into the judge preamble. (All failure paths non-fatal — code review never breaks the QA cycle.)
- [x] Advisory always: `wireQaCodeReviewComment` (new sibling in `tracker/tracker-stage-wiring.ts`, cycle-keyed `qaCodeReviewMarker` in `tracker-hooks.ts`) + `appendToReport`.
- [x] Opt-in blocking: after the judge returns `gate`, if `resolveCodeReviewPolicy(...).codeReviewBlocking`, append `bug`+`confidence:'high'` findings to `gate.top_issues` as `{ id:'CR-{cycle}-{n}', severity, finding, suggested_action, suggested_owner:'dev' }` (set `nfr_validation.reliability` FAIL if any high bug). Implemented via the pure `mapCodeReviewToTopIssues` helper.

### Phase 4 — Test-system parity (Risk: Medium)
- [x] task.37 `develop-task-fullspine.harness.ts`: 6th `mock.module` for `qa-code-review-agent` (+ schema), `CODE_REVIEW_EMPTY`/`CODE_REVIEW_HIGH_BUG` stubs `.parse()`d through the real schema, `codeReview` call-count spy entry, and two scenarios (CR1 `codeReviewBlocking:true` + high-confidence bug → routes to qaFix; CR2 same bug advisory → no gate change, clean PASS exit) + a lite-skip assertion on the happy path.
- [x] task.38 live agent-contract smoke: coverage is recorded at the doc level — task.38's doc already lists `qaCodeReviewAgent` as the 7th CORE check (commit 865d1c5); its runner (`scripts/agent-contract-smoke.ts`) is not yet implemented, so there is no runner file to edit. The 7th check lands with task.38's runner.
- [x] New `.spec.ts` (strip-types safe): `qaCodeReviewOutputSchema` parse/shape, `resolveCodeReviewPolicy`, `shouldRunCodeReview`, and the `mapCodeReviewToTopIssues` + `serializeCodeReview` mapping helpers (in `analysis-outputs.spec.ts`, `work-item-dod.spec.ts`, `lite-mode-check.spec.ts`).

### Phase 5 — Validation & docs (Risk: Low)
- [x] `npm run typecheck` (0 errors), `biome` clean; `npm test` (all pass) + `npm run harness` green (full-spine 8/8 incl. CR1/CR2).
- [x] Header comment cross-links the canonical `qa-code-review-prompt.md` (cross-repo pointer to the separate agent-skills repo); parity with the skills noted.

> **Implementation note (deviation from plan, justified):** the pure helpers `mapCodeReviewToTopIssues` + `serializeCodeReview` were placed in `analysis-outputs.ts` (zod-only) rather than co-located in `qa-loop-body-step.ts`. The latter imports `@mastra/core/workflows`, which does NOT load under `node --experimental-strip-types`, so a co-located `.spec.ts` would not run (project memory: `test-runner-strip-types-constraints`). Placing them in the strip-types-safe schema module keeps them unit-testable while remaining their natural home (they transform the code-review output).

## 7. Files Summary

**New:**
- `src/mastra/agents/shared/qa-code-review-agent.ts`

**Modified:**
- `src/mastra/agents/shared/analysis-outputs.ts` (schema **+** the pure `mapCodeReviewToTopIssues` / `serializeCodeReview` helpers — relocated here from `qa-loop-body-step.ts` so they are strip-types-testable) and its co-located `analysis-outputs.spec.ts`.
- `src/mastra/index.ts` (register `qaCodeReviewAgent`).
- `src/mastra/pipeline/state/work-item-dod.ts` (`codeReviewBlocking` dod-json field + `resolveCodeReviewPolicy`; `parseCodeReviewBlockingFrontmatter` for skill-parity frontmatter opt-in) and `work-item-dod.spec.ts`.
- `src/mastra/pipeline/steps/lite-mode-check.ts` (`shouldRunCodeReview`) and `lite-mode-check.spec.ts`.
- `src/mastra/pipeline/state/work-item-extension.ts` (the new state field `codeReviewContext`, mirroring `mapperContext`; `lastCodeReview` was added then removed during post-review hardening — see Change Log — as the raw findings are now strictly cycle-local).
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` (the gated wiring: diff-scope, run, persist, judge-preamble inject, advisory comment, opt-in blocking append).
- `src/mastra/pipeline/tracker/tracker-hooks.ts` (`qaCodeReviewMarker`) + `src/mastra/pipeline/tracker/tracker-stage-wiring.ts` (`wireQaCodeReviewComment`).
- `src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (6th `mock.module`, mutable code-review stub, `cloningStub` for the QA judge, `riskLevel` seed option, CR1/CR2 scenarios, happy-path lite-skip assertion).

**Documented, no code edit:**
- `docs/tasks/task.38.task-agent-contract-smoke/…` — already lists `qaCodeReviewAgent` as the 7th CORE check (commit 865d1c5); its runner is unimplemented, so no file to edit yet.
- `docs/tasks/task-registry.md` — registry entry (status reconciled at PR time).

**Reuse (no change):** `gates/lint-scope.ts`, `pipeline/agents/require-agent-object.ts`, `agents/model-config.ts` (`reviewModelConfig`), `agents/shared/traceability-mapper-agent.ts`, `agents/shared/qa-gate-output.ts`, `agent-skills/shared/resources/qa-code-review-prompt.md`.

## 8. Testing Strategy

- **Unit (`npm test`, strip-types safe):** `qaCodeReviewOutputSchema` parse/shape; `resolveCodeReviewPolicy` (opt-in vs default); `shouldRunCodeReview` (standard vs lite); the pure `top_issues`-mapping helper (bug+high → entry; cleanup/low → excluded).
- **Integration (`npm run harness`):** the task.37 full-spine harness drives the real spine with `qaCodeReviewAgent` mocked — assert advisory run leaves the gate unchanged and triggers no qa-fix cycle; assert `codeReviewBlocking:true` + a high-confidence bug routes to qa-fix; assert zero extra live calls (the call-count spy).
- **Live contract (task.38, separate, token-spending):** one real `qaCodeReviewAgent.generate` returns a schema-valid `qaCodeReviewOutputSchema` object.
- The agent itself (like the other analysis agents) has no `.spec.ts` — it's harness/contract-verified.

## 9. Success Criteria

**Functional**
- [x] `qaCodeReviewAgent` runs in the QA loop (gated by `shouldRunCodeReview`), scoped to the change's files, and its findings appear in the QA report + PR/issue comment (advisory comment via `wireQaCodeReviewComment`).
- [x] Advisory by default: with no `codeReviewBlocking`, gate behaviour is byte-equivalent to today (no new `top_issues`, no qa-fix cycle from code review) — proven by harness CR2.
- [x] Opt-in blocking: `codeReviewBlocking:true` + a `bug`/`confidence:high` finding appends a `CR-*` `top_issues` entry and routes to qa-fix; cleanups / non-high-confidence never gate — proven by harness CR1 + `mapCodeReviewToTopIssues` unit tests.

**Determinism / cost**
- [x] The deterministic static/test/lint pre-judge gates are byte-unchanged; code review only runs in the `!skipJudge` path (existing test-gate / lint / static harness scenarios still pass unchanged).
- [x] Cycles ≥2 reuse `state.codeReviewContext` (no redundant agent call); the diff is capped via `DEFAULT_CHANGED_FILE_CAP`.
- [x] Full-spine harness proves zero extra outbound calls (the agent is mocked — `codeReview` spy; happy-path lite-skip asserts it never fires in lite mode).

**Code quality**
- [x] `npm run typecheck` + `biome` clean; `npm test` + `npm run harness` green.
- [x] The new agent mirrors the `traceabilityMapperAgent` template (pure reasoning node, `tools:{}`, `jsonStructuredOutput`/`jsonPromptInjection`).

**Migration / docs**
- [x] task.37 harness mocks the new agent (6th mock); task.38 doc records it as the 7th CORE contract check (runner not yet implemented).
- [x] Header comment cross-links `qa-code-review-prompt.md` (canonical reviewer logic, cross-repo pointer).

## 10. Risk Assessment

**HIGH**
1. **Missed harness mock → live call / non-deterministic CI.** Probability: Medium · Impact: High.
   - Mitigation: Phase 4 makes the 6th mock a checklist item; the harness's call-count spy fails loudly if a real `generate` runs.

**MEDIUM**
2. **False positives gate-block and churn the qa-fix loop.** Probability: Medium · Impact: Medium.
   - Mitigation: blocking is opt-in AND limited to `bug` + `confidence:high`; cleanups/uncertain findings stay advisory (the lint-gate's advisory-first lesson).
3. **Per-cycle cost across the 5-cycle loop.** Probability: Medium · Impact: Low.
   - Mitigation: gated to standard mode, scoped to changed files (capped), and cached in state for cycles ≥2.
4. **Reviewer logic drifts from the skills' canonical prompt.** Probability: Low · Impact: Medium.
   - Mitigation: header comment pins the canonical source; a future shared-spec mechanism can collapse the duplication.

**LOW**
5. **Determinism perception** — adding an LLM call to QA could be mistaken for weakening the deterministic gates.
   - Mitigation: documented guardrail; code review sits in the `!skipJudge` LLM-judge path only.

## 11. Rollback Plan

**Immediate (< 1 hour).** Additive change — remove the `qa-loop-body-step.ts` call site (the gate/scope/run/inject/advisory/blocking block) and the `qaCodeReviewAgent` + schema; the loop reverts to byte-equivalent prior behaviour. The optional `codeReviewBlocking` DoD field and `resolveCodeReviewPolicy` can stay (inert) or be removed.

**Partial.** If only the opt-in blocking is problematic, drop the post-judge `top_issues` append and keep the advisory path (findings still surfaced, never gating).

**Forward fix.** Preferred — advisory-by-default means a misbehaving reviewer never blocks a run; tune the prompt/gating in place.

**Triggers.**
- Critical (rollback): the agent makes live calls in the harness, or blocking findings churn the qa-fix loop on false positives that can't be quickly tuned.
- Non-critical (forward fix): noisy advisory findings, a prompt-quality issue, or a scoping edge case.

## 12. Dev Record

**Implementation Summary.** Added the diff-level `qaCodeReviewAgent` (review tier, pure reasoning node) to the autonomous Mastra QA loop, advisory by default with deterministic opt-in blocking, mirroring the `traceabilityMapperAgent` integration pattern throughout. The autonomous pipeline now reviews the change's own diff for correctness bugs + cleanups — closing the parity gap with the `/qa-task` + `/qa-story` skills.

**Implementation Approach.**
- **Schema + helpers (`agents/shared/analysis-outputs.ts`):** `qaCodeReviewOutputSchema` (findings ≤20 + `truncated_count`) plus two pure, strip-types-safe helpers — `mapCodeReviewToTopIssues` (filters to `bug`+`confidence:high`, keys `CR-{cycle}-{n}`) and `serializeCodeReview` (one-line-per-finding summary). Placed here (not co-located in `qa-loop-body-step.ts`) so they remain unit-testable under the strip-types runner.
- **Agent (`agents/shared/qa-code-review-agent.ts`):** `new Agent({ id, name, instructions, model: reviewModelConfig, tools:{} })` with a header comment pinning the canonical reviewer logic in the separate agent-skills repo. Registered additively in `index.ts`.
- **Policy + gate (`work-item-dod.ts`, `lite-mode-check.ts`):** optional `codeReviewBlocking` DoD field + `resolveCodeReviewPolicy` (mirrors `failOnLint`/`resolveLintPolicy`); `shouldRunCodeReview` (standard-mode-only).
- **State (`work-item-extension.ts`):** added `codeReviewContext` (cached summary, reused on cycles ≥2) + `lastCodeReview` (held for the post-judge append), mirroring `mapperContext`.
- **Wiring (`qa-loop-body-step.ts`):** inside the `!skipJudge` block — gate via `shouldRunCodeReview`; scope the diff via the existing lint-scope seam (`base...HEAD` → `changedLintFiles` → `DEFAULT_CHANGED_FILE_CAP`); run via `generateStructured(..., jsonStructuredOutput(...))`; persist context; post the advisory comment (`wireQaCodeReviewComment` + new `qaCodeReviewMarker`); inject the summary into the judge preamble; after the judge, append high-confidence bugs to `gate.top_issues` when opted in. Every failure path is non-fatal.
- **Tests:** full-spine harness gains the 6th `mock.module` + a mutable code-review stub + CR1 (blocking→qaFix) / CR2 (advisory→PASS) scenarios + a happy-path lite-skip assertion; unit `.spec.ts` for the schema, both resolvers/predicate, and the mapping/serialize helpers.

**Key challenge solved.** The full-spine harness's `qa` role stub returned a shared `QA_PASS` constant; the new in-place `gate.top_issues.push(...)` (correct in production — fresh object per `generate`) leaked CR1's appended bug into the CR2 advisory scenario. Fixed by giving the QA judge a `cloningStub` (fresh `structuredClone` per call), matching production semantics.

**Testing Results.** `npm run typecheck` 0 errors; `biome` clean; `npm test` all pass (new: 13 code-review unit tests); `npm run harness` full-spine 8/8 (incl. CR1/CR2). One unrelated `resume-run.harness.ts` NFR3 *timing-budget* assertion flaked under full-suite parallel load (2416ms vs 2000ms) but passes in isolation (271.8ms) — not caused by this change.

**Completion Date.** 2026-06-25.

**Deferred Work.** None. (task.38's live agent-contract runner is a separate task; its doc already lists `qaCodeReviewAgent` as the 7th CORE check.)

## 13. Change Log

| Date | Change |
|------|--------|
| 2026-06-25 | Initial implementation — `qaCodeReviewAgent` + schema/helpers, opt-in DoD policy + gating predicate, QA-loop wiring (advisory + opt-in blocking), state fields, tracker comment wiring, full-spine harness 6th mock + CR1/CR2 scenarios, unit specs. Status → Ready for Review. |
| 2026-06-25 | QA cycle 1 (gate FAIL) — adversarial diff review found REL-1 (stale code-review findings re-block across qa-fix cycles under opt-in blocking). Status → In Progress; bug `task.40.bug.1.stale-code-review-reblock.md`. |
| 2026-06-25 | QA cycle 1 fix (`b6cb6d7`) — REL-1 resolved via `codeReviewRanThisCycle` guard + CR3 regression. QA cycle 2 PASS (`a91d3e5`); finalise + accepted (`27509f1`). |
| 2026-06-25 | **Post-acceptance review hardening (`cd166c0`)** — a requested self-review found three further issues, all fixed: (1) the cross-cycle `codeReviewContext` cache was silently dropped by the continue-path `setState` (the "cycles ≥2 reuse cache" criterion was non-functional + the original CR3 never reached cycle 2) — fixed by threading it through `resolved`; (2) removed the now-dead `lastCodeReview` state field; (3) the opt-in blocking append now sets `gate.gate='FAIL'` for a self-consistent persisted gate. CR3 strengthened (qa-fix stub modifies a tracked file so the multi-cycle path is actually exercised). |
| 2026-06-25 | **Skill-parity follow-up** (after the updated agent-skills `/qa-task` + `/qa-story` were reinstalled) — a comparison against the refreshed canonical `qa-code-review-prompt.md` found the opt-in switch had diverged: the skills use document **frontmatter** `code_review_blocking: true`, the pipeline used `dod-json` `codeReviewBlocking`. Fixed: the pipeline now ALSO honours the frontmatter key (`parseCodeReviewBlockingFrontmatter`, passed as the `resolveCodeReviewPolicy` fallback so dod-json still wins on conflict) — one switch works on both surfaces. Also refreshed the agent instructions to mirror the canonical prompt's exact bug/cleanup sub-categories + discipline + sort rule, and added the `reviewed` field to `qaCodeReviewOutputSchema` for output parity. New harness scenario CR5 (frontmatter opt-in → routes to qaFix) + unit tests. |

## Definition of Done — PASSED ✅

**Status:** ACCEPTED · **Accepted:** 2026-06-25 · **PR:** #253

All DoD criteria verified (4 parallel DoD checks + QA gate.2 PASS):
- ✅ **Acceptance Criteria:** 9/9 success criteria with code + test evidence
- ✅ **QA Gate:** gate.2 PASS (100/100), 2 cycles — cycle 1 caught REL-1 (adversarial diff review), fixed + verified (CR3)
- ✅ **Security:** pure reasoning node, no secrets, no auth-surface change, zero-token harness proof
- ✅ **Compliance:** regulatory N/A; ADR 0001 Invariants 1–4 met; additive registration
- ✅ **Docs:** task doc + QA artifacts complete; canonical cross-repo pointer; CHANGELOG N/A (internal feature)

**Detailed Verification Log:** see [`task.40.dod.1.qa-code-review-agent.md`](./task.40.dod.1.qa-code-review-agent.md).

## 14. QA Testing Results

**QA Status**: PASS (cycle 2, after fix)
**QA Engineer**: QA Engineer (develop-task pipeline)
**Testing Date**: 2026-06-25
**Quality Score**: 100/100 (cycle 2) — was 80/100 (cycle 1, FAIL)
**Gate Decision**: PASS (cycle 2)

### QA Reports
- **Cycle 1 (FAIL)**: [task.40.qa.1.qa-code-review-agent.md](./task.40.qa.1.qa-code-review-agent.md) · [gate.1](./task.40.gate.1.qa-code-review-agent.yml)
- **Cycle 2 (PASS)**: [task.40.qa.2.qa-code-review-agent.md](./task.40.qa.2.qa-code-review-agent.md) · [gate.2](./task.40.gate.2.qa-code-review-agent.yml)

### Key Findings
- **REL-1 (HIGH) — FIXED**: cached cycle-1 code-review findings re-blocked on cycle 2+ under `codeReviewBlocking` (cache pattern copied from the document-anchored mapper, but code review is diff-anchored). Fixed by gating the blocking append on a fresh run (`codeReviewRanThisCycle`); CR3 multi-cycle regression proves convergence. Bug `task.40.bug.1.*` → Closed. Default advisory path was always byte-correct.
- NFR (cycle 2): Security PASS · Performance PASS · Reliability PASS · Maintainability PASS.
