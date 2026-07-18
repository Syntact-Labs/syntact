---
id: task.85
title: "Make the scoped-staging path in commit.ts NUL-safe so a non-ASCII/control-char filename can neither fatal git add nor false-leak the task.42 guard"
type: task
description: "NUL-delimit (`-z`) every name-listing git read in stageChanges() and assertStagedWithinScope() so a C-quoted non-ASCII/control-char path can't fatal the new-files `git add` or trip a false over-scope leak in the task.42 guard; guard semantics unchanged."
tags: [pipeline, qa-loop, commit, staging, git, robustness, nul-safety, task-42, task-84-followup]
category: bugfix
status: accepted
priority: Low
created: 2026-07-07
updated: 2026-07-13
completed_date: 2026-07-13
pr_number: 420
estimated_effort_hours: 4
github_issue: 365
---

# Task 85 — NUL-safe scoped staging in commit.ts

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.85.review.1.commit-staging-nul-safety.md` implemented 2026-07-13 (clean pass — 0 critical/important; status promoted Planned → In Progress for development).

**GitHub Issue**: [#365](https://github.com/Gamaroff/syntact/issues/365)

**Lineage:** Descoped from [task.84](../task.84.qa-fix-staging-pathspec-crash/task.84.qa-fix-staging-pathspec-crash.md) QA cycle 1 (finding **CR-2**). See the task.84 gate `recommendations.future` and the inline `CR-2` comment in `commit.ts`.

> Detailed implementation guide: [task.85.plan.commit-staging-nul-safety.md](task.85.plan.commit-staging-nul-safety.md)

## 1. Overview

**One-sentence description:** Every path-listing git read in the scoped-staging path (`stageChanges()` and its
`assertStagedWithinScope()` guard) is passed through `git … --name-only` / `git ls-files -o` **without `-z`**,
so git C-quotes non-ASCII/control-char filenames (`"caf\303\251.ts"`); the resulting quoted literal then
(a) fatals the new-files `git add`, or (b) fails the `isWithinScope` comparison and throws a **false**
over-scope "staging leak". Switch all these reads to `-z` (NUL-delimited) + a NUL splitter so any filename
round-trips correctly.

**Scope:** `src/mastra/pipeline/tools/commit.ts` — the five path-listing reads that feed scope comparison or
`git add`. The task.42 guard's **semantics** (over-scope throw, under-scope warn, vendored skip) stay
byte-identical; only the **parse format** changes.

**Key deliverables:**
1. A `splitGitLinesNul(stdout)` helper (split on `\0`, filter empties, no trimming).
2. `-z` on all five scope-relevant reads, parsed via `splitGitLinesNul`.
3. A real-repo end-to-end test staging a non-ASCII filename (`café.ts`) that asserts `stageChanges` does
   NOT throw (neither the `git add` nor the guard), plus updated argv/mocks across the existing fakeRunner
   specs.

**Expected outcome:** the scoped-staging path never fatals or false-leaks on a special-character filename —
closing the residual crash/false-positive class that task.84 identified but intentionally left out of its
tight scope.

## 2. Motivation

### Current problems

- **A non-ASCII new file re-fatals `git add`.** task.84 replaced the crashing `git add -- …effectiveScope`
  with `git ls-files -o --exclude-standard` → `git add -- <newFiles>`. `git ls-files -o` (no `-z`) C-quotes a
  non-ASCII path; that quoted literal fed back to `git add -- <path>` matches nothing and fatals
  `pathspec … did not match any files` — the exact crash class task.84 removed, now reachable via a
  special-character filename.
- **The task.42 guard false-leaks on a non-ASCII staged path — PRE-EXISTING and repo-wide.**
  `assertStagedWithinScope()` reads `git diff --cached --name-only` (staged) and `git diff --name-only`
  (unstaged), both of which C-quote non-ASCII paths. A C-quoted staged path fails `isWithinScope(quoted, scope)`
  → the guard throws a **false** `staging leak` even though the file is legitimately in scope. This predates
  task.84 (the old `git add -- <dir>` staged the file fine, then this same guard threw). **Proven empirically
  in task.84:** a `-z` on the enumeration alone still tripped the guard, which is exactly why task.84 reverted
  its `-z` attempt and descoped the fix.
- **The tracked-mods read silently drops a non-ASCII deliverable.** `stageChanges()`'s tracked-mods
  `git diff --name-only` (no `-z`) C-quotes a non-ASCII tracked mod; `isWithinScope` then never matches it, so
  it is dropped from the tracked-mods `git add` (and mis-reported by the under-scope drop path).

### Benefits

- Closes a latent crash/false-positive class in the QA-loop commit path so **no filename shape can halt the
  develop-task pipeline** — completing the task.84 mission (staging never crashes).
- Makes the task.42 leak guard correct for any filename without changing its semantics.
- Small, contained, single-file change; the existing `commit.spec.ts` suite already exercises every read.

## 3. Technical Background

### The five scope-relevant reads (all on `develop` after task.84 merged)

`src/mastra/pipeline/tools/commit.ts`:

1. **Tracked-mods** — `runGit(['diff', '--name-only'], …)` (~line 275) → `splitGitLines` (~276). Filtered by
   `isWithinScope`; a C-quoted path is dropped.
2. **New files (crash site)** — `runGit(['ls-files', '-o', '--exclude-standard', '--', …], …)` (~line 304) →
   `splitGitLines` (~307) → `git add -- <newFiles>`. A C-quoted path **fatals** the add.
3. **Drop-log staged set** — `runGit(['diff', '--cached', '--name-only'], …)` (~line 317) → `splitGitLines`
   (~318), used to exclude staged paths from the advisory drop set (task.84 CR-1). A C-quoted staged path is
   missed → a spurious drop advisory.
4. **Guard: staged (over-scope)** — inside `assertStagedWithinScope` (~line 390) `runGit(['diff', '--cached',
   '--name-only'], …)` → `splitGitLines` (~391) → `isWithinScope`. A C-quoted staged path **throws a false
   leak**.
5. **Guard: unstaged (under-scope)** — `assertStagedWithinScope` (~line 398) `runGit(['diff', '--name-only'],
   …)` → `splitGitLines` (~399) → `isWithinScope`+`isVendored`. A C-quoted path produces a spurious under-scope
   drop warning.

### Root cause

`git … --name-only` and `git ls-files -o` apply `core.quotePath` C-quoting by default. Every consumer above
either compares the path against the normalised scope set (`isWithinScope`) or hands it to `git add` — both of
which require the **raw** path. `-z` (NUL-delimited) output is emitted unquoted and exact; splitting on `\0`
yields the real path.

### Target

Add a `splitGitLinesNul` helper (split on `\0`, filter empties, **no** trim — a filename may contain
leading/trailing spaces). Append `-z` to each of the five reads **after** the subcommand+flag
(`['diff','--name-only','-z']`, `['diff','--cached','--name-only','-z']`,
`['ls-files','-o','-z','--exclude-standard', …]`) and parse with `splitGitLinesNul`. Guard semantics unchanged.

### Decision flow

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}}}%%
flowchart TD
  A[stageChanges / assertStagedWithinScope path-listing read] --> B{filename ASCII?}
  B -- yes --> C[unchanged behaviour]
  B -- "no (non-ASCII/control char)" --> D{current: no -z}
  D --> E[git C-quotes path]
  E --> F1[ls-files quoted -> git add FATAL]
  E --> F2[diff --cached quoted -> isWithinScope false -> FALSE leak throw]
  E --> F3[diff --name-only quoted -> tracked mod / drop mis-handled]
  B -- "no (with fix)" --> G[-z NUL output, raw path]
  G --> H[splitGitLinesNul -> exact path]
  H --> I[git add matches; isWithinScope correct; no throw]
```

