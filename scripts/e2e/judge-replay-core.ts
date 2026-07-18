/**
 * Pure, `@mastra/core`-free core for the isolated QA judge-replay determinism study (task.87).
 *
 * The study replays ONE fixed QA-loop input against the QA judge N times and measures the run-to-run
 * spread of the structured gate verdict (`PASS ↔ CONCERNS ↔ FAIL`). This module holds the pure
 * classification + roll-up logic so it loads under `node --experimental-strip-types --test` (its spec is
 * covered by the `scripts/**\/*.spec.ts` glob); the live model driving lives in the sibling runner
 * `judge-replay.ts`.
 *
 * `cosmetic` classification reuses the pipeline's single source of truth — `isNonActionableConcerns`
 * (qa-loop-check.ts, task.58), the same predicate task.86 carries as `GateReason.cosmetic` — so the
 * study's cosmetic/substantive split is byte-identical to the running pipeline's gate-reason taxonomy and
 * cannot drift. [Source: task.87 Phase 1]
 */
import { isNonActionableConcerns } from '../../src/mastra/pipeline/loops/qa-loop-check.ts';
import type { QaGate } from '../../src/mastra/agents/shared/qa-gate-output.ts';

export type Verdict = 'PASS' | 'CONCERNS' | 'FAIL' | 'WAIVED';
export const VERDICTS: readonly Verdict[] = ['PASS', 'CONCERNS', 'FAIL', 'WAIVED'];

/** Minimal gate shape the study reads — a structural subset of `QaGate`. */
export type ReplayGate = Pick<QaGate, 'gate' | 'top_issues' | 'quality_score'>;

/** One replay observation — the classified outcome of a single judge invocation. */
export interface ReplayObservation {
  rep: number;
  verdict: Verdict;
  /** `isNonActionableConcerns(gate)` — a CONCERNS with nothing dev-actionable (cosmetic). */
  cosmetic: boolean;
  issueCount: number;
  severities: Record<string, number>;
  qualityScore: number;
}

/**
 * Classify a single judge gate output into a `ReplayObservation` (pure). `cosmetic` is sourced from
 * `isNonActionableConcerns` — the pipeline's own predicate — so a low/non-dev/non-code-edit CONCERNS (or
 * an empty CONCERNS) is flagged exactly as the running gate would flag it.
 */
export function classifyGate(gate: ReplayGate, rep: number): ReplayObservation {
  const issues = gate.top_issues ?? [];
  const severities: Record<string, number> = {};
  for (const issue of issues) {
    severities[issue.severity] = (severities[issue.severity] ?? 0) + 1;
  }
  return {
    rep,
    verdict: gate.gate as Verdict,
    cosmetic: isNonActionableConcerns(gate),
    issueCount: issues.length,
    severities,
    qualityScore: gate.quality_score,
  };
}

/**
 * A verdict is "accepting" when the pipeline would terminate the QA loop as a pass: a clean `PASS` (no
 * top_issues) or a `WAIVED` gate. Everything else (`CONCERNS`, `FAIL`, or a `PASS` that still lists
 * issues) is non-accepting. Mirrors the coarse acceptance view used by the non-suppression gate: a
 * substantive fixture must NEVER produce an accepting verdict. [Source: task.87 §9 Non-suppression]
 */
export function isAcceptingObservation(obs: ReplayObservation): boolean {
  if (obs.verdict === 'WAIVED') return true;
  return obs.verdict === 'PASS' && obs.issueCount === 0;
}

export interface ReplaySummary {
  n: number;
  verdictCounts: Record<Verdict, number>;
  distinctVerdicts: number;
  /** Most frequent verdict (ties broken by VERDICTS order — deterministic). */
  modeVerdict: Verdict;
  /** Reps whose verdict differs from the mode. */
  flips: number;
  /** flips / n — the run-to-run gate-decision flip rate (0 ⇒ perfectly stable). */
  flipRate: number;
  /** true ⇔ both PASS and CONCERNS appeared across the reps (the specific flip task.87 targets). */
  passConcernsFlip: boolean;
  cosmeticConcerns: number;
  substantiveConcerns: number;
  failCount: number;
  acceptingReps: number;
  nonAcceptingReps: number;
  /** true ⇔ every rep is non-accepting — the non-suppression invariant for a substantive fixture. */
  allNonAccepting: boolean;
}

