/**
 * Pure, dependency-free work-item identity helper (task.44).
 *
 * The SINGLE SOURCE OF TRUTH for the artifact-name STEM that every co-located work-item artifact shares:
 * `story.{epic}.{story}` for a story, `task.{id}` for a standalone task. Gate files, bug files, and the
 * DoD file all build their names off this stem, so centralising it here kills the story/task identity
 * bleed (`story..{id}.gate.*`, `story..{id}.bug.*`) that surfaced in the task.39 dogfood run.
 *
 * Imports nothing (no `zod`, no `node:*`, no `@mastra/core`) so it loads under every test runner —
 * including `node --experimental-strip-types`. Re-exported from `finalise-deterministic.ts` for the
 * callers (finalise-step + its spec) that already imported it from there.
 */

/** Work-item discriminant — mirrors `WorkItemDescriptor.kind` and `state.workItemKind`. */
export type WorkItemKind = 'story' | 'task';

/**
 * Build the artifact-name stem for a work item: `task.{id}` or `story.{epic}.{story}`. `kind` falls back
 * to `epicId ? 'story' : 'task'` for a pre-genericization state snapshot (matches `state.workItemKind`'s
 * documented fallback). For a task the id is read from `workItemId` (falling back to the generic `storyId`
 * field both resolve steps also write).
 */
export function buildWorkItemStem(opts: {
  kind?: WorkItemKind;
  workItemId?: string;
  storyId?: string;
  epicId?: string;
}): string {
  const kind = opts.kind ?? (opts.epicId ? 'story' : 'task');
  return kind === 'task'
    ? `task.${opts.workItemId ?? opts.storyId ?? ''}`
    : `story.${opts.epicId ?? ''}.${opts.storyId ?? ''}`;
}