## 4. Scope

**In scope:**
- ✅ `splitGitLinesNul` helper in `commit.ts`.
- ✅ `-z` + `splitGitLinesNul` on the five scope-relevant reads (2 in `stageChanges`'s scoped branch, 1 drop-log,
  2 in `assertStagedWithinScope`).
- ✅ Real-repo non-ASCII end-to-end test + updated fakeRunner argv/mocks across affected specs.

**Out of scope:**
- ❌ `stageFormatHeal()`'s `git diff --cached --name-only` (~line 366) — its output is only length-checked
  (`> 0`), never compared to scope or fed to `git add`, so C-quoting is harmless there. Leave as-is.
- ❌ `reportOutOfScopeUntracked()`'s `git status --porcelain` — a **pure observability** read that only logs
  (never throws, never stages); a C-quoted path there is a cosmetic advisory nit, not a crash/leak. Optional
  future tidy; not required for this task's crash/false-positive goal. (If included, note that porcelain `-z`
  changes the parse — `status --porcelain -z` NUL-separates records.)
- ❌ Any change to `isWithinScope` / `isVendored` / the over-scope-throw / under-scope-warn semantics — parse
  format only.
- ❌ The default denylist branch (`git add -A -- '.' :(exclude)<report>`) — no per-path enumeration, immune.