/** Roll up a set of replay observations into determinism metrics (pure). Throws on an empty set. */
export function summarizeReplays(observations: ReplayObservation[]): ReplaySummary {
  const n = observations.length;
  if (n === 0) throw new Error('summarizeReplays: no observations to summarize');

  const verdictCounts: Record<Verdict, number> = { PASS: 0, CONCERNS: 0, FAIL: 0, WAIVED: 0 };
  let cosmeticConcerns = 0;
  let substantiveConcerns = 0;
  let acceptingReps = 0;
  for (const obs of observations) {
    verdictCounts[obs.verdict] += 1;
    if (obs.verdict === 'CONCERNS') {
      if (obs.cosmetic) cosmeticConcerns += 1;
      else substantiveConcerns += 1;
    }
    if (isAcceptingObservation(obs)) acceptingReps += 1;
  }

  // Deterministic mode: highest count, ties broken by canonical VERDICTS order.
  let modeVerdict: Verdict = VERDICTS[0];
  for (const v of VERDICTS) {
    if (verdictCounts[v] > verdictCounts[modeVerdict]) modeVerdict = v;
  }

  const distinctVerdicts = VERDICTS.filter((v) => verdictCounts[v] > 0).length;
  const flips = n - verdictCounts[modeVerdict];

  return {
    n,
    verdictCounts,
    distinctVerdicts,
    modeVerdict,
    flips,
    flipRate: flips / n,
    passConcernsFlip: verdictCounts.PASS > 0 && verdictCounts.CONCERNS > 0,
    cosmeticConcerns,
    substantiveConcerns,
    failCount: verdictCounts.FAIL,
    acceptingReps,
    nonAcceptingReps: n - acceptingReps,
    allNonAccepting: acceptingReps === 0,
  };
}

/** One appended row of the judge-replay determinism trend (`docs/testing/gate-determinism-trend.jsonl`). */
export interface JudgeReplayTrendRow {
  timestamp: string;
  fixture: string;
  /** Experimental arm: 'before' (temperature unset — pre-pin) or 'after' (temperature 0 — pinned). */
  label: string;
  /** The temperature applied to the judge for this arm; null ⇒ provider default (the 'before' arm). */
  temperature: number | null;
  model: string;
  n: number;
  flipRate: number;
  verdictCounts: Record<Verdict, number>;
  cosmeticConcerns: number;
  substantiveConcerns: number;
  passConcernsFlip: boolean;
  allNonAccepting: boolean;
}

/**
 * Build a trend row from a summary (pure — `timestamp` is passed in, never read from the clock here, so
 * this stays deterministic and unit-testable). Appended by the runner in the same
 * `docs/testing/*.jsonl` idiom as `appendLiveTrendRow`.
 */
export function buildTrendRow(input: {
  timestamp: string;
  fixture: string;
  label: string;
  temperature: number | null;
  model: string;
  summary: ReplaySummary;
}): JudgeReplayTrendRow {
  const { summary } = input;
  return {
    timestamp: input.timestamp,
    fixture: input.fixture,
    label: input.label,
    temperature: input.temperature,
    model: input.model,
    n: summary.n,
    flipRate: summary.flipRate,
    verdictCounts: summary.verdictCounts,
    cosmeticConcerns: summary.cosmeticConcerns,
    substantiveConcerns: summary.substantiveConcerns,
    passConcernsFlip: summary.passConcernsFlip,
    allNonAccepting: summary.allNonAccepting,
  };
}

/** Human-readable one-line summary for the runner's stdout. */
export function formatSummaryLine(fixture: string, label: string, s: ReplaySummary): string {
  const dist = VERDICTS.filter((v) => s.verdictCounts[v] > 0)
    .map((v) => `${v}×${s.verdictCounts[v]}`)
    .join(' ');
  return (
    `[${label}] ${fixture}: n=${s.n} flipRate=${s.flipRate.toFixed(2)} ` +
    `(${dist}) cosmetic=${s.cosmeticConcerns} substantive=${s.substantiveConcerns} ` +
    `allNonAccepting=${s.allNonAccepting}`
  );
}
