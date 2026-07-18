# Sprint Review Summary - Prevent a half-applied out-of-scope rename in scoped commit staging

**Story/Task ID:** task.114
**Epic:** N/A (standalone technical task)
**Completed Date:** 2026-07-16
**Completed By:** QA Engineer / Pipeline (autonomous develop-task run)
**Pull Request:** [#446](https://github.com/Gamaroff/syntact/pull/446)

---

## Summary

Closes a real defect (task.91's QA gate finding CR-2) in the pipeline's scoped commit-staging path: an out-of-scope tracked rename could previously half-apply — the old-side deletion staged repo-wide while the new untracked side stayed allowlist-bounded, producing a broken intermediate commit. A deletion-scope guard now makes an out-of-scope rename stage neither side, while preserving task.91's completeness for out-of-scope modifications.

---

## What Was Delivered

### Success Criteria Met

- [x] An out-of-scope rename stages neither side (no lone deletion committed)
- [x] An in-scope rename stages both sides
- [x] An out-of-scope tracked modification still stages (task.91 preserved)
- [x] `npm test`/`typecheck`/`lint` green; new spec cases cover both rename directions
- [x] No fakeRunner call-sequence spec regressions
- [x] Change confined to `commit.ts` + `commit.spec.ts`; no dogfood-repo hand-edits

### Key Features Implemented

- **Deletion-scope guard**: `stageChanges`'s scoped `trackedModsToStage` filter now excludes an out-of-scope tracked deletion via an `existsSync`-based `isDeletion` check, reusing the already-imported helper (no new git call, no fakeRunner call-sequence shift).
- **Rename-direction test coverage**: 2 new real-git integration tests cover both directions (out-of-scope rename → neither side stages; in-scope rename → both sides stage).
- **fakeRunner-to-real-git conversion**: 2 pre-existing fakeRunner tests that would have been broken by the new `existsSync`-based check (synthetic `/x/...` paths always report as deletions) were converted to real temp-git-repo tests, preserving their original regression coverage (task.91's out-of-scope-modification-still-stages guarantee).

---

## Technical Details

### Files Modified/Created

- `src/mastra/pipeline/tools/commit.ts` - Added `isDeletion` check + extended `trackedModsToStage` filter predicate (~15 lines)
- `src/mastra/pipeline/tools/commit.spec.ts` - 2 new rename-direction tests + 2 tests converted from fakeRunner to real-git

### Architecture/Design Decisions

Chose `existsSync`-based deletion detection over a new `git diff --diff-filter=D` call specifically to avoid shifting the fakeRunner call-sequence assertions elsewhere in the spec suite. `guardScope` (the bidirectional staging-leak guard's scope set) was verified — not modified — to already include every tracked-mod entry, so the newly-unstaged out-of-scope deletion is correctly not flagged as a spurious drop.

### Dependencies

- **New Dependencies Added:** None
- **Breaking Changes:** None to the public API. Behavioural: an out-of-scope tracked deletion is no longer staged by a scoped commit (reverting to pre-task.91 deletion behaviour for out-of-scope deletions specifically), while out-of-scope modifications continue to stage.

---

## Testing & Quality Assurance

### Test Coverage

- **Unit/Integration Tests:** 60 tests in `commit.spec.ts` (4 net new/converted for this task)
- **Full Suite:** 1817/1817 pass repo-wide (independently re-verified 3 times: once by /develop, once by /qa-task, once by the /finalise DoD agent)
- **Test Coverage:** All 6 success criteria have both code and test citations

### Code Review

- **Reviewers:** Adversarial diff code review (Explore subagent, Step 3b of qa-task) — read-only, automated
- **Approval Status:** ✅ 0 findings (0 bugs, 0 cleanups)
- **Review Comments Addressed:** N/A — clean pass

---

## Security & Compliance

### Security Review

✅ **Security Review Completed**

- [x] No secrets in version control
- [x] No new unsafe patterns (eval/exec/shell string-concat) — git invocation uses `execFile` with array argv
- [x] No PII in logs
- [x] No new dependencies to scan

### Compliance Review

✅ **Not Applicable** — internal pipeline git-staging logic; no GDPR/PCI-DSS/WCAG/HIPAA surface touched.

---

## Documentation

### Updated Documentation

- [x] Task doc Implementation Plan checkboxes, Success Criteria, and Files Summary updated
- [x] Inline code comments added explaining the half-apply rationale and the `existsSync`-over-new-git-call choice
- [ ] CHANGELOG.md — N/A, internal correctness fix with no observable external change (consistent with sibling tasks 42/84/91, none of which have a CHANGELOG entry either)

### Documentation Links

- [task.114.review.1](./task.114.review.1.commit-staging-out-of-scope-rename-half-apply.md) — pre-implementation review
- [task.114.qa.1](./task.114.qa.1.commit-staging-out-of-scope-rename-half-apply.md) — QA report
- [task.114.dod.1](./task.114.dod.1.commit-staging-out-of-scope-rename-half-apply.md) — DoD verification log

---

## Demo Notes

### How to Verify

1. `git mv` a tracked file to a path outside a work-item's scope, then call `stageChanges({ workingDir, scope: [workItemDir] })` — confirm neither the old (deleted) path nor the new (untracked) path appears in `git diff --cached --name-only`.
2. Repeat with both the old and new paths inside the work-item scope — confirm both sides are staged.
3. Modify (not rename) a tracked file outside scope — confirm it still stages (task.91 regression check).

---

## Impact & Value

### User Impact

None directly user-facing — this is an internal pipeline reliability fix.

### Technical Impact

Eliminates a class of broken intermediate commits: a scoped pipeline commit (used by `create-pr-step`, `commit-step`, and `qa-loop-body-step`) can no longer delete a tracked file without staging its replacement when an agent renames a file outside the declared scope without reporting the new path.

---

## Known Limitations & Future Work

### Current Limitations

- A genuine out-of-scope deletion (not part of a rename) is now left unapplied in the scoped commit — an accepted trade-off (a lingering file is strictly safer than a build-breaking lone deletion).
- The optional CR-4 `guardScope` dedup refactor mentioned in the plan was not implemented — verified as unnecessary for correctness, not a functional gap.

### Suggested Follow-Up Stories

None identified.

---

## Metrics

- **Lines of Code Changed:** commit.ts: +14/-1; commit.spec.ts: +133/-78 (net, reflecting the fakeRunner→real-git conversions)
- **Test Coverage Delta:** +2 net tests in `commit.spec.ts` (2 new, 2 converted in place)
- **QA Cycles:** 1 (clean PASS, no qa-fix needed)

---

**Status:** ✅ **ACCEPTED**

_This task has been verified against the Definition of Done and is ready for Sprint Review presentation._
