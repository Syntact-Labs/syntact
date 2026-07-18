/**
 * The single shared token-recording funnel (task.113) that every LIVE entrypoint calls in a `finally`.
 *
 * One function — `recordLiveRunTokens` — builds a {@link TokenLedgerRow} from whatever the entrypoint holds
 * at run end (a full {@link RunReport} when one was built, or a raw `usage`/`stageEvents` pair on an early
 * crash) and appends it to the central `docs/testing/token-ledger.jsonl`. Being the ONLY seam means a new
 * entrypoint cannot silently miss recording, and the `finally` placement means a crash still leaves a
 * `partial: true` row (closing the 3-null gap in `live-trend.jsonl`).
 *
 * `writeCentralLedger` is an EXPLICIT per-entrypoint flag (NOT a `git rev-parse` basename sniff, which is
 * brittle for forks / renamed / dogfood clones): `true` for a syntact self-run whose central ledger is the
 * record; `false` for a production run of an external target repo, where the per-repo `token-cost-ledger.md`
 * is the record and writing syntact's `docs/testing/` would be wrong.
 *
 * `@mastra/core`-free (imports only sibling strip-safe modules + types) and internally NO-THROW — a ledger
 * hiccup must never fail or hang a real pipeline run (mirrors `upsertTokenCostLedger`).
 */
import { perStageTokenDeltas } from '../pipeline/state/stage-events.ts';
import type { StageEvent } from '../pipeline/state/stage-events.ts';
import type { RunTokenUsage } from '../pipeline/agents/usage-accounting.ts';
import type { RunReport } from './run-report.ts';
import {
  TOKEN_LEDGER_PATH,
  type TokenLedgerRow,
  appendTokenLedgerRow,
  tokenLedgerRowSchema,
} from './token-run-ledger.ts';

export interface RecordLiveRunTokensArgs {
  /** Which live entrypoint is recording (eval-matrix records transitively under "dogfood-cycle"). */
  entrypoint: TokenLedgerRow['entrypoint'];
  /** Mastra run id (dedupe key); null on an early crash with no run id yet. */
  runId: string | null;
  /** Preferred source — carries stageEvents + total + tiers + outcome. */
  report?: RunReport | undefined;
  /** Fallback per-run total when no report was built (early crash). */
  usage?: RunTokenUsage | undefined;
  /** Fallback task.73 stage events when no report was built; perStage is derived from these. */
  stageEvents?: readonly StageEvent[] | undefined;
  /** Scenario id OR workItemId driven by the run. */
  workItem: string | null;
  /** git HEAD of the framework at run time. */
  frameworkSha: string;
  terminalReason?: string | null;
  accepted?: boolean | null;
  /** true ⇒ written from a crash `finally` (the run had not reached its terminal). */
  partial: boolean;
  /** Explicit: true ⇒ append to syntact's central ledger; false ⇒ external target repo, skip the write. */
  writeCentralLedger: boolean;
  /** Override the ledger path (tests). */
  ledgerPath?: string;
  /** ISO timestamp override (tests); defaults to now / the report's finish time. */
  timestamp?: string;
}

/** Project a report's `volatile.modelTiers` array to the ledger row's per-tier primaries (or null). */
function projectTiers(
  report: RunReport | undefined,
): { code: string; review: string; analysis: string } | null {
  const tiers = report?.volatile.modelTiers;
  if (!tiers) return null;
  const byTier = new Map(tiers.map((t) => [t.tier, t.primary]));
  const code = byTier.get('code');
  const review = byTier.get('review');
  const analysis = byTier.get('analysis');
  if (code === undefined || review === undefined || analysis === undefined) return null;
  return { code, review, analysis };
}

/**
 * Build the validated ledger row from the funnel args. Prefers the report's richer fields, falling back to
 * the raw `usage`/`stageEvents` for an early-crash row. Exported for unit testing (the row shape is the
 * task's core contract) — the append side-effect lives in {@link recordLiveRunTokens}.
 */
export function buildTokenLedgerRow(args: RecordLiveRunTokensArgs): TokenLedgerRow {
  const { report } = args;
  const stageEvents = report?.volatile.stageEvents ?? args.stageEvents ?? [];
  const total = report?.volatile.tokenUsageDetail ?? args.usage ?? null;
  return tokenLedgerRowSchema.parse({
    timestamp:
      args.timestamp ??
      report?.volatile.finishedAt ??
      report?.volatile.startedAt ??
      new Date().toISOString(),
    runId: args.runId,
    entrypoint: args.entrypoint,
    variant: 'live',
    workItem: args.workItem,
    frameworkSha: args.frameworkSha,
    modelTiers: projectTiers(report),
    total,
    perStage: perStageTokenDeltas(stageEvents),
    terminalReason: report?.stable.terminalReason ?? args.terminalReason ?? null,
    accepted: report?.stable.accepted ?? args.accepted ?? null,
    partial: args.partial,
  });
}

/**
 * Build the row and append it to the central ledger — idempotent by runId, partial→final promoting (see
 * {@link appendTokenLedgerRow}). No-op when `writeCentralLedger` is false. Internally no-throw: any error
 * (build or I/O) is swallowed with a warning so a real run is never failed or hung by the ledger.
 */
export function recordLiveRunTokens(args: RecordLiveRunTokensArgs): void {
  if (!args.writeCentralLedger) return;
  try {
    const row = buildTokenLedgerRow(args);
    appendTokenLedgerRow(row, args.ledgerPath ?? TOKEN_LEDGER_PATH);
  } catch (err) {
    console.warn(
      `[token-ledger] recordLiveRunTokens failed — ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}
