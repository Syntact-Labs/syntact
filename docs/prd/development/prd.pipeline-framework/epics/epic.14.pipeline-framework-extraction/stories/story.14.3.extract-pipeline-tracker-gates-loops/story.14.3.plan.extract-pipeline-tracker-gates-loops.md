---
id: story.14.3.plan
title: "Implementation Plan: Extract pipeline/tracker + pipeline/gates + pipeline/loops"
type: plan
story-ref: story.14.3.extract-pipeline-tracker-gates-loops.md
---

# Implementation Plan: Extract `pipeline/tracker` + `pipeline/gates` + `pipeline/loops`

> Requirements and acceptance criteria: [story.14.3.extract-pipeline-tracker-gates-loops.md](story.14.3.extract-pipeline-tracker-gates-loops.md)

## Overview

A move-only relocation of three generic subsystems into the `src/mastra/pipeline/` layer (created in
14.1, extended in 14.2). Three `git mv` batches (tracker+auth, gates, loops), then a re-path sweep of
~25 consumers, then `npm test` + `tsc --noEmit`. The diff must contain **only** renames and `import`
path strings — no symbol, type, or logic change. Use `git mv` (not delete+create) so the rename is
visible and history follows the file.

**Recommended commit shape:** one logical move per task (tracker, gates, loops) followed by the
consumer re-path sweep, or a single squashed move-only PR. Either way, run `tsc --noEmit` after each
batch — it is the fastest way to localise a wrong `../` depth.

## Pre-flight

```bash
# Confirm 14.1 + 14.2 landed (their dirs exist) and the working tree is clean.
ls src/mastra/pipeline/state src/mastra/pipeline/workspace src/mastra/pipeline/tools
git status --porcelain        # expect empty
mkdir -p src/mastra/pipeline/tracker/auth src/mastra/pipeline/gates src/mastra/pipeline/loops
```

> **If 14.2 is NOT yet merged** (the `pipeline/workspace/` dir is absent), the three
> `pipeline/workspace/` consumer re-paths in Task 4 instead target the *current*
> `src/mastra/workspace/develop-story/` files (`provision.ts`, `re-materialize.ts`, `resume-run.ts`).
> The auth move itself is unaffected; only the importer paths differ. Confirm the actual location
> before editing.

## Task-by-Task Implementation Guide

### Task 1: Move tracker + auth → `pipeline/tracker/`

**Files to move (git mv):**

```bash
# tracker seam → pipeline/tracker/  (preserve .ts extensions on the move; intra-dir ./ imports stay valid)
git mv src/mastra/tools/develop-story/tracker/tracker-adapter.ts            src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/github-adapter.ts            src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/github-adapter.spec.ts       src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/github-factory.ts            src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/jira-adapter.ts              src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts         src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/jira-factory.ts              src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/bitbucket-adapter.ts         src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/bitbucket-adapter.spec.ts    src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/bitbucket-factory.ts         src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/resolve-tracker.ts           src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/resolve-tracker.spec.ts      src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/tracker-hooks.ts             src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/tracker-hooks.spec.ts        src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/publish-tracker-adapter.ts   src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/publish-tracker-adapter.spec.ts src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/with-retry.ts                src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/with-retry.spec.ts           src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/creds.ts                     src/mastra/pipeline/tracker/
git mv src/mastra/tools/develop-story/tracker/creds.spec.ts                src/mastra/pipeline/tracker/

# credential family → pipeline/tracker/auth/  (no outbound imports — self-contained, safe move)
git mv src/mastra/tools/develop-story/auth/git-auth.ts            src/mastra/pipeline/tracker/auth/
git mv src/mastra/tools/develop-story/auth/git-auth.spec.ts       src/mastra/pipeline/tracker/auth/
git mv src/mastra/tools/develop-story/auth/secret-backend.ts      src/mastra/pipeline/tracker/auth/
git mv src/mastra/tools/develop-story/auth/secret-backend.spec.ts src/mastra/pipeline/tracker/auth/

rmdir src/mastra/tools/develop-story/tracker src/mastra/tools/develop-story/auth   # must be empty; no shim
```

