---
id: task.4.plan
title: "Implementation Plan: Documentation truth pass"
type: plan
task-ref: task.4.docs-truth-pass.md
---

# Implementation Plan: Documentation truth pass

> Requirements and success criteria: [task.4.docs-truth-pass.md](task.4.docs-truth-pass.md)

## Overview

Five independent, mechanical edits in one PR. No agent logic, no state schema, no new specs. The
only runtime change is conditional registration of the reference (weather) agent/scorer. Read the
source-of-truth (epic frontmatter, grep results) before each edit — do **not** copy statuses from the
review summary table blindly.

## Phase-by-Phase Implementation Guide

### Phase 1 — Documentation truth (F4, F5)

#### F4 — `docs/development/epic-registry.md`

The registry table is at lines 19–33. Reconcile each Status cell against the **frontmatter `status:`**
of the epic's own file (verified 2026-06-13):

| Epic | File (read its frontmatter `status:`) | Set Status cell to |
| --- | --- | --- |
| 1 | `docs/prd/platform/prd.mastra-project-setup/epics/epic.1.mastra-runtime-foundation/epic.1.mastra-runtime-foundation.md` | `✅ Complete` |
| 2 | `.../epic.2.composite-storage/epic.2.composite-storage.md` | `✅ Complete` |
| 3 | `.../epic.3.observability-and-logging/epic.3.observability-and-logging.md` | `✅ Complete` |
| 4 | `.../epic.4.memory-evals-editor/epic.4.memory-evals-editor.md` | `✅ Complete` |
| 5 | `.../epic.5.docs-reconciliation-and-verification/epic.5.docs-reconciliation-and-verification.md` | `✅ Complete` |
| 6 | `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/...` | `✅ Complete` *(registry currently `🔄 In Progress`)* |
| 7 | `.../epic.7.deterministic-tool-layer/epic.7.deterministic-tool-layer.md` | `✅ Complete` *(frontmatter `✅ Done` → normalise; registry currently `📋 Planned`)* |
| 8 | `.../epic.8.tracker-integration-adapter/...` | `✅ Complete` *(frontmatter `✅ Done` → normalise; registry currently `📋 Planned`)* |
| 9 | `.../epic.9.functional-agents/epic.9.functional-agents.md` | `✅ Complete` |
| 10 | `.../epic.10.control-flow-and-loops/epic.10.control-flow-and-loops.md` | `✅ Complete` |
| 11 | `.../epic.11.resume-durability-and-observability/epic.11.resume-durability-and-observability.md` | `✅ Complete` |
| 12 | `.../epic.12.workflow-foundation-and-state-model/epic.12.workflow-foundation-and-state-model.md` | `✅ Complete` *(registry currently `🔄 In Progress`)* |
| 13 | `.../epic.13.supervised-execution-and-approvals/epic.13.supervised-execution-and-approvals.md` | `✅ Complete` |
| 14 | `docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/...` | `📋 Planned` *(already correct — verify only)* |
| 15 | `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/...` | `📋 Planned` *(already correct — verify only)* |

> Re-verified against live frontmatter on 2026-06-14: epics 1–13 are **all done** (1–6, 9–13 =
> `✅ Complete`; 7, 8 = `✅ Done`). **No epic is In Progress.** Normalise the `✅ Done` glyph (epics
> 7, 8) to `✅ Complete` in the registry for column consistency — the epic-file `Done`/`Complete`
> divergence is a separate future cleanup. Epics 14, 15 are correctly `📋 Planned`. Still: **open each
> file's frontmatter and use whatever it says** (it may have drifted again) and match the registry's
> existing glyph convention.

One-shot helper to confirm before editing:
```bash
for f in docs/prd/**/epics/epic.*/epic.*.md; do
  printf '%s: ' "$f"; grep -m1 '^status:' "$f"
done
```

#### F5 — `AGENTS.md` + `README.md`

`AGENTS.md` lines 28–29 currently read:
```markdown
> There is no automated test suite — `npm test` is a stub. Verification is by running the procedure
> above plus a content/`git status` review.
```
Replace with the truth (the script is `node --experimental-strip-types --test "src/**/*.spec.ts"`):
```markdown
> Run `npm test` (the strip-types `node --test` runner over `src/**/*.spec.ts` — 56 spec files) before
> opening a PR, alongside the runtime procedure above and a content/`git status` review.
```
Then add `npm test` to the pre-PR sequence at `AGENTS.md:24` (currently
`npm install → npx tsc --noEmit → npm run build → npm run dev → invoke the example agent`) — insert
`→ npm test` after `npx tsc --noEmit`.

`README.md` "Verify the runtime (repeatable procedure)" (heading near line 19): add a step running
`npm test` (expect all specs green) before/after the Studio smoke test. Keep the README the single
source of truth for the procedure (AGENTS.md links to it).

### Phase 2 — Dead-code & comment hygiene (F6, F8-comment)

#### F6 — delete orphan steps

