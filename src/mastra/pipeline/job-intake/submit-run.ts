// task.122 (roadmap P0-4) — the async job-intake SUBMISSION helper: create a workflow run, return its
// `runId` immediately, and kick the run off in the BACKGROUND (detached from the caller's request path) so
// an unattended trigger (webhook / queue / cron) gets a fire-and-forget acknowledgement instead of holding a
// synchronous HTTP connection for the whole (clone → review → develop → PR → QA) run.
//
// Reuses the EXISTING Mastra run lifecycle + `runId` (ADR 0001 — the engine owns the run; `runId` is already
// the ledger dedupe key): this is `scripts/pipeline.ts`'s `createRun()` → `{ runId }` → `run.start(...)`
// flow, minus the interactive suspend/resume loop, and with `start()` left un-awaited. NO parallel run-state
// store is introduced — the run persists in the same composite storage every other run uses, so `GET /runs/:id`
// (see `run-status.ts`) reads it back through Mastra's own `getWorkflowRunById`.
//
// Kept dependency-free (structural `StartableWorkflow` typing, no `@mastra/core` import) so the co-located
// spec runs under `node --experimental-strip-types` — the same constraint `resume-run.ts` / `auth-backend.ts`
// honour. The concrete `mastra.getWorkflow(...)` handle (which IS `@mastra/core`) is passed in by the live
// route module (`server/runs-route.ts`), cast to this structural shape exactly as `scripts/pipeline.ts` does.

/** The minimal slice of a startable Mastra run this helper drives (mirrors `scripts/pipeline.ts`'s `StartableRun`). */
export interface StartableRun {
  readonly runId: string;
  start(opts: { inputData: unknown; outputOptions?: { includeState?: boolean } }): Promise<unknown>;
}

/** The minimal slice of a startable Mastra workflow: `createRun()` yields a `StartableRun`. */
export interface StartableWorkflow {
  createRun(): Promise<StartableRun>;
}

/** The acknowledgement returned to the submitter — a run id to poll `GET /runs/:id` with. */
export interface SubmitRunResult {
  runId: string;
}

export interface SubmitRunOptions {
  /**
   * Invoked if the detached background run REJECTS (throws before reaching a terminal). A background run's
   * failure has no request to surface on, so without this the rejection would be an unhandled promise
   * rejection. The caller (route module) wires this to the server logger. Terminal non-acceptance is NOT
   * an error here — it resolves normally and is read back later via `GET /runs/:id`.
   */
  onError?: (error: unknown, runId: string) => void;
  /**
   * task.125 — the in-flight-run gauge seam. `onRunStart` fires exactly once, immediately BEFORE the run is
   * dispatched; `onRunEnd` fires exactly once when the background run SETTLES (resolve OR reject), from a
   * `.finally()` — so the pair is SYMMETRIC and the gauge is leak-free by construction even on a mid-run
   * rejection. Injected (not a direct `runMetrics` call) to keep this helper `@mastra/core`-free and unit-
   * testable; the route module (`server/runs-route.ts`) wires them to `runMetrics.recordRunStart/End`.
   * Both are optional — omitted ⇒ no gauge movement (the CLI path, `scripts/pipeline.ts`, does not use them).
   */
  onRunStart?: () => void;
  onRunEnd?: () => void;
}

/**
 * Create a run, return its `runId` immediately, and start it in the background.
 *
 * The `run.start(...)` promise is deliberately NOT awaited — that is the whole point of the async intake:
 * the run executes detached from the submitter's connection. A `.catch` is attached so a mid-run rejection
 * is routed to `onError` (and can never become an unhandled rejection); the run's SUBSTANTIVE outcome
 * (accepted / non-acceptance / terminalReason) is not read here — it is polled later off durable state.
 *
 * `outputOptions: { includeState: true }` mirrors `scripts/pipeline.ts` so the run persists its full state
 * (the same snapshot `getWorkflowRunById` reads); the resolved value is intentionally discarded.
 */
export async function submitRun(
  workflow: StartableWorkflow,
  inputData: unknown,
  opts: SubmitRunOptions = {},
): Promise<SubmitRunResult> {
  const run = await workflow.createRun();
  const { runId } = run;

  // task.125 — mark the run in-flight BEFORE dispatch so the gauge reflects it the instant it is accepted.
  opts.onRunStart?.();

  // Detach: start the run without awaiting so the caller returns 202 immediately. The `.catch` keeps a
  // background rejection from becoming an unhandled promise rejection; the `.finally` decrements the in-flight
  // gauge on EITHER settlement (leak-free); `void` marks the intentional fire-and-forget so lint does not flag
  // the floating promise. The try/catch guards the SYNCHRONOUS-throw edge: a conforming `start()` returns a
  // promise, but if it threw before returning one the `.finally` would never attach and the gauge would leak
  // (+1 forever) — so on a sync throw we decrement here and re-throw, keeping the leak-free invariant absolute.
  try {
    void run
      .start({ inputData, outputOptions: { includeState: true } })
      .catch((error: unknown) => opts.onError?.(error, runId))
      .finally(() => opts.onRunEnd?.());
  } catch (error) {
    opts.onRunEnd?.();
    throw error;
  }

  return { runId };
}
