---
id: task.82.plan
title: "Implementation Plan: Easy-to-configure HITL for PRs (reuse pre-finalise gate)"
type: plan
task-ref: task.82.hitl-pr-approval-config.md
---

# Implementation Plan: Easy-to-configure HITL for PRs

> Requirements and success criteria: [task.82.hitl-pr-approval-config.md](task.82.hitl-pr-approval-config.md)

## Overview

Surface the existing `pre-finalise` approval gate (Epic 12/13/14) as a one-flag switch on two drivers
(`scripts/pipeline.ts` interactive + `scripts/e2e/*` dogfood cycle) via a single shared resolver, make
the CLI actually answer the `pre-finalise`/`on-halt` suspends, and stop the dogfood teardown from
auto-closing the PR when a run is gated. No new gate; all changes are additive plumbing.

## Reused seams (do not rebuild)

- `APPROVAL_GATE_NAMES` / `approvalGateEnum` — `src/mastra/pipeline/gates/approval-gates.ts:8,18`
- `suspendForApproval` — `src/mastra/pipeline/gates/approval-gate-step.ts:76`
- `approvalResumeSchema`, `resolveApprovalOutcome`, `ApprovalOutcome` — `src/mastra/pipeline/gates/approval-decision.ts`
- `pre-finalise` gate + PR-comment transport — `src/mastra/pipeline/steps/finalise-step.ts:98-162`
- Pre-finalise payload shape — `src/mastra/pipeline/gates/payloads/pre-finalise-payload.ts`
- Existing `--max-tokens → E2E_LIVE_MAX_TOKENS` env-forwarding pattern — `scripts/e2e/dogfood-cycle.ts:71-72`, consumed at `scripts/e2e/run-e2e-live.ts:154-155`
- Interactive resume entrypoint — `resumeDevelopStoryRun` (`src/mastra/pipeline/workspace/resume-run.ts`)

## Phase-by-Phase Implementation Guide

### Phase 1 — Shared gate-config resolver

**New file:** `src/mastra/pipeline/gates/resolve-approval-gates.ts`

```ts
import { APPROVAL_GATE_NAMES, approvalGateEnum, type ApprovalGate } from './approval-gates';

/**
 * Resolve the opt-in approval gates from an explicit CLI value (e.g. `--gates a,b`), falling back to an
 * env default (`PIPELINE_APPROVAL_GATES`), else none. Trimmed, de-duped, validated against the canonical
 * gate enum; an unknown name throws (fail-loud on misconfig). Empty/absent ⇒ [] (autonomous baseline).
 */
export function resolveApprovalGates(
  explicit?: string,
  env: string | undefined = process.env.PIPELINE_APPROVAL_GATES,
): ApprovalGate[] {
  const raw = (explicit ?? env ?? '').trim();
  if (!raw) return [];
  const seen = new Set<ApprovalGate>();
  for (const tok of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
    const parsed = approvalGateEnum.safeParse(tok);
    if (!parsed.success) {
      throw new Error(
        `Unknown approval gate "${tok}" (expected one of: ${APPROVAL_GATE_NAMES.join(', ')})`,
      );
    }
    seen.add(parsed.data);
  }
  return [...seen];
}
```

**New spec:** `resolve-approval-gates.spec.ts` — strip-types-safe (no `@mastra/core` import; only imports
`approval-gates.ts` which is pure zod). Cases: single/multi/whitespace parse, dedupe, env fallback when
`explicit` undefined, explicit overrides env, empty → `[]`, unknown token throws.