Re-verify zero importers, then delete:
```bash
grep -rn "develop-step\|qa-story-step\|qa-fix-step" src --include='*.ts' | grep -v 'loop-body'
# expect: only the comment reference in develop-loop-body-step.ts:48 ("like develop-step.ts")
git rm src/mastra/workflows/develop-story/steps/develop-step.ts \
       src/mastra/workflows/develop-story/steps/qa-story-step.ts \
       src/mastra/workflows/develop-story/steps/qa-fix-step.ts
```
- No `.spec.ts` exists for any of the three (confirmed) — nothing else to delete.
- After deletion, fix the dangling prose reference in `develop-loop-body-step.ts:48`
  (`* State-driven (reads/writes via state + setState, like develop-step.ts)`) — either drop the
  "like develop-step.ts" clause or reword to "like the prior state-driven steps", so the comment
  doesn't point at a deleted file.

#### F8-comment — `src/mastra/agents/model-config.ts`

Lines 3–5 currently:
```ts
/**
 * Shared model configuration for all functional agents (`weatherAgent` + the three develop-story
 * agents: `reviewAgent`, `developAgent`, `qaStoryAgent`).
```
Replace the parenthetical with the truth — the chain is shared by all functional pipeline agents
(~13 develop-story agents: review, develop, qaStory, qaFix, finalise, commit, surfaceMap, loopAudit,
testTriage, traceabilityMapper, trackerPoll, resumeDetector, prBodySummariser) plus the gated
reference `weatherAgent`. Suggested:
```ts
/**
 * Shared model configuration for all functional pipeline agents — the ~13 develop-story agents
 * (review, develop, qaStory, qaFix, finalise, commit, and the analysis nodes: surfaceMap, loopAudit,
 * testTriage, traceabilityMapper, trackerPoll, resumeDetector, prBodySummariser) plus the
 * dev-flag-gated reference `weatherAgent`. Changing this chain affects every one of them.
```
> Comment-only. Do **not** change the `agentModelConfig` array or introduce per-role tiers — that is
> task.8 (F8-models), explicitly out of scope here.

### Phase 3 — Reference-agent gating (F9)

#### `src/mastra/index.ts`

Imports stay (lines 8, 23). Change the registration. Current:
```ts
export const mastra = new Mastra({
  agents: {
    weatherAgent,
    reviewAgent,
    // …pipeline agents…
  },
  workflows: { developStoryWorkflow },
  scorers: { weatherScorer, answerRelevancyScorer },
  // …
```
Target (gate `weatherAgent` + `weatherScorer`; keep `answerRelevancyScorer` unconditional):
```ts
// Reference template artifacts (Mastra starter). Off by default; set ENABLE_REFERENCE_AGENTS=1 to
// expose the weather smoke test in Studio. answerRelevancyScorer (task.1) stays always-registered.
const referenceAgents = process.env.ENABLE_REFERENCE_AGENTS ? { weatherAgent } : {};
const referenceScorers = process.env.ENABLE_REFERENCE_AGENTS ? { weatherScorer } : {};

export const mastra = new Mastra({
  agents: {
    ...referenceAgents,
    reviewAgent,
    // …pipeline agents unchanged…
  },
  workflows: { developStoryWorkflow },
  scorers: { ...referenceScorers, answerRelevancyScorer },
  // …
```
- Preserves the "register additively" convention — no existing pipeline registration is touched.
- Update the composition-root comment block (lines 26–28) to mention the reference-agent flag.
- **Note on `answerRelevancyScorer`:** it is scoped to the weather agent. Kept always-registered per
  the user's chosen shape; in default mode it has no live consumer (harmless — the root `scorers`
  registry is a catalogue). If a future task wants it gated too, that's a one-line follow-up.

#### `README.md`

The smoke-test section uses `weatherAgent` in ~7 places (lines 5–6, 14, 29, 34–40, 46, 51). Add a
one-line precondition at the top of the verification procedure:
```markdown
> The weather agent is a reference template, off by default. To run the smoke test below, start the
> server with `ENABLE_REFERENCE_AGENTS=1 npm run dev` (otherwise `GET /api/agents` lists only the
> pipeline agents).
```
Do not rewrite the whole section — just gate it with the precondition and adjust the `npm run dev`
invocation in the procedure to include the env var.

### Phase 4 — Verify

```bash
npx tsc --noEmit                       # clean — orphan deletion + gating must type-check
npm test                               # same pass count as HEAD (no specs removed)
npm run dev                            # GET /api/agents → no weather-agent
ENABLE_REFERENCE_AGENTS=1 npm run dev  # weather-agent present; README smoke test passes
grep -rn "weatherAgent\|weather-agent\|weatherScorer" src docs README.md AGENTS.md  # all intentional
```

## Key Patterns and References

- **Additive registration discipline** — `AGENTS.md:35` ("Register additively … never alter or remove
  existing registrations"). The spread-then-list pattern keeps pipeline agents untouched.
- **Source of truth for F4** is the epic file frontmatter, not any summary table. Read each file.
- **Match-ceremony-to-risk** (remediation plan §Execution Guide): this is the canonical low-risk pass
  — lite-mode pipeline or direct `Edit` + `/commit-changes` are both appropriate.
- **Scope discipline:** F8 splits into F8-comment (here) and F8-models (task.8). Touch only the comment.

## Testing Approach

No new specs. The proof is: existing suite stays green (`npm test`), types stay clean
(`tsc --noEmit`), and the two-mode `npm run dev` smoke (flag off → weather absent; flag on → weather
present). Regression guard: grep shows every surviving weather reference is intentional and nothing
imports the deleted steps.
</content>
