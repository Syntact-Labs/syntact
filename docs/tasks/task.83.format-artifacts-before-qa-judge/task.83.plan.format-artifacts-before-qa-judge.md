---
id: task.83.plan
title: "Implementation Plan: Format generated doc artifacts before the QA judge"
type: plan
task-ref: task.83.format-artifacts-before-qa-judge.md
---

# Implementation Plan: Format generated doc artifacts before the QA judge

> Requirements and success criteria: [task.83.format-artifacts-before-qa-judge.md](task.83.format-artifacts-before-qa-judge.md)

## Overview

Reuse the existing task.51 `formatGeneratedArtifacts` seam, but invoke it in the QA loop **before** the
pre-judge deterministic gates and the LLM judge — not after, as it is today (~line 1487). Then ensure a
residual format-only CONCERNS on a pipeline-generated artifact is not classified `concerns-unfixable`. No
new formatter, no schema/contract change.

## Key evidence (verified 2026-07-07)

- 5/5 DeepSeek `dogfood-task1` runs (syntact-dogfood PRs #36–40): identical finding, `concerns-unfixable`,
  `qaCycleCount:1`. Archived at `.e2e/archive/live/dogfood-task1/2026-07-07T05-*.report.json`.
- Google `gemini-2.5-pro` run 2026-07-06 (PR #33): gate `FAIL`, non-acceptance — same artifact.
- All on `frameworkSha 4d21b0c` (already contains task.80 + task.81).
- QA finding (verbatim, PR #36): *"npm run format:check fails on pipeline-generated …
  task.1.implementation.1.md, which was committed unformatted. The .prettierignore correctly gates
  pipeline artifacts (Mode A) … but the artifact itself was not formatted before commit."*

## Phase-by-Phase Implementation Guide

### Phase 1: Reproduce deterministically

**Files:**
- `src/mastra/pipeline/loops/qa-loop-body-step.harness.ts` — add a scenario. This co-located harness is the
  existing Task-26 pre-judge-gate vehicle and the correct home for this test. Do NOT add a `.spec.ts`:
  `qa-loop-body-step.ts` imports `@mastra/core/workflows`, which does not load under `npm test`'s
  `--experimental-strip-types` runner (the harness header documents this). Run via `npm run harness`.

**Approach:**
- Drive a work-item whose impl report gains unformatted appended rows during the qa-loop, with a resolvable
  `format:check` + `format` script in the injected sandbox runner.
- Assert the pre-fix behaviour: judge observes the unformatted report → CONCERNS → terminal
  `concerns-unfixable`, `qaCycleCount:1`. Lock the regression before touching the loop.

### Phase 2: Pre-judge format pass

**File:** `src/mastra/pipeline/loops/qa-loop-body-step.ts`

**Current call site (too late):** ~line 1487, after the judge (~1113):

```ts
await formatGeneratedArtifacts({
  workItemDirAbs: /* work-item dir */,
  workingDir:     /* repo root */,
  run:            sandbox ? (cmd, args) => runRepoCommand(sandbox, cmd, args) : null,
});
```

**Change:** hoist an identical call to run **before** the Task-26 pre-judge deterministic gate block
(~line 643) — i.e. right after the cycle's stage-transition append and before Static/Test/Lint/Format
gates and the judge evaluate the tree. Mirror the exact guard/no-op shape used at
`finalise-step.ts:241`, `commit-step.ts:199`, `create-pr-step.ts:172`:

```ts
// task.83 — format the pipeline's OWN generated artifacts (work-item dir) BEFORE the deterministic
// gates + LLM judge run format:check, so the judge never sees an unformatted impl report. Reuses the
// task.51 seam; best-effort / no-op without a sandbox or detected formatter. Sibling of the task.81
// finalise-time pass (finalise-step.ts) — same race, earlier point in the loop.
const qaSandbox = requestContext.get('sandbox') as WorkspaceSandbox | undefined;
await formatGeneratedArtifacts({
  workItemDirAbs: path.dirname(workItemFileAbs),
  workingDir:     repoRoot(requestContext),
  run:            qaSandbox ? (cmd, args) => runRepoCommand(qaSandbox, cmd, args) : null,
});
```

**Keep the original ~1487 call.** It is not a general late pass — it is the task.51 (F1) qa-fix
**pre-commit** format pass (scoped with `stageChanges`), which runs only on the qa-fix path to keep a
whole-tree format gate green before the qa-fix commit. It is functionally distinct from the new pre-judge
pass; the pre-judge pass is additive. On an already-clean tree the ~1487 call is a cheap no-op.

### Phase 3: Make a format-only CONCERNS non-terminal

**File:** `src/mastra/pipeline/loops/qa-loop-body-step.ts` (+ the classification helper feeding
`terminalReason: 'concerns-unfixable'`).

**Goal:** after Phase 2 the judge should no longer raise the finding at all (the report is clean), so the
common case is solved by ordering alone. Add belt-and-braces so a *residual* generated-artifact format
finding is not terminal:
- Restrict any leniency to generated-artifact paths via `isGeneratedArtifact(name)` from
  `workspace/format-artifacts.ts` — consumer-source format failures stay terminal exactly as today.
- Prefer "the deterministic Format Gate / task.51 pass remediated it → re-evaluate" over "give up at cycle 1".

**Update** the Phase 1 harness assertion to now expect `accepted` / gate PASS.

### Phase 4: Docs + live verification

- `docs/runbooks/live-e2e-dogfood-run.md` — update the acceptance-path narrative only if it references the
  old `concerns-unfixable` task-path failure.
- Live check (manual, real tokens): `npm run e2e:live -- --kind task` under Config A (DeepSeek) and
  Config B (Google). Expect `accepted:true`.

## Key Patterns and References

- **task.51 seam** — `src/mastra/pipeline/workspace/format-artifacts.ts`
  (`formatGeneratedArtifacts`, `isGeneratedArtifact`, `detectFormatter`). Strip-safe; command execution is
  injected as a `run` callback. Reuse verbatim.
- **Existing call sites** — `create-pr-step.ts:172`, `commit-step.ts:199`, `finalise-step.ts:241`,
  `qa-loop-body-step.ts:1487`. Copy the guard/no-op idiom.
- **task.81 finalise fix** — `finalise-step.ts` ~231–248 documents the identical append-then-format race
  and its fix; this task is the QA-loop analogue.
- **Format Gate** — `qa-loop-body-step.ts` ~844–936 and `gates/format-gate.ts`. Note it intentionally
  **excludes the work-item dir** (~914) from `format:write`, which is why the task.51 seam (work-item-dir
  scoped) is the right tool here — do not widen the Format Gate.
- **Mode A** — `.prettierignore` re-includes artifact globs (task.53) so they ARE checked; keep it.

## Testing Approach

- **Step harness:** `qa-loop-body-step.harness.ts` (NOT a `.spec.ts` — see Phase 1) — assert
  (a) `formatGeneratedArtifacts` invoked before the judge, (b) a generated-artifact-only format CONCERNS is
  remediated, not `concerns-unfixable`, (c) a consumer-source format failure remains terminal.
- **Deterministic reproduce → accept:** a scenario in the same harness, zero live tokens. Run via
  `npm run harness`.
- **Live:** `npm run e2e:live -- --kind task` (both configs) — the real acceptance proof; not part of CI.
- **Regression guard:** an already-clean run is byte-identical (no-op pass); Format-Gate consumer-source
  behaviour unchanged.
