/**
 * Pure, strip-types-safe core for `dogfood-cycle.ts` (task.71): CLI parsing, archive naming, and the
 * cycle exit-code contract — everything spec-pinned in `dogfood-cycle-core.spec.ts` without loading
 * the octokit/tsx-only orchestrator.
 */
import path from 'node:path';
import type { RunKind } from './dogfood-remote-core.ts';

/** Root of the durable per-run report archive (under gitignored `.e2e/`). */
export const ARCHIVE_ROOT = path.join('.e2e', 'archive', 'live');

/** The cycle's documented exit-code contract. */
export const CYCLE_EXIT = {
  /** Run accepted AND structural gate green. */
  ok: 0,
  /** Run finished but not accepted, or structural/budget regression (findings emitted). */
  regression: 1,
  /** CLI usage error. */
  usage: 2,
  /** Precondition/reset failure — aborted BEFORE any tokens were spent. */
  precondition: 3,
  /**
   * task.82 — run suspended at an approval gate (e.g. `pre-finalise`): the PR is left OPEN for review and
   * the run awaits a human decision. Additive; a "human must act" outcome, NOT a failure — see the
   * severity note on `mapCycleExits` (it ranks BELOW `regression`).
   */
  suspended: 4,
  /**
   * task.96 — run ended INCONCLUSIVELY: a transport/infra blackout exhausted the bounded transport-retry,
   * so the run degraded to `terminalReason='infra-error'` instead of crashing. An environmental blip, NOT
   * a substantive QA regression — the accepted / structural-regression check is skipped upstream in
   * `run-e2e-live.ts`. Ranks alongside `suspended` (a "human must act — re-run" outcome), BELOW
   * `regression`, so a real regression in a sibling scenario is never masked by an infra blip.
   */
  inconclusive: 5,
} as const;

export interface CycleArgs {
  kind: RunKind | 'all';
  file: string | null;
  skipReset: boolean;
  noAnalytics: boolean;
  dryRun: boolean;
  maxTokens: number | null;
  maxDurationMs: number | null;
  /** task.82 — opt-in approval gates forwarded to the live runner (comma list; validated downstream). */
  gates: string | null;
  /** task.82 — leave the pushed dogfood feature branch(es) + PR intact after the run (skip remote teardown). */
  keepBranches: boolean;
}

/** Parse the cycle CLI (`--k v` and `--k=v` forms). Throws on unknown flags / bad values (usage error). */
export function parseCycleArgs(argv: string[]): CycleArgs {
  const rest = argv.slice(2);
  const args: CycleArgs = {
    kind: 'task',
    file: null,
    skipReset: false,
    noAnalytics: false,
    dryRun: false,
    maxTokens: null,
    maxDurationMs: null,
    gates: null,
    keepBranches: false,
  };
  const takeValue = (flag: string, inline: string | undefined, next: () => string | undefined) => {
    const v = inline ?? next();
    if (v === undefined || v.length === 0) throw new Error(`${flag} requires a value`);
    return v;
  };
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inline = eq !== -1 ? a.slice(eq + 1) : undefined;
    switch (flag) {
      case '--kind': {
        const v = takeValue(flag, inline, () => rest[++i]);
        if (v !== 'task' && v !== 'story' && v !== 'all') {
          throw new Error(`--kind must be "task", "story", or "all" (got "${v}")`);
        }
        args.kind = v;
        break;
      }
      case '--file':
        args.file = takeValue(flag, inline, () => rest[++i]);
        break;
      case '--skip-reset':
        args.skipReset = true;
        break;
      case '--no-analytics':
        args.noAnalytics = true;
        break;
      case '--dry-run':
        args.dryRun = true;
        break;
      case '--max-tokens':
      case '--max-duration-ms': {
        const v = Number(takeValue(flag, inline, () => rest[++i]));
        if (!Number.isFinite(v) || v <= 0) throw new Error(`${flag} must be a positive number`);
        if (flag === '--max-tokens') args.maxTokens = v;
        else args.maxDurationMs = v;
        break;
      }
      case '--gates':
        // task.82 — comma list of opt-in approval gates; forwarded verbatim to the runner, which
        // validates it via resolveApprovalGates (an unknown name fails loud there).
        args.gates = takeValue(flag, inline, () => rest[++i]);
        break;
      case '--keep-branches':
        // task.82 — leave the pushed feature branch(es) + PR intact after the run (skip remote teardown).
        args.keepBranches = true;
        break;
      default:
        throw new Error(
          `Unknown flag "${a}" (expected --kind task|story|all, --file <ref>, --skip-reset, --no-analytics, --dry-run, --max-tokens <n>, --max-duration-ms <n>, --gates <list>, --keep-branches)`,
        );
    }
  }
  if (args.kind === 'all' && args.file !== null) {
    throw new Error('--file cannot be combined with --kind all (a ref applies to one scenario)');
  }
  return args;
}

