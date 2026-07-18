---
id: task.128.plan
title: "Implementation Plan: Remote-mutation + credential step unit tests"
type: plan
task-ref: task.128.remote-mutation-step-unit-tests.md
---

# Implementation Plan: Remote-mutation + credential step unit tests

> Requirements and success criteria: [task.128.remote-mutation-step-unit-tests.md](task.128.remote-mutation-step-unit-tests.md)

## Overview

Add co-located specs for the git side-effect step wrappers + credential/workspace steps, targeting the wrapper's
own logic and error paths, reusing existing tool-spec fakes.

## Phase-by-Phase Implementation Guide

### Phase 1: Git side-effect steps

**Files:** `commit-step.spec.ts`, `create-branch-step.spec.ts`, `create-pr-step.spec.ts` (co-located in `pipeline/steps/`).

- Reuse the fakes from `pipeline/tools/commit.spec.ts` / `branch.spec.ts` / `pr-title.spec.ts` to stub the
  underlying tools/git client.
- Assert the wrapper logic: commit scoping/allowlist + empty-diff safeguard (tasks 18/42/91/114 territory),
  branch/base resolution, PR title/body assembly, and error propagation to the step return/terminal.

### Phase 2: Credential + workspace steps

**Files:** `resolve-credentials-step.spec.ts` + `workspace/steps/*.spec.ts`.

- Assert `CRED_<REF>_*` resolution via the `secret-backend.ts` transform, missing-cred handling, and — important
  for staging — that no token value is echoed in the return or logs (scrub coverage, cross-check `scrub.ts`).

### Phase 3: Edge coverage

- Add the negative paths (missing token, push rejection, empty diff) and confirm task.126 coverage rises for
  these files.

## Key Patterns and References

- `src/mastra/pipeline/tools/{commit,branch,pr-title}.spec.ts` — the fakes + assertions to reuse.
- `src/mastra/pipeline/tracker/auth/secret-backend.ts` — the `CRED_<REF>_*` transform under test.
- `src/mastra/pipeline/scrub.ts` — the scrubbing the credential spec must prove.
- Test-runner strip-types constraints — extract a helper if a step won't load under `--experimental-strip-types`.

## Testing Approach

- Fast `npm test` tier, mocked clients, happy + error + security (scrub) paths per step.
