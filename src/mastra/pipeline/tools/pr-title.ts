// pr-title.ts — pure, work-item-agnostic PR-title construction for the Stage-4 create-pr step.
//
// Extracted from `create-pr-step.ts` so the title logic is unit-testable: the step itself imports
// `@mastra/core/workflows`, which does not load under `node --experimental-strip-types --test`, so
// anything that needs a co-located spec must live OUTSIDE the step. This module imports nothing — pure
// string/regex work — so its spec runs under the strip-types loader (mirrors `commit.ts`, `repo-url.ts`).
//
// The title used to be hardcoded story-shaped (`Story {epicId}.{workItemId}: …` with a `feature/story.N.N.`
// strip regex). A standalone task has no `epicId`, so that produced `Story ?.{id}: …` and the regex left
// the whole `feature/task.N.*` branch in the title. `buildPrTitle` keys off the work-item kind instead.

export type WorkItemKind = 'story' | 'task';

export interface PrTitleInput {
  /** Explicit discriminant written by both resolve steps; absent on a pre-genericization snapshot. */
  workItemKind?: WorkItemKind;
  /** Epic segment — present for stories, absent for standalone tasks. */
  epicId?: string;
  /** Resolved work-item id (story id OR task id). Callers pass `workItemId ?? storyId`. */
  workItemId?: string;
  /** Head branch, e.g. `feature/story.10.1.foo-bar` or `feature/task.8.foo-bar`. */
  headBranch: string;
}

export interface PrTitle {
  /** The resolved kind — reused by the caller for the PR-body prompt + file-relative fallback. */
  kind: WorkItemKind;
  /** Display number: `{epicId}.{workItemId}` (story) or `{workItemId}` (task). */
  number: string;
  /** `Story 10.1: foo bar` (story) or `Task 8: foo bar` (task). */
  title: string;
}

/**
 * Resolve the work-item kind. A pre-genericization LibSQL snapshot leaves the neutral `workItemKind`
 * unset, so fall back on the shape of the identity fields: a story always carries an `epicId`, a
 * standalone task never does. Mirrors the `workItemKind ?? (epicId ? …)` read note in the state schema.
 */
export function resolveWorkItemKind(input: {
  workItemKind?: WorkItemKind;
  epicId?: string;
}): WorkItemKind {
  return input.workItemKind ?? (input.epicId ? 'story' : 'task');
}

/**
 * Kind-aware work-item display surface shared by the Stage-8 commit step (task.46).
 *
 * A standalone task has no parent epic, so the old `${epicId ?? '?'}.${workItemId}` expression rendered a
 * meaningless `?.{id}` prefix (and the surrounding prose miscalled the task a "story"). This resolves a
 * single source of truth — reusing {@link resolveWorkItemKind} — for both the log-line id and the
 * commit-message prose ref:
 *   - `logId`     — `task.{workItemId}` (task) or `{epicId}.{workItemId}` (story). Used at the Stage-8
 *                   log line; a task drops the empty epic segment for the literal `task.` prefix.
 *   - `messageRef`— `task.{workItemId}` (task) or `story {epicId}.{workItemId}` (story). Used in the
 *                   commit-message prompt; the story form keeps the leading "story" wording unchanged.
 */
export interface WorkItemDisplay {
  kind: WorkItemKind;
  logId: string;
  messageRef: string;
}

export function resolveWorkItemDisplay(input: {
  workItemKind?: WorkItemKind;
  epicId?: string;
  workItemId?: string;
}): WorkItemDisplay {
  const kind = resolveWorkItemKind(input);
  const workItemId = input.workItemId ?? '?';
  const logId = kind === 'task' ? `task.${workItemId}` : `${input.epicId ?? '?'}.${workItemId}`;
  // A task's logId already reads as a noun phrase ("task.1"); a story's bare number ("10.1") needs the
  // leading "story" word, which keeps the pre-task.46 story prompt byte-identical.
  const messageRef = kind === 'task' ? logId : `story ${logId}`;
  return { kind, logId, messageRef };
}

/**
 * Strip the `feature/story.{e}.{s}.` OR `feature/task.{id}.` prefix and de-kebab the remaining slug
 * into a spaced name. A branch that matches neither prefix is returned de-kebabbed but otherwise intact.
 */
export function branchToName(headBranch: string): string {
  return headBranch.replace(/^feature\/(?:story\.\d+\.\d+|task\.\d+)\./, '').replace(/-/g, ' ');
}

/** Build the Stage-4 PR title (and surface the resolved kind + number the step reuses). */
export function buildPrTitle(input: PrTitleInput): PrTitle {
  const kind = resolveWorkItemKind(input);
  const workItemId = input.workItemId ?? '?';
  const number = kind === 'task' ? workItemId : `${input.epicId ?? '?'}.${workItemId}`;
  const label = kind === 'task' ? 'Task' : 'Story';
  return { kind, number, title: `${label} ${number}: ${branchToName(input.headBranch)}` };
}
