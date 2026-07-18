import type { PipelineState } from '../state/pipeline-state';
import { gatesForStage } from './approval-gates';
import {
  appendApprovalLog,
  buildPendingApproval,
  type ApprovalLogEntry,
  type PendingApproval,
} from './approval-decision';
import { onHaltResumeSchema, buildHaltPayload } from './on-halt-decision';

/**
 * Story 13.4 — the thin `suspendOnHalt` orchestration helper a terminal-HALT site delegates to.
 *
 * Imports `@mastra/core` types only structurally (no runtime `@mastra/core` import) plus the pure
 * Story-13.2 reducers (`buildPendingApproval`/`appendApprovalLog`) + the Story-13.1 registry guard
 * (`gatesForStage`) + the on-halt decision subset (`on-halt-decision`). It owns the gate-activation
 * check, the suspend, the State mutations, the `resumeData` validation, and the `approvalLog` append.
 * The caller owns its `haltedOutput`/proceed-continuation shapes and its own `bail(...)` call.
 *
 * No co-located spec — it imports `@mastra/core` (structurally) and is covered by `tsc --noEmit` +
 * `on-halt-gate-step.harness.ts`. It mirrors `suspendForApproval` (approval-gate-step.ts) but pins the
 * on-halt vocabulary and adds the `gatesForStage` no-op short-circuit (`kind:'halt'`) so the caller's
 * existing D2 preserve path stays the default when the gate is unset. [Source: approval-gate-step.ts:1-85;
 * epic.13 §Story 13.4 AC1/AC2/AC3/AC4]
 */

/**
 * The execute-context slice the wrapper needs (structurally typed — no @mastra/core generics).
 *
 * Story 14.4 (Task 3) — generic over the run state `S extends PipelineState` (defaults to base
 * `PipelineState`). The on-halt machinery reads/writes ONLY base gate fields (`approvalGates`,
 * `pendingApproval`, `approvalLog`, `suspendedFor`, `terminalReason`), so it is generic over the base
 * state; `S` lets a caller's composed state flow through `setState`/the resolved-state outcome unchanged
 * (no contravariance break under `strictFunctionTypes`). [Source: story.14.4 Task 3; pipeline-state.ts:49,216-253]
 */
export interface OnHaltCtx<S extends PipelineState = PipelineState> {
  state: S;
  setState: (s: S) => Promise<void>;
  resumeData?: unknown;
  /** The engine's native suspend — returns the suspend sentinel the step must `return`. */
  suspend: (
    payload: Record<string, unknown>,
    options?: { resumeLabel?: string | string[] },
  ) => unknown;
}

export type OnHaltOutcome<S extends PipelineState = PipelineState> =
  // gate inactive → caller runs its existing D2 halt path unchanged (AC3).
  | { kind: 'halt' }
  // first pass (active) → caller returns the suspend sentinel.
  | { kind: 'suspend'; suspend: unknown }
  // resume pass (active) → proceed past the halt (AC1/AC4) or tear down (AC1). `state` carries the
  // post-resume State the helper already persisted (markers cleared + approvalLog appended, and on
  // abort terminalReason='abort') — the caller MUST spread THIS, not the stale pre-suspend `state`,
  // when it layers its own loop-exit flags on, or it would clobber the helper's resume mutations.
  | { kind: 'proceed'; decision: 'continue' | 'override'; state: S }
  | { kind: 'teardown'; decision: 'abort'; state: S };

/**
 * Guarded two-phase helper.
 *
 * INACTIVE (no-op): if `on-halt` is not opted-in for `opts.stage`, return `{ kind:'halt' }` immediately
 * — the caller then runs its EXISTING `setState(terminalReason:'halt', xHalted:true) + return haltedOutput`
 * path unchanged (the D2 preserve baseline; no suspend, no extra latency — FR24/FR19/AC3).
 *
 * FIRST PASS (active, suspend): mark state suspended-for-approval, record the pending request carrying the
 * escalation context, and return the engine's suspend sentinel (AC1).
 *
 * RESUME PASS (active, resolve): validate `{ decision, note? }` via `onHaltResumeSchema` (THROWS on a
 * non-on-halt decision — a gate must never proceed on garbage), append the decision to `approvalLog`,
 * clear the pending markers; on `abort` set `terminalReason='abort'` (→ FR23 teardown) and return
 * `{ kind:'teardown' }`; on `continue`/`override` return `{ kind:'proceed', decision }`. The caller's
 * proceed branch exits the bounded loop WITHOUT re-running the body (NFR1 — AC4).
 */
export async function suspendOnHalt<S extends PipelineState = PipelineState>(
  ctx: OnHaltCtx<S>,
  opts: {
    stage: string;
    site: string;
    escalation: string;
    resumeLabel?: string;
    now?: () => string;
    /**
     * Story 13.5 — fired on the FIRST/suspend pass AFTER `setState`, with the just-built
     * `pendingApproval`. The caller's closure renders + posts the non-blocking tracker comment (FR16),
     * using the issue-comment hook when no PR ref exists. Absent ⇒ byte-identical Story-13.4 behaviour.
     */
    onSuspend?: (pending: PendingApproval) => Promise<void>;
    /**
     * Story 13.5 — fired on the RESUME pass AFTER `setState`, with the appended `approvalLog` entry. The
     * caller's closure appends the decision row to the implementation report. Absent ⇒ no-op.
     */
    onResolve?: (entry: ApprovalLogEntry) => Promise<void>;
  },
): Promise<OnHaltOutcome<S>> {
  // ── Inactive → caller runs its existing D2 halt path unchanged (AC3; no payload assembly, no latency).
  if (!gatesForStage(opts.stage, ctx.state.approvalGates).includes('on-halt')) {
    return { kind: 'halt' };
  }
  const now = opts.now ?? (() => new Date().toISOString());

  // ── First pass — suspend ──
  if (ctx.resumeData === undefined) {
    const payload = buildHaltPayload({
      site: opts.site,
      escalation: opts.escalation,
      stage: opts.stage,
    });
    const pending = buildPendingApproval('on-halt', payload, now());
    await ctx.setState({
      ...ctx.state,
      suspendedFor: 'approval',
      // The pure reducer is gate-agnostic (gate: string); narrow to the state schema's closed gate
      // enum at this boundary — 'on-halt' is a real gate name.
      pendingApproval: pending as S['pendingApproval'],
    } as S);
    // Story 13.5 — fire the optional transport callback AFTER the suspend-pass setState; absent ⇒ no-op.
    if (opts.onSuspend) await opts.onSuspend(pending);
    return {
      kind: 'suspend',
      suspend: ctx.suspend(
        payload,
        opts.resumeLabel ? { resumeLabel: opts.resumeLabel } : undefined,
      ),
    };
  }

  // ── Resume pass — resolve ──
  const { decision } = onHaltResumeSchema.parse(ctx.resumeData); // throws → caller stays suspended
  const entry: ApprovalLogEntry = { gate: 'on-halt', decision, at: now() };
  const nextState: S = {
    ...ctx.state,
    suspendedFor: undefined,
    pendingApproval: undefined,
    approvalLog: appendApprovalLog(ctx.state.approvalLog, entry) as S['approvalLog'],
    ...(decision === 'abort' ? { terminalReason: 'abort' as const } : {}),
  } as S;
  await ctx.setState(nextState);
  // Story 13.5 — fire the optional audit callback AFTER the resume-pass setState; absent ⇒ no-op.
  if (opts.onResolve) await opts.onResolve(entry);
  return decision === 'abort'
    ? { kind: 'teardown', decision, state: nextState }
    : { kind: 'proceed', decision, state: nextState };
}
