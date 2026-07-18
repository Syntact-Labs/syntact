import { createScorer } from '@mastra/core/evals';
import { extractGate, scoreGateConsistency } from './gate-consistency';

// Re-export the pure helpers so callers (and the offline eval harness) can reach the testable core
// without importing `@mastra/core/evals`.
export { extractGate, scoreGateConsistency, maxSeverity, expectedGate } from './gate-consistency';
export type { GateDecision, GateShape, Severity } from './gate-consistency';

/**
 * `gateConsistencyScorer` — heuristic (no LLM cost) observer on `qaStoryAgent` gate output.
 *
 * Scores whether the emitted `gate` verdict aligns with the highest `top_issues[].severity`
 * (PASS↔none/low, CONCERNS↔medium, FAIL↔high). See `gate-consistency.ts` for the scoring core and
 * its unit spec. ADR 0001: pure observation — never mutates pipeline state.
 *
 * WAIVED gates abstain in the offline eval (`scoreGateConsistency` returns null). Here, where
 * `generateScore` must return a number, a WAIVED/unscoreable result coerces to 1 — a deliberate
 * human waiver is by definition not a self-contradiction, so it neither rewards nor penalises.
 */
export const gateConsistencyScorer = createScorer({
  id: 'gate-consistency-scorer',
  description:
    'Scores a QA gate object for internal consistency between its `gate` verdict and the highest top_issues severity',
}).generateScore(({ run }) => {
  const score = scoreGateConsistency(extractGate(run.output));
  return score ?? 1;
});