**Imports INSIDE the moved set — leave unchanged** (every target moved too):
- `resolve-tracker.ts:15` → `./creds.ts`; `:21` → `./tracker-adapter`
- `publish-tracker-adapter.ts:15` → `./resolve-tracker.ts`; `:21` → `./tracker-adapter`
- `tracker-hooks.ts:15` → `./with-retry.ts`; `:16` → `./resolve-tracker.ts`; `:17` → `./tracker-adapter`

There are **no outbound** imports from any tracker or auth file → `pipeline/tracker/` has a clean
boundary (the only inbound dependency is from consumers, handled in Task 4).

### Task 2: Move the gate machinery → `pipeline/gates/`

```bash
git mv src/mastra/workflows/develop-story/approval-gates.ts             src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-gates.spec.ts        src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-decision.ts          src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-decision.spec.ts     src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/on-halt-decision.ts           src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/on-halt-decision.spec.ts      src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-gate-step.ts         src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/on-halt-gate-step.ts          src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-transport.ts         src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-transport.spec.ts    src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/steps/resume-gate-decision.ts      src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts src/mastra/pipeline/gates/
# moving harnesses (primary subject is the moved machinery)
git mv src/mastra/workflows/develop-story/approval-gate-step.harness.ts  src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/on-halt-gate-step.harness.ts   src/mastra/pipeline/gates/
git mv src/mastra/workflows/develop-story/approval-transport.harness.ts  src/mastra/pipeline/gates/
```

**DO NOT move** (Scope Partition — stay in `workflows/develop-story/`):
- `qa-clarifications-payload.ts`, `review-clarifications-payload.ts` (import qa/review agent types)
- `pre-finalise-gate.harness.ts`, `review-clarifications-gate.harness.ts`,
  `qa-clarifications-gate.harness.ts` (drive staying steps)

**Imports INSIDE the moved gate set — leave unchanged** (targets moved together):
- `approval-gate-step.ts:8` → `./approval-decision`
- `on-halt-gate-step.ts:2-4` → `./approval-gates`, `./approval-decision`, `./on-halt-decision`
- `approval-transport.ts:1` → `./approval-decision`

**Transitional outbound seams to re-path (inside the moved files):**
- `approval-gate-step.ts:1` → `./state` becomes `../../workflows/develop-story/state` (type-only)
- `on-halt-gate-step.ts:1` → `./state` becomes `../../workflows/develop-story/state` (type-only)
- `resume-gate-decision.ts:6` → `../../../tools/develop-story/artifacts` becomes
  `../../tools/develop-story/artifacts` (type-only — note depth change from `steps/` 4-deep to gates 2-deep)
- `approval-transport.ts` + the 2 moving harnesses reference `tracker-hooks` → re-path to
  `../tracker/tracker-hooks` (intra-`pipeline/`, gate→tracker — fine)

### Task 3: Move the loop guards → `pipeline/loops/`

```bash
git mv src/mastra/workflows/develop-story/steps/develop-loop-check.ts       src/mastra/pipeline/loops/
git mv src/mastra/workflows/develop-story/steps/develop-loop-check.spec.ts  src/mastra/pipeline/loops/
git mv src/mastra/workflows/develop-story/steps/qa-loop-check.ts            src/mastra/pipeline/loops/
git mv src/mastra/workflows/develop-story/steps/qa-loop-check.spec.ts       src/mastra/pipeline/loops/
git mv src/mastra/agents/develop-story/loop-audit-agent.ts                  src/mastra/pipeline/loops/
```

**DO NOT move** (Scope Partition): `develop-loop-body-step.ts`, `qa-loop-body-step.ts`, the `.dountil`
wiring in `develop-story-workflow.ts`.

**Transitional outbound seams to re-path (inside the moved files):**
- `develop-loop-check.ts:6` → `../../../tools/develop-story/story-status.ts` becomes
  `../../tools/develop-story/story-status.ts` (runtime — **keep the `.ts` extension**)
