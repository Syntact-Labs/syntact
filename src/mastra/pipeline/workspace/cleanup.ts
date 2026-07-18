import { rm as fsRm, readdir as fsReaddir, stat as fsStat } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';
import type {
  WorkflowFinishCallbackResult,
  WorkflowErrorCallbackInfo,
  WorkflowRunStatus,
} from '@mastra/core/workflows';
import type { WorkspaceSandbox } from '@mastra/core/workspace';
// Runtime relative import carries the `.ts` extension on purpose: cleanup.ts has a co-located
// spec run under `node --experimental-strip-types`, and implementation-report.ts is itself
// relative-import-free (node: builtins only) so it strips-and-loads cleanly (dev-record.ts pattern).
import {
  finaliseReport,
  type FinalStatus,
} from '../../tools/develop-story/implementation-report.ts';
// Same strip-types rationale as above: usage-accounting.ts is `@mastra/core`-free and relative-import-free,
// so the explicit `.ts` extension loads under `node --experimental-strip-types`.
import {
  formatRunTokenCost,
  readRunTokenUsage,
  type RunTokenUsage,
} from '../agents/usage-accounting.ts';

// ── Task 5 mirror: the discriminator the predicate reads (added to state.ts) ──
// Kept in lockstep with the `terminalReason` enum in
// src/mastra/pipelines/develop-story/state.ts. Duplicated deliberately: cleanup.ts must
// not relative-import state.ts (that would break node:test strip-and-run). Drift is caught
// by `tsc --noEmit` on the assembly epic's wiring (which reads state.terminalReason and
// calls classifyCleanup).
export type TerminalReason = 'completed' | 'deny' | 'abort' | 'halt';
export type CleanupDisposition = 'cleanup' | 'preserve';

// ── Task 1: pure disposition predicate (decision D2) ──
// Classifies a run's terminal/paused outcome into clean-up vs preserve. Side-effect-free.
//   success                              → cleanup  (clean completion)
//   bailed + terminalReason deny/abort   → cleanup  (gate deny/abort)
//   suspended / paused / waiting         → preserve (durability/approval suspend; FR12/NFR10)
//   bailed + terminalReason halt/absent  → preserve (D2 — HALT/escalation keeps its anchor)
//   failed / tripwire                    → preserve (conservative — leave dir for diagnosis)
//   anything else                        → preserve (safe default)
export function classifyCleanup(args: {
  status: WorkflowRunStatus;
  terminalReason?: TerminalReason;
}): CleanupDisposition {
  const { status, terminalReason } = args;
  if (status === 'success') return 'cleanup';
  if (status === 'bailed' && (terminalReason === 'deny' || terminalReason === 'abort')) {
    return 'cleanup';
  }
  return 'preserve';
}

export const shouldCleanup = (args: {
  status: WorkflowRunStatus;
  terminalReason?: TerminalReason;
}): boolean => classifyCleanup(args) === 'cleanup';

// ── Task 2: best-effort teardown ──
type Logger = { warn: (msg: string) => void };
const noopLogger: Logger = { warn: () => {} };

