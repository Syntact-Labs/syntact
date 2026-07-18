# Sprint Review Summary — Task 85: NUL-safe scoped staging in commit.ts

**Status:** ✅ Accepted (2026-07-13)
**PR:** [#420](https://github.com/Gamaroff/syntact/pull/420) → develop
**Issue:** [#365](https://github.com/Gamaroff/syntact/issues/365) (closed)
**QA Gate:** PASS (100/100) · **QA Cycles:** 1

## Summary

Closed a latent crash/false-positive class in the QA-loop commit path: a non-ASCII or control-char filename was C-quoted by git in the scoped-staging reads, which could fatal `git add` or throw a **false** over-scope "staging leak" from the task.42 guard. Descoped from task.84 (finding CR-2); completes task.84's mission that staging never crashes on any filename shape.

## What Changed

- New `splitGitLinesNul` helper and `-z` (NUL-delimited, unquoted) on the **five scope-relevant git reads** in `stageChanges()` / `assertStagedWithinScope()` — so any filename round-trips raw instead of being C-quoted.
- Guard semantics (over-scope throw, under-scope warn, vendored skip) are **byte-identical** — parse format only. The two out-of-scope reads (length/truthiness checks) were deliberately left unchanged.

## Testing & QA

- Two new real-repo (`initRepoWithOrigin`) cases stage a `café.ts` (untracked + tracked-modified) without fataling or false-leaking — real git is required to reproduce C-quoting.
- 8 in-scope fakeRunner specs migrated to `\0`/`-z`; the 3 `stageFormatHeal` specs correctly stay newline.
- `tsc --noEmit` clean · `npm test` **1743 pass / 0 fail** · biome clean · adversarial diff code review **0 findings**.

## Files

- `src/mastra/pipeline/tools/commit.ts` — helper + `-z` on the five reads
- `src/mastra/pipeline/tools/commit.spec.ts` — 2 new real-repo cases + `\0`/`-z` migration
- `docs/tasks/task-registry.md` — row reconciled

## Impact

Behaviour-preserving on all-ASCII change sets (the common case). The only behavioural change is that a special-character filename now stages correctly instead of halting the develop-task pipeline.

## Known Limitations / Future Work

- `reportOutOfScopeUntracked`'s `git status --porcelain` advisory read still C-quotes a non-ASCII path in its log line (observability-only; never throws or stages). Explicitly out of task.85 scope — a future `-z` pass there would change the porcelain record parse.