## 5. Breaking Changes

**None — internal pipeline helper, behaviour-preserving on ASCII paths.** For any all-ASCII change set (the
overwhelming common case), `-z` output splits to the identical path list as the `\n`+trim parse, so the staged
set and guard verdicts are byte-identical. The only behavioural change is that a non-ASCII/control-char filename
now round-trips correctly instead of fataling / false-leaking.

## 6. Implementation Plan

> Detailed implementation guide: [task.85.plan.commit-staging-nul-safety.md](task.85.plan.commit-staging-nul-safety.md)

### Phase 1 — NUL splitter + `-z` on the five reads (Risk: Low)

**Files:** `src/mastra/pipeline/tools/commit.ts`

- [x] Add `splitGitLinesNul(stdout)` next to `splitGitLines` (split `\0`, filter empties, no trim; documented).
- [x] `stageChanges` tracked-mods read → `['diff','--name-only','-z']` + `splitGitLinesNul`.
- [x] `stageChanges` new-files read → `['ls-files','-o','-z','--exclude-standard', …]` + `splitGitLinesNul`.
- [x] `stageChanges` drop-log staged read → `['diff','--cached','--name-only','-z']` + `splitGitLinesNul`.
- [x] `assertStagedWithinScope` staged read → `['diff','--cached','--name-only','-z']` + `splitGitLinesNul`.
- [x] `assertStagedWithinScope` unstaged read → `['diff','--name-only','-z']` + `splitGitLinesNul`.
- [x] Update/remove the task.84 `CR-2 out of scope` inline comment (the edge is now fixed).

### Phase 2 — Tests (Risk: Medium — positional-argv churn)

**Files:** `src/mastra/pipeline/tools/commit.spec.ts`

- [x] New real-repo case: an untracked non-ASCII file (`café.ts`) in scope → `stageChanges` resolves (no throw
      from the add OR the guard) and the file is staged.
- [x] New real-repo case (or extend): a **tracked-modified** non-ASCII file in scope is staged (not dropped).
- [x] Update every existing fakeRunner spec that mocks `'diff --name-only'` / `'diff --cached'` / `'ls-files -o'`:
      switch the mock return strings from `\n`- to `\0`-delimited, and add `-z` to the expected positional
      `calls[N]` argv. (Mock **keys** are unchanged — `-z` is appended after arg1, so `"diff --name-only"` /
      `"ls-files -o"` still match.)
- [x] Keep all task.42 leak/drop and task.84 phantom/deletion assertions green (semantics unchanged).

### Phase 3 — Docs + verification (Risk: Low)

**Files:** task doc, `docs/tasks/task-registry.md`

- [x] `tsc --noEmit`, `npm test` (all `commit.spec.ts` cases + no regressions), biome on changed files.
- [x] Implementation record; registry row reconciled with frontmatter status.

## 7. Files Summary

**Core implementation:**
1. ✅ `src/mastra/pipeline/tools/commit.ts` — `splitGitLinesNul` + `-z` on the five scope-relevant reads.

**Tests:**
2. ✅ `src/mastra/pipeline/tools/commit.spec.ts` — non-ASCII real-repo cases + `\0`/`-z` argv updates.

**Documentation:**
3. ✅ `docs/tasks/task.85.commit-staging-nul-safety/task.85.commit-staging-nul-safety.md` (this doc)
4. ✅ `docs/tasks/task.85.commit-staging-nul-safety/task.85.plan.commit-staging-nul-safety.md` (plan)
5. ✅ `docs/tasks/task-registry.md` — new task.85 row.

## 8. Testing Strategy

