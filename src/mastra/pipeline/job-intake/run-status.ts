// task.122 (roadmap P0-4) — the async job-intake STATUS mapper: turn a persisted workflow run (read back
// via Mastra's `getWorkflowRunById`) into the `GET /runs/:id` response so an unattended caller can poll a
// run's outcome without holding a synchronous connection.
//
// Two concerns, both PURE and `@mastra/core`-free (so the co-located spec runs under
// `node --experimental-strip-types`, like `run-outcome.ts` / `auth-backend.ts`):
//   1. `extractRunFields` — defensively pull `status` + (best-effort) `terminalReason` / `tokenUsage` out of
//      the loosely-typed persisted-run record. The Mastra `WorkflowState` shape exposes `status` reliably;
//      the pipeline's own `terminalReason` / `tokenUsage` live in the durable run state, which different
//      Mastra versions surface under `result` / `state` / `payload`, so we search a bounded set of containers.
//   2. `mapRunStatus` — reconcile that into a single caller-facing outcome, reusing `classifyRunOutcome`
//      (the SAME reconciliation `scripts/pipeline.ts` prints) for terminal runs, and reporting an in-flight
//      run as `phase: 'running'` without pretending it "finished".

import { classifyRunOutcome, type TerminalReason } from '../agents/run-outcome.ts';

/**
 * Mastra workflow statuses that mean the run has REACHED a terminal (no further steps will execute).
 * `success` covers both a genuine completion and a `bail()`ed non-acceptance — `classifyRunOutcome`
 * disambiguates those via `terminalReason`. The rest are hard terminals. Every other `WorkflowRunStatus`
 * (`running` / `suspended` / `waiting` / `pending` / `paused` / `skipped`) is still in-flight.
 */
export const TERMINAL_RUN_STATUSES = [
  'success',
  'failed',
  'canceled',
  'bailed',
  'tripwire',
] as const;

/** Per-run token usage shape (mirrors `work-item-extension.ts` `tokenUsage`); surfaced when persisted. */
export interface RunTokenUsageView {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  calls: number;
  callsWithoutUsage: number;
}

/** The loosely-typed fields pulled out of a persisted run record before reconciliation. */
export interface ExtractedRunFields {
  status: string;
  terminalReason: string | null;
  tokenUsage: RunTokenUsageView | null;
}

