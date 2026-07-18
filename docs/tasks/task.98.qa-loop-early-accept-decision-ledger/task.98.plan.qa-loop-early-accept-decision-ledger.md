---
id: task.98.plan
title: "Implementation Plan: QA-loop early-accept hysteresis + cross-cycle decision ledger"
type: plan
task-ref: task.98.qa-loop-early-accept-decision-ledger.md
---

# Implementation Plan: QA-loop early-accept + decision ledger

> Requirements and success criteria: [task.98.qa-loop-early-accept-decision-ledger.md](task.98.qa-loop-early-accept-decision-ledger.md)

## Overview

Two additive changes to the shared QA loop: a pure early-accept predicate wired in as a new Step 5a
exit, and a bounded per-cycle decision ledger persisted in pipeline state and rendered into the judge
preamble on cycle ≥ 2. All line references verified against `develop` @ `9434dba`.

## Phase-by-Phase Implementation Guide

### Phase 1 — Pure predicate (`qa-loop-check.ts`)

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-check.ts` — add predicate after `isQaGateExit` (ends L52)
- `src/mastra/pipeline/loops/qa-loop-check.spec.ts` — unit tests

**Exact changes:**

```ts
/**
 * Pure early-accept predicate (task.98): `true` when the gate is `PASS` and EVERY top_issue is
 * `severity: 'low'` — i.e. the judge accepted the tree and left only advisory polish. Distinct from
 * `isQaGateExit` (PASS + ZERO issues): this fires on PASS + non-empty-all-low. Routing such a gate
 * to qa-fix is what produced the trigger-run churn (dogfood 2026-07-10 run3, syntact-dogfood PR #67:
 * cycle-1 PASS/score-100 with two LOW "acceptable as-is" findings → 4 more cycles, ~1.54M tokens).
 * Blocking signals CANNOT reach here: high-confidence CR findings drive gate='FAIL' at the call site
 * before this check, and deterministic Static/Test/Lint/Format failures never yield PASS.
 * Missing/unknown severity is treated as NOT low (conservative). MUST remain side-effect-free.
 * [Source: task.98 Phase 1]
 */
export function isQaGateEarlyAccept(gate: {
  gate: string;
  top_issues: readonly { severity: string }[];
}): boolean {
  if (gate.gate !== 'PASS') return false;
  if (gate.top_issues.length === 0) return false; // that is isQaGateExit's exit, not early-accept
  return gate.top_issues.every((i) => i.severity === 'low');
}
```

Tests mirror the existing spec's fixture style. Include literal replays of the four archived
trigger-run gates (copy `top_issues` severity shapes from the gate YAMLs preserved in
syntact-dogfood PR #67 commits `ebcdddd1`/`3b0de078`/`0fd7ece3`/`dc4b232b`):
gate.1 (2×low, PASS) → true · gate.2 (CONCERNS) → false · gate.3 (1×low, PASS) → true ·
gate.4 (FAIL, mediums) → false · PASS+empty → false · PASS+[low,medium] → false ·
PASS+[{severity:''}] → false.

### Phase 2 — Step 5a exit wiring + escape hatch (`qa-loop-body-step.ts`)

**Files to modify:**
- `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- `src/mastra/pipeline/state/pipeline-state.ts` — add run-level `qaEarlyAccept` optional boolean
  (mirroring `codeReviewBlocking` at L292); this is the field the Step-5a snippet reads as
  `state.qaEarlyAccept ?? true`. Full `code_review_blocking` mirror (review.1 Q2), not frontmatter-only.

**Anchor points (verified @ 9434dba):**
- Step 5 `isQaGateExit` exit: L1354–1370 — the new Step 5a goes IMMEDIATELY after this block
- CR blocking (drives `gate.gate='FAIL'` on high-confidence bugs): L1219–1232 — runs BEFORE Step 5/5a,
  so early-accept cannot swallow a blocking CR finding
- Escape-hatch precedent: `resolveCodeReviewPolicy` / `readCodeReviewBlockingFrontmatter` at L1212–1215

**Exact changes:**

1. Resolve the override near the CR policy resolution (~L1212), same sourcing precedence
   (dod-json beats frontmatter; run-level default `true`):

```ts
const qaEarlyAccept = resolveQaEarlyAcceptPolicy(state.workItemDod, {
  runLevelDefault: state.qaEarlyAccept ?? true,
  frontmatter: readQaEarlyAcceptFrontmatter(storyText), // `qa_early_accept: false`
});
```

