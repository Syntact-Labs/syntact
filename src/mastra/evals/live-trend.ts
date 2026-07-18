/**
 * Live-run trend history (task.71) — one committed JSONL row per live dogfood run.
 *
 * The live runner's per-run report (`.e2e/live.<scenario>.report.json`) is gitignored and overwritten
 * each run; the archive copy (`.e2e/archive/live/...`) is durable but local. This module is the
 * COMMITTED cross-machine history: `docs/testing/live-trend.jsonl` accumulates one schema-validated
 * row per run, appended by `dogfood-cycle.ts` and aggregated by `live-report` (task.72).
 *
 * Deliberately separate from `e2e-report.ts`'s file-variant trend (`docs/testing/e2e-trend.jsonl`):
 * that file records baseline-diff pass/fail aggregates; this one records per-run live outcomes. Its
 * `appendTrend` idiom (appendFileSync + newline) is reimplemented here — the e2e-report module is
 * script-shaped (runs `main()` at load) and exports nothing.
 *
 * Append is IDEMPOTENT BY runId (mirrors `token-cost-ledger.ts`): re-appending an already-recorded
 * run (e.g. a `dogfood:cycle --dry-run` re-exercising the last archived report) is a no-op, so the
 * committed history never carries duplicate rows.
 *
 * `@mastra/core`-free (zod + node:fs only) so `live-trend.spec.ts` runs under
 * `node --experimental-strip-types --test`.
 *
 * NOTE (task.71 review.1): `tokenUsage` is the plain run total from `RunReport.volatile.tokenUsage`.
 * The full `RunTokenUsage` shape (calls / callsWithoutUsage confidence flagging) is NOT recoverable
 * from the archived report; task.73 extends the report to carry it and may extend this row additively.
 */
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { z } from 'zod';
import type { RunReport } from './run-report.ts';

/** The committed live-trend history (sibling of the file-variant `e2e-trend.jsonl`). */
export const LIVE_TREND_PATH = 'docs/testing/live-trend.jsonl';

export const liveTrendRowSchema = z
  .object({
    timestamp: z.string().describe('ISO timestamp of the row (run finish time when known)'),
    scenario: z.string().describe('Scenario id, e.g. "dogfood-task1" / "dogfood-story1"'),
    variant: z.literal('live').describe('Always "live" — the file variant has its own trend file'),
    runId: z.string().nullable().describe('Mastra run id (dedupe key; null on early crash)'),
    frameworkSha: z.string().describe('git HEAD of this framework at run time'),
    accepted: z.boolean().describe('classifyRunOutcome().accepted'),
    terminalReason: z.string().nullable().describe('state.terminalReason at terminal'),
    lastQaGate: z.string().nullable().describe('PASS/CONCERNS/FAIL/WAIVED/NONE'),
    qaCycleCount: z.number().nullable().describe('QA cycles consumed'),
    developIterCount: z.number().nullable().describe('Develop-loop iterations consumed'),
    lastCompleted: z.string().nullable().describe('Furthest completed stage (state.currentStage)'),
    durationMs: z.number().nullable().describe('Wall-clock duration (runner-computed)'),
    tokenUsage: z.number().nullable().describe('Total token spend (plain total — see header note)'),
    findingsCount: z
      .number()
      .int()
      .describe('Structural/budget findings emitted by the run (0 for a green run)'),
    prUrl: z.string().nullable().describe('The PR the run opened, when it got that far'),
    // task.73 — additive, `.optional()` so pre-v4 committed rows (which lack them) still validate.
    stageCount: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe('task.73 — number of stage events recorded (stageSequence.length); null pre-v4.'),
    tokenCallsWithoutUsage: z
      .number()
      .int()
      .nullable()
      .optional()
      .describe(
        'task.73 — RunTokenUsage.callsWithoutUsage: >0 flags the tokenUsage total as a low-confidence ' +
          'undercount. null when the full RunTokenUsage detail is unavailable (pre-v4 / file variant).',
      ),
    // task.74 — additive, `.optional()` so pre-v5 committed rows (which lack it) still validate.
    modelTiers: z
      .object({
        code: z.string(),
        review: z.string(),
        analysis: z.string(),
        // Legacy (≤task.74): present only when projected from an archived report that attributed the
        // removed structuredOutput seam. New rows carry the three chain tiers only (task.75).
        structuredOutput: z.string().optional(),
      })
      .nullable()
      .optional()
      .describe(
        'task.74 — the primary model id per attributed tier (lossy projection of the archived report’s ' +
          'full `volatile.modelTiers`; fallbacks stay in the archive). null pre-v5 / file variant.',
      ),
    // task.113 — additive, `.optional()`. Marks a row whose `tokenUsage` is null because the run crashed
    // BEFORE the commit stage (the only place task.60/71 recorded tokens) — so a reader can tell an
    // unrecoverable pre-commit crash from a legitimately-absent count. The real numbers are physically
    // unrecoverable (the process died before folding the running total into state); the universal ledger
    // (task.113) closes this gap going forward by recording a `partial` row from a `finally`.
    tokenNote: z
      .string()
      .optional()
      .describe(
        'task.113 — "unrecoverable-precommit-crash" on the 3 legacy null-token rows; absent otherwise.',
      ),
    // task.86 — additive, `.optional()` so pre-v6 committed rows (which lack it) still validate.
    gateReason: z
      .object({
        verdict: z.string(),
        issueCount: z.number(),
        topFindings: z.array(z.string()),
        severities: z.record(z.string(), z.number()),
        cosmetic: z.boolean(),
      })
      .nullable()
      .optional()
      .describe(
        'task.86 — distilled reason for the terminal QA gate (projected 1:1 from the report’s ' +
          '`volatile.gateReason`): so a committed non-acceptance in the trend is classifiable ' +
          '(cosmetic vs substantive CONCERNS) without a re-run. null pre-v6 / file variant / no gate.',
      ),
  })
  .describe('One live dogfood run, reduced to its trend-relevant outcome');