/** The `GET /runs/:id` response body. */
export interface RunStatusResponse {
  runId: string;
  /** Raw Mastra workflow status (`running` | `success` | `failed` | `suspended` | …). */
  status: string;
  /** `terminal` once the run has stopped; `running` while it is still in flight. */
  phase: 'running' | 'terminal';
  /** True only for a terminal run whose work item was accepted (`classifyRunOutcome`). */
  accepted: boolean;
  /** The pipeline's terminal reason when known (`completed` / `non-acceptance` / `infra-error` / …), else null. */
  terminalReason: string | null;
  /** task.96/105 — true for an INCONCLUSIVE terminal (`infra-error` / `budget-exceeded`). */
  inconclusive: boolean;
  /** One-line human verdict (from `classifyRunOutcome` for terminal runs, else an in-flight note). */
  outcomeLabel: string;
  /** Per-run token usage when persisted (task.46), else null. */
  tokenUsage: RunTokenUsageView | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

/** A `tokenUsage` object is accepted only when its five numeric fields are all present and numeric. */
function asTokenUsage(v: unknown): RunTokenUsageView | null {
  if (!isRecord(v)) return null;
  const keys = [
    'inputTokens',
    'outputTokens',
    'totalTokens',
    'calls',
    'callsWithoutUsage',
  ] as const;
  if (!keys.every((k) => typeof v[k] === 'number')) return null;
  return {
    inputTokens: v.inputTokens as number,
    outputTokens: v.outputTokens as number,
    totalTokens: v.totalTokens as number,
    calls: v.calls as number,
    callsWithoutUsage: v.callsWithoutUsage as number,
  };
}

/**
 * Defensively extract `{ status, terminalReason, tokenUsage }` from a **raw persisted-run snapshot**
 * (a `WorkflowRunState`, read by the route via `mastra.getStorage().stores.workflows.getWorkflowRunById`).
 *
 * `status` is read off the top level (`snapshot.status`). `terminalReason` and `tokenUsage` are written by
 * the pipeline via `setState`, and Mastra persists that state at **`snapshot.context.__state`** — the
 * canonical location scanned first here. NOTE: the *workflow-level* `Workflow.getWorkflowRunById` projection
 * deliberately strips `__state` (`const { __state, ...} = rawSteps`), so this function MUST be fed the raw
 * storage snapshot, not that projection — otherwise `terminalReason` resolves to null and a `bail()`ed
 * non-acceptance is mis-reported as accepted. The remaining containers (`state` / `result` / `payload` /
 * `initialState` / `result.state`) are defensive fallbacks for varied/older snapshot shapes. Returns `null`
 * when the run was not found (the caller maps that to 404).
 */
export function extractRunFields(
  raw: Record<string, unknown> | null | undefined,
): ExtractedRunFields | null {
  if (!raw) return null;

  const status = typeof raw.status === 'string' ? raw.status : 'unknown';

  const nested = (key: string): Record<string, unknown> | undefined =>
    isRecord(raw[key]) ? (raw[key] as Record<string, unknown>) : undefined;
  // Canonical: the pipeline's setState-driven state lives at snapshot.context.__state.
  const contextStateRaw = nested('context')?.__state;
  const contextState = isRecord(contextStateRaw) ? contextStateRaw : undefined;
  const resultStateRaw = nested('result')?.state;
  const resultState = isRecord(resultStateRaw) ? resultStateRaw : undefined;

  // Ordered: canonical context.__state first, then defensive fallbacks (varied/older snapshot shapes).
  const containers: Array<Record<string, unknown> | undefined> = [
    contextState,
    raw,
    nested('state'),
    resultState,
    nested('result'),
    nested('payload'),
    nested('initialState'),
  ];

  let terminalReason: string | null = null;
  let tokenUsage: RunTokenUsageView | null = null;
  for (const c of containers) {
    if (!c) continue;
    if (terminalReason === null && typeof c.terminalReason === 'string') {
      terminalReason = c.terminalReason;
    }
    if (tokenUsage === null) {
      const tu = asTokenUsage(c.tokenUsage);
      if (tu) tokenUsage = tu;
    }
    if (terminalReason !== null && tokenUsage !== null) break;
  }

  return { status, terminalReason, tokenUsage };
}

/**
 * Reconcile extracted run fields into the `GET /runs/:id` response.
 *
 * Terminal runs (`TERMINAL_RUN_STATUSES`) are classified with `classifyRunOutcome` — the exact same
 * status↔terminalReason reconciliation `scripts/pipeline.ts` uses, so a `bail()`ed non-acceptance is
 * reported as `accepted: false` (not a false "finished, accepted"), and `infra-error` / `budget-exceeded`
 * are surfaced as `inconclusive`. An in-flight run reports `phase: 'running'` with a plain note and never
 * claims an outcome.
 */
export function mapRunStatus(runId: string, fields: ExtractedRunFields): RunStatusResponse {
  const { status, terminalReason, tokenUsage } = fields;
  const isTerminal = (TERMINAL_RUN_STATUSES as readonly string[]).includes(status);

  if (!isTerminal) {
    return {
      runId,
      status,
      phase: 'running',
      accepted: false,
      terminalReason: terminalReason ?? null,
      inconclusive: false,
      outcomeLabel: `Run in progress — status: ${status}. Poll again for the terminal outcome.`,
      tokenUsage,
    };
  }

  const outcome = classifyRunOutcome(status, terminalReason ?? undefined);
  return {
    runId,
    status,
    phase: 'terminal',
    accepted: outcome.accepted,
    terminalReason: (terminalReason as TerminalReason | null) ?? null,
    inconclusive: outcome.inconclusive === true,
    outcomeLabel: outcome.label,
    tokenUsage,
  };
}
