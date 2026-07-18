/**
 * Pure, `@mastra/core`-free terminal-outcome classifier for the interactive pipeline runner.
 *
 * The Mastra workflow `status` alone is NOT a faithful success signal: the spine reaches several
 * terminal states via `bail()` (finalise non-acceptance, an on-halt/abort/deny teardown), and a
 * `bail()` finishes the run with `status === 'success'`. The DISTINCT outcome lives in
 * `state.terminalReason` — the state schema's own contract is that `success`/`completed` must NOT be
 * reported when the DoD verdict came back un-accepted (`non-acceptance`), nor on a `halt`/`abort`/`deny`
 * teardown. The runner (`scripts/pipeline.ts`) previously keyed solely on `status === 'success'`, so a
 * not-accepted run printed "✔ success" and exited 0 — masking that the work item was left un-accepted
 * (the 2026-06-30 dogfood symptom: QA gate CONCERNS ⇒ finalise bailed `non-acceptance`, yet the runner
 * reported success).
 *
 * This module reconciles the two signals into a single operator-facing verdict + process exit code.
 * Imports nothing from `@mastra/core` (the inputs are plain strings), so it loads under the
 * `node --experimental-strip-types` test runner. [Source: project memory — test-runner-strip-types-constraints]
 */

/**
 * The `state.terminalReason` values that mean "the run did NOT accept the work item".
 *
 * MUST stay in sync with the `terminalReason` z.enum in `pipeline/state/pipeline-state.ts` (every member
 * here, plus `'completed'`, must be a valid enum member and vice-versa). The two declarations are
 * independent — `run-outcome.spec.ts` asserts they agree so a one-sided edit fails a test. [task.58]
 */
export const NON_ACCEPT_TERMINAL_REASONS = [
  'non-acceptance',
  'halt',
  'abort',
  'deny',
  'concerns-unfixable',
] as const;

/**
 * task.96 — the INCONCLUSIVE terminal reason: a transport/infra blackout exhausted the bounded
 * transport-retry, so the run degraded gracefully rather than throwing. It is deliberately its own
 * third class, distinct from BOTH `completed` (accepted) and every `NON_ACCEPT_TERMINAL_REASONS`
 * member (substantive non-acceptance): an environmental blip must NOT pollute the accept-rate trend or
 * trip the structural-regression detector. Enum-only in `pipeline-state.ts` — never added to the
 * non-accept set (adding it there would flip an infra blip to `accepted=false`, the exact pollution
 * SC4 exists to prevent).
 */
export const INFRA_ERROR_TERMINAL_REASON = 'infra-error' as const;

/**
 * task.105 — the budget-kill terminal reason: a deployer-set token/duration ceiling
 * (`PIPELINE_MAX_TOKENS` / `PIPELINE_MAX_DURATION_MS`) was crossed at a loop checkpoint, so the run
 * halted cleanly before the next agent call. Like `infra-error`, it is INCONCLUSIVE — a budget stop is
 * environmental (a cost guard), NOT a quality verdict — so it is deliberately its own class, distinct
 * from BOTH `completed` (accepted) and every `NON_ACCEPT_TERMINAL_REASONS` member. It MUST stay OUT of
 * `NON_ACCEPT_TERMINAL_REASONS` (adding it there would flip a cost-guard stop to `accepted=false` and
 * pollute the accept-rate trend / trip the structural-regression detector). A distinct reason (vs reusing
 * `infra-error`) keeps the *cause* legible in the runner's final line. Enum-only in `pipeline-state.ts`,
 * asserted in sync by `run-outcome.spec.ts`. Ships inert: with no ceiling set this reason never fires.
 */
export const BUDGET_EXCEEDED_TERMINAL_REASON = 'budget-exceeded' as const;

export type TerminalReason =
  | 'completed'
  | (typeof NON_ACCEPT_TERMINAL_REASONS)[number]
  | typeof INFRA_ERROR_TERMINAL_REASON
  | typeof BUDGET_EXCEEDED_TERMINAL_REASON;

/** The reconciled, operator-facing run outcome. */
export interface RunOutcome {
  /** True only when the run reached a genuine terminal success AND the work item was accepted. */
  accepted: boolean;
  /** A one-line human verdict for the runner's final output (leading glyph included). */
  label: string;
  /** Process exit code — 0 only when `accepted` is true. */
  exitCode: number;
  /**
   * task.96 — true when the run ended INCONCLUSIVELY (a transport/infra blackout, `terminalReason`
   * === `infra-error`). Distinct from both `accepted:true` and a substantive `accepted:false`: the
   * outcome is neither a pass nor a genuine QA non-acceptance, so trend/structural-regression tooling
   * must treat it as "does not count" rather than a failure. Absent/false for every other outcome.
   */
  inconclusive?: boolean;
}

