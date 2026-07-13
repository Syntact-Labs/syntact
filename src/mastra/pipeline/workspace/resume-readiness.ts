// Pure, runtime-dependency-free readiness predicates for the develop-story resume entrypoint
// (Story 11.2). They validate that a persisted snapshot carries the fields the resume composition
// needs BEFORE any filesystem/network work, mirroring the guard clauses inside
// `rematerialize-gate-step.ts` (49-54 universal fields; 67-72 cold re-clone fields).
//
// Relative-import-free on purpose (the 6.1/6.2 node:test caveat): this module imports nothing at
// runtime, so its co-located spec runs under `node --experimental-strip-types --test`. The
// `@mastra/core`-importing entrypoint (`resume-run.ts`) is verified by `tsc --noEmit` instead.

/**
 * Structural subset of `developStoryStateSchema` (state.ts) this module reads. Declared locally
 * (not a type-only import of `DevelopStoryState`) so the spec can construct plain fixtures without
 * pulling in zod, and so the module has zero coupling to the schema file at the type level.
 */
export interface ResumableSnapshot {
  workingDir?: string;
  storyBranch?: string;
  /**
   * E4 (Story 15.4) — work-item-agnostic durable branch (feature/story.* OR feature/task.*). A task
   * snapshot populates this and never `storyBranch`; resume reads `workItemBranch ?? storyBranch`.
   */
  workItemBranch?: string;
  repoUrl?: string;
  baseBranch?: string;
  repoHost?: string;
  credentialsRef?: string;
}

/** Discriminated readiness verdict: ok, or a secret-free list of blocking issues (NFR8). */
export type ReadinessResult = { ok: true } | { ok: false; blockingIssues: string[] };

/**
 * Fields EVERY resume needs regardless of warm/cold: the re-rooting anchor (`workingDir`) and the
 * branch to restore (`storyBranch`). Mirrors the universal guard in `rematerialize-gate-step.ts:49-54`.
 * Returns the blocking variant naming the missing field(s) — never the values themselves.
 */
export function validateResumeSnapshot(state: ResumableSnapshot | undefined): ReadinessResult {
  const missing: string[] = [];
  if (!state?.workingDir) missing.push('workingDir');
  // E4 (Story 15.4) — accept the generic `workItemBranch` (task) OR `storyBranch` (story). A story
  // snapshot always has `storyBranch`, so this is byte-equivalent for a story.
  if (!(state?.workItemBranch ?? state?.storyBranch)) missing.push('workItemBranch/storyBranch');
  if (missing.length > 0) {
    return {
      ok: false,
      blockingIssues: [`Missing ${missing.join('/')} in snapshot state — cannot re-materialize.`],
    };
  }
  return { ok: true };
}

/**
 * Extra fields the COLD re-clone path needs (the warm re-attach path does not): the repo
 * coordinates + the opaque credential reference. Mirrors the cold guard in
 * `rematerialize-gate-step.ts:67-72`. Checked only when `isWorkingTreeReady` reports not-ready.
 */
export function validateColdReclone(state: ResumableSnapshot | undefined): ReadinessResult {
  const missing: string[] = [];
  if (!state?.repoUrl) missing.push('repoUrl');
  if (!state?.baseBranch) missing.push('baseBranch');
  if (!state?.repoHost) missing.push('repoHost');
  if (!state?.credentialsRef) missing.push('credentialsRef');
  if (missing.length > 0) {
    return {
      ok: false,
      blockingIssues: [`Missing ${missing.join('/')} in snapshot state — cannot re-clone.`],
    };
  }
  return { ok: true };
}