**Unit / component (`commit.spec.ts`, `npm test` strip-types runner):** `stageChanges` + `assertStagedWithinScope`
accept an injectable `runGit`, so behaviour is reproducible with a fakeRunner. The C-quoting edge, however, is
only faithfully reproduced against **real git** (the fakeRunner returns whatever bytes you give it), so the
authoritative repro is a real-repo test (`initRepoWithOrigin`) that writes a non-ASCII filename and asserts
`stageChanges` does not throw and stages it. The fakeRunner specs move to `\0` mocks + `-z` argv to lock the new
command shape and keep the task.42/task.84 assertions.

> **Assertion note:** mock **keys** (`"diff --name-only"`, `"diff --cached"`, `"ls-files -o"`) are unchanged
> because `-z` is appended *after* arg1; only the mock **return delimiters** (`\n`→`\0`) and the expected
> `calls[N]` argv (append `-z`) change.

**Integration:** none required — `qa-loop-body-step.harness.ts` exercises the surrounding step and stays green.

## 9. Success Criteria

**Functional:**
- [x] `stageChanges()` stages an untracked non-ASCII in-scope file without throwing (neither the new-files
      `git add` nor `assertStagedWithinScope`).
- [x] A tracked-modified non-ASCII in-scope file is staged (not dropped) and not false-flagged.
- [x] `assertStagedWithinScope` does not throw a false over-scope leak on an in-scope non-ASCII staged path.

**Performance / reliability:**
- [x] No added git round-trips — `-z` is a flag on the existing reads; no extra calls.
- [x] task.42 over-scope-throw / under-scope-warn / vendored-skip semantics unchanged (existing guard specs green).

**Code quality:**
- [x] `tsc --noEmit` clean; biome clean on changed files.
- [x] `npm test` green including the new non-ASCII cases; existing commit specs unchanged in intent.

**Migration / docs:**
- [x] Registry row for task.85 reconciles with frontmatter status.
- [x] Behaviour-preserving on ASCII paths (no migration; no consumer changes).

## 10. Risk Assessment

**MEDIUM — Positional-argv test churn across the commit.spec suite.**
- Risk: many fakeRunner specs assert exact `calls[N]`; the `-z` flag + `\0` mock delimiters must be updated
  in lockstep or specs fail. Probability: High (mechanical). Impact: Low (caught immediately by `npm test`).
- Mitigation: change every affected mock's delimiter and argv together; the mock keys don't move, so the
  reply-matching stays intact. Run the single spec file first before the full suite.

**LOW — `git … -z` / NUL-split portability.**
- Risk: `-z` behaviour or NUL handling differs across git versions / platforms. Probability: Low (`-z` is a
  long-standing, portable plumbing flag). Impact: Low. Mitigation: real-repo test runs on the actual git;
  `splitGitLinesNul` filters empties so a trailing NUL is harmless.

**LOW — Touching task.42-guard code.**
- Risk: altering `assertStagedWithinScope`'s reads could regress the leak/drop guard. Probability: Low.
  Impact: Medium. Mitigation: change ONLY the read format (add `-z`, swap splitter); leave `isWithinScope`,
  `isVendored`, the throw, and the warn untouched; existing guard specs must stay green.

## 11. Rollback Plan

**Immediate rollback (< 1 hour):**
- Trigger: the change alters the staged set / guard verdict for a normal ASCII change set, or an existing
  guard spec regresses.
- Steps: revert the single-file `commit.ts` change (and its spec updates). All call sites are untouched, so
  the revert is isolated.
- Validation: `npm test` (commit specs) + one develop-task full-spine harness run green.

**Partial rollback:**
- If a specific read's `-z` proves problematic, revert just that read to `\n`/`splitGitLines` (the reads are
  independent) and note the residual edge; the others remain hardened.

**Forward fix:**
- If a git-version `-z` quirk appears, pin `-c core.quotePath=false` on the affected read as an equivalent
  alternative that keeps `\n`/`splitGitLines`.

## Progress Tracking

- [x] Phase 1 — NUL splitter + `-z` on the five scope-relevant reads
- [x] Phase 2 — Tests (non-ASCII real-repo cases + `\0`/`-z` argv updates)
- [x] Phase 3 — Docs + verification

## Dev Agent Record

**Status:** Ready for Review

