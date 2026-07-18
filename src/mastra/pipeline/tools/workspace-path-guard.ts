import path from 'node:path';

/**
 * FR6 write-surface guard for the Task 2 workspace file-edit tools.
 *
 * Pure + `@mastra/core`-free (imports only `node:path`) so its `.spec.ts` runs under the
 * project test runner (`node --experimental-strip-types --test "src/**\/*.spec.ts"`).
 * [Source: project memory — test-runner-strip-types-constraints]
 *
 * The develop / qa-fix agents may write SOURCE files in the per-run clone, but the story
 * (and task) document — and its co-located QA / gate / bug / implementation / review
 * artifacts — stay owned by `devRecordTool` / `storyEditTool` (FR6). This guard is the
 * inverse of `isWritableStorySection` (develop-output.ts): there we ALLOWLIST writable story
 * sections; here we DENY the document-family PATHS.
 *
 * Path-traversal / outside-clone escape is enforced natively by
 * `LocalFilesystem({ contained: true })`; the traversal rejection below is defence-in-depth.
 */

export interface PathGuardResult {
  /** True when the path is a safe, writable source path. */
  ok: boolean;
  /** Human-readable rejection reason (present only when `ok === false`). */
  reason?: string;
}

// The story document itself: story.{epic}.{story}.{name}.md
const STORY_DOC_RE = /(^|\/)story\.\d+\.\d+\.[^/]+\.md$/;
// The task document itself: task.{id}.{name}.md
const TASK_DOC_RE = /(^|\/)task\.[\w-]+\.[^/]+\.md$/;
// Co-located QA / gate / bug / implementation / review artifacts for a story or task.
const DOC_ARTIFACT_RE = /(^|\/)(story|task)\.[\w.-]+?\.(gate|qa|bug|implementation|review)\.[^/]*$/;

/**
 * True when `relPath` is a safe, writable SOURCE path inside the clone.
 *
 * Rejects:
 *  - absolute paths and parent-traversal escapes (`..`), and
 *  - the story/task document family (the docs themselves plus their `.gate.` / `.qa.` /
 *    `.bug.` / `.implementation.` / `.review.` siblings) — those are owned by the
 *    deterministic doc tools (FR6), not the agent's free-form file editor.
 */
export function isWritableRepoPath(relPath: string): PathGuardResult {
  if (typeof relPath !== 'string' || relPath.trim() === '') {
    return { ok: false, reason: 'empty path' };
  }
  const norm = path.posix.normalize(relPath.replace(/\\/g, '/'));
  if (path.posix.isAbsolute(norm) || norm === '..' || norm.startsWith('../')) {
    return { ok: false, reason: 'path escapes the clone root (FR21/NFR9)' };
  }
  if (STORY_DOC_RE.test(norm) || TASK_DOC_RE.test(norm) || DOC_ARTIFACT_RE.test(norm)) {
    return {
      ok: false,
      reason: 'story/task document is owned by devRecordTool/storyEditTool (FR6)',
    };
  }
  return { ok: true };
}