(Implement the two helpers alongside — and shaped like — `resolveCodeReviewPolicy` /
`readCodeReviewBlockingFrontmatter`; reuse their parsing utilities rather than re-implementing.)

2. Step 5a, immediately after the Step 5 return (after L1370), duplicating Step 5's exit shape:

```ts
// ── Step 5a (task.98) — early-accept: PASS + all-low residuals → accepted, residuals advisory ──
// The judge accepted the tree (PASS); every residual top_issue is severity:'low' polish. Routing
// that to qa-fix produced the trigger-run churn (PR #67: 4 extra cycles after a score-100 PASS,
// including a fix-authored regression). Exit as accepted; record residuals as advisory. Blocking
// CR findings already drove gate='FAIL' above and can never reach here (task.40/50 unchanged).
// Escape hatch: `qa_early_accept: false` (per-doc) restores strict PASS+zero-issue semantics.
if (qaEarlyAccept.enabled && isQaGateEarlyAccept(gate)) {
  persistGateOnce(cycleNum);
  appendQaCycleLog(reportPath, cycleNum, gate.gate, gate.top_issues.length, 'early-accept');
  await setState({
    ...resolved,
    qaCycleCount: cycleNum,
    qaHalted: true,
    lastQaGate: gate.gate,
    // Distinct reason (review.1 O2): a PASS gate makes isNonActionableConcerns→false, so
    // distilGateReason would emit the plain PASS reason and erase the early-accept distinction.
    // Use a dedicated terminal reason so run-outcome.ts/finalise names the cause.
    terminalGateReason: 'early-accept-low-residuals',
    ...withStageEvent(resolved, 'qa-loop-body', {
      detail: `gate=${gate.gate} cycle=${cycleNum} early-accept residualLow=${gate.top_issues.length}`,
      tokensTotal: readRunTokenUsage(requestContext).totalTokens,
    }),
  });
  return { qaCycleCount: cycleNum, qaHalted: true, lastQaGate: gate.gate };
}
```

Notes:
- `appendQaCycleLog`'s outcome parameter currently takes `'exit' | 'continue'` (signature L206) —
  extend its type with `'early-accept'` AND update the `historyRow` ternary at L212
  (`action === 'exit' ? 'exit' : 'fix applied'`) so an early-accept renders distinctly rather than as
  "fix applied" (review.1 O1). Used at L1356/L1391.
- Do NOT add a `resumeData === undefined` guard: Step 5 itself runs on resume (a granted waiver exits
  through it), and Step 5a must mirror Step 5 exactly. The task.83 Step-5b escape's first-pass-only
  guard is about re-evaluation, not exit — different semantics, do not copy it.
- The advisory residuals are already persisted inside the gate file via `persistGateOnce` (top_issues
  are part of the gate YAML); the `early-accept` cycle-log line + stage-event detail make the
  disposition legible in the report. No new artifact type.

### Phase 3 — Decision ledger

**Files to modify:**
- `src/mastra/pipeline/state/pipeline-state.ts` — schema field (precedent: `priorQaFixFilesModified` L298)
- `src/mastra/pipeline/loops/qa-loop-body-step.ts` — append on continue paths; render in preamble

**Exact changes:**

1. State schema (optional, additive — resume-compatible):

```ts
/** task.98 — bounded per-cycle QA adjudication history rendered into the cycle-≥2 judge preamble. */
qaDecisionLedger: z
  .array(
    z.object({
      cycle: z.number(),
      gate: z.string(),
      issues: z.array(
        z.object({
          id: z.string(),
          severity: z.string(),
          finding: z.string(),          // truncated at write time (LEDGER_FINDING_MAX ≈ 240 chars)
          suggested_action: z.string(), // truncated at write time (LEDGER_ACTION_MAX ≈ 160 chars)
        }),
      ).max(8),
      fixDisposition: z.string(),        // e.g. "qa-fix modified src/App.tsx,src/setupTests.ts; bug.1 filed"
    }),
  )
  .optional(),
```

2. Append an entry on EVERY path that continues the loop (there are three: the task.83 Step-5b
   re-eval continue at ~L1391–1407, the Step-6 fall-through into qa-fix, and the Step-12 continue
   after qa-fix commits — the Step-12 entry is the one that knows `qaFixFilesModified`, so write the
   ledger entry there with the real disposition; for the Step-5b continue use
   `fixDisposition: 'no qa-fix (format re-eval)'`). Truncate `finding`/`suggested_action` at write
   time — never store unbounded judge prose in state.

