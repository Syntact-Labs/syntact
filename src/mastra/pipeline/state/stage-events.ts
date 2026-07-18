/**
 * Per-stage completion telemetry (task.73) — a durable, append-only log of stage-completion events for
 * the interactive pipeline. Every `currentStage` write site spreads {@link withStageEvent} so that stage
 * progress lives in state (`stageEvents`) rather than only in the ephemeral `[pipeline:stage-N]` stdout
 * banners or the version-fragile trace spans.
 *
 * `@mastra/core`-free (zod only) so this module and its `.spec.ts` load under
 * `node --experimental-strip-types --test`, matching `pipeline-state.ts` (which imports the schema below).
 * [Source: task.73 §4; ADR 0001 — `stageEvents` is observability-only, NEVER read for control flow.]
 *
 * Bounded by construction: the develop / QA loops are capped (`MAX_ITER=5`, `MAX_QA_CYCLES=5`), so a run
 * accrues at most ~30 events. The array is additive-only durable state — a pre-change suspended run
 * resumes with `stageEvents: []` (the schema default).
 */
import { z } from 'zod';

/** One stage-completion event: the stage label, an ISO timestamp, and optional token/detail context. */
export const stageEventSchema = z
  .object({
    stage: z
      .string()
      .describe('Stage label — the same value written to `currentStage` at this site.'),
    at: z
      .string()
      .describe('ISO-8601 completion timestamp (new Date().toISOString() at the write site).'),
    tokensTotal: z
      .number()
      .int()
      .optional()
      .describe(
        'Running per-run token total at this event (readRunTokenUsage(requestContext).totalTokens). ' +
          'Present only where a token counter is in scope (the develop/QA loop bodies, finalise, commit); ' +
          'absent for zero-token spine steps. Consecutive deltas are a documented undercount when ' +
          'callsWithoutUsage > 0.',
      ),
    detail: z
      .string()
      .optional()
      .describe(
        'Optional stage context, e.g. `iter=2` (develop loop) or `gate=CONCERNS` (QA loop).',
      ),
  })
  .describe('A single stage-completion event (task.73).');

export type StageEvent = z.infer<typeof stageEventSchema>;

/** The minimal read shape {@link withStageEvent} needs from state — just the prior event log. */
export interface StageEventCarrier {
  stageEvents?: readonly StageEvent[] | undefined;
}

/** Optional extras for a stage event. `at` is injectable so specs/harnesses assert deterministically. */
export interface StageEventExtras {
  tokensTotal?: number | undefined;
  detail?: string | undefined;
  /** ISO timestamp override; defaults to `new Date().toISOString()`. */
  at?: string | undefined;
}

/**
 * Build the `{ currentStage, stageEvents }` partial to spread into a `setState` call at a stage boundary.
 * Appends one event to the prior `state.stageEvents` (never mutates), so it MUST be given the SAME state
 * object being spread into `setState` (`state`, `r.state`, or `resolved`) — otherwise the append is lost.
 *
 * ```ts
 * await setState({ ...state, someField, ...withStageEvent(state, 'create-branch') });
 * ```
 *
 * A blank `detail` (`''`) is dropped so the field stays absent rather than empty (matches the schema's
 * optional semantics and keeps the file-variant baselines clean).
 */
export function withStageEvent(
  state: StageEventCarrier,
  stage: string,
  extras: StageEventExtras = {},
): { currentStage: string; stageEvents: StageEvent[] } {
  const event: StageEvent = {
    stage,
    at: extras.at ?? new Date().toISOString(),
    ...(typeof extras.tokensTotal === 'number' ? { tokensTotal: extras.tokensTotal } : {}),
    ...(extras.detail ? { detail: extras.detail } : {}),
  };
  return {
    currentStage: stage,
    stageEvents: [...(state.stageEvents ?? []), event],
  };
}

/** Per-stage wall-clock duration derived from consecutive events. */
export interface StageDuration {
  stage: string;
  durationMs: number;
}

/**
 * Pure per-stage duration derivation: each event's duration is the gap to the PREVIOUS event's `at`,
 * with the first event anchored to `startedAt` (the run-start timestamp) when supplied — else anchored to
 * itself (duration 0). A non-parseable timestamp yields a 0 duration for that entry rather than `NaN`.
 * Empty input ⇒ `[]`.
 */
export function stageDurations(
  events: readonly StageEvent[],
  startedAt?: string | null,
): StageDuration[] {
  const out: StageDuration[] = [];
  for (let i = 0; i < events.length; i++) {
    const t = Date.parse(events[i].at);
    const anchorIso = i === 0 ? (startedAt ?? undefined) : events[i - 1].at;
    const anchor = anchorIso ? Date.parse(anchorIso) : t;
    const durationMs = Number.isFinite(t) && Number.isFinite(anchor) ? t - anchor : 0;
    out.push({ stage: events[i].stage, durationMs });
  }
  return out;
}

/** Per-stage token delta; `null` when the event carries no `tokensTotal` (a zero-token spine step). */
export interface StageTokenDelta {
  stage: string;
  tokenDelta: number | null;
}

/**
 * Pure per-stage token-delta derivation: the difference between an event's `tokensTotal` and the last
 * event that carried one (baseline 0). Events without `tokensTotal` contribute a `null` delta and do NOT
 * advance the running baseline, so the next token-bearing event's delta is still measured from the last
 * real total. Empty input ⇒ `[]`.
 */
export function stageTokenDeltas(events: readonly StageEvent[]): StageTokenDelta[] {
  const out: StageTokenDelta[] = [];
  let prev = 0;
  for (const e of events) {
    if (typeof e.tokensTotal !== 'number') {
      out.push({ stage: e.stage, tokenDelta: null });
      continue;
    }
    out.push({ stage: e.stage, tokenDelta: e.tokensTotal - prev });
    prev = e.tokensTotal;
  }
  return out;
}

/** A per-stage token delta that always carries a real number (null spine stages dropped). */
export interface PerStageTokenDelta {
  stage: string;
  tokenDelta: number;
}

/**
 * task.113 — the ledger-facing projection of {@link stageTokenDeltas}: the SAME ordered delta series with
 * the `null`-delta spine stages (events without a `tokensTotal`) dropped, so every entry carries a real
 * number. This is the mapping `live-report.ts` already does inline before aggregating (`aggregateStages`
 * skips `tokenDelta === null`); made a named, tested shim here so the universal token ledger (central JSONL
 * + the in-repo `token-cost-ledger.md` per-stage detail) derives its `perStage[]` from ONE place rather than
 * re-implementing the null-filter at each call site. Order is preserved; empty input ⇒ `[]`.
 *
 * NOTE: this is a pure projection, NOT a second capture path — the source of truth stays task.73's
 * `stageEvents[].tokensTotal`. Adds no new counter and stays `@mastra/core`-free.
 */
export function perStageTokenDeltas(events: readonly StageEvent[]): PerStageTokenDelta[] {
  const out: PerStageTokenDelta[] = [];
  for (const d of stageTokenDeltas(events)) {
    if (d.tokenDelta !== null) out.push({ stage: d.stage, tokenDelta: d.tokenDelta });
  }
  return out;
}
