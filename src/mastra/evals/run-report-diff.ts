/**
 * Structural regression diff for the closed-loop eval framework (task.64).
 *
 * Compares a committed baseline {@link RunReport} against a freshly-produced one and returns the set of
 * `stable`-field regressions. Modelled on the expected-vs-actual agreement idiom in `run-evals.ts`, but
 * reduced to a strict structural equality over the STABLE fields only — a stage that stops routing, a
 * gate that flips, or a terminal reason that changes becomes a concrete {@link Finding}.
 *
 * MUST stay **`@mastra/core`-free** (this module + its `.spec.ts` load under
 * `node --experimental-strip-types --test`). Volatile fields (runId, timestamps, durationMs, tokenUsage,
 * commit hash, PR url) are NEVER compared — they legitimately vary run-to-run.
 *
 * `Finding` is the shared shape task.67 formalises for the findings→task loop. It now lives in
 * `./finding.ts` as an enriched zod schema (adds `frameworkSha` + optional `stage`); this module imports
 * it and its builders POPULATE the new fields — `frameworkSha` from `actual.meta.frameworkSha`, and
 * `stage` (the furthest stage reached) for stage-scoped terminal-signal regressions.
 */

import { NON_ACCEPT_TERMINAL_REASONS } from '../pipeline/agents/run-outcome.ts';
import type { Finding, FindingSeverity } from './finding.ts';
import type { RunReport, RunReportStable } from './run-report';

// Re-export so existing `import { Finding, FindingSeverity } from './run-report-diff'` call-sites keep working.
export type { Finding, FindingSeverity } from './finding.ts';

/**
 * Fields whose regression is best explained by the routing stage the run stopped at. A flipped `status` or
 * `terminalReason` is a stage-scoped signal — the enriched `Finding.stage` carries `actual.stable.lastCompleted`
 * (the furthest stage reached). Counters/gate verdicts are NOT stage-scoped ⇒ `stage` is omitted.
 */
const STAGE_SCOPED_FIELDS: ReadonlySet<string> = new Set(['status', 'terminalReason']);

/** Stage context for a regressed field: the actual run's furthest stage, or `undefined` when not stage-scoped. */
function stageContext(field: string, actual: RunReport): string | undefined {
  return STAGE_SCOPED_FIELDS.has(field) ? (actual.stable.lastCompleted ?? undefined) : undefined;
}

export interface DiffResult {
  /** Every stable-field mismatch, most-severe first. Empty ⇒ no structural regression. */
  regressions: Finding[];
  /** True ⇔ no regressions. */
  ok: boolean;
}

/**
 * Ceilings for the volatile budget assertions (task.66). Supplied by the CALLER (live runner / workflow),
 * never read from the baseline and never hard-coded here — the volatile `durationMs`/`tokenUsage` are
 * deliberately excluded from the structural field compares, so a budget is the ONLY way they gate.
 */
export interface BudgetCeilings {
  /** Max wall-clock duration in ms; `actual.volatile.durationMs` above this is a Finding. */
  maxDurationMs?: number;
  /** Max total token spend; `actual.volatile.tokenUsage` above this is a Finding. */
  maxTokens?: number;
}

/**
 * Diff comparison mode (task.66):
 *   • `strict`     — full stable-field equality (task.64/65 deterministic file diffs). The DEFAULT, so the
 *                    pre-existing 2-arg `diffRunReport(baseline, actual)` call is unchanged.
 *   • `structural` — INVARIANTS ONLY (accepted; accept-vs-non-accept CLASS of terminalReason; prUrl
 *                    presence) plus optional budget ceilings. Tolerant to F5 QA-judge non-determinism —
 *                    it never compares exact `lastQaGate`/gate verdicts, so a benign PASS↔CONCERNS flip
 *                    that still accepts is NOT a regression.
 */
export type DiffMode = 'strict' | 'structural';

/** Options for {@link diffRunReport}. Omit entirely for the default strict, no-budget diff. */
export interface DiffOptions {
  /** Comparison mode; default `'strict'`. */
  mode?: DiffMode;
  /** Volatile budget ceilings — only honoured in `structural` mode; ignored in `strict`. */
  budget?: BudgetCeilings;
}

/**
 * Severity per stable field. A changed acceptance/terminal signal is a hard regression (`high`); loop
 * shape / gate verdict shifts are `medium`; counters are `low`. Typed as
 * `Record<keyof RunReportStable, FindingSeverity>` so a newly-added stable field is a COMPILE error here
 * until it is given a severity — the diff can never silently skip a stable field.
 */
