import path from 'node:path';
import {
  type ResolveFsOps,
  classifyStatusGate,
  FRONTMATTER_RE,
  makeIsCanonicalFile,
  makeUnresolved,
  resolveCommonForm,
  stripTrailingSlash,
} from '../../pipeline/steps/resolve-work-item-common.ts';

/**
 * Pure, `@mastra/core`-free task-ref resolution helper for `resolveTaskStep` (Story 15.2).
 *
 * Thin wrapper over the neutral `resolve-work-item-common` scaffold (task.23): it supplies the
 * task-only specifics and delegates the (work-item-agnostic) ref-form resolution + status
 * set-membership to the shared module. `ResolveFsOps` + the glob primitives now live in that neutral
 * module — the old `develop-task → develop-story` cross-import is gone. Imports only `node:path` + the
 * strip-types-safe neutral module, so it loads under `node --experimental-strip-types --test`. The
 * `createStep` wrapper in `resolve-task-step.ts` (which imports `@mastra/core/workflows`) has no
 * `.spec.ts`; all unit-testable decision logic lives here.
 *
 * Differences from `resolveStoryRef` (tasks are standalone — `epic: null`):
 *   - resolves under `workingDir/docs/tasks` (per-task subdirectories), not `workingDir/docs`;
 *   - classifies a **bare id** (`/^\d+$/`) form, tested BEFORE `gh-issue` so a plain number resolves
 *     as a task id, never a GitHub issue (the `gh-issue` form is tightened to `/^#\d+$/` | issue-URL);
 *     the bare-id form is RECURSIVE (`**\/task.{id}.*.md`) and is the ONE form kept in this wrapper
 *     rather than the shared scaffold (registry cross-check is task-specific);
 *   - NO `epic:` frontmatter precondition and NO parent-epic file lookup;
 *   - emoji-prefixed status vocabulary (`📋 Planned`), normalized by `normalizeTaskStatus`.
 * [Source: project memory — test-runner-strip-types-constraints; task.23 §3–§4; story.15.2 §AC1–AC2]
 */

export type ResolveTaskResult =
  | { ok: true; taskFile: string; taskDir: string; taskId: string; taskBranch: string }
  | { ok: false; blockingIssues: string[] };

type TaskRefForm = 'abs-path' | 'rel-path' | 'dir' | 'bare-id' | 'bare' | 'gh-issue' | 'jira-key';

/**
 * Task lifecycle vocabulary (canonical/hyphenated). Tasks use `planned` where stories use `draft`, and
 * `completed` is a terminal status (the registry uses `✅ Completed`). The skill's Phase-0c table routes
 * any status outside `{Ready for Review, accepted, Cancelled}` to "unexpected → HALT"; this resolver
 * refines `completed` into the terminal bucket — both HALT, so behaviour is equivalent.
 * [Source: develop-task skill Phase 0c §develop-task status table; story.15.2 Dev Notes §status vocabulary]
 */
const RECOGNIZED_TASK_STATUS = new Set([
  'planned',
  'ready-for-development',
  'in-progress',
  'ready-for-review',
  'accepted',
  'completed',
  'cancelled',
]);
const TERMINAL_TASK_STATUS = new Set(['ready-for-review', 'accepted', 'completed', 'cancelled']);

/** A parsed `task-registry.md` row (ID / Title / Status columns). */
export interface TaskRegistryRow {
  id: string;
  title: string;
  status: string;
}

/** The parsed `task-registry.md` shape: the next-available counter + the per-task rows. */
export interface ParsedTaskRegistry {
  nextAvailable: number | null;
  rows: TaskRegistryRow[];
}

/**
 * Parse the `task-registry.md` shape: the `**Next Available Task Number**: N` line and the markdown
 * table rows (`| ID | Title | Category | Priority | Status | Created | Issue |`). The header and
 * separator rows are skipped (their first cell is not a bare number). Used by `resolveTaskRef` ONLY as
 * a secondary bare-id → title resolution aid; the task-doc frontmatter remains the source of truth.
 * [Source: docs/tasks/task-registry.md; story.15.2 §AC1, Task 2]
 */
export function parseTaskRegistry(content: string): ParsedTaskRegistry {
  const nextMatch = /\*\*Next Available Task Number\*\*:\s*(\d+)/.exec(content);
  const nextAvailable = nextMatch ? Number(nextMatch[1]) : null;
  const rows: TaskRegistryRow[] = [];
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed
      .slice(1, trimmed.endsWith('|') ? -1 : undefined)
      .split('|')
      .map((c) => c.trim());
    if (cells.length < 5) continue;
    const [id, title, , , status] = cells;
    if (!/^\d+$/.test(id)) continue; // skip the header + `| --- |` separator rows
    rows.push({ id, title, status });
  }
  return { nextAvailable, rows };
}