**Branch:** `feature/task.85.commit-staging-nul-safety` (from `develop`)

### Implementation Summary

Phase 1 (`src/mastra/pipeline/tools/commit.ts`):
- Added `splitGitLinesNul(stdout)` (split on `\0`, filter empties, no trim) next to `splitGitLines`.
- Appended `-z` to the five scope-relevant reads and switched each to `splitGitLinesNul`:
  - `stageChanges` tracked-mods `['diff','--name-only','-z']`
  - `stageChanges` new-files `['ls-files','-o','-z','--exclude-standard', …]`
  - `stageChanges` drop-log staged `['diff','--cached','--name-only','-z']`
  - `assertStagedWithinScope` staged (over-scope) `['diff','--cached','--name-only','-z']`
  - `assertStagedWithinScope` unstaged (under-scope) `['diff','--name-only','-z']`
- Replaced the task.84 `CR-2 out of scope` NOTE comment with a one-line `task.85: -z keeps non-ASCII names round-tripping` note.
- **Left untouched (out of scope, verified):** `stageFormatHeal`'s `diff --cached --name-only` (length-only check), the empty-staging guard's `diff --cached --name-only` (truthiness only), `isWithinScope`/`isVendored`, and the over-scope-throw / under-scope-warn logic.

Phase 2 (`src/mastra/pipeline/tools/commit.spec.ts`):
- Added two real-repo (`initRepoWithOrigin`) cases: an untracked `café.ts` in-scope file stages without fataling `git add` OR the guard; a tracked-modified `café.ts` stages (not dropped) and is not false-leaked. Real git is required — the fakeRunner cannot reproduce `core.quotePath` C-quoting.
- Converted the 8 in-scope fakeRunner specs (`stageChanges`/`assertStagedWithinScope`) to `\0`-delimited mock replies and appended `-z` to the positional `calls[N]` argv assertions. Mock keys are unchanged (`-z` appends after arg1). The three `stageFormatHeal` specs were correctly left as newline mocks (that read is out of scope).

### Verification

- `tsc --noEmit`: clean.
- `npm test`: **1743 pass / 0 fail** (full suite), including the 2 new non-ASCII cases; all task.42 leak/drop and task.84 phantom/deletion assertions green.
- `biome check`: clean on both changed files (formatter reflowed the now-longer read lines).
- `sync-registry --check`: in sync (registry row reconciled to `🔄 In Progress`).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-13
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.85.qa.1.commit-staging-nul-safety.md](./task.85.qa.1.commit-staging-nul-safety.md)
- **Gate File**: [task.85.gate.1.commit-staging-nul-safety.yml](./task.85.gate.1.commit-staging-nul-safety.yml)

### Test Coverage Summary
- **Tests Executed**: 58 (commit.spec.ts) / 1743 (full suite)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Adversarial diff code review (blocking mode) returned 0 findings. One non-blocking future tidy noted (`reportOutOfScopeUntracked` porcelain read is observability-only and out of scope).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `task.85.qa.1.commit-staging-nul-safety.md`
**Gate File**: `task.85.gate.1.commit-staging-nul-safety.yml`
**Gate Status**: ✅ PASS
**Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** All 9 criteria met (Functional 3/3, Performance-Reliability 2/2, Code Quality 3/3, Migration-Docs 2/2)
✅ **Tests:** commit.spec.ts 58/58 (incl. 2 new real-repo non-ASCII cases); full suite 1743/0
✅ **PR Review:** PR #420 (base develop, Closes #365); adversarial diff code review 0 findings
✅ **Documentation:** task doc + implementation report + registry reconciled
✅ **Security Review:** ✅ PASS — parse-format change only; no credential/secret surface, no new deps
✅ **Performance:** ✅ PASS — no added git round-trips (`-z` is a flag on existing reads)
✅ **Reliability:** ✅ PASS — closes a crash + false-positive class for special-character filenames; isolated single-file rollback
✅ **Maintainability:** ✅ PASS — small documented `splitGitLinesNul` sibling; task.42 guard semantics untouched
⚠️ **Compliance:** NOT_APPLICABLE — internal pipeline tooling

**Task marked as ACCEPTED on:** 2026-07-13

**Detailed Verification Log:** See `task.85.dod.1.commit-staging-nul-safety.md` for complete verification evidence.