/** The scenarios a `--kind` value expands to, in run order (task first — the proven path). */
export function kindsToRun(kind: RunKind | 'all'): RunKind[] {
  return kind === 'all' ? ['task', 'story'] : [kind];
}

/**
 * Durable archive filename for one run: `<ISO-ts>.<runId>.report.json` with `:` made
 * filesystem-safe. Deterministic from the report's own volatile fields, so re-archiving the same
 * report (e.g. a `--dry-run` re-exercise) overwrites its own copy instead of duplicating it.
 */
export function buildArchiveFilename(finishedAt: string | null, runId: string | null): string {
  const ts = (finishedAt && finishedAt.length > 0 ? finishedAt : 'unknown-time').replaceAll(
    ':',
    '-',
  );
  const id = runId && runId.length > 0 ? runId : 'unknown-run';
  return `${ts}.${id}.report.json`;
}

/** Archive path for one scenario's report. */
export function archivePathFor(
  scenario: string,
  finishedAt: string | null,
  runId: string | null,
): string {
  return path.join(ARCHIVE_ROOT, scenario, buildArchiveFilename(finishedAt, runId));
}

/**
 * Severity rank for the exit-code fold (higher = worse). Ordering is EXPLICIT rather than numeric because
 * task.82's `suspended` (4) breaks the old "severity == numeric value" invariant: a suspended run
 * (awaiting a human approval decision, PR left open) ranks ABOVE a clean `ok` but BELOW a `regression` —
 * it is a "human must act" outcome, not a failure that should mask a real regression under `--kind all`.
 * task.96's `inconclusive` (5, an infra-error blip needing a re-run) shares that "human must act" tier —
 * ranked WITH `suspended`, BELOW `regression`, so a real regression is never masked by an environmental blip.
 * Final order (worst last): ok < {suspended, inconclusive} < regression < usage < precondition.
 */
const EXIT_SEVERITY: Record<number, number> = {
  [CYCLE_EXIT.ok]: 0,
  [CYCLE_EXIT.suspended]: 1,
  [CYCLE_EXIT.inconclusive]: 1,
  [CYCLE_EXIT.regression]: 2,
  [CYCLE_EXIT.usage]: 3,
  [CYCLE_EXIT.precondition]: 4,
};

/** Severity of an exit code; an unrecognised code is treated as `regression`-level (fail-safe). */
function exitSeverity(code: number): number {
  return EXIT_SEVERITY[code] ?? EXIT_SEVERITY[CYCLE_EXIT.regression];
}

// Note (task.96 CR review): `suspended` and `inconclusive` share tier 1, and `mapCycleExits` uses a
// strict `>` — so a same-tier pair (e.g. one suspended + one inconclusive scenario under `--kind all`)
// deterministically folds to whichever code appears FIRST in the list. This is order-dependent but
// semantically equivalent (both are "human must act", neither masks the other), NOT a bug.

/**
 * Fold per-scenario exit codes into the cycle's exit code — the worst outcome (by `EXIT_SEVERITY`) wins.
 * An empty list (nothing ran) is a no-op success (`ok`).
 */
export function mapCycleExits(codes: number[]): number {
  return codes.reduce(
    (worst, c) => (exitSeverity(c) > exitSeverity(worst) ? c : worst),
    CYCLE_EXIT.ok as number,
  );
}
