/**
 * One-command dogfood reset (task.71) — make the dogfood remote cleanly re-runnable for one scenario.
 *
 * Automates the task.39 manual runbook (`gh pr close <num> --delete-branch` + stale-branch delete +
 * status check) that previously had to be followed by hand between live runs:
 *
 *   1. Close leftover OPEN pipeline PRs — heads matching `feature/{task,story,epic}.*` ONLY
 *      (`isPipelinePrHead`, spec-pinned) — and delete their head branches. Human PRs are never swept.
 *   2. Sweep leftover feature branches matching the kind's teardown globs (branches whose PR is
 *      already gone, e.g. after a crashed run).
 *   3. Verify the target work item's frontmatter `status` on the dogfood BASE branch is
 *      `ready-for-development`. A TERMINAL status (a merged pipeline PR promoted the fixture) is a
 *      PRECONDITION FAILURE → exit 3 WITHOUT touching anything else: per the dogfood invariant
 *      [project memory — syntact-dogfood-repo-invariant] the fix is a REVERT PR on the dogfood repo,
 *      never a hand-push from here.
 *
 * `--dry-run` prints every intended action, read-only. Exit codes: 0 clean / 2 usage / 3 precondition.
 *
 * Usage:  npm run dogfood:reset [-- --kind task|story] [-- --dry-run]
 * Importable: `dogfood-cycle.ts` calls {@link runDogfoodReset} directly — the CLI entry only fires
 * when this file is the executed script (unlike the deliberately non-importable run-e2e-live.ts).
 */
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  closeDogfoodPr,
  deleteRemoteBranch,
  dogfoodToken,
  fetchDogfoodWorkItemStatus,
  listDogfoodFeatureBranches,
  listOpenDogfoodPrs,
} from './dogfood-remote.ts';
import {
  configForKind,
  isPipelinePrHead,
  isTerminalWorkItemStatus,
  READY_STATUS,
  type RunKind,
} from './dogfood-remote-core.ts';

export interface ResetOptions {
  kind: RunKind;
  dryRun: boolean;
}

/** Parse `--kind <task|story>` and `--dry-run`. Throws on unknown flags / bad kind (usage error). */
export function parseResetArgs(argv: string[]): ResetOptions {
  const rest = argv.slice(2);
  let kind: RunKind = 'task';
  let dryRun = false;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    const eq = a.indexOf('=');
    const flag = eq !== -1 ? a.slice(0, eq) : a;
    const inline = eq !== -1 ? a.slice(eq + 1) : undefined;
    if (flag === '--kind') {
      const v = inline ?? rest[++i];
      if (v !== 'task' && v !== 'story') {
        throw new Error(`--kind must be "task" or "story" (got "${String(v ?? '')}")`);
      }
      kind = v;
    } else if (flag === '--dry-run') {
      dryRun = true;
    } else {
      throw new Error(`Unknown flag "${a}" (expected --kind task|story, --dry-run)`);
    }
  }
  return { kind, dryRun };
}

/**
 * Run the reset. Returns the process exit code (0 clean / 3 precondition failure). Never throws for
 * remote-state reasons — individual deletions are guarded; only programmer errors propagate.
 */
export async function runDogfoodReset(opts: ResetOptions): Promise<number> {
  const config = configForKind(opts.kind);
  const mode = opts.dryRun ? ' (dry-run — read-only)' : '';
  console.log(`== dogfood reset: ${config.scenario}${mode} ==`);

  if (!opts.dryRun && !dogfoodToken()) {
    console.error(
      '✖ CRED_GAMAROFF_GIT_TOKEN unset — cannot close PRs or delete branches. Set it (or use --dry-run).',
    );
    return 3;
  }

  // 3 runs FIRST: a flipped work item means the last run's PR was MERGED — its branch/PR state is
  // then part of dogfood history and sweeping the remnants would only mask the real problem.
  const status = await fetchDogfoodWorkItemStatus(config.workItemRef);
  if (status === null) {
    console.warn(
      `  ⚠ could not read ${config.workItemRef} status from the dogfood remote — continuing (the run itself will halt legibly if the item is unrunnable)`,
    );
  } else if (isTerminalWorkItemStatus(status)) {
    console.error(
      `✖ precondition failed: ${config.workItemRef} has terminal status "${status}" on the dogfood base branch — a merged pipeline PR promoted the fixture. Fix via a REVERT PR on the dogfood repo (never a hand-push), then re-run. [docs/development/syntact-dogfood-repo.md]`,
    );
    return 3;
  } else if (status !== READY_STATUS) {
    console.warn(
      `  ⚠ ${config.workItemRef} status is "${status}" (expected "${READY_STATUS}") — non-terminal, continuing; the resolver's status gate has the final say`,
    );
  } else {
    console.log(`  ↳ work item status ok: ${status}`);
  }

  // The one remote READ in this flow — guard it like every other remote call (status-read, PR-close,
  // branch-sweep are all internally caught). A GitHub API/auth/network failure here is a precondition
  // failure (exit 3), NOT a crash to the top-level exit-1 (task.71 QA CR-1): it keeps the reset within
  // its documented no-throw / exit-code contract, and matters most on the dry-run path (no token gate).
  let openPrs: Awaited<ReturnType<typeof listOpenDogfoodPrs>>;
  try {
    openPrs = await listOpenDogfoodPrs();
  } catch (err) {
    console.error(
      `✖ precondition failed: could not list dogfood PRs (${err instanceof Error ? err.message : String(err)}) — check CRED_GAMAROFF_GIT_TOKEN / network`,
    );
    return 3;
  }
  const sweep = openPrs.filter((pr) => isPipelinePrHead(pr.headRef));
  const keep = openPrs.filter((pr) => !isPipelinePrHead(pr.headRef));
  for (const pr of keep) {
    console.log(`  ↳ leaving PR #${pr.number} untouched (non-pipeline head: ${pr.headRef})`);
  }
  for (const pr of sweep) {
    if (opts.dryRun) {
      console.log(
        `  [dry-run] would close PR #${pr.number} "${pr.title}" and delete ${pr.headRef}`,
      );
    } else {
      try {
        await closeDogfoodPr(pr, { deleteBranch: true });
      } catch (err) {
        console.warn(
          `  ⚠ could not close PR #${pr.number}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    }
  }
  if (sweep.length === 0) console.log('  ↳ no leftover pipeline PRs');

  const branches = listDogfoodFeatureBranches(config.teardownGlobs);
  for (const b of branches) {
    if (opts.dryRun) {
      console.log(`  [dry-run] would delete remote branch ${b}`);
    } else {
      deleteRemoteBranch(b);
    }
  }
  if (branches.length === 0) {
    console.log(`  ↳ no leftover ${config.teardownGlobs.join(' / ')} branches`);
  }

  console.log(`== dogfood reset ${opts.dryRun ? 'preview ' : ''}complete: ${config.scenario} ==`);
  return 0;
}

// CLI entry — only when executed directly (`npm run dogfood:reset`), not when imported by the cycle.
const isMain = (() => {
  try {
    return realpathSync(process.argv[1] ?? '') === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
})();

if (isMain) {
  let opts: ResetOptions;
  try {
    opts = parseResetArgs(process.argv);
  } catch (err) {
    console.error('✖', err instanceof Error ? err.message : err);
    process.exit(2);
  }
  runDogfoodReset(opts)
    .then((code) => process.exit(code))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
