import type { PipelineState } from '../state/pipeline-state';
import {
  appendApprovalLog,
  buildPendingApproval,
  resolveApprovalOutcome,
  type ApprovalOutcome,
  type PendingApproval,
} from './approval-decision';

/**
 * Story 13.2 — the thin step-suspend orchestration helper a concrete gate step (13.3+) delegates to.
 *
 * Imports `@mastra/core` types only structurally (no runtime `@mastra/core` import) plus the pure
 * `approval-decision` helpers. It owns the suspend, the State mutations, the `resumeData` validation,
 * and the `approvalLog` append. The caller owns the Story-13.1 `gatesForStage` activation check, the
 * suspend `payload` contents, and its own `bail({ ok:false, ... })` output shape. No co-located spec —
 * covered by `tsc --noEmit` + `approval-gate-step.harness.ts`. [story.13.2 AC1/AC2/AC3]
 */

/**
 * The execute-context slice the wrapper needs (structurally typed — no @mastra/core generics).
 *
 * Story 14.4 (Task 3) — generic over the run state `S extends PipelineState` (defaults to the base
 * `PipelineState`). The gate machinery reads/writes ONLY base gate fields (`approvalGates`,
 * `pendingApproval`, `approvalLog`, `suspendedFor`, `terminalReason` — all in `pipelineStateSchema`),
 * so it is genuinely generic over the base state; the `S` parameter lets a caller's composed state
 * (e.g. `WorkItemPipelineState`) flow through `setState` unchanged (its `setState` is `(s: S) => …`,
 * so no contravariance break under `strictFunctionTypes`). This replaces the prior hard
 * `WorkItemPipelineState` coupling. [Source: story.14.4 Task 3; pipeline/state/pipeline-state.ts:49,216-253]
 */
export interface ApprovalGateCtx<S extends PipelineState = PipelineState> {
  state: S;
  setState: (s: S) => Promise<void>;
  resumeData?: unknown;
  /** The engine's native suspend — returns the suspend sentinel the step must `return`. */
  suspend: (
    payload: Record<string, unknown>,
    options?: { resumeLabel?: string | string[] },
  ) => unknown;
}

export interface ApprovalGateOpts {
  gate: string;
  /** Built lazily so a no-op (inactive) caller never pays for payload assembly. Gate context only — NFR8. */
  buildPayload: () => Record<string, unknown>;
  resumeLabel?: string;
  /** ISO clock injection (testability); defaults to Date.now-based ISO. */
  now?: () => string;
  /** Approver identity when the transport supplies it (Story 13.5); waiver enforcement is 13.8. */
  approver?: string;
  /**
   * Story 13.5 — fired on the FIRST/suspend pass AFTER `setState`, with the just-built `pendingApproval`.
   * The concrete gate's closure renders + posts the non-blocking tracker comment here (FR16: the closure,
   * not this primitive, wraps the adapter call in the `nonBlocking` hook). Absent ⇒ byte-identical
   * Story-13.2 behaviour (FR19 autonomous baseline preserved). [Source: epic.13 §Story 13.5 design seam]
   */
  onSuspend?: (pending: PendingApproval) => Promise<void>;
  /**
   * Story 13.5 — fired on the RESUME pass AFTER `setState`, with the resolved `ApprovalOutcome`. The
   * concrete gate's closure appends the decision row to the implementation report here. Absent ⇒ no-op.
   */
  onResolve?: (outcome: ApprovalOutcome) => Promise<void>;
}

/**
 * Two-phase suspend/resolve primitive. FIRST pass (no resumeData): mark state suspended-for-approval,
 * record the pending request, and return the engine's suspend sentinel. RESUME pass (resumeData present):
 * validate `{ decision, note? }`, append the decision to approvalLog, clear the pending markers, and —
 * on teardown — set terminalReason so classifyCleanup tears the run down (FR23). Returns the discriminated
 * ApprovalOutcome on resume so the caller continues (proceed) or `return bail(...)` (teardown). On the
 * first pass it returns the suspend sentinel, which the caller must `return`. [story.13.2 AC1/AC2/AC3]
 *
 * NFR8: the suspend `payload` and `pendingApproval` carry only gate context (DoD summary, PR URL,
 * questions) — never a resolved secret/token. The caller's `buildPayload` must honour this.
 */
export async function suspendForApproval<S extends PipelineState = PipelineState>(
  ctx: ApprovalGateCtx<S>,
  opts: ApprovalGateOpts,
): Promise<ApprovalOutcome | unknown> {
  const now = opts.now ?? (() => new Date().toISOString());

  // ── First pass — suspend ──
  if (ctx.resumeData === undefined) {
    const requestedAt = now();
    const payload = opts.buildPayload();
    const pending = buildPendingApproval(opts.gate, payload, requestedAt);
    await ctx.setState({
      ...ctx.state,
      suspendedFor: 'approval',
      // The pure reducer is gate-agnostic (gate: string); narrow to the state schema's closed gate
      // enum at this boundary — opts.gate is a real gate name supplied by the caller.
      pendingApproval: pending as S['pendingApproval'],
    } as S);
    // Story 13.5 — fire the optional transport callback AFTER the suspend-pass setState. The closure
    // owns the non-blocking wrap (FR16), so its own failure cannot abort the suspend; absent ⇒ no-op.
    if (opts.onSuspend) await opts.onSuspend(pending);
    return ctx.suspend(payload, opts.resumeLabel ? { resumeLabel: opts.resumeLabel } : undefined);
  }

  // ── Resume pass — resolve ──
  const outcome = resolveApprovalOutcome({
    gate: opts.gate,
    resumeData: ctx.resumeData,
    at: now(),
    by: opts.approver,
  });
  await ctx.setState({
    ...ctx.state,
    suspendedFor: undefined,
    pendingApproval: undefined,
    approvalLog: appendApprovalLog(ctx.state.approvalLog, outcome.logEntry) as S['approvalLog'],
    ...(outcome.kind === 'teardown' ? { terminalReason: outcome.terminalReason } : {}),
  } as S);
  // Story 13.5 — fire the optional audit callback AFTER the resume-pass setState; absent ⇒ no-op.
  if (opts.onResolve) await opts.onResolve(outcome);
  return outcome;
}
