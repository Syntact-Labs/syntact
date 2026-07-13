---
task_id: 1
title: "Answer-Relevancy Eval Scorer on the Weather Agent"
status: accepted
priority: "Medium"
category: "infrastructure"
assignee: "gamaroff@gmail.com"
estimated_effort_hours: 4
created: 2026-06-04
updated: 2026-06-04
completed_date: 2026-06-04
pr_number: 41
risk_level: "low"
prd_source: "prd.mastra-project-setup.md"
task_type: "enhancement"
github_issue: 40
---

# Task 1: Answer-Relevancy Eval Scorer on the Weather Agent

> **GitHub issue:** [#40](https://github.com/Gamaroff/syntact/issues/40)

**Task ID**: TASK-1
**Created**: 2026-06-04
**Status**: Accepted
**Review**: ✅ Reviewed `task.1.review.1.answer-relevancy-scorer.md` — 0 critical/important issues, readiness 10/10 (2026-06-04)
**Priority**: Medium
**Assignee**: gamaroff@gmail.com
**Estimated Effort**: 4 hours

---

## 1. Overview

Wire up the first *real* (LLM-judged) eval scorer in the runtime: register
`createAnswerRelevancyScorer` from `@mastra/evals/scorers/prebuilt` on the Mastra instance, configured
with the same provider/model string the example agent uses. This converts `@mastra/evals` from an
installed-but-unused dependency (see `tech-stack.md`) into a working, registered scorer and establishes
the canonical reference pattern for adding production scorers on top of the completed
`prd.mastra-project-setup` foundation (Epic 4 / FR15).

**Scope**: Add one prebuilt scorer file under `src/mastra/scorers/`, register it additively in
`src/mastra/index.ts` alongside the existing heuristic `weatherScorer`, and verify via type-check +
build (+ optional live Studio invocation). No agent, tool, or storage changes.

**Key deliverables**:

1. `src/mastra/scorers/answer-relevancy-scorer.ts` exporting a named `answerRelevancyScorer`.
2. Additive registration in `src/mastra/index.ts` (`scorers: { weatherScorer, answerRelevancyScorer }`).
3. `tech-stack.md` note updated so `@mastra/evals` is no longer described as "installed but not yet used".

**Expected outcome**: A real, LLM-backed scorer appears in Mastra Studio and is runnable against the
weather agent's responses, with `@mastra/evals` now actually exercised.

---

## 2. Motivation

### Current Problems

1. **`@mastra/evals` is dead weight**: the package (`^1.2.4`) is installed but imported nowhere in
   `src/` — its ~20 prebuilt scorers are unused. `tech-stack.md` documents this honestly but it is a
   latent inconsistency.
2. **The only registered scorer is a throwaway**: `weatherScorer` is a regex + string-length heuristic
   built with the `createScorer` primitive (`@mastra/core/evals`). It demonstrates *wiring*, not real
   evaluation — it never calls a model and cannot judge relevance, faithfulness, or quality.
3. **No reference pattern exists** for "how do I add a production scorer?", which every future
   eval-related work item will need.

### Benefits of Wiring a Prebuilt Scorer

1. **Exercises `@mastra/evals`**: the installed dependency earns its place.
2. **First real quality signal**: answer-relevancy LLM-judges whether the agent's response actually
   addresses the user's question — a genuine eval, not a heuristic.
3. **Reusable pattern**: the file + registration become the template for the other ~19 prebuilt scorers
   (faithfulness, tool-call-accuracy, toxicity, …) and for custom scorers.
4. **Low risk, fully additive**: honours the foundation's additive-registration principle (CR2); reverts
   cleanly.

---

## 3. Technical Background

### Current Architecture

`src/mastra/index.ts` registers one scorer:

```ts
import { weatherScorer } from './scorers/weather-scorer';
// ...
export const mastra = new Mastra({
  agents: { weatherAgent },
  scorers: { weatherScorer },
  // storage / logger / observability / editor …
});
```

`weatherScorer` (`src/mastra/scorers/weather-scorer.ts`) is built with `createScorer` from
`@mastra/core/evals` and scores with a synchronous regex/length heuristic — no model call.

### Target Architecture

A second scorer file, built from the prebuilt library, registered additively:

```ts
// src/mastra/scorers/answer-relevancy-scorer.ts
import { createAnswerRelevancyScorer } from '@mastra/evals/scorers/prebuilt';

export const answerRelevancyScorer = createAnswerRelevancyScorer({
  model: 'google/gemini-2.5-flash',
});
```

```ts
// src/mastra/index.ts (additive)
import { answerRelevancyScorer } from './scorers/answer-relevancy-scorer';
// ...
scorers: { weatherScorer, answerRelevancyScorer },
```

### Verified API (from the installed package)

`node_modules/@mastra/evals/dist/scorers/llm/answer-relevancy/index.d.ts`:

```ts
export declare function createAnswerRelevancyScorer({ model, options }: {
  model: MastraModelConfig;                                  // accepts the same "provider/model" string the agent uses
  options?: Record<'uncertaintyWeight' | 'scale', number>;  // optional; sensible DEFAULT_OPTIONS shipped
}): MastraScorer<...>;
```

`MastraModelConfig` (from `@mastra/core/llm`) is the same type `weatherAgent.model` already satisfies,
so `'google/gemini-2.5-flash'` is valid and reuses the existing `GOOGLE_API_KEY` env wiring.

---

## 4. Scope

### In Scope

- ✅ New file `src/mastra/scorers/answer-relevancy-scorer.ts` (named export `answerRelevancyScorer`).
- ✅ Additive registration in `src/mastra/index.ts`.
- ✅ `tech-stack.md` text update (remove the "installed but not yet used" framing for `@mastra/evals`).
- ✅ Verification: `tsc --noEmit`, `mastra build`, optional live Studio/headless invocation.

### Out of Scope

- ❌ Removing or rewriting the heuristic `weatherScorer` (left in place; additive only — optional future
  retirement noted in §5).
- ❌ Adding the other prebuilt scorers (faithfulness, tool-call-accuracy, etc.) — this task ships exactly
  one as the reference.
- ❌ Building an eval *harness*, test datasets, CI scoring, or automated scorer assertions (no test
  runner exists; consistent with the foundation PRD's Out-of-Scope).
- ❌ Any agent / tool / storage / observability changes.

---

## 5. Breaking Changes

**None — fully additive, API stable.** Registration adds a key to the existing `scorers` map without
mutating `weatherScorer` or any other instance entry (CR2 additive-registration). No consumer migration
required.

> *Optional future cleanup (not part of this task):* once `answerRelevancyScorer` is proven, the
> throwaway heuristic `weatherScorer` may be retired in a separate change. Left registered here to keep
> this task strictly additive.

---

## 6. Implementation Plan

> Detailed implementation guide: [task.1.plan.answer-relevancy-scorer.md](task.1.plan.answer-relevancy-scorer.md)

### Phase 1 — Add the prebuilt scorer file (Risk: Low)

Files: `src/mastra/scorers/answer-relevancy-scorer.ts` (new)

- [x] Create the file with a named `answerRelevancyScorer` const from
      `createAnswerRelevancyScorer({ model: 'google/gemini-2.5-flash' })`.
- [x] Import from the subpath `@mastra/evals/scorers/prebuilt` (not the package root).
- [x] Match `source-tree.md` naming (`<domain>-scorer.ts`, kebab-case, named export, extension-less imports).

Dependencies: none.

### Phase 2 — Register additively (Risk: Low)

Files: `src/mastra/index.ts` (modify)

- [x] Import `answerRelevancyScorer`.
- [x] Extend the `scorers` map to `{ weatherScorer, answerRelevancyScorer }` — no other entry touched.

Dependencies: Phase 1.

### Phase 3 — Reconcile docs + verify (Risk: Low)

Files: `docs/architecture/concepts/tech-stack.md` (modify)

- [x] Update the `@mastra/evals` row/note: it is now exercised via `answerRelevancyScorer`
      (`@mastra/evals/scorers/prebuilt`), no longer "installed for its library … not yet used".
- [x] Run `npx tsc --noEmit` (expect exit 0). — exit 0 ✅
- [x] Run `npm run build` (expect "Build successful"). — Build successful ✅
- [x] (Optional, needs `GOOGLE_API_KEY`) `npm run dev`, confirm the scorer is listed in Studio and runs. — booted clean, no scorer errors ✅

Dependencies: Phases 1–2.

---

## 7. Files Summary

**Core Implementation**

1. ✅ `src/mastra/scorers/answer-relevancy-scorer.ts` — new prebuilt scorer (named export).
2. ✅ `src/mastra/index.ts` — additive registration in the `scorers` map.

**Documentation**

3. ✅ `docs/architecture/concepts/tech-stack.md` — `@mastra/evals` now-used note.

**Dependencies**

- ⚪ `package.json` — **no change**; `@mastra/evals@^1.2.4` already installed.

**Deleted**

- _None._

---

## 8. Testing Strategy

> No automated test runner is configured (project-wide constraint inherited from
> `prd.mastra-project-setup`; `npm test` is a stub). Verification is the documented procedure.

**Type-check**

- Scope: the new scorer + registration type-check under strict ESM.
- Command: `npx tsc --noEmit`. Target: exit 0, zero errors.

**Build**

- Scope: the Mastra bundler resolves the new subpath import and bundles the scorer.
- Command: `npm run build`. Target: "Build successful".

**Integration / manual (optional, key-gated)**

- Scope: scorer is discoverable + runnable in Studio against the weather agent.
- Steps: `npm run dev` → Studio `localhost:4111` → confirm `answer-relevancy-scorer` listed; run it on a
  weather-agent response and confirm a 0–1 relevance score with a reason.
- Risk areas: provider key (`GOOGLE_API_KEY`) required for the LLM-judge call.

**Regression**

- Confirm `weatherAgent` and `weatherScorer` still load unchanged after registration (additive check).

---

## 9. Success Criteria

**Functional**

- [ ] `answerRelevancyScorer` is exported and registered on the Mastra instance.
- [ ] `@mastra/evals/scorers/prebuilt` is imported in `src/` (dependency now exercised).
- [ ] `weatherScorer`, `weatherAgent`, storage/observability/editor still load (no regression).

**Performance**

- [ ] N/A — local dev runtime; no throughput/latency target (consistent with foundation PRD).

**Code Quality**

- [ ] `npx tsc --noEmit` exits 0.
- [ ] `npm run build` succeeds.
- [ ] File naming/exports conform to `source-tree.md` (kebab-case `*-scorer.ts`, named export, no
      extension on relative imports, no CommonJS).

**Migration / Docs**

- [ ] `tech-stack.md` reflects `@mastra/evals` as used, not aspirational.
- [ ] (Optional) live Studio invocation confirmed and noted.

---

## 10. Risk Assessment

**LOW RISK**

1. **Subpath import resolution**
   - Risk: `@mastra/evals/scorers/prebuilt` fails to resolve under the bundler.
   - Probability: Low — it is a declared package export (`exports['./scorers/prebuilt']`).
   - Impact: Low — caught immediately by `tsc`/`mastra build`.
   - Mitigation: verify against `node_modules/@mastra/evals/package.json` exports (done); build gate.

2. **Model-string / key mismatch at runtime**
   - Risk: scorer's LLM-judge call fails for lack of `GOOGLE_API_KEY` (or wrong env var).
   - Probability: Low — reuses the agent's working `google/gemini-2.5-flash` + `GOOGLE_API_KEY` path
     (README's "Google key gotcha").
   - Impact: Low — runtime-only; registration/build unaffected; documented in README.
   - Mitigation: reuse the proven model string; key-gated step is optional.

3. **Version drift in `@mastra/evals`**
   - Risk: a future minor renames `createAnswerRelevancyScorer` or its option shape.
   - Probability: Low.
   - Impact: Low — single call site; `tsc` flags it.
   - Mitigation: API verified against the committed install; lockfile is source of truth.

---

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 5 min)**

- Triggers: `tsc`/`build` failure that can't be quickly fixed, or the scorer breaks instance load.
- Steps:
  1. Revert the `scorers` map in `src/mastra/index.ts` to `{ weatherScorer }` and remove the import.
  2. `rm src/mastra/scorers/answer-relevancy-scorer.ts`.
  3. Revert the `tech-stack.md` edit.
  4. `npx tsc --noEmit` to confirm green.
- Validation: instance loads with the prior single-scorer state; build succeeds.

**PARTIAL ROLLBACK**

- Not applicable (single logical change).

**FORWARD FIX**

- When to use: runtime-only issues (e.g. provider key) where build/type-check are green — fix env/model
  string rather than reverting code.

**ROLLBACK TRIGGERS**

- Critical: build or type-check fails; instance won't load in Studio.
- Non-critical: scorer runs but scores look off → tune `options` (`scale`, `uncertaintyWeight`) forward.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate**: ✅ PASS (`task.1.gate.1.answer-relevancy-scorer.yml`)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** all required met — scorer registered, `@mastra/evals/scorers/prebuilt` exercised, no regression, `tsc --noEmit` exit 0, `mastra build` successful, `tech-stack.md` reconciled. (Live scorer execution was explicitly optional.)
- ✅ **PR:** [#41](https://github.com/Gamaroff/syntact/pull/41) → develop
- ⚠️ **Security:** N/A — additive config; no secrets/network surface introduced (reuses `GOOGLE_API_KEY`).
- ⚠️ **Compliance:** N/A — no PII/regulatory surface.
- ✅ **Documentation:** `tech-stack.md` updated.

**Detailed Verification Log:** see `task.1.dod.1.answer-relevancy-scorer.md`.

**Task marked as ACCEPTED on:** 2026-06-04

---

## Next Steps

- Implement via `/develop-task docs/tasks/task.1.answer-relevancy-scorer/task.1.answer-relevancy-scorer.md`
  (or implement directly, then run the verification procedure).
- QA artifacts (when implemented) will be co-located here:
  - QA report: `task.1.qa.1.answer-relevancy-scorer.md`
  - Bug reports (if any): `task.1.bug.[N].[name].md`
  - Quality gate: `task.1.gate.1.answer-relevancy-scorer.yml`

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                             |
|------------------|------------------------------------|
| 2026-06-04 06:00 | Initial GitHub issue created (#40) |
<!-- github-sync-changelog-end -->

