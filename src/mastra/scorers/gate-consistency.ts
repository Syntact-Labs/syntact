/**
 * Pure, `@mastra/core`-free scoring core for `gateConsistencyScorer`.
 *
 * Imports nothing from `@mastra/core` (or any runtime-only package) so this module — and its
 * `.spec.ts` — load under the configured test runner (`node --experimental-strip-types --test`).
 * The `createScorer` wrapper that imports `@mastra/core/evals` lives in `gate-consistency-scorer.ts`
 * and has no spec (verified by `tsc --noEmit`). [Source: project memory — test-runner-strip-types-constraints;
 * precedent: agents/develop-story/qa-gate-output.ts]
 */

export type GateDecision = 'PASS' | 'CONCERNS' | 'FAIL' | 'WAIVED';
export type Severity = 'low' | 'medium' | 'high';

/** Minimal shape the scorer needs from a qaStoryAgent gate object. */
export interface GateShape {
  gate: GateDecision | string;
  top_issues?: { severity?: Severity | string }[];
}

const SEVERITY_RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3 };
const GATE_RANK: Record<'PASS' | 'CONCERNS' | 'FAIL', number> = { PASS: 0, CONCERNS: 1, FAIL: 2 };

/** Highest severity among `top_issues`, or `null` when there are none/only unrecognised entries. */
export function maxSeverity(
  issues: { severity?: Severity | string }[] | undefined,
): Severity | null {
  if (!issues || issues.length === 0) return null;
  let best: Severity | null = null;
  for (const i of issues) {
    const s = i?.severity;
    if (s === 'low' || s === 'medium' || s === 'high') {
      if (best === null || SEVERITY_RANK[s] > SEVERITY_RANK[best]) best = s;
    }
  }
  return best;
}

/** The gate a fully consistent agent would emit for a given max issue severity. */
export function expectedGate(sev: Severity | null): 'PASS' | 'CONCERNS' | 'FAIL' {
  if (sev === 'high') return 'FAIL';
  if (sev === 'medium') return 'CONCERNS';
  return 'PASS'; // none or low — low severity does not push past PASS (mirrors decideGate thresholds)
}

/**
 * Intrinsic consistency of a qaStoryAgent gate object: does the `gate` verdict align with the
 * highest `top_issues[].severity`?
 *
 * - **WAIVED → `null` (abstain):** a human override carries no intrinsic consistency, so it must not
 *   pollute averages. The offline eval drops null records; the live scorer wrapper coerces null→1
 *   (a deliberate waiver is, by definition, not a contradiction) because `generateScore` must return
 *   a number. [Source: task.9 review Q1]
 * - Otherwise score on the ordinal distance between the actual gate and the severity-expected gate:
 *   exact match → 1, off-by-one (e.g. CONCERNS where FAIL was warranted) → 0.5, off-by-two
 *   (PASS with a high issue, or FAIL with no issues) → 0.
 *
 * Returns `null` for WAIVED or an unrecognised/absent gate value.
 */
export function scoreGateConsistency(gate: GateShape | null | undefined): number | null {
  if (!gate) return null;
  const decision = gate.gate;
  if (decision === 'WAIVED') return null;
  if (decision !== 'PASS' && decision !== 'CONCERNS' && decision !== 'FAIL') return null;

  const expected = expectedGate(maxSeverity(gate.top_issues));
  const distance = Math.abs(GATE_RANK[decision] - GATE_RANK[expected]);
  return 1 - distance / 2;
}

/**
 * Best-effort extraction of the gate object from whatever the agent execution exposes as `run.output`:
 * the `QaAgentOutput` wrapper (`{ gate, clarity, clarifications }`), a bare gate object, or a JSON
 * string of either. Returns `null` when nothing gate-shaped is found.
 */
export function extractGate(output: unknown): GateShape | null {
  let o: unknown = output;
  if (typeof o === 'string') {
    try {
      o = JSON.parse(o);
    } catch {
      return null;
    }
  }
  if (!o || typeof o !== 'object') return null;
  const rec = o as Record<string, unknown>;
  // QaAgentOutput wrapper → unwrap .gate; the wrapper's .gate is the QaGate object.
  const candidate = rec.gate && typeof rec.gate === 'object' ? rec.gate : rec;
  const c = candidate as Record<string, unknown>;
  if (typeof c.gate !== 'string') return null;
  const issues = Array.isArray(c.top_issues) ? (c.top_issues as { severity?: string }[]) : [];
  return { gate: c.gate as GateDecision, top_issues: issues };
}