- `qa-loop-check.ts` → imports nothing; no change
- `loop-audit-agent.ts:2` → `../model-config` becomes `../../agents/develop-story/model-config` (runtime)
- `loop-audit-agent.ts:6` → `./analysis-outputs` becomes `../../agents/develop-story/analysis-outputs` (runtime)

### Task 4: Re-path the cross-directory consumers

Run a grep-driven sweep. The authoritative checks:

```bash
git grep -nE "tools/develop-story/(tracker|auth)/"   # tracker/auth importers
git grep -nE "(approval-gates|approval-decision|on-halt-decision|approval-gate-step|on-halt-gate-step|approval-transport|resume-gate-decision)" -- 'src/mastra/**' | grep -v 'src/mastra/pipeline/gates/'
git grep -nE "(develop-loop-check|qa-loop-check|loop-audit-agent)" -- 'src/mastra/**' | grep -v 'src/mastra/pipeline/loops/'
```

**Tracker / auth consumers → `pipeline/tracker/…` (and `pipeline/tracker/auth/…`):**

| File | Imports | New path |
|------|---------|----------|
| `workflows/develop-story/steps/resolve-tracker-step.ts` | github/jira/bitbucket factories, `publish-tracker-adapter`, `resolveSecret` | `../../../pipeline/tracker/...` + `…/auth/secret-backend` |
| `workflows/develop-story/steps/resolve-credentials-step.ts` | `resolveSecret`, `resolveGitAuth`, `resolveTrackerToken` | `…/pipeline/tracker/auth/{secret-backend,git-auth}` + `…/pipeline/tracker/creds` |
| `workflows/develop-story/steps/create-branch-step.ts` | tracker-hooks | `../../../pipeline/tracker/tracker-hooks` |
| `workflows/develop-story/steps/create-pr-step.ts` | tracker-hooks, auth | `…/pipeline/tracker/...` |
| `workflows/develop-story/steps/commit-step.ts` | tracker-hooks, auth | `…/pipeline/tracker/...` |
| `workflows/develop-story/steps/finalise-step.ts` | tracker-hooks | `…/pipeline/tracker/tracker-hooks` |
| `workflows/develop-story/steps/rematerialize-gate-step.ts` | auth | `…/pipeline/tracker/auth/...` |
| `workflows/develop-story/steps/qa-loop-body-step.ts` | `GitCredential` type from `auth/git-auth` | `…/pipeline/tracker/auth/git-auth` (type-only) |
| `pipeline/workspace/provision.ts` (14.2) | `GitCredential` type | `../tracker/auth/git-auth` (type-only) |
| `pipeline/workspace/re-materialize.ts` (14.2) | `GitCredential` type | `../tracker/auth/git-auth` (type-only) |
| `pipeline/workspace/resume-run.ts` (14.2) | `resolveGitAuth`, `resolveSecret` (runtime) | `../tracker/auth/{git-auth,secret-backend}` |

> `tracker-poll-agent.ts` is **not** a tracker consumer (imports only `model-config` +
> `analysis-outputs`) — leave it untouched.

**Gate consumers → `pipeline/gates/…`:**

| File | Imports |
|------|---------|
| `workflows/develop-story/steps/review-story-step.ts` | `gatesForStage`, `suspendForApproval`, `appendApprovalLog` |
| `workflows/develop-story/steps/finalise-step.ts` | `gatesForStage`, `suspendForApproval`, `approvalResumeSchema`, `ApprovalOutcome`, `renderApprovalRequestComment`, `renderApprovalDecisionRows` |
| `workflows/develop-story/steps/qa-loop-body-step.ts` | `gatesForStage`, `suspendForApproval`, `appendApprovalLog`, `suspendOnHalt`, `onHaltResumeSchema` |
| `workflows/develop-story/steps/develop-loop-body-step.ts` | `suspendOnHalt`, `onHaltResumeSchema` |
| `workflows/develop-story/qa-clarifications-payload.ts` (stays) | `approvalResumeSchema` → `../../pipeline/gates/approval-decision.ts` |
| `workflows/develop-story/review-clarifications-payload.ts` (stays) | `approvalResumeSchema` → `../../pipeline/gates/approval-decision.ts` |
| staying harnesses: `deny-teardown.harness.ts`, `resume-represent.harness.ts`, `pre-finalise-gate.harness.ts`, `review-clarifications-gate.harness.ts`, `qa-clarifications-gate.harness.ts` | gate machinery → moved paths |