const FIELD_SEVERITY: Record<keyof RunReportStable, FindingSeverity> = {
  status: 'high',
  terminalReason: 'high',
  accepted: 'high',
  exitCode: 'high',
  lastQaGate: 'medium',
  reviewSkip: 'medium',
  developHalted: 'medium',
  qaHalted: 'medium',
  pipelineMode: 'medium',
  lastCompleted: 'medium',
  developIterCount: 'low',
  qaCycleCount: 'low',
  // task.69 — a changed emitted-bug-report count is a meaningful artifact regression (e.g. the
  // bug-report scenario stops emitting), on par with a gate/loop-shape shift.
  bugReportsEmitted: 'medium',
  // task.70 — a changed PR base/target branch is a hard structural regression: the PR must target the
  // right base (task → develop; story → its epic branch). On par with acceptance/terminal signals.
  prBaseBranch: 'high',
  // task.73 — a changed stage sequence is a routing-shape regression (a skipped stage / extra loop
  // iteration reorders it), on par with a loop-shape / gate-verdict shift.
  stageSequence: 'medium',
};

const SEVERITY_RANK: Record<FindingSeverity, number> = { high: 3, medium: 2, low: 1 };

/** True ⇔ `terminalReason` means the run did NOT accept the work item (matches classifyRunOutcome). */
function isNonAccept(terminalReason: string | null): boolean {
  return (
    terminalReason !== null &&
    (NON_ACCEPT_TERMINAL_REASONS as readonly string[]).includes(terminalReason)
  );
}

/** True ⇔ a PR was opened (non-empty prUrl; the file:// no-tracker origins record `''`). */
function hasPrUrl(report: RunReport): boolean {
  const url = report.volatile.prUrl;
  return typeof url === 'string' && url.length > 0;
}

/**
 * task.70 — a story run's PR must target its EPIC branch (`feature/epic.{N}.*`), never `develop`. The
 * epic name/slug varies per story, so match the structural PREFIX, not an exact string.
 */
const EPIC_BRANCH_RE = /^feature\/epic\.\d+\./;

/**
 * task.70 — is this a STORY run? The structural PR-targets-epic-branch invariant (Invariant 4) applies to
 * story runs only (task runs legitimately target `develop`). Gate on `meta.kind` CONTAINING "story":
 * file kinds are `story-*` (e.g. `story-happy`, `story-epic-branch`) and the live kind is `dogfood-story1`
 * — both contain "story"; task kinds (`happy`, `dogfood-task1`, `lint-e1`, …) never do. `includes` (not
 * `startsWith`) is required so the live `dogfood-story1` kind is covered.
 */
function isStoryRun(report: RunReport): boolean {
  return report.meta.kind.includes('story');
}

/**
 * Stable-field equality. Scalar fields compare with `===`; array-valued fields (task.73 `stageSequence`)
 * compare element-wise — `strictRegressions`' original `!==` mis-compares arrays by reference (a
 * documented gotcha the task flags). A present-vs-absent array (undefined ⇔ array, e.g. a pre-v4 baseline
 * against a v4 run) is unequal, which correctly forces a baseline regen.
 */
function stableFieldEqual(expected: unknown, observed: unknown): boolean {
  if (Array.isArray(expected) || Array.isArray(observed)) {
    if (!Array.isArray(expected) || !Array.isArray(observed)) return false;
    return expected.length === observed.length && expected.every((v, i) => v === observed[i]);
  }
  return expected === observed;
}

/** Strict mode: full stable-field equality (the task.64/65 deterministic contract). */
function strictRegressions(baseline: RunReport, actual: RunReport): Finding[] {
  const scenario = actual.meta.kind;
  const variant = actual.meta.variant;
  const frameworkSha = actual.meta.frameworkSha;
  const regressions: Finding[] = [];
  const keys = Object.keys(FIELD_SEVERITY) as (keyof RunReportStable)[];
  for (const field of keys) {
    const expected = baseline.stable[field];
    const observed = actual.stable[field];
    if (!stableFieldEqual(expected, observed)) {
      regressions.push({
        scenario,
        variant,
        field,
        stage: stageContext(field, actual),
        expected,
        actual: observed,
        severity: FIELD_SEVERITY[field],
        frameworkSha,
        gateReason: actual.volatile.gateReason ?? null, // task.86 — name the terminal gate cause in the stub
      });
    }
  }
  return regressions;
}