**Wire `scripts/pipeline.ts`** (~line 110, currently `const approvalGates = gatesArg ? gatesArg.split(...) : undefined` — the absent branch yields `undefined`, normalised to `[]` by the run-input schema's `.default([])`):

```ts
import { resolveApprovalGates } from '../src/mastra/pipeline/gates/resolve-approval-gates.ts';
// ...
const approvalGates = resolveApprovalGates(str('gates'));
```

Update the `--gates` help text to note the `PIPELINE_APPROVAL_GATES` env default and list all four gate
names (currently it lists only the two clarification gates).

### Phase 2 — Drive pre-finalise / on-halt in `scripts/pipeline.ts`

The current resume loop only maps `review-clarifications` / `qa-clarifications`. Extend the branch that
inspects `pendingApproval.gate`:

- **`pre-finalise`**: read the pending payload (built by `buildPreFinalisePayload`) — print its DoD summary
  and `prUrl`; prompt `Approve finalise? [y/N]` + optional note. Map to
  `approvalResumeSchema` → `{ decision: 'approve' | 'deny', note? }`. Resume via `resumeDevelopStoryRun`
  with that resumeData.
- **`on-halt`**: prompt `continue / abort / override`, mapped to the same schema's decision values.

Key references:
- `approvalResumeSchema` — `src/mastra/pipeline/gates/approval-decision.ts` (already imported for clarifications? confirm and extend).
- Pending payload field names — read from `gates/payloads/pre-finalise-payload.ts` (`buildPreFinalisePayload`) so the print matches what `finalise-step.ts:115` builds (`dodSummary`, `prUrl`, `resumeLabel`).
- Keep the clarification branches untouched (byte-parity for existing behaviour).

### Phase 3 — Dogfood cycle: gates + keep-open teardown

**`scripts/e2e/dogfood-cycle-core.ts`** — in `parseCycleArgs` (the `switch` around lines 57-88), add:

```ts
case '--gates': {
  opts.gates = requireValue(a, next); i++; break;   // comma list, validated later by resolveApprovalGates
}
case '--keep-branches': {
  opts.keepBranches = true; break;
}
```

Extend the unknown-flag error message to include `--gates <list>` and `--keep-branches`. Add both fields
to the parsed-options type. **Extend `dogfood-cycle-core.spec.ts`**: `--gates pre-finalise` → `gates`
set; `--keep-branches` → flag true; unknown flag still throws (exit 2 preserved).

**`scripts/e2e/dogfood-cycle.ts`** — where it spawns the runner and forwards `E2E_LIVE_MAX_TOKENS` /
`E2E_LIVE_MAX_DURATION_MS` (~lines 70-74), also forward:

```ts
...(opts.gates ? { E2E_LIVE_APPROVAL_GATES: opts.gates } : {}),
...(opts.keepBranches ? { E2E_LIVE_KEEP_BRANCHES: '1' } : {}),
```

**`scripts/e2e/run-e2e-live.ts`:**

1. Pass gates into the run input (~lines 262-296, where `inputData` is assembled before `run.start`):
   ```ts
   import { resolveApprovalGates } from '../../src/mastra/pipeline/gates/resolve-approval-gates.ts';
   // in inputData:
   approvalGates: resolveApprovalGates(undefined, process.env.E2E_LIVE_APPROVAL_GATES),
   ```
2. Handle a suspended terminal state — branch **before** `classifyRunOutcome`/`buildRunReport` (~line 301):
   ```ts
   if (result.status === 'suspended') {
     const pending = result.state?.pendingApproval;
     console.log(`\n⏸  SUSPENDED at gate "${pending?.gate}" — PR left open for review.`);
     console.log(`   PR: ${result.state?.prUrl ?? '(none)'}`);
     console.log(`   Resume interactively: npm run pipeline -- --kind ${config.kind} --file <ref> --gates ${process.env.E2E_LIVE_APPROVAL_GATES}`);
     return CYCLE_EXIT_SUSPENDED; // new = 4; runner returns it, teardown skipped below
   }
   ```
3. Gate teardown — `teardownDogfood` is called at line 351 in the `finally`. Add a keep-open guard:
   ```ts
   function shouldKeepBranches(result?: RunResult): boolean {
     return result?.status === 'suspended' || Boolean(process.env.E2E_LIVE_KEEP_BRANCHES);
   }
   // in teardownDogfood (or at its call site): skip the deleteRemoteBranch loop when shouldKeepBranches(result).
   // Keep resetDogfoodDocsFixtures — it is local clone hygiene, harmless with an open PR.
   ```
   Note the `finally` currently calls `teardownDogfood(result?.state, config)` — thread `result` (not just
   `result.state`) or read the env directly inside so the guard can see the suspended status.

4. Exit-code plumbing: define `CYCLE_EXIT_SUSPENDED = 4`, document it, and make the cycle orchestrator
   treat `4` as a non-failure terminal (worst-exit-code-wins for `--kind all` should rank `4` below `1`
   — a suspended run is not a regression). Confirm the `.then((code) => process.exit(code))` tail at
   `run-e2e-live.ts:360` propagates it.

### Phase 4 — Docs

**`docs/runbooks/live-e2e-dogfood-run.md`:**
- Quick-reference: add `--gates <list>` and `--keep-branches` rows; note `PIPELINE_APPROVAL_GATES`
  (interactive) and `E2E_LIVE_APPROVAL_GATES` / `E2E_LIVE_KEEP_BRANCHES` (cycle) envs.
- Add exit `4 = suspended / awaiting approval` to the exit-code list (Step 3 + the `CYCLE_EXIT` bullet at line 72-74).
- Contradiction already fixed in the working tree: lines 39 + 147–149 now consistently say the PR
  **auto-closes** on an accepted autonomous run, and lines 150–151 forward-reference this task's keep-open
  path. Remaining work: promote that forward-reference to a documented, implemented option — *autonomous
  runs tear the branch down (PR auto-closes); a `--gates`/`--keep-branches` run leaves the PR open for
  review.*

## Key Patterns and References

- Flag parsing convention: inline `switch` in a spec-pinned `parse*Args` core, unknown → thrown → exit 2 (`dogfood-cycle-core.ts:57-88`).
- Cross-process settings via `E2E_LIVE_*` env forwarding (`dogfood-cycle.ts:70-74` → `run-e2e-live.ts:154-155`).
- Strip-types test constraint: keep the new resolver spec free of `@mastra/core` imports so `npm test` runs it (memory: test-runner-strip-types-constraints).
- Gate activation is pure (`gatesForStage`) — no runtime coupling added.

## Testing Approach

- `src/mastra/pipeline/gates/resolve-approval-gates.spec.ts` — pure unit, runs under the strip-types `npm test` runner.
- `scripts/e2e/dogfood-cycle-core.spec.ts` — extend existing spec for the two new flags + unknown-flag rejection.
- Manual/live: the two integration flows in the task doc's Testing Strategy (interactive approve+deny; dogfood pause-and-leave-open with PR verified OPEN on the pulls page); autonomous parity run; existing `pre-finalise-gate.harness.ts`.
