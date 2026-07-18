/**
 * One-command live dogfood cycle (task.71) — reset → run → archive → trend → analytics → findings.
 *
 * This is the epic.16 iterate-loop entrypoint: it composes the standalone reset
 * (`dogfood-reset.ts`), the EXISTING live runner (`run-e2e-live.ts` — spawned as a child process:
 * that module calls `main()` at load and must never be imported), durable per-run report archiving,
 * the committed live-trend history (`live-trend.ts`), and the advisory findings→task-stub generator
 * (task.67). One command replaces the task.39 manual runbook end to end.
 *
 * Exit codes (CYCLE_EXIT): 0 accepted + gate green · 1 not-accepted or structural/budget regression
 * (findings + stub emitted — the "loop found an issue" outcome) · 2 usage error · 3 precondition/
 * reset failure (aborts BEFORE any tokens are spent) · 4 suspended at an approval gate — PR left OPEN
 * for review, awaiting a human decision (task.82; a "human must act" outcome, ranked below regression).
 * `--kind all` runs task then story with a reset between; the worst per-scenario code wins.
 *
 * `--dry-run` spends ZERO tokens: reset preview (read-only) + archive/trend/analytics/findings
 * re-exercised against the most recent `.e2e/live.<scenario>.report.json`. Archive naming and the
 * trend append are idempotent (deterministic filename; dedupe by runId), so a dry-run never
 * duplicates history.
 *
 * Usage:
 *   npm run dogfood:cycle                         # task.1 (dogfood-task1)
 *   npm run dogfood:cycle:story                   # story.1.1 (dogfood-story1)
 *   npm run dogfood:cycle -- --kind all           # both, reset between
 *   npm run dogfood:cycle -- --dry-run            # zero-token pipeline exercise
 *   npm run dogfood:cycle -- --max-tokens 2000000 --max-duration-ms 1800000
 *   npm run dogfood:cycle -- --gates pre-finalise --keep-branches  # HITL: suspend, leave PR OPEN (exit 4)
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { parseFindings } from '../../src/mastra/evals/finding.ts';
import { summariseScenarioForCycle } from '../../src/mastra/evals/live-report.ts';
import {
  appendLiveTrendRow,
  buildLiveTrendRow,
  LIVE_TREND_PATH,
} from '../../src/mastra/evals/live-trend.ts';
import { parseRunReport } from '../../src/mastra/evals/run-report.ts';
import {
  archivePathFor,
  CYCLE_EXIT,
  type CycleArgs,
  kindsToRun,
  mapCycleExits,
  parseCycleArgs,
} from './dogfood-cycle-core.ts';
import { dogfoodToken } from './dogfood-remote.ts';
import {
  configForKind,
  DEFAULT_MAX_DURATION_MS,
  DEFAULT_MAX_TOKENS,
  type RunKind,
} from './dogfood-remote-core.ts';
import { runDogfoodReset } from './dogfood-reset.ts';

const REPORT_DIR = '.e2e';
const FINDINGS_DIR = path.join(REPORT_DIR, 'findings');

/** Spawn the live runner for one scenario (inherit stdio; budget flags forwarded as env). */
function spawnLiveRunner(kind: RunKind, args: CycleArgs): number {
  const runnerArgs = [
    '--env-file-if-exists=.env',
    '--import',
    'tsx',
    'scripts/e2e/run-e2e-live.ts',
    '--kind',
    kind,
    ...(args.file ? ['--file', args.file] : []),
  ];
  const env = {
    ...process.env,
    ...(args.maxTokens ? { E2E_LIVE_MAX_TOKENS: String(args.maxTokens) } : {}),
    ...(args.maxDurationMs ? { E2E_LIVE_MAX_DURATION_MS: String(args.maxDurationMs) } : {}),
    // task.82 — forward the HITL knobs to the spawned runner (mirrors the --max-* → E2E_LIVE_MAX_* pattern).
    ...(args.gates ? { E2E_LIVE_APPROVAL_GATES: args.gates } : {}),
    ...(args.keepBranches ? { E2E_LIVE_KEEP_BRANCHES: '1' } : {}),
    // task.113 — tag the child's universal-token-ledger row as launched by the cycle (default in the child
    // is 'live-runner' for a standalone `e2e:live`). The child does the single idempotent-by-runId append;
    // the cycle relies on it (no double-write here). eval-matrix spawns THIS cycle, so its runs record
    // transitively as 'dogfood-cycle' too — consistent with eval-matrix not being wired directly.
    TOKEN_LEDGER_ENTRYPOINT: 'dogfood-cycle',
  };
  const res = spawnSync(process.execPath, runnerArgs, { stdio: 'inherit', env });
  return res.status ?? 1;
}