// Tears down the bound sandbox then removes the per-run working dir. Best-effort and
// secret-free: a failed destroy() or rm logs a warning (no secrets) and continues — a
// lifecycle callback must never crash the run teardown (NFR8).
export async function cleanupRun(opts: {
  workingDir: string;
  sandbox?: Pick<WorkspaceSandbox, 'destroy'> | undefined;
  rm?: typeof fsRm;
  logger?: Logger;
}): Promise<void> {
  const { workingDir, sandbox, rm = fsRm, logger = noopLogger } = opts;
  try {
    await sandbox?.destroy?.();
  } catch (err) {
    logger.warn(
      `cleanupRun: sandbox.destroy() failed — ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  try {
    await rm(workingDir, { recursive: true, force: true });
  } catch (err) {
    logger.warn(
      `cleanupRun: rm(workingDir) failed — ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

// ── Task 3: out-of-band TTL orphan sweeper ──
// Reclaims orphaned per-run working dirs left by hard kills (which skip onError). Operates
// strictly within workspaceRoot (the filesystem) and never touches the LibSQL snapshot
// store, so a preserved HALT/suspend snapshot survives the sweep (its working dir, if swept,
// re-materializes from origin — FR12a). Skips any run still in-flight (isActive) so a live
// run's clone is never swept mid-run. Returns the swept dir names.
export async function sweepOrphans(opts: {
  workspaceRoot: string;
  ttlMs: number;
  now: number;
  isActive?: (runId: string) => boolean | Promise<boolean>;
  readdir?: typeof fsReaddir;
  stat?: typeof fsStat;
  rm?: typeof fsRm;
}): Promise<string[]> {
  const { workspaceRoot, ttlMs, now } = opts;
  const readdir = opts.readdir ?? fsReaddir;
  const stat = opts.stat ?? fsStat;
  const rm = opts.rm ?? fsRm;
  const isActive = opts.isActive ?? (() => false);

  const entries = await readdir(workspaceRoot, { withFileTypes: true });
  const swept: string[] = [];
  for (const entry of entries) {
    const name = entry.name;
    // scope guard: only direct, simple-named children of workspaceRoot — reject `.`/`..`,
    // path separators, and absolute paths so the sweep can never escape the root.
    if (
      name === '.' ||
      name === '..' ||
      name.includes('/') ||
      name.includes('\\') ||
      isAbsolute(name)
    ) {
      continue;
    }
    if (!entry.isDirectory()) continue;
    const full = join(workspaceRoot, name);
    const info = await stat(full);
    const age = now - info.mtimeMs;
    if (age <= ttlMs) continue; // too fresh
    if (await isActive(name)) continue; // live run — never sweep mid-run
    await rm(full, { recursive: true, force: true });
    swept.push(name);
  }
  return swept;
}

// ── Task 4: lifecycle-hook factory (thin; reads status + state + requestContext) ──
// Returns { onFinish, onError } for createWorkflow(..., { onFinish, onError }) (wired by
// the Workflow Foundation epic). Each callback classifies the terminal outcome and, on a
// cleanup disposition, runs cleanupRun against state.workingDir + the live sandbox handle
// (requestContext.get('sandbox'), set by 6.3); on preserve it is a no-op.
export function createCleanupHooks(opts?: { rm?: typeof fsRm; logger?: Logger }) {
  const rm = opts?.rm ?? fsRm;
  const logger = opts?.logger ?? noopLogger;

  const handle = async (info: {
    status: WorkflowRunStatus;
    state: Record<string, any>;
    requestContext: { get: (k: string) => unknown };
  }) => {
    const terminalReason = info.state?.terminalReason as TerminalReason | undefined;
    if (classifyCleanup({ status: info.status, terminalReason }) !== 'cleanup') return; // preserve → no-op
    const workingDir = info.state?.workingDir as string | undefined;
    if (!workingDir) return;
    const sandbox = info.requestContext.get('sandbox') as WorkspaceSandbox | undefined;
    await cleanupRun({ workingDir, sandbox, rm, logger });
  };

  return {
    onFinish: (result: WorkflowFinishCallbackResult) => handle(result),
    onError: (errorInfo: WorkflowErrorCallbackInfo) => handle(errorInfo),
  };
}

// ── Story 11.4 (Task 3): report-finalisation lifecycle hooks ──
// Map a terminal/paused outcome → the report's Final Status. `success` returns null because the
// SUCCESS path finalises the report deterministically in step code (Task 4) so it can be asserted +
// committed; the hook only owns the FAILURE / ABORT / HALT terminal path. Mirrors classifyCleanup's
// terminalReason discrimination.
function reportFinalStatus(
  status: WorkflowRunStatus,
  terminalReason?: TerminalReason,
): FinalStatus | null {
  if (status === 'success') return null; // already finalised in step code (idempotent overlap)
  if (terminalReason === 'deny' || terminalReason === 'abort') return 'Aborted';
  if (terminalReason === 'halt') return 'Halted';
  return 'Failed'; // failed / tripwire / absent terminalReason
}

// Returns { onFinish, onError } that finalise the audit-trail report on a failure/abort/halt
// terminal path. Composed BEFORE createCleanupHooks at registration (develop-story-workflow.ts) so
// the report is finalised in-place BEFORE cleanupRun removes workingDir on a cleanup disposition; on
// a preserve disposition the finalised report survives on disk for diagnosis/resume (IV1). Best-effort
// and secret-free: a thrown finalisation logs a warning and never crashes teardown (NFR8 — same
// contract as cleanupRun). [Source: story.11.4 Task 3; cleanup.ts:113-138]
export function createReportFinalisationHooks(opts?: { logger?: Logger; now?: () => string }) {
  const logger = opts?.logger ?? noopLogger;
  const now = opts?.now ?? (() => new Date().toISOString());

  const handle = async (info: {
    status: WorkflowRunStatus;
    state: Record<string, any>;
    requestContext?: { get: (k: string) => unknown };
  }) => {
    const reportPath = info.state?.reportPath as string | undefined;
    if (!reportPath) return; // no report bootstrapped (e.g. HALT before the first stage append)
    const terminalReason = info.state?.terminalReason as TerminalReason | undefined;
    const finalStatus = reportFinalStatus(info.status, terminalReason);
    if (!finalStatus) return; // success → finalised deterministically by the success path (Task 4)
    // task.60 — read the live per-run token counter off requestContext (the source of truth, folded in
    // by EVERY agent call this run) so a terminal that hard-errors BEFORE commit/finalise — which never
    // copies the counter into state.tokenUsage — still stamps a real figure rather than `unavailable`.
    // Fall back to the state copy when requestContext is absent (e.g. a hand-constructed info in tests).
    const usage: RunTokenUsage | undefined = info.requestContext
      ? readRunTokenUsage(info.requestContext)
      : (info.state?.tokenUsage as RunTokenUsage | undefined);
    try {
      finaliseReport({
        reportPath,
        finalStatus,
        finishedAt: now(),
        tokenCost: formatRunTokenCost(usage),
      });
    } catch (err) {
      logger.warn(
        `createReportFinalisationHooks: finaliseReport failed — ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  };

  return {
    onFinish: (result: WorkflowFinishCallbackResult) => handle(result),
    onError: (errorInfo: WorkflowErrorCallbackInfo) => handle(errorInfo),
  };
}
