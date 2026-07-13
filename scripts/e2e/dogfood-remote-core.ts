/**
 * Pure, strip-types-safe core for the dogfood remote tooling (task.71).
 *
 * Holds the dogfood target constants, the per-kind runner configuration (moved here from
 * `run-e2e-live.ts` so the reset/cycle scripts can import them — that module calls `main()` at load
 * and is deliberately non-importable), and the pure selection/parsing helpers the side-effectful
 * `dogfood-remote.ts` builds on.
 *
 * MUST stay importable under `node --experimental-strip-types` (no `octokit`, no `@mastra/core`):
 * `dogfood-remote-core.spec.ts` runs in `npm test`. The octokit-facing surface lives in
 * `dogfood-remote.ts` (tsx-only).
 */

// ── Dogfood target (single source of truth — was duplicated in run-e2e-live.ts + dogfood-task1-run.sh) ──
export const DOGFOOD_OWNER = 'Gamaroff';
export const DOGFOOD_REPO = 'syntact-dogfood';
export const DOGFOOD_REPO_URL = `https://github.com/${DOGFOOD_OWNER}/${DOGFOOD_REPO}.git`;
export const DOGFOOD_CREDENTIALS_REF = 'gamaroff';
export const DOGFOOD_BASE_BRANCH = 'develop';

/** The only work-item status the resolver treats as cleanly re-runnable. */
export const READY_STATUS = 'ready-for-development';

// Default budget ceilings for a live run — single source of truth shared by the runner (which enforces
// them) and the cycle's preflight print, so the two never drift (task.71 QA CR-2). Env-overridable via
// E2E_LIVE_MAX_DURATION_MS / E2E_LIVE_MAX_TOKENS.
export const DEFAULT_MAX_DURATION_MS = 45 * 60 * 1000; // 45 min
export const DEFAULT_MAX_TOKENS = 5_000_000;

/** Terminal work-item statuses — a merged pipeline PR flips the fixture to one of these. */
const TERMINAL_STATUSES = new Set(['accepted', 'completed', 'complete', 'done', 'cancelled']);

/** Which pipeline a live run drives. */
export type RunKind = 'task' | 'story';

/**
 * Per-kind configuration for the live runner + reset tooling (task.70 shape, relocated by task.71).
 */
export interface KindConfig {
  /** Stable scenario id — drives the report filename and `RunReport.meta.kind`. MUST contain "story" for a
   *  story run so the structural PR-targets-epic-branch invariant (Invariant 4) is gated on. */
  scenario: string;
  /** Repo-relative ref of the driven work item, recorded in the report meta (provenance only) and read by
   *  the reset precondition (frontmatter `status` on the dogfood base branch). */
  workItemRef: string;
  /** Work-item ref passed to the spine (taskRef / storyRef) when `--file` is omitted. */
  defaultRef: string;
  /** The Mastra workflow id to start. */
  workflowId: 'developTaskWorkflow' | 'developStoryWorkflow';
  /**
   * `git ls-remote` refspec glob(s) swept in teardown/reset (when run state carries no branch). A story run
   * cuts BOTH an epic and a story branch, so it sweeps both levels; a task run sweeps `task.1.*`.
   */
  teardownGlobs: string[];
}

export const TASK_CONFIG: KindConfig = {
  scenario: 'dogfood-task1',
  // Fixed by task.71's live dry-run: the old value ('docs/tasks/task.1/task.1.md', provenance-only in
  // run-e2e-live) is not a real dogfood path; the reset's status precondition reads this file.
  workItemRef: 'docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md',
  defaultRef: '1',
  workflowId: 'developTaskWorkflow',
  teardownGlobs: ['refs/heads/feature/task.1.*'],
};

export const STORY_CONFIG: KindConfig = {
  scenario: 'dogfood-story1',
  workItemRef:
    'docs/prd/product/prd.todo-app/epics/epic.1.task-management/stories/story.1.1.add-and-list-tasks/story.1.1.add-and-list-tasks.md',
  // Bare number: substring-matched against story filenames (`1.1`); unambiguous for the 4-story dogfood
  // backlog. A bare DOTTED ref (`story.1.1.<name>`) would be misclassified as a directory and HALT — so
  // pass the bare number here (or a full path via `--file`). [docs/development/dogfood-test-repo.md]
  defaultRef: '1.1',
  workflowId: 'developStoryWorkflow',
  teardownGlobs: ['refs/heads/feature/epic.1.*', 'refs/heads/feature/story.1.*'],
};

export function configForKind(kind: RunKind): KindConfig {
  return kind === 'task' ? TASK_CONFIG : STORY_CONFIG;
}

/**
 * PR-sweep selection filter: true ONLY for heads the pipeline itself cuts (`feature/task.*`,
 * `feature/story.*`, `feature/epic.*`). Anything else — a human PR, `develop`, a dependabot branch —
 * is never swept by the reset. Pure so the blast radius is spec-pinned.
 */
export function isPipelinePrHead(headRef: string): boolean {
  return /^feature\/(task|story|epic)\./.test(headRef);
}

/**
 * Extract the frontmatter `status:` value from a work-item markdown document. Returns the raw
 * (trimmed, unquoted) value, or null when there is no frontmatter block or no `status:` line.
 * Mirrors the tolerant read in `scripts/registry-sync.ts` without importing it (different casing rules).
 */
export function parseFrontmatterStatus(markdown: string): string | null {
  const fm = markdown.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) return null;
  const line = fm[1].split('\n').find((l) => /^status:/.test(l.trim()));
  if (!line) return null;
  const value = line
    .replace(/^\s*status:\s*/, '')
    .split('#')[0]
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .trim();
  return value.length > 0 ? value : null;
}

/** True when a work-item status means a merged pipeline PR already promoted the fixture (not re-runnable). */
export function isTerminalWorkItemStatus(status: string): boolean {
  return TERMINAL_STATUSES.has(status.trim().toLowerCase());
}

/**
 * Parse `git ls-remote --heads` output into bare branch names. Pure extraction of the parsing half of
 * `listDogfoodFeatureBranches` (the exec half lives in `dogfood-remote.ts`).
 */
export function parseLsRemoteHeads(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim().split('\t')[1])
    .filter((ref): ref is string => typeof ref === 'string' && ref.startsWith('refs/heads/'))
    .map((ref) => ref.replace('refs/heads/', ''));
}