/** Count the findings the runner persisted for this scenario (0 when green / file absent). */
function findingsCountFor(scenario: string): number {
  const findingsPath = path.join(FINDINGS_DIR, `live.${scenario}.json`);
  if (!existsSync(findingsPath)) return 0;
  try {
    return parseFindings(readFileSync(findingsPath, 'utf8')).length;
  } catch {
    return 0;
  }
}

/**
 * Post-run pipeline for one scenario: archive the fixed-filename report, append the trend row,
 * print the analytics hook, and draft findings stubs when the run regressed. Tolerant — a missing
 * or unparseable report warns and returns (the runner's own exit code already carries the verdict).
 */
function archiveAndAnalyse(kind: RunKind, args: CycleArgs): void {
  const config = configForKind(kind);
  const reportPath = path.join(REPORT_DIR, `live.${config.scenario}.report.json`);
  if (!existsSync(reportPath)) {
    console.warn(
      `  ⚠ no report at ${reportPath} — ${args.dryRun ? 'run a live cycle first to seed the dry-run' : 'the runner crashed before emitting one'}; skipping archive/trend`,
    );
    return;
  }

  let report: ReturnType<typeof parseRunReport>;
  try {
    report = parseRunReport(readFileSync(reportPath, 'utf8'));
  } catch (err) {
    console.warn(
      `  ⚠ unparseable report at ${reportPath} (${err instanceof Error ? err.message : String(err)}) — skipping archive/trend`,
    );
    return;
  }

  // 1. Durable, never-overwritten archive copy (deterministic name ⇒ idempotent re-archive).
  const archivePath = archivePathFor(
    config.scenario,
    report.volatile.finishedAt,
    report.volatile.runId,
  );
  mkdirSync(path.dirname(archivePath), { recursive: true });
  copyFileSync(reportPath, archivePath);
  console.log(`  ↳ archived: ${archivePath}`);

  // 1b. task.109 — relocate the opt-in eval record (written by the runner pre-teardown; this parent has
  //     no clone of its own) beside the archived report. Additive + guarded: a no-op when eval capture was
  //     not requested (file absent). Named as the report's `.record.json` sibling so they archive together.
  const evalRecordSrc = path.join(REPORT_DIR, 'eval', `${config.scenario}.record.json`);
  if (existsSync(evalRecordSrc)) {
    const evalRecordDest = archivePath.replace(/\.report\.json$/, '.record.json');
    copyFileSync(evalRecordSrc, evalRecordDest);
    console.log(`  ↳ eval record archived: ${evalRecordDest}`);
  }

  // 2. Committed trend row (idempotent by runId — a dry-run re-exercise never duplicates history).
  const findingsCount = findingsCountFor(config.scenario);
  const row = buildLiveTrendRow(report, { findingsCount });
  const written = appendLiveTrendRow(row);
  console.log(
    written
      ? `  ↳ trend row appended: ${LIVE_TREND_PATH} (accepted=${row.accepted} qaCycles=${row.qaCycleCount} tokens=${row.tokenUsage})`
      : `  ↳ trend row already recorded for run ${row.runId} — skipped (idempotent)`,
  );

  // 3. Analytics (task.72) — cross-run aggregates + ranked anomalies for this scenario. Called
  //    in-process: `live-report` is a pure importable module (unlike the script-shaped runner/findings
  //    tools, which are spawned). Reads the archive + committed trend the steps above just updated.
  if (!args.noAnalytics) {
    for (const line of summariseScenarioForCycle(config.scenario)) {
      console.log(`  ↳ ${line}`);
    }
  }

  // 4. Findings → draft task stub (advisory, task.67) — only when this run left findings.
  if (findingsCount > 0) {
    console.log(`  ↳ ${findingsCount} finding(s) — drafting task stub via findings-to-task-stub…`);
    spawnSync(process.execPath, ['--import', 'tsx', 'scripts/e2e/findings-to-task-stub.ts'], {
      stdio: 'inherit',
    });
  }
}

