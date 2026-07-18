---
id: task.90.plan
title: "Implementation Plan: Push the parent epic branch to the remote before opening the story PR"
type: plan
task-ref: task.90.story-epic-branch-remote-push.md
---

# Implementation Plan: Push the parent epic branch before opening the story PR

> Requirements and success criteria: [task.90.story-epic-branch-remote-push.md](task.90.story-epic-branch-remote-push.md)

## Overview

Add an idempotent epic-branch push to `create-pr-step` immediately before `openPRHook`, then make an
expected-but-missing PR a loud, recorded signal instead of a silent `accepted=true`.

## Phase-by-Phase Implementation Guide

### Phase 1: Push the epic branch before openPR

**Root cause (confirmed):**
- `src/mastra/pipeline/tools/branch.ts:99-102` — `ensureBranches` runs `git branch <epicBranch> <baseBranch>`
  with no push. The story branch is cut from it locally.
- `src/mastra/pipeline/steps/create-pr-step.ts:183` — `commitAndPush({ branch: headBranch, ... })` pushes
  only the head (story) branch.
- `create-pr-step.ts:196-203` — `openPRHook(..., { head: headBranch, base: baseBranch })` with
  `baseBranch = state.epicBranch ?? state.baseBranch ?? 'develop'` (line 74). On a clean remote the base
  ref is absent → GitHub `422 base:invalid` → `openPRHook` returns `{ url: '' }` (non-blocking, FR16).

**Files to modify:**
- `src/mastra/pipeline/tools/commit.ts` — add `pushBranch` (sibling to `commitAndPush` / `pushExisting`).
- `src/mastra/pipeline/steps/create-pr-step.ts` — call it before `openPRHook`.

**Exact changes:**

`commit.ts` — new helper (mirror the credential-injection shape of `commitAndPush`/`pushExisting`):

```ts
/** Idempotently push a branch ref to origin (no --force; sets upstream). Used to publish the parent
 *  epic branch so a story PR's base exists on the remote before openPR. No-op-safe: git returns
 *  "Everything up-to-date" when the remote ref already matches. */
export async function pushBranch(args: {
  workingDir: string;
  branch: string;
  credential?: GitCredential;
  remote?: string;
  runGit?: GitRunner;
}): Promise<void> {
  const { workingDir, branch, credential, remote = 'origin', runGit = defaultGitRunner } = args;
  // CRITICAL: push the branch BY REF NAME, not HEAD. At create-pr time HEAD is the *story* branch, so a
  // `HEAD:<branch>` refspec (as pushExisting uses) would publish the story HEAD onto the epic branch.
  const refspec = `refs/heads/${branch}:refs/heads/${branch}`;
  try {
    if (credential) {
      const { stdout: remoteUrl } = await runGit(['remote', 'get-url', remote], workingDir);
      const authed = authenticatedRemoteUrl(remoteUrl.trim(), credential);
      await runGit(['push', '--set-upstream', authed, refspec], workingDir);
    } else {
      await runGit(['push', '--set-upstream', remote, refspec], workingDir);
    }
  } catch (err) {
    const reason = err instanceof Error ? err.message : String(err);
    throw new CommitToolError(`git push failed: ${scrub(reason)}`); // NFR8 — token never surfaced
  }
}
```

> Note: a non-`--force` push to a **diverged** remote epic ref is rejected (non-fast-forward) and throws
> here — a loud hard-fail, not a no-op. Acceptable: the epic branch is created locally-from-base and
> pushed once, so it cannot diverge in the normal flow (see task Risk Assessment).

`create-pr-step.ts` — after the head-branch push block (after line ~194), before `openPRHook`:

```ts
// Publish the parent epic branch so the story PR base exists on origin (task.90). Story path only:
// the base is the epic branch (state.epicBranch set). Task path base = develop (already remote) → skip.
if (state.epicBranch && state.epicBranch !== state.baseBranch) {
  await pushBranch({ workingDir, branch: state.epicBranch, credential });
}
```

Note the ordering: the head push must still happen first (it creates the story commit); the epic push is
a ref publish only.

### Phase 2: Surface a PR-open failure

**Files to modify:**
- `src/mastra/pipeline/steps/create-pr-step.ts` — after `openPRHook`, detect the expected-missing case.

**Exact changes:**

```ts
const prRef = await openPRHook(adapter, undefined, { head: headBranch, base: baseBranch, title, body });

// task.90 — a story (epicBranch set) reaching create-pr always expects a PR; an empty prRef.url is a
// real failure, not a benign tracker skip. Surface it loudly + record it so accepted=true cannot mask a
// PR-less run. (epicBranch alone suffices: commitHash is always set here — including the no-op path —
// so the earlier `&& commitHash` was redundant.)
const expectedPr = Boolean(state.epicBranch);
if (expectedPr && !prRef.url) {
  console.warn(`[pipeline:stage-4] create-pr — expected a PR but none opened (base=${baseBranch}); ` +
    `check the base branch exists on origin`);
  if (reportPath) appendStageTransition({ reportPath, stage: 'create-pr', note: 'PR did not open' });
}
```

Decision (review 2026-07-09, Q3): **loud + recorded, `accepted` stays true** — do NOT flip acceptance.
Concrete sinks that exist today: `console.warn` + `appendStageTransition` (report note). A
machine-readable `RunReport.warnings[]` entry is **net-new** (no such field on the pipeline state/report
surface today) — add it only if a trend/gate signal beyond the report note is wanted.

Keep `openPRHook` itself non-blocking (do not throw): distinguish "expected PR missing" (escalate to a
visible signal) from a generic adapter skip. If a distinct non-terminal `terminalReason` (e.g.
`pr-open-failed`) is later preferred, keep it non-terminal so QA/finalise still record their artifacts.

### Phase 3: Verify

**Unit / harness:**
- `create-pr-step` spec (or `develop-story-fullspine.harness.ts`): inject a `GitRunner`, assert a
  `git push ... origin <epicBranch>` call precedes the `openPRHook` call for a story; assert NO epic
  push for a task (`epicBranch` unset).
- `commit.spec.ts`: `pushBranch` issues `push --set-upstream origin <branch>` and is a no-op-safe repeat.

**Live proof:**
```bash
npm run dogfood:reset -- --kind story
npm run dogfood:cycle:story        # expect prUrl non-empty, exit 0, structural gate green
```

## Key Patterns and References

- Credentialed push pattern: `commitAndPush` / `pushExisting` in `commit.ts` (read the per-run
  `gitCredential` from `requestContext`, already wired in `create-pr-step.ts:137`).
- Head/base resolution: `create-pr-step.ts:73-74`.
- Non-blocking tracker contract (FR16): `openPRHook` in `tracker/tracker-hooks.ts` — do not break it.
- The reset that sweeps epic branches between runs: `scripts/e2e/dogfood-reset.ts`.

## Testing Approach

- Prefer the injected-`GitRunner` unit path for deterministic, zero-cost order assertions.
- Use the fullspine story harness (`file://` origin) to prove the base ref exists at `openPR` time.
- Gate the task complete on a green clean-remote `dogfood:cycle:story` (the real acceptance proof).
