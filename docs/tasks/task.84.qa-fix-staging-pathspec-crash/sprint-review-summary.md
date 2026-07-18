# Sprint Review Summary — Task 84

**Task:** Harden qa-fix commit staging against stale-path git-add crashes
**Status:** ✅ Accepted (2026-07-07)
**PR:** [#363](https://github.com/Gamaroff/syntact/pull/363) → develop
**Issue:** [#361](https://github.com/Gamaroff/syntact/issues/361)
**QA Gate:** PASS (95/100, 2 QA cycles)

---

## Summary

`stageChanges()` (`src/mastra/pipeline/tools/commit.ts`) is now missing-path tolerant. Previously the
qa-fix commit staged new in-scope files by handing the raw agent-reported `effectiveScope` straight to
`git add`, which fatals with `pathspec did not match any files` when a reported `lastFilesModified` entry
names a file the agent created-then-renamed/deleted. That exception escaped the `qa-loop-body` step and
halted the whole develop-task pipeline **before finalise** (task.83 Gemini batch: 2 of 4 runs).

The fix enumerates new untracked in-scope files with `git ls-files -o --exclude-standard` (which returns
nothing — never errors — on an unmatched pathspec) and adds exactly those. A phantom scope path is skipped
and logged (advisory), never crashed on. The task.42 leak guard (`assertStagedWithinScope`) is unchanged.

## Key Changes

- **`src/mastra/pipeline/tools/commit.ts`** — `git ls-files -o` enumerate-then-add for new files;
  advisory drop-log derived from git staged state + `existsSync` (so a staged deletion is not
  false-flagged); `existsSync` import.
- **`src/mastra/pipeline/tools/commit.spec.ts`** — 3 new task.84 cases (phantom→no-throw,
  enumerate-then-add regression, tracked-deletion-no-false-drop) + 4 updated scope-mode assertions.

## Testing & QA

- `tsc --noEmit` clean · `commit.spec.ts` 51/51 · full `npm test` **1538/1538** · `biome check` clean.
- QA: cycle 1 CONCERNS (2 code-review findings) → qa-fix (CR-1 drop-log fixed; CR-2 C-quoting descoped as
  pre-existing repo-wide) → cycle 2 re-review **PASS** (95/100).

## Impact

Removes a deterministic-under-Gemini pre-finalise pipeline crash → lifts live acceptance toward 6/6 by
eliminating the structural halt (not an acceptance-judgment failure). Behaviour-preserving on a consistent
scope; internal pipeline helper, no consumer/migration changes.

## Known Limitations / Future Work

- **CR-2 (NUL-safety, out of task.84 scope):** a non-ASCII/control-char untracked filename is C-quoted by
  git in name-only output; the task.42 guard's own `git diff --cached --name-only` C-quotes too and would
  false-leak-throw independent of this change. A full fix NUL-delimits every name-listing call incl. the
  §4-protected guard — tracked as a separate future task.

## Demo Notes

Unit-reproducible: `stageChanges` accepts an injectable `runGit`, so the crash and its fix are proven at
the unit boundary (`commit.spec.ts` phantom `.eslintrc.cjs` test) without a live model or clone.