3. Render into the existing preamble builder (L1099–1146), prepended alongside the code-review
   context block (precedent at L1146):

```ts
if (cycleNum > 1 && (state.qaDecisionLedger?.length ?? 0) > 0) {
  qaStoryPromptPreamble = `${renderDecisionLedger(state.qaDecisionLedger)}\n\n${qaStoryPromptPreamble}`;
}
```

`renderDecisionLedger` emits a compact block:

```
## Prior QA adjudications (decision ledger — cycles 1..N-1)
You have adjudicated this work item before. The entries below are SETTLED decisions:
- Do NOT re-open an aspect that a prior cycle adjudicated unless the LATEST qa-fix diff touched it.
- If you believe a prior cycle's directive was wrong, report it as a single advisory `conflict`
  finding naming the contradicted cycle — do NOT issue a reversing dev-actionable directive.
- The latest diff itself is fully in scope: NEW defects introduced by the most recent fix must be
  reported exactly as normal (severity per evidence).

Cycle 1 — PASS: TEST-1 (low) "…" → action "…" | fix: modified src/App.test.tsx,src/App.tsx
Cycle 2 — CONCERNS: REL-1 (medium) "…" → action "…" | fix: modified src/App.tsx; bug.1 filed
```

The instruction wording above is the core deliverable of this phase — it encodes: (a) settled-unless-
touched, (b) reversal ⇒ conflict-not-directive, (c) latest diff fully in scope (prevents the
rubber-stamping risk R2).

4. Task-pipeline parity: the loop body is shared — `createQaLoopBodyStep(qa, qaFix)`
   (`qa-loop-body-step.ts:369`) is instantiated once per pipeline kind in
   `src/mastra/pipeline/factory/create-develop-pipeline.ts:131` with the descriptor's agents. The
   preamble is built inside the shared body, so parity is automatic; assert with one task-path
   harness case.

### Phase 4 — Fixtures, docs, validation

- Harness: extend the existing qa-loop harness fixtures (pattern: `*.harness.ts` under
  `src/mastra/pipeline/loops/` / `src/mastra/pipelines/develop-story/`) with:
  (1) cycle-1 PASS+all-low → `qaHalted: true`, log line `early-accept`;
  (2) PASS+[low,medium] → routes to qa-fix;
  (3) `qa_early_accept: false` → routes to qa-fix;
  (4) ledger: continue cycle writes entry; preamble contains `decision ledger` on cycle 2;
  (5) suspend at qa-gate → resume → ledger intact.
- Registry: add task.98 row; verify "Next Available Task Number" = 99 (already applied in the working
  tree — do NOT re-apply a stale "97 → 99"; the task.93 sync-registry drift is pre-existing/out of scope).
- Docs: update the QA-loop exit-rule documentation (search for where task.58/task.83 escapes are
  documented — likely `docs/development/` pipeline docs) with the new Step 5a and the escape hatch.
- Post-merge advisory: `npm run dogfood:cycle -- --kind story --keep-branches`; record in a
  `docs/testing/dogfood-run-*.md` report.

## Key Patterns and References

- **Predicate style / zero-import constraint:** `qa-loop-check.ts` header comment (L1–6) — the file
  must stay loadable under `node --experimental-strip-types --test`.
- **Escape-hatch pattern:** task.40's `code_review_blocking` (resolution at
  `qa-loop-body-step.ts:1212–1215`).
- **Cross-cycle state precedent:** `priorQaFixFilesModified` (`pipeline-state.ts:298`, written on the
  continue paths, consumed next cycle).
- **Preamble injection precedent:** code-review context prepend (`qa-loop-body-step.ts:1146`).
- **Exit-block shape to mirror:** Step 5 (`qa-loop-body-step.ts:1354–1370`) — `persistGateOnce`,
  `appendQaCycleLog`, `setState` with `withStageEvent`, return shape.
- **Why not more determinism:** task.87 already pins `temperature: 0` on the judge (L1189) and the
  trigger-run contradictions happened under greedy decoding; see
  `docs/testing/gate-determinism-study.md`.

## Testing Approach

- Unit: predicate truth table + archived-gate replays (Phase 1, strip-types runner).
- Harness: the five fixture cases in Phase 4 (loop-body level, no live model calls — follow the
  existing harness pattern of stubbed agents/fixture gates).
- Type-strip constraint: any new helper consumed by specs must avoid `@mastra/core` imports
  (see memory/test-runner constraints; extract pure helpers as done for `qa-loop-check.ts`).
- Live validation is advisory-only and post-merge (a single live run is not a deterministic gate).