/** Kebab-case a registry title for a secondary filename-slug comparison (frontmatter stays authoritative). */
function titleToSlug(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Normalize a (possibly emoji-prefixed, quoted) task status frontmatter value to the canonical
 * hyphenated lifecycle token. Strips surrounding quotes, then a leading run of non-letter characters
 * (the `📋`/`✅`/`🔄` emoji + whitespace), lowercases, and collapses internal whitespace to hyphens.
 * `complete`/`completed`/`done` map to `completed`. Self-contained (no `story-status.ts` import — its
 * synonym map is story-specific and does not strip emoji) so the module stays strip-types-safe.
 * [Source: story.15.2 Dev Notes §status vocabulary; story.15.2.plan §Task 1]
 */
export function normalizeTaskStatus(raw: string): string {
  let s = raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .trim();
  s = s.replace(/^[^A-Za-z]+/, '').trim(); // strip a leading emoji + whitespace
  s = s.toLowerCase().replace(/\s+/g, '-');
  if (s === 'complete' || s === 'completed' || s === 'done') return 'completed';
  return s;
}

/**
 * True for a canonical task document file — `task.{id}.{name}.md` that is NOT a co-located
 * sub-artifact (qa / gate / bug / implementation / review / plan / dod). The extra `dod` exclusion vs
 * the story variant matches tasks emitting `task.{id}.dod.*`.
 */
const isCanonicalTaskFile = makeIsCanonicalFile(
  /^task\.\d+\./,
  /\.(qa|gate|bug|implementation|review|plan|dod)\./,
);

/**
 * Classify the raw `taskRef` into one of the supported forms. The `bare-id` form (`/^\d+$/`) is tested
 * BEFORE `gh-issue`, and `gh-issue` is tightened to `/^#\d+$/` | an `…/issues/{n}` URL (dropping the
 * optional `#` the story classifier allows), so a plain number always resolves as a **task id**, never
 * a GitHub issue. [Source: story.15.2 §AC1 classifier precedence; story.15.2.plan §Task 1]
 */
export function classifyTaskRef(taskRef: string): TaskRefForm {
  if (/^\d+$/.test(taskRef)) return 'bare-id';
  if (/^https?:\/\/.*\/issues\/\d+/.test(taskRef) || /^#\d+$/.test(taskRef)) return 'gh-issue';
  if (/^[A-Z][A-Z0-9]+-\d+$/.test(taskRef)) return 'jira-key';
  if (taskRef.endsWith('.md')) return path.isAbsolute(taskRef) ? 'abs-path' : 'rel-path';
  const base = path.basename(stripTrailingSlash(taskRef));
  if (taskRef.endsWith('/') || /^task\.\d+\./.test(base)) return 'dir';
  return 'bare';
}

const unresolved = makeUnresolved('resolve-task');

/** Best-effort parse of the task registry; returns null when it is absent/unreadable. */
function tryParseRegistry(docsRoot: string, fsOps: ResolveFsOps): ParsedTaskRegistry | null {
  try {
    return parseTaskRegistry(fsOps.readFile(path.join(docsRoot, 'task-registry.md')));
  } catch {
    return null;
  }
}

/** Read the raw `status:` frontmatter value (un-normalized), or null when absent. */
function readRawStatus(content: string): string | null {
  const fm = FRONTMATTER_RE.exec(content);
  if (!fm) return null;
  const m = /^status:\s*(.+?)\s*$/m.exec(fm[1]);
  return m ? m[1] : null;
}

/**
 * Resolve `taskRef` into the absolute task file path (inside `workingDir/docs/tasks`) plus the task id,
 * the containing task directory, and the derived task branch — enforcing the FR21 out-of-clone guard
 * and the FR2/R3-2 status HALT guards. Unlike `resolveStoryRef` there is NO `epic:` precondition and NO
 * parent-epic lookup (tasks are standalone). Returns a discriminated union mirroring the stage steps'
 * `{ ok }` contract; every failure surfaces one or more `blockingIssues`.
 */
export function resolveTaskRef(
  taskRef: string,
  workingDir: string,
  fsOps: ResolveFsOps,
): ResolveTaskResult {
  if (!taskRef) return unresolved(taskRef, 'empty ref');

  const docsRoot = path.join(workingDir, 'docs', 'tasks');
  const form = classifyTaskRef(taskRef);

  // ── 1. Resolve to a single candidate task file inside the clone ───────────────────────────────
  let resolvedAbs: string;

  if (form === 'bare-id') {
    // Task-only form (kept in the wrapper): tasks nest in per-task subdirs ⇒ glob RECURSIVELY for
    // `**/task.{id}.*.md` under docs/tasks, with a secondary registry cross-check on ambiguity.
    const id = taskRef;
    const all = Array.from(
      new Set(fsOps.glob(`**/task.${id}.*.md`, docsRoot).filter(isCanonicalTaskFile)),
    );
    if (all.length === 1) {
      resolvedAbs = all[0];
    } else if (all.length === 0) {
      return unresolved(taskRef, `no task with id ${id} under docs/tasks`);
    } else {
      // Secondary registry cross-check (bare-id → title slug). Frontmatter stays authoritative.
      const reg = tryParseRegistry(docsRoot, fsOps);
      const row = reg?.rows.find((r) => r.id === id);
      const slug = row ? titleToSlug(row.title) : null;
      const narrowed = slug
        ? all.filter((p) => path.basename(p).replace(/\.md$/, '') === `task.${id}.${slug}`)
        : [];
      if (narrowed.length === 1) {
        resolvedAbs = narrowed[0];
      } else {
        return unresolved(taskRef, 'ambiguous — multiple task files match id');
      }
    }
  } else {
    // The six work-item-agnostic forms resolve through the shared scaffold.
    const outcome = resolveCommonForm(form, taskRef, {
      noun: 'task',
      workingDir,
      docsRoot,
      isCanonical: isCanonicalTaskFile,
      fsOps,
      unresolved,
    });
    if (!outcome.ok) return outcome;
    resolvedAbs = outcome.resolvedAbs;
  }

  // ── derive identifiers from the resolved filename ─────────────────────────────────────────────
  const base = path.basename(resolvedAbs);
  const idMatch = /^task\.(\d+)\./.exec(base);
  if (!idMatch) return unresolved(taskRef, `cannot parse task id from '${base}'`);
  const taskId = idMatch[1];
  const taskDir = path.dirname(resolvedAbs);

  // ── 2. Status gating (FR2 / R3-2) — gate on the normalized status, never the raw string. No `epic:`
  //       precondition and no parent-epic lookup: tasks are standalone (epic: null). ───────────────
  let content: string;
  try {
    content = fsOps.readFile(resolvedAbs);
  } catch {
    return unresolved(taskRef, 'task file became unreadable');
  }
  const rawStatus = readRawStatus(content);
  const status = rawStatus ? normalizeTaskStatus(rawStatus) : 'planned'; // absent ⇒ planned (proceeds)
  const gate = classifyStatusGate(status, RECOGNIZED_TASK_STATUS, TERMINAL_TASK_STATUS);
  if (gate === 'terminal') {
    return {
      ok: false,
      blockingIssues: [
        `resolve-task: task at terminal status '${status}' — halting before any branch/tracker side-effect (FR2)`,
      ],
    };
  }
  if (gate === 'unexpected') {
    return {
      ok: false,
      blockingIssues: [
        `resolve-task: unexpected status '${status}' not in the recognized task lifecycle enum (R3-2)`,
      ],
    };
  }
  // planned / ready-for-development / in-progress → proceed

  const taskBranch = deriveTaskBranch(resolvedAbs);
  if (!taskBranch) return unresolved(taskRef, `cannot derive task branch from '${base}'`);

  return { ok: true, taskFile: resolvedAbs, taskDir, taskId, taskBranch };
}

/**
 * Derive the task branch name from the resolved task file path. Mirrors `deriveStoryBranch` for the
 * task pattern `task.{id}.{name}` → `feature/task.{id}.{name}`. Returns null when the basename does not
 * match the expected pattern.
 */
export function deriveTaskBranch(resolvedTaskFile: string): string | null {
  const base = path.basename(resolvedTaskFile).replace(/\.md$/, '');
  const m = /^task\.(\d+)\.(.+)$/.exec(base);
  if (!m) return null;
  return `feature/task.${m[1]}.${m[2]}`;
}

// `readTrackerIssueRef` is work-item-neutral (github_issue / jira_key) — its canonical home is the
// shared `resolve-work-item-common` module so `resolveStoryStep` can read it too. Re-exported here so
// `resolveTaskStep` and the develop-task spec keep importing it from `./resolve-task` unchanged.
export { readTrackerIssueRef } from '../../pipeline/steps/resolve-work-item-common.ts';
