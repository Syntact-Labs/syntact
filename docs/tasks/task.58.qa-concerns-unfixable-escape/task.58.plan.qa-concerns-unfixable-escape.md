---
id: task.58.plan
title: "Implementation Plan: QA loop escape for non-actionable CONCERNS"
type: plan
task-ref: task.58.qa-concerns-unfixable-escape.md
---

# Implementation Plan: QA loop escape for a non-actionable CONCERNS

> Requirements and success criteria: [task.58.qa-concerns-unfixable-escape.md](task.58.qa-concerns-unfixable-escape.md)

## Overview

Add a pure predicate that classifies a judge `CONCERNS` verdict as **actionable** (has a dev-owned /
≥medium issue → route to qa-fix as today) vs **non-actionable** (all advisory/low → cannot be fixed by
qa-fix), then route the non-actionable case to a deterministic, legible terminal instead of the generic
`qa-empty-diff` "unfixable" HALT. The exact terminal (auto-resolve vs distinct-reason block) is the
Phase-1 decision.

## Phase 1 — Decide the policy

Recommended default: **Option B (distinct legible terminal)** as the floor, optionally layered with
**Option A (severity-floored auto-waive)** only if the floor can be made provably safe.

Rationale for leading with B: it is the lowest-risk change that fixes the *legibility* half of the
problem immediately and composes with the already-shipped PR-297 runner reconciliation (a new
`terminalReason` is named automatically once added to `NON_ACCEPT_TERMINAL_REASONS`). A can be added on
top once the actionability predicate is trusted in real runs.

**Define "non-actionable CONCERNS":**
- `gate.gate === 'CONCERNS'`, AND
- every `top_issues[i].severity` is `low` (no `medium`/`high`), AND
- no issue is dev-owned in a way qa-fix can act on (`suggested_owner` heuristic / no `suggested_action`
  that maps to a code edit), AND
- all deterministic gates this cycle were PASS/SKIP (no Static/Test/Lint/Format signal).

Record the chosen option + the exact predicate definition here before Phase 2.

> **Decision (recorded at implementation, 2026-06-30): Option B chosen.** Distinct legible terminal
> `concerns-unfixable`; Option A (severity-floored auto-waive) DEFERRED — `acceptByGate`/`finalise-output.ts`
> left untouched to keep the task.43/52 acceptance contract surface minimal. **Implementation finding:** the
> spine runs `finaliseStep` unconditionally after the QA loop, and its non-accept branch overwrote
> `terminalReason` with `non-acceptance` (PR #297 header confirms this was the observed terminal). So Option
> B required ONE additional, conservative touch beyond this plan's "B = no finalise change" assumption:
> `finalise-step.ts`'s non-accept branch now PRESERVES a pre-existing `concerns-unfixable` reason instead of
> flattening it. Acceptance is unchanged (still not accepted, still `bail()`, exit 1) — only the terminal
> label is preserved. This is distinct from Option A's `acceptByGate` change (which would have ACCEPTED the
> gate); it does not.