async function main(): Promise<number> {
  let args: CycleArgs;
  try {
    args = parseCycleArgs(process.argv);
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : err);
    return CYCLE_EXIT.usage;
  }

  // Preflight: fail BEFORE any tokens are spent. Dry-run is read-only and skips the credential gate.
  if (!args.dryRun) {
    const missing: string[] = [];
    if (!process.env.GOOGLE_API_KEY) missing.push('GOOGLE_API_KEY');
    if (!dogfoodToken()) missing.push('CRED_GAMAROFF_GIT_TOKEN');
    if (missing.length > 0) {
      console.error(`✖ precondition failed: missing env — ${missing.join(', ')}`);
      return CYCLE_EXIT.precondition;
    }
  }
  const effectiveDurationMs =
    args.maxDurationMs ?? (Number(process.env.E2E_LIVE_MAX_DURATION_MS) || DEFAULT_MAX_DURATION_MS);
  const effectiveTokens =
    args.maxTokens ?? (Number(process.env.E2E_LIVE_MAX_TOKENS) || DEFAULT_MAX_TOKENS);
  console.log(
    `▶ dogfood cycle — kind=${args.kind}${args.dryRun ? ' (dry-run, zero tokens)' : ''} · budget: ${effectiveDurationMs}ms / ${effectiveTokens} tokens`,
  );

  const codes: number[] = [];
  for (const kind of kindsToRun(args.kind)) {
    const config = configForKind(kind);
    console.log(`\n═══ scenario: ${config.scenario} (${kind}) ═══`);

    if (!args.skipReset) {
      const resetCode = await runDogfoodReset({ kind, dryRun: args.dryRun });
      if (resetCode !== 0) {
        console.error(
          `✖ reset failed for ${config.scenario} (exit ${resetCode}) — scenario skipped, no tokens spent`,
        );
        codes.push(CYCLE_EXIT.precondition);
        continue;
      }
    } else {
      console.log('  ↳ reset skipped (--skip-reset)');
    }

    let runnerCode: number = CYCLE_EXIT.ok;
    if (args.dryRun) {
      console.log('  ↳ live run skipped (--dry-run) — re-exercising the last emitted report');
    } else {
      runnerCode = spawnLiveRunner(kind, args);
    }

    // task.82 (CR-1) — a suspended (exit 4) run returns BEFORE writing its report, so there is nothing
    // to archive/trend this cycle. Skipping avoids the misleading "runner crashed" warning and, worse,
    // re-archiving/re-trending a STALE prior-run report as if it belonged to this suspended run. (Dry-run
    // keeps runnerCode=ok and still re-exercises the last report, as intended.)
    if (runnerCode === CYCLE_EXIT.suspended) {
      console.log(
        '  ↳ run suspended at an approval gate — PR left open; skipping archive/trend/analytics (no report emitted this cycle)',
      );
    } else {
      archiveAndAnalyse(kind, args);
    }
    codes.push(runnerCode);
  }

  const exit = mapCycleExits(codes);
  console.log(`\n▶ dogfood cycle complete — exit ${exit}`);
  return exit;
}

main()
  .then((code) => process.exit(code))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