> Also check whoever wires `resume-gate-decision` (resume-gate / resume-detector wiring) and re-path it.

**Loop consumers → `pipeline/loops/…`:**

| File | Imports |
|------|---------|
| `workflows/develop-story/develop-story-workflow.ts:24,27` | `shouldExitDevelopLoop`, `shouldExitQaLoop` |
| `workflows/develop-story/steps/develop-loop-body-step.ts:19,21` | `loopAuditAgent` + `loopAuditOutputSchema`, `MAX_ITER` |
| `workflows/develop-story/steps/qa-loop-body-step.ts:26` | `MAX_QA_CYCLES`, `isQaGateExit` |
| `src/mastra/index.ts:16` | `loopAuditAgent` → `./pipeline/loops/loop-audit-agent` (path-only; registered set unchanged) |

### Tasks 5 & 6: Verify + gate

```bash
npm test                 # 56 specs + 12 harnesses — assertions UNEDITED
npx tsc --noEmit         # clean — the canary for wrong ../ depth / dropped .ts / missing module

# Prove no stale path and no shim:
git grep -nE "tools/develop-story/(tracker|auth)/"                 # expect: no hits
git grep -n  "agents/develop-story/loop-audit-agent"              # expect: only pipeline/loops/ self-refs
git grep -nE "workflows/develop-story/(approval-gates|approval-decision|on-halt-decision|approval-gate-step|on-halt-gate-step|approval-transport)" \
  -- 'src/mastra/**' | grep -v 'src/mastra/pipeline/gates/'        # expect: no hits
ls src/mastra/tools/develop-story/tracker src/mastra/tools/develop-story/auth 2>&1   # expect: no such directory
```

## Key Patterns and References

- **Direct precedent: Story 14.2** (`story.14.2.plan.extract-pipeline-workspace-tools.md`) — same
  move-only mechanics, `git mv` discipline, transitional-seam table, and `../`-depth caution. This
  story is the sibling that picks up the `auth/` + `tracker/` it deferred.
- **ADR 0001** — tracker writes deterministic-step-only (inv 2); upsert idempotency is behaviour, not
  location (inv 4); engine owns the loop/gate lifecycle (inv 1). Nothing here changes those.
- **Strip-types constraint** (project memory `test-runner-strip-types-constraints`) — preserve `.ts`
  extensions on runtime relative imports; keep pure helpers relative-import-free. The moved files
  already comply; the only risk is dropping an extension or miscounting `../` during re-path.
- **`.dountil` operator** — loop composition stays in the workflow graph; only the pure exit
  predicates + caps move (`shouldExitDevelopLoop`, `shouldExitQaLoop`, `MAX_ITER`, `MAX_QA_CYCLES`).

## Testing Approach

- **No new tests, no edited assertions.** The proof is the existing 56 specs + 12 harnesses passing
  with only import strings changed. A relocated-but-rewritten test could mask drift — touch nothing
  below the import block.
- **Strip-types spec loading:** the moved tracker pure helpers + `qa-loop-check.ts` are
  relative-import-free; `resolve-tracker`/`tracker-hooks`/`publish-tracker-adapter` keep `.ts` on their
  intra-dir runtime imports; `develop-loop-check` keeps `.ts` on `story-status`. Verify each moved spec
  still loads.
- **Harness coverage of the move:** the 3 moving gate harnesses exercise suspend/resume from
  `pipeline/gates/`; the 5 staying gate/teardown/resume harnesses exercise the same machinery at its
  new path (proving the cross-layer re-path is correct). Tracker adapter behaviour is proven by the 8
  tracker specs + the transport harness.
- **Typecheck after each batch** — run `tsc --noEmit` after Task 1, Task 2, Task 3 to localise depth
  errors before the full sweep.