## Phase 2 — Predicate + routing

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-check.ts` — add `isNonActionableConcerns(gate)` (pure, no
  `@mastra/core` import, strip-types-testable like the existing `isQaGateExit`).
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — consult the predicate at the post-judge decision
  (right after `gate = out.gate`, before `writeStoryStatusInProgress` + the qa-fix call) so a
  non-actionable CONCERNS never enters qa-fix and never reaches the generic Step-8b HALT.

**Exact changes (Option B path):**
- In `qa-loop-check.ts` — the predicate must encode the **full** definition above, not just the
  severity floor. The pure predicate covers the two gate-intrinsic conditions (all-low + no dev-owned
  action); the third condition ("all deterministic gates PASS/SKIP this cycle") is **enforced at the
  call site** in `qa-loop-body-step.ts`, because deterministic-gate state lives in the loop body, not in
  the gate object:
  ```ts
  export function isNonActionableConcerns(gate: {
    gate: string;
    top_issues: readonly {
      severity: string;
      suggested_owner?: string | null;
      suggested_action?: string | null;
    }[];
  }): boolean {
    if (gate.gate !== 'CONCERNS') return false;
    // Non-actionable ⇔ every issue is low-severity AND none is dev-owned in a way
    // qa-fix can act on (no dev `suggested_owner`, no code-edit `suggested_action`).
    // Empty top_issues ⇒ non-actionable (every() on [] is true — pinned decision, see truth table).
    return gate.top_issues.every(
      (i) =>
        i.severity === 'low' &&
        !isDevOwned(i.suggested_owner) &&
        !mapsToCodeEdit(i.suggested_action),
    );
  }
  ```
  where `isDevOwned` / `mapsToCodeEdit` are small pure helpers in the same file (mirror the
  `prioritizeIssues` owner/action conventions already used by qa-fix). This keeps the predicate
  consistent with Success Criterion *"a CONCERNS with any medium/high **or dev-owned** issue still routes
  to qa-fix"* — the earlier severity-only sketch did not, and would have mis-classified a low-severity
  but dev-owned issue as non-actionable.
- In `qa-loop-body-step.ts`, after `gate = out.gate;` (and after the task.40 code-review blocking
  append that may push issues / flip to FAIL), branch:
  ```ts
  // Third condition from the definition — "all deterministic gates PASS/SKIP this cycle" — is
  // guarded HERE (not in the pure predicate): a Static/Test/Lint/Format FAIL this cycle already
  // routed to qa-fix above and never reaches this branch, so reaching here implies the gates were
  // clean. Assert it explicitly to be robust against future re-ordering.
  if (isNonActionableConcerns(gate) && !hadDeterministicGateFailThisCycle) {
    persistGateOnce(cycleNum); // keep the gate artifact on disk for finalise/audit
    return (await onHaltAt(
      'qa-concerns-unfixable',
      `## QA — Cycle ${cycleNum}: advisory CONCERNS with no fixable issue — ${gate.top_issues.length} low-severity note(s)`,
      gate.gate,
    )) as never;
  }
  ```
  Note: `onHaltAt` hardcodes `terminalReason: 'halt'` **only in the `r.kind === 'halt'` (gate-inactive /
  autonomous) branch (~L487)** — the proceed/teardown branches do not set it. The target scenario here
  *is* the autonomous no-gate path, so thread an optional `terminalReason` arg (default `'halt'`)
  specifically into that L482–488 branch and pass `'concerns-unfixable'`; do not assume every halt exit
  carries the reason.

**If Option A is also chosen:** in `finalise-output.ts` `acceptByGate`, accept a CONCERNS gate flagged
non-actionable by synthesising an attributed `WAIVED` (reason: "advisory CONCERNS, all low-severity, no
dev-owned action — auto-waived by QA loop") so the existing PASS/WAIVED accept path is reused unchanged.
Prefer this over a brand-new accept branch (keeps the task.43/52 contract surface minimal).

**Terminal-reason plumbing (Option B/C):**
- `src/mastra/pipeline/state/pipeline-state.ts` — add `'concerns-unfixable'` to the `terminalReason`
  enum.
- `src/mastra/pipeline/agents/run-outcome.ts` — add `'concerns-unfixable'` to
  `NON_ACCEPT_TERMINAL_REASONS` and give it a friendly phrase in `classifyRunOutcome` (e.g. "the QA
  judge raised only advisory concerns it could not auto-resolve").
- **Dual-declaration drift guard:** the set of terminal reasons lives in **two independent
  declarations** — the `z.enum([...])` literal in `pipeline-state.ts` and `NON_ACCEPT_TERMINAL_REASONS`
  (whose `TerminalReason` type is derived) in `run-outcome.ts`. There is no single shared source, so the
  new value must be added in **both**, and that is the one place an omission would slip through silently.
  Add a small sync assertion (a spec that asserts every `NON_ACCEPT_TERMINAL_REASONS` member — plus
  `'completed'` — is a valid member of the `pipeline-state.ts` `terminalReason` enum, and vice-versa) so
  a future divergence fails a test rather than leaking to runtime.

## Key Patterns and References

- `isQaGateExit` / `MAX_QA_CYCLES` in `qa-loop-check.ts` — the existing pure exit-predicate pattern to
  mirror (no `@mastra/core`, co-located spec).
- `onHaltAt` in `qa-loop-body-step.ts` (~L449) — the single HALT delegation point; extend it with an
  optional `terminalReason` rather than adding a parallel path.
- `acceptByGate` / `evaluateAcceptance` in `finalise-output.ts` — gate-authoritative acceptance
  (task.43/52); reuse the WAIVED leg for Option A.
- `run-outcome.ts` (`NON_ACCEPT_TERMINAL_REASONS`, shipped in PR #297) — the central runner mapping a
  new reason must join.
- `develop-task-fullspine.harness.ts` — the descriptor-stubbed full-spine net; add a scenario whose
  stubbed `qa` agent returns a low-only CONCERNS.

## Testing Approach

- **`qa-loop-check.spec.ts`:** truth table for `isNonActionableConcerns` —
  - `true`: CONCERNS + all-low + no dev-owned/code-edit action.
  - `true` (pinned decision): CONCERNS + **empty** `top_issues` (`every()` on `[]` is `true`) — an
    advisory CONCERNS with nothing to act on is non-actionable; the empty-issues row is an explicit
    asserted case, not an incidental side-effect.
  - `false`: CONCERNS + any `medium`/`high` issue; CONCERNS + any low-but-**dev-owned**/code-edit issue;
    and any `PASS`/`FAIL`/`WAIVED` gate.
- **`run-outcome.spec.ts`:** `concerns-unfixable` demotes a Mastra success to exit 1 with its phrase.
- **Terminal-reason sync assertion:** assert the two declarations agree — every
  `NON_ACCEPT_TERMINAL_REASONS` member (plus `'completed'`) is accepted by the `pipeline-state.ts`
  `terminalReason` enum and vice-versa — so adding `'concerns-unfixable'` to only one file fails a test.
- **Fullspine harness:** stub `qa` → low-only CONCERNS ⇒ run terminates with `terminalReason:
  'concerns-unfixable'` (Option B) or `accepted=true` via synthetic WAIVED (Option A); stub a
  medium/high CONCERNS ⇒ qa-fix still runs (regression guard).
- **Regression:** existing PASS/WAIVED/FAIL harness scenarios byte-unchanged.
