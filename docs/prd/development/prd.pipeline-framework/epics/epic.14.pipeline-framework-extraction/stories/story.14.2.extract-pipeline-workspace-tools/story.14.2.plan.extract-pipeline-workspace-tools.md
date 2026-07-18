---
id: story.14.2.plan
title: "Implementation Plan: Extract pipeline/workspace + pipeline/tools"
type: plan
story-ref: story.14.2.extract-pipeline-workspace-tools.md
---

# Implementation Plan: Extract `pipeline/workspace` + `pipeline/tools` (move-only)

> Requirements and acceptance criteria: [story.14.2.extract-pipeline-workspace-tools.md](story.14.2.extract-pipeline-workspace-tools.md)

## Overview

A pure relocation: `git mv` 25 files into two new directories (`src/mastra/pipeline/workspace/`,
`src/mastra/pipeline/tools/`), then re-path ~43 consumer files. The diff should contain **only** file
renames and `import` path-string edits — no logic, no symbol, no assertion changes. `tsc --noEmit` and
the unedited test suite are the byte-equivalence proof.

**Recommended execution order:** workspace first (Task 1) → tools (Task 2) → consumers (Task 3) →
verify (Task 4/5). Move with `git mv` so history follows the file. After each subsystem, run
`tsc --noEmit` to catch a bad `../` depth before it compounds.

## Task-by-Task Implementation Guide

### Task 1: Move the workspace lifecycle → `pipeline/workspace/`

**Files to move** (`git mv src/mastra/workspace/develop-story/<f> src/mastra/pipeline/workspace/<f>`):

```
provision.ts            provision.spec.ts
sandbox.ts              sandbox.spec.ts
re-materialize.ts       re-materialize.spec.ts
resume-readiness.ts     resume-readiness.spec.ts
resume-run.ts           (no spec — covered by harness + tsc)
cleanup.ts              cleanup.spec.ts
workspace.ts            (no spec — typed Workspace verified by tsc)
file-edit-tools.harness.ts
resume-run.harness.ts
resume-gate.harness.ts
```

**Special-case move** — `bug-report.harness.ts` goes to `tools/develop-story/` (beside `bug-report.ts`,
its subject, which is out of scope):

```
git mv src/mastra/workspace/develop-story/bug-report.harness.ts src/mastra/tools/develop-story/bug-report.harness.ts
```

**Intra-set imports (unchanged `./` form — both ends moved):** `resume-run.ts:5-9` keeps
`./re-materialize`, `./sandbox`, `./provision`, `./resume-readiness`.

**Then delete the empty dir:**

```
rmdir src/mastra/workspace/develop-story    # must be empty; if not, a file was missed
```

**Relative-import-free invariant:** provision/sandbox/re-materialize/resume-readiness/cleanup keep
their node-builtins-only runtime imports; do not introduce a new `./` runtime import during the move.

### Task 2: Move the six generic tool families → `pipeline/tools/`

**Files to move** (`git mv src/mastra/tools/develop-story/<f> src/mastra/pipeline/tools/<f>`):

```
run-command-tool.ts
file-edit-tools.ts
file-edit-ops.ts          file-edit-ops.spec.ts
file-edit-tracking.ts     file-edit-tracking.spec.ts
workspace-path-guard.ts   workspace-path-guard.spec.ts
run-tests-tool.ts
run-tests.ts              run-tests.spec.ts
repo-root.ts              repo-root.spec.ts
commit.ts                 commit.spec.ts
commit-push-tool.ts
branch.ts                 branch.spec.ts
branch-tool.ts
```

**Tool / pure-helper split — keep the `./` wrapper→helper edges (both ends move together):**

| Wrapper (`createTool`) | imports helper | path after move |
|------------------------|----------------|-----------------|
| `commit-push-tool.ts` | `commit.ts` | `./commit` (unchanged) |
| `branch-tool.ts` | `branch.ts` | `./branch` (unchanged) |
| `run-tests-tool.ts` | `run-tests.ts` | `./run-tests` (unchanged) |
| `file-edit-tools.ts` | `file-edit-ops`, `file-edit-tracking`, `workspace-path-guard` | `./…` (unchanged) |
| `file-edit-ops.ts` | `workspace-path-guard` | `./workspace-path-guard` (unchanged) |

**Cross-set edge that re-paths (sandbox moved to `pipeline/workspace/`):**

- `run-command-tool.ts` and `run-tests-tool.ts` import `runRepoCommand` — change
  `from '../../workspace/develop-story/sandbox'` → `from '../workspace/sandbox'`.

**Leave in place** (`tools/develop-story/`): `auth/`, `tracker/`, and `dev-record*`, `story-edit*`,
`story-status*`, `bug-report*`, `implementation-report*`, `gate-file*`, `qa-cycle*`, `plan-freshness*`,
`always-load-context*`, `artifacts*`.

### Task 3: Re-path the consumers

**3a. Tool-object importers (~19 — steps + agents).** Replace
`from '.../tools/develop-story/<moved-tool>'` with the `pipeline/tools/` equivalent. Files:

```
workflows/develop-story/steps/: create-branch-step, commit-step, create-pr-step, provision-step,
  bind-sandbox-step, develop-step, develop-loop-body-step, review-story-step, resolve-story-step,
  qa-story-step, qa-fix-step, qa-loop-body-step, finalise-step, resume-detector-gate-step
agents/develop-story/: develop-agent, qa-fix-agent, qa-story-agent
workspace harnesses (now under pipeline/workspace/): file-edit-tools.harness, bug-report.harness (now in tools/)
```

From `workflows/develop-story/steps/` (3 deep under `src/mastra`) the path is
`../../../pipeline/tools/<tool>`; from `agents/develop-story/` (2 deep) it is
`../../pipeline/tools/<tool>`. Confirm depth per file — `tsc --noEmit` is the check.

**3b. Workspace-lifecycle importers (~16).** Replace `.../workspace/develop-story/<sub>` with
`pipeline/workspace/<sub>`:

```
workflows/develop-story/develop-story-workflow.ts
workflows/develop-story/steps/: provision-step, bind-sandbox-step, rematerialize-gate-step,
  develop-loop-body-step, qa-loop-body-step
workflows/develop-story/*.harness.ts: pre-finalise-gate, approval-gate-step, on-halt-gate-step,
  qa-clarifications-gate, approval-transport, deny-teardown, resume-represent, review-clarifications-gate
```

**3c. The 8 story-flavoured tools importing `repo-root`.** Replace `./repo-root` with
`../../pipeline/tools/repo-root`:

```
dev-record-tool, story-edit-tool, story-status-tool, qa-cycle-tool, gate-file-tool,
plan-freshness-tool, always-load-context-tool, artifact-verification-tool
```

(Direction is descriptor-layer → generic-layer — correct, not a violation.)

> ⚠️ `dev-record-tool.ts:4` imports `repo-root` **with a `.ts` extension** (`./repo-root.ts`) — the
> others use the bare `./repo-root`. Preserve the extension on its re-path →
> `../../pipeline/tools/repo-root.ts`. `tsc` will not flag a missing `.ts`, but the strip-types runner
> can, so keep it verbatim.

**3d. Transitional outbound seams — path-only, do NOT move the target:**

| File (now under `pipeline/workspace/`) | Old import | New import |
|----------------------------------------|------------|------------|
| `provision.ts:7` | `../../tools/develop-story/auth/git-auth` | `../../tools/develop-story/auth/git-auth` (type-only — recompute `../` depth) |
| `resume-run.ts:8` | `../../tools/develop-story/auth/git-auth` | recompute depth → `../../tools/develop-story/auth/git-auth` |
| `resume-run.ts:9` | `../../tools/develop-story/auth/secret-backend` | recompute depth |
| `resume-run.ts:11` | `../../workflows/develop-story/state` | recompute depth (type-only) |
| `cleanup.ts:13` | `../../tools/develop-story/implementation-report.ts` | recompute depth — **keep `.ts`** |

> Note: both `workspace/develop-story/` and `pipeline/workspace/` are 2 directories deep under
> `src/mastra/`, so the `../../` prefix to reach `tools/`, `workflows/` is **unchanged** in depth — but
> verify each, since a typo here only surfaces at `tsc`/test time.

### Task 4 & 5: Verify

```
npx tsc --noEmit                 # canary for any missed/incorrect path or dropped .ts ext
npm test                          # 56 specs + 12 harnesses, assertions unedited
git grep -n "workspace/develop-story/"   # expect ZERO hits (dir gone, no shim)
git diff --stat                   # expect only renames (R) + import-line edits
```

## Key Patterns and References

- **`git mv`, not copy+delete** — preserves blame/history across the move (matters for a 25-file
  relocation reviewers will scrutinise).
- **Tool/pure-helper split (ADR 0001 inv 2)** — every `*-tool.ts` is a thin `createTool` wrapper over a
  type-strip-safe pure helper; the pair always co-locates. [src/mastra/tools/develop-story/commit-push-tool.ts ↔ commit.ts]
- **Relative-import-free spec modules** — `sandbox.ts:13-14` documents the discipline; provision,
  re-materialize, resume-readiness, commit, branch follow it. The move preserves it for free.
- **FR6 path guard** — `workspace-path-guard.ts` (`isWritableRepoPath`) is imported by `file-edit-ops.ts`;
  both move together so the edge is unchanged. [workspace-path-guard.ts:44]
- **Provider seam** — `sandbox.ts:26-47` reads `SYNTACT_SANDBOX_PROVIDER`; behaviour is location-
  independent.

## Testing Approach

- **No new tests** beyond what moves. The proof is *unedited* assertions passing at the new path.
- Run order: `tsc --noEmit` after Task 1, after Task 2, after each sub-step of Task 3 — fail fast on a
  bad `../` depth.
- **Harnesses to watch:** `file-edit-tools.harness.ts` (FR6 + `contained:true`), `resume-run.harness.ts`,
  `resume-gate.harness.ts`, plus `commit.spec.ts` (re-entry semantics, IV3).
- **Final grep gate:** `git grep "workspace/develop-story/"` and `git grep "tools/develop-story/\(commit\|branch\|run-tests\|run-command\|file-edit\|repo-root\|workspace-path-guard\)"`
  must return zero non-historical hits — the no-shim / fully-re-pathed proof for AC3.