/**
 * Structural mode: compare only the INVARIANTS a live (non-deterministic) run must still uphold —
 * `accepted`, the accept-vs-non-accept CLASS of `terminalReason`, and PR-opened (prUrl presence) — plus
 * optional budget ceilings on the volatile `durationMs`/`tokenUsage`. Exact gate verdicts (`lastQaGate`)
 * and loop counters are NEVER compared, so an F5 QA-judge PASS↔CONCERNS flip that still accepts is clean.
 * Budget ceilings come from `budget` (the caller), never from the baseline.
 */
function structuralRegressions(
  baseline: RunReport,
  actual: RunReport,
  budget: BudgetCeilings | undefined,
): Finding[] {
  const scenario = actual.meta.kind;
  const variant = actual.meta.variant;
  const frameworkSha = actual.meta.frameworkSha;
  const regressions: Finding[] = [];
  const push = (field: string, expected: unknown, obs: unknown, severity: FindingSeverity) =>
    regressions.push({
      scenario,
      variant,
      field,
      stage: stageContext(field, actual),
      expected,
      actual: obs,
      severity,
      frameworkSha,
      gateReason: actual.volatile.gateReason ?? null, // task.86 — name the terminal gate cause in the stub
    });

  // Invariant 1 — acceptance verdict must match.
  if (baseline.stable.accepted !== actual.stable.accepted) {
    push('accepted', baseline.stable.accepted, actual.stable.accepted, 'high');
  }
  // Invariant 2 — accept-vs-non-accept CLASS of terminalReason (not the exact reason).
  if (isNonAccept(baseline.stable.terminalReason) !== isNonAccept(actual.stable.terminalReason)) {
    push('terminalReason', baseline.stable.terminalReason, actual.stable.terminalReason, 'high');
  }
  // Invariant 3 — a PR must be opened iff the baseline opened one.
  if (hasPrUrl(baseline) !== hasPrUrl(actual)) {
    push('prUrl', hasPrUrl(baseline), hasPrUrl(actual), 'high');
  }
  // Invariant 4 (task.70 — STORY runs only) — the PR must target the epic branch (`feature/epic.{N}.*`),
  // not `develop`. Self-contained (pattern-match the ACTUAL, not baseline-relative), mirroring the prUrl
  // presence invariant — so it holds even against the in-memory expected baseline (whose prBaseBranch is
  // null). Task runs are exempt: they legitimately target develop.
  if (isStoryRun(actual)) {
    const base = actual.stable.prBaseBranch;
    if (base === null || !EPIC_BRANCH_RE.test(base)) {
      push('prBaseBranch', 'feature/epic.{N}.*', base, 'high');
    }
  }
  // Budget ceilings (caller-supplied) — assert the volatile numbers against the ceiling, never the baseline.
  if (budget) {
    const { durationMs, tokenUsage } = actual.volatile;
    if (budget.maxDurationMs != null && durationMs != null && durationMs > budget.maxDurationMs) {
      push('durationMs', `<= ${budget.maxDurationMs}`, durationMs, 'high');
    }
    if (budget.maxTokens != null && tokenUsage != null && tokenUsage > budget.maxTokens) {
      push('tokenUsage', `<= ${budget.maxTokens}`, tokenUsage, 'high');
    }
  }
  return regressions;
}

/**
 * Diff two reports. Returns `{ regressions, ok }` where `regressions` lists every mismatch (sorted
 * most-severe first) and `ok` is `regressions.length === 0`.
 *
 * `mode` (default `'strict'`) selects the comparison: `strict` diffs the full STABLE field set
 * (task.64/65; volatile + meta differences never regress), while `structural` (task.66) compares only
 * the run invariants (accepted / terminalReason accept-class / prUrl presence) plus optional `budget`
 * ceilings — tolerant to F5 non-determinism. The pre-existing 2-arg call is unchanged (defaults to strict).
 */
export function diffRunReport(
  baseline: RunReport,
  actual: RunReport,
  options: DiffOptions = {},
): DiffResult {
  const { mode = 'strict', budget } = options;
  const regressions =
    mode === 'structural'
      ? structuralRegressions(baseline, actual, budget)
      : strictRegressions(baseline, actual);

  regressions.sort((a, b) => SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity]);
  return { regressions, ok: regressions.length === 0 };
}

/** Render a diff result as a compact human-readable block for the runner's `--check` output. */
export function formatRegressions(result: DiffResult): string {
  if (result.ok) return '✔ No structural regressions — stable fields match the baseline.';
  const lines = result.regressions.map(
    (f) =>
      `  ✖ [${f.severity}] ${f.scenario}/${f.variant} · ${f.field}: expected ${JSON.stringify(
        f.expected,
      )}, got ${JSON.stringify(f.actual)}`,
  );
  return `✖ ${result.regressions.length} structural regression(s):\n${lines.join('\n')}`;
}