/**
 * task.74 — project a report's full `volatile.modelTiers` array to the trend row's per-tier primaries
 * object. Returns null when the report predates v5 (no modelTiers) or misses any of the three chain
 * tiers (partial ⇒ treated as unknown rather than a lossy half-row). A legacy `structuredOutput` entry
 * (≤task.74 archives; seam removed in task.75) is passed through when present.
 */
export function projectModelTiers(
  modelTiers: RunReport['volatile']['modelTiers'],
): { code: string; review: string; analysis: string; structuredOutput?: string } | null {
  if (!modelTiers) return null;
  const byTier = new Map(modelTiers.map((e) => [e.tier, e.primary]));
  const code = byTier.get('code');
  const review = byTier.get('review');
  const analysis = byTier.get('analysis');
  if (code === undefined || review === undefined || analysis === undefined) {
    return null;
  }
  const structuredOutput = byTier.get('structuredOutput');
  return {
    code,
    review,
    analysis,
    ...(structuredOutput !== undefined ? { structuredOutput } : {}),
  };
}

/**
 * task.86 — project a report's `volatile.gateReason` to the trend row (1:1; the shape is already bounded
 * ≤3 findings). Returns null when the report predates v6 (no gateReason) or carried no terminal gate
 * (pre-gate halt / file variant). Mirrors {@link projectModelTiers}'s null-for-pre-bump contract.
 */
export function projectGateReason(gateReason: RunReport['volatile']['gateReason']): {
  verdict: string;
  issueCount: number;
  topFindings: string[];
  severities: Record<string, number>;
  cosmetic: boolean;
} | null {
  return gateReason ?? null;
}

export type LiveTrendRow = z.infer<typeof liveTrendRowSchema>;

/** Build a validated trend row from an archived/parsed {@link RunReport}. */
export function buildLiveTrendRow(
  report: RunReport,
  extras: { findingsCount: number; timestamp?: string },
): LiveTrendRow {
  return liveTrendRowSchema.parse({
    timestamp: extras.timestamp ?? report.volatile.finishedAt ?? report.volatile.startedAt ?? '',
    scenario: report.meta.kind,
    variant: 'live',
    runId: report.volatile.runId,
    frameworkSha: report.meta.frameworkSha,
    accepted: report.stable.accepted,
    terminalReason: report.stable.terminalReason,
    lastQaGate: report.stable.lastQaGate,
    qaCycleCount: report.stable.qaCycleCount,
    developIterCount: report.stable.developIterCount,
    lastCompleted: report.stable.lastCompleted,
    durationMs: report.volatile.durationMs,
    tokenUsage: report.volatile.tokenUsage,
    findingsCount: extras.findingsCount,
    prUrl: report.volatile.prUrl,
    // task.73 — stage telemetry projections (null when the report predates v4).
    stageCount: report.stable.stageSequence?.length ?? null,
    tokenCallsWithoutUsage: report.volatile.tokenUsageDetail?.callsWithoutUsage ?? null,
    // task.74 — per-tier primary model ids (null when the report predates v5 / file variant).
    modelTiers: projectModelTiers(report.volatile.modelTiers),
    // task.86 — distilled terminal gate reason (null when the report predates v6 / no gate parsed).
    gateReason: projectGateReason(report.volatile.gateReason),
  });
}

/**
 * Load + validate all rows from a trend file (missing file ⇒ []). Unparseable lines throw — the
 * committed history is schema-owned by this module, so corruption should fail loud, not skip silent.
 */
export function loadLiveTrend(trendPath: string = LIVE_TREND_PATH): LiveTrendRow[] {
  if (!existsSync(trendPath)) return [];
  return readFileSync(trendPath, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => liveTrendRowSchema.parse(JSON.parse(line)));
}

/**
 * Append one row, idempotent by `runId`: when the row's runId is already recorded, nothing is
 * written. Rows with a null runId (early crash — rare) are always appended (no key to dedupe on).
 * Returns true when a row was written.
 */
export function appendLiveTrendRow(
  row: LiveTrendRow,
  trendPath: string = LIVE_TREND_PATH,
): boolean {
  if (row.runId !== null) {
    const existing = loadLiveTrend(trendPath);
    if (existing.some((r) => r.runId === row.runId)) return false;
  }
  appendFileSync(trendPath, `${JSON.stringify(liveTrendRowSchema.parse(row))}\n`);
  return true;
}