/**
 * Reconcile the Mastra workflow `status` with `state.terminalReason` into a single outcome.
 *
 * Accepted ⇔ `status === 'success'` AND `terminalReason` is NOT one of the non-accept reasons. A
 * `bail()`-based non-acceptance/halt/abort/deny still arrives as `status === 'success'`, so it is the
 * `terminalReason` — not the status — that demotes it to a reported non-success (exit 1). A non-success
 * Mastra status (e.g. `failed`) is likewise exit 1. The non-accept set, not an `=== 'completed'` allow
 * list, drives the demotion so any future genuine-success path that omits `terminalReason` is not
 * mis-flagged as a failure.
 */
export function classifyRunOutcome(status: string, terminalReason: string | undefined): RunOutcome {
  const notAccepted = NON_ACCEPT_TERMINAL_REASONS.includes(
    terminalReason as (typeof NON_ACCEPT_TERMINAL_REASONS)[number],
  );

  // task.96 — an infra/transport blackout is INCONCLUSIVE, not accepted and not a substantive
  // non-acceptance. It arrives as `status === 'success'` (the QA loop degrades via a preserve output,
  // not a throw), so WITHOUT this branch it would fall through to the accepted path below (infra-error
  // is deliberately absent from NON_ACCEPT_TERMINAL_REASONS). Branch first so the non-e2e runner never
  // prints "work item accepted" for a network blip. The e2e runner (`run-e2e-live.ts`) catches this
  // even earlier via its own pre-gate branch and exits `CYCLE_EXIT.inconclusive`, skipping the
  // structural-regression check entirely.
  if (terminalReason === INFRA_ERROR_TERMINAL_REASON) {
    return {
      accepted: false,
      inconclusive: true,
      label:
        `⚠ Pipeline finished INCONCLUSIVELY — status: ${status} (terminalReason=infra-error). ` +
        'A transport/infra error exhausted the bounded retry; the run was NOT completed and NOT a ' +
        'substantive QA non-acceptance. Re-run when connectivity is restored.',
      exitCode: 1,
    };
  }

  // task.105 — a budget kill (a deployer-set token/duration ceiling crossed at a loop checkpoint) is
  // INCONCLUSIVE, exactly like `infra-error`: it arrives as `status === 'success'` (the loop body degrades
  // via a preserve-RETURN, not a throw) and `budget-exceeded` is deliberately absent from
  // NON_ACCEPT_TERMINAL_REASONS, so WITHOUT this branch it would fall through to the accepted path below.
  // Branch it here (a sibling of the infra-error branch) with a distinct label so the *cause* — a cost
  // guard, not a quality verdict — is legible; trend/structural-regression tooling treats it as "does not
  // count" via `inconclusive`, never a substantive non-acceptance.
  if (terminalReason === BUDGET_EXCEEDED_TERMINAL_REASON) {
    return {
      accepted: false,
      inconclusive: true,
      label:
        `⚠ Pipeline finished INCONCLUSIVELY — status: ${status} (terminalReason=budget-exceeded). ` +
        'The run crossed its configured token/duration ceiling (PIPELINE_MAX_TOKENS / ' +
        'PIPELINE_MAX_DURATION_MS) at a loop checkpoint and halted cleanly BEFORE the next agent call. ' +
        'It was NOT completed and is NOT a substantive QA non-acceptance. Raise or unset the ceiling to re-run.',
      exitCode: 1,
    };
  }

  if (status === 'success' && !notAccepted) {
    return {
      accepted: true,
      label: `✔ Pipeline finished — status: ${status} (work item accepted)`,
      exitCode: 0,
    };
  }

  if (status === 'success' && notAccepted) {
    // The most important case: Mastra reports success, but the bail()ed terminal means the work item
    // was NOT accepted. Name the reason so the operator (and any sweep gating on the exit code) sees it.
    const detail =
      terminalReason === 'non-acceptance'
        ? 'the QA gate was not PASS/WAIVED'
        : terminalReason === 'concerns-unfixable'
          ? 'the QA judge raised only advisory concerns it could not auto-resolve'
          : `terminalReason=${terminalReason}`;
    return {
      accepted: false,
      label:
        `⚠ Pipeline finished — status: ${status}, but the work item was NOT accepted ` +
        `(${detail}). It was left un-promoted; no Stage-8 commit/tracker-close ran.`,
      exitCode: 1,
    };
  }

  // Non-success Mastra status (failed / cancelled / anything else).
  return {
    accepted: false,
    label: `✖ Pipeline finished — status: ${status}${terminalReason ? ` (terminalReason=${terminalReason})` : ''}`,
    exitCode: 1,
  };
}
