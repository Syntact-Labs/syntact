/**
 * Universal per-run token ledger (task.113) — one committed JSONL row per LIVE run, written by EVERY
 * live entrypoint (not just the dogfood harness).
 *
 * Two disjoint recorders predate this: `token-cost-ledger.md` (task.60) writes per-work-item totals INTO
 * the target repo (swept for dogfood, scattered for production); `live-trend.jsonl` (task.71) is central in
 * syntact but appended ONLY by `dogfood-cycle.ts`. Neither covers a production `pipeline.ts` run, and both
 * fire only at the Stage-8 commit — so a crash before commit records nothing (the 3 unrecoverable
 * `tokenUsage: null` rows in `live-trend.jsonl`). This module is the single central per-run record:
 * `docs/testing/token-ledger.jsonl` accumulates one schema-validated row per run — with an `entrypoint`
 * tag, a per-stage delta series, and a `partial` flag for crash rows — appended through the shared
 * `record-live-run-tokens.ts` funnel from a `finally`, so even a crashed run leaves tokens-so-far.
 *
 * Append is IDEMPOTENT BY `runId` (mirrors `live-trend.ts` / `token-cost-ledger.ts`): re-appending an
 * already-recorded run is a no-op, so the cycle→runner wrap and a resume re-entry never duplicate a row.
 * The ONE exception is partial→final promotion: a run that recorded a `partial: true` crash row and then
 * recovered and completed REPLACES that row with the final `partial: false` one (a completed run must not
 * be represented by its crash snapshot).
 *
 * `@mastra/core`-free (zod + node:fs only) so `token-run-ledger.spec.ts` runs under
 * `node --experimental-strip-types --test`, matching `live-trend.ts`.
 */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { z } from 'zod';

/** The committed universal token ledger (sibling of `live-trend.jsonl`). */
export const TOKEN_LEDGER_PATH = 'docs/testing/token-ledger.jsonl';

/** One per-stage token delta (null spine stages already dropped by `perStageTokenDeltas`). */
export const perStageTokenSchema = z
  .object({
    stage: z.string().describe('Stage label (state.stageEvents[].stage).'),
    tokenDelta: z
      .number()
      .describe(
        'Tokens attributed to this stage (delta of the running total across the stage boundary).',
      ),
  })
  .describe('One stage’s token delta — task.113 (derived from task.73 stageEvents).');

/** The vendor-neutral per-run total, mirrored from `usage-accounting.ts` RunTokenUsage. */
export const tokenLedgerTotalSchema = z
  .object({
    inputTokens: z.number(),
    outputTokens: z.number(),
    totalTokens: z.number(),
    calls: z.number(),
    callsWithoutUsage: z.number(),
  })
  .describe('Full RunTokenUsage (totals + calls + callsWithoutUsage).');

export const tokenLedgerRowSchema = z
  .object({
    timestamp: z.string().describe('ISO timestamp of the row (run finish time when known).'),
    runId: z.string().nullable().describe('Mastra run id (dedupe key; null on early crash).'),
    entrypoint: z
      .enum(['live-runner', 'dogfood-cycle', 'pipeline'])
      .describe(
        'Which live entrypoint recorded the row. eval-matrix is NOT a member — it spawns dogfood-cycle ' +
          'per cell, so its runs are recorded transitively under "dogfood-cycle".',
      ),
    variant: z
      .literal('live')
      .describe('Always "live" — zero-token file runs spend nothing and stay off this ledger.'),
    workItem: z.string().nullable().describe('Scenario id OR workItemId driven by the run.'),
    frameworkSha: z.string().describe('git HEAD of this framework at run time.'),
    modelTiers: z
      .object({ code: z.string(), review: z.string(), analysis: z.string() })
      .nullable()
      .describe(
        'Primary model id per attributed tier; null when unavailable (early crash / no tiers).',
      ),
    total: tokenLedgerTotalSchema
      .nullable()
      .describe(
        'Vendor-neutral per-run total; null only when the accumulator was never initialised.',
      ),
    perStage: z
      .array(perStageTokenSchema)
      .default([])
      .describe('Ordered per-stage token deltas (task.73 stageEvents → perStageTokenDeltas).'),
    terminalReason: z
      .string()
      .nullable()
      .describe('state.terminalReason at terminal (null on crash).'),
    accepted: z.boolean().nullable().describe('classifyRunOutcome().accepted (null when unknown).'),
    partial: z
      .boolean()
      .default(false)
      .describe(
        'true ⇒ written from a crash `finally` (tokens-so-far), before the run reached its terminal.',
      ),
  })
  .describe('One live run’s universal token record — task.113.');

export type PerStageToken = z.infer<typeof perStageTokenSchema>;
export type TokenLedgerTotal = z.infer<typeof tokenLedgerTotalSchema>;
export type TokenLedgerRow = z.infer<typeof tokenLedgerRowSchema>;

/**
 * Load + validate all rows from a token-ledger file (missing file ⇒ []). Unparseable lines throw — the
 * committed history is schema-owned by this module, so corruption should fail loud, not skip silent.
 */
export function loadTokenLedger(ledgerPath: string = TOKEN_LEDGER_PATH): TokenLedgerRow[] {
  if (!existsSync(ledgerPath)) return [];
  return readFileSync(ledgerPath, 'utf8')
    .split('\n')
    .filter((line) => line.trim().length > 0)
    .map((line) => tokenLedgerRowSchema.parse(JSON.parse(line)));
}

/**
 * Append one row, idempotent by `runId`, with partial→final promotion:
 *   • null runId (early crash, no key) → always appended.
 *   • runId unseen → appended.
 *   • runId already present as a FINAL (`partial: false`) row → no-op (final is authoritative).
 *   • runId already present ONLY as a PARTIAL row, and the new row is FINAL → the file is rewritten with
 *     the partial row replaced by the final one (the recovered run supersedes its crash snapshot).
 *   • runId already present as a PARTIAL row and the new row is also PARTIAL → no-op (keep the first).
 * Returns true when the file was written (append or replace), false on a no-op.
 */
export function appendTokenLedgerRow(
  row: TokenLedgerRow,
  ledgerPath: string = TOKEN_LEDGER_PATH,
): boolean {
  const validated = tokenLedgerRowSchema.parse(row);
  if (validated.runId === null) {
    appendFileSync(ledgerPath, `${JSON.stringify(validated)}\n`);
    return true;
  }

  const existing = loadTokenLedger(ledgerPath);
  const priorIdx = existing.findIndex((r) => r.runId === validated.runId);
  if (priorIdx === -1) {
    appendFileSync(ledgerPath, `${JSON.stringify(validated)}\n`);
    return true;
  }

  const prior = existing[priorIdx];
  // Only path that mutates an existing row: a recovered run (final) replacing its own crash snapshot.
  if (prior.partial && !validated.partial) {
    existing[priorIdx] = validated;
    writeFileSync(ledgerPath, `${existing.map((r) => JSON.stringify(r)).join('\n')}\n`);
    return true;
  }
  return false; // final already recorded, or partial-over-partial — idempotent no-op
}
