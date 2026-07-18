# Bug Report: Stage-8 commit message misdescribes the finalisation commit as "implement functionality"

**Task**: [task.53.dogfood-docs-format-gate-e2e-proof.md](./task.53.dogfood-docs-format-gate-e2e-proof.md)
**Bug ID**: TASK-53-BUG-3
**Severity**: LOW
**Priority**: P3
**Found By**: Dogfood proof run (developTaskWorkflow → syntact-dogfood task.1, PR #12)
**Date Found**: 2026-06-28
**Status**: Fixed
**Date Fixed**: 2026-06-29

## Description

The pipeline produced two commits on PR #12:

| # | Headline | Contents |
|---|----------|----------|
| 1 | `feat: implement Task 1: eslint prettier config` | the actual implementation (eslint.config.js, .prettierrc.json, .prettierignore, package.json, ci.yml) |
| 2 | `feat(task-1): implement task.1 functionality` | the **finalisation** artifacts: `task.1.dod.1.*.md`, `task.1.gate.1.qa-task.yml`, `task.1.implementation.1.md`, task-doc status promotion |

Commit 2 is the Stage-8 (`commit-step`) finalisation commit, but its message —
`implement task.1 functionality` — describes implementation work. It does **not** implement
functionality; the functionality landed in commit 1. Commit 2 records DoD/QA/finalisation
artifacts. The message is generic filler that semantically mislabels the commit.

## Root Cause

`src/mastra/pipeline/steps/commit-step.ts` invokes the commit-message agent with no context
about what is staged or that this is a finalisation commit:

```ts
const commit = await generateStructured(
  () => commitAgent.generate(
    `Compose the final Conventional-Commit message for ${workItemDisplay.messageRef}.`,
    { requestContext, structuredOutput: jsonStructuredOutput(commitOutputSchema) },
  ),
  'commit/commitMessageAgent',
  { schema: commitOutputSchema, requestContext },
);
```

The prompt carries only a work-item ref — no staged-diff summary and no signal that Stage 8
commits finalisation artifacts (DoD doc, QA gate, implementation report, status promotion). With
nothing to anchor on, the agent defaults to a generic "implement … functionality" header.

## Impact

- Cosmetic / observability only — git history reads inaccurately. A reviewer scanning commits
  sees two "implement" commits and cannot tell the second is the finalisation/DoD commit.
- No functional effect; the commit passes `validateConventionalCommit` (it is well-formed, just
  semantically wrong).

## Expected Behavior

The Stage-8 commit message should reflect that it records finalisation/DoD/QA artifacts and
status promotion — e.g. `chore(task-1): finalise task.1 — DoD, QA gate, implementation record`
or `docs(task-1): record task.1 finalisation artifacts`.

## Recommendation

Give the commit agent the context it needs to describe the actual change:
- Pass a staged-diff summary (file list / change types) into the prompt, **or**
- Pass an explicit `stage: 'finalise'` hint so the agent biases toward a `chore`/`docs`
  finalisation header instead of `feat: implement`.

Lowest-risk option: prepend a one-line prompt hint when `commit-step` runs after finalise
(e.g. "This commit records finalisation artifacts — DoD, QA gate, implementation report, and
status promotion — not new functionality.").

## Resolution

Root cause was deeper than "no finalisation hint": `commit-step.ts` sent the agent a **bare work-item
ref** (`Compose the final Conventional-Commit message for task.1.`) while the Commit Agent's own
instructions promise the prompt "supplies … a list of modified/added/deleted files and a summary of
their purposes." With no change set to infer from, the agent fell back to the generic
`feat: implement … functionality`.

Fixed by combining both recommended options — real change set **and** a terminal-commit hint — rather
than hardcoding a `docs` type (which would mislabel a Stage-8 commit that happens to also carry source):

- **`src/mastra/pipeline/tools/commit.ts`** — two new pure, type-strip-safe helpers:
  - `buildCommitPrompt({ messageRef, changedPaths })` composes a prompt that names the work item,
    states this is the terminal commit recording finalisation artifacts (DoD checklist, QA gate,
    implementation report, status promotion), explicitly discourages `feat: implement … functionality`,
    and enumerates the changed files so the agent infers the type from them (all-`.md`/`.yml` ⇒
    `docs`/`chore`). Degrades to the bare ref when the change set is empty.
  - `listChangedPaths({ workingDir })` reads `git status --porcelain` (read-only) and returns
    clone-relative changed paths (renames normalised to the new path).
- **`src/mastra/pipeline/steps/commit-step.ts`** — `workingDir` resolution moved above the agent call;
  the step now reads `listChangedPaths` **before** staging (so the working-tree finalisation artifacts
  are in the set) and passes `buildCommitPrompt(...)` to the commit agent instead of the bare ref.
  Best-effort: an empty list degrades to the prior behaviour.

**Out of scope (intentionally):** the prompt grounds the agent in the *file list*, not a full diff
summary — sufficient for type inference (the reported failure) without a heavier `git diff` read.

**Verification:** `tsc --noEmit` clean; `commit.spec.ts` 45/45 (4 new tests: terminal/finalisation
framing, file enumeration, empty-set degradation, and `listChangedPaths` over a real temp repo
including a normalised rename + untracked artifact).
