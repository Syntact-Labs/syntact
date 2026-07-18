# Sprint Review Summary — Task 45

**Task:** Dogfood scaffold: exclude vendored tooling from prettier/vitest so format:check + test are green
**Status:** ✅ ACCEPTED
**Acceptance Date:** 2026-06-26
**PR:** [#264](https://github.com/Gamaroff/syntact/pull/264) (base `develop`)
**Issue:** [#263](https://github.com/Gamaroff/syntact/issues/263)
**QA Gate:** PASS (100/100)

---

## Summary

Updated the dogfood-repo scaffolding guide (`docs/development/dogfood-test-repo.md`) so freshly-scaffolded `syntact-dogfood` repos are green from the first commit — vendored tooling (`.claude/skills` → `.agents/skills`) is no longer linted/formatted/tested as if it were repo source. Source: FIX-4 from the task.39 controlled dogfood run.

This was the **syntact-side deliverable (Phase 2)** — a documentation change. The matching `.prettierignore` edit in the external `Gamaroff/syntact-dogfood` repo (Phase 1) is a manual action, deliberately out of this PR's scope.

## Success Criteria Met

- ✅ **SC1 (syntact-PR-verifiable):** `dogfood-test-repo.md` documents both exclusions (scoped vitest config + `.prettierignore`) in the default Step 1 scaffold, with a note that `format:check` arrives via `task.1.eslint-prettier-config`.
- ⚠️ **SC2 / SC3 (external):** dogfood-repo green from fresh clone — manual verification in `syntact-dogfood` after task.1 introduces prettier. Out of this PR.

## Key Changes

- Added a `.prettierignore` row to the Step 1 scaffold file table (`node_modules`, `dist`, `coverage`, `.agents`, `.claude`).
- Documented a scoped `vite.config.ts` test block (`include: ['src/**/*.{test,spec}.{ts,tsx}']`, `exclude: ['.agents/**', '.claude/**', 'node_modules', 'dist']`) so Vitest no longer follows the vendored `.claude/skills` symlink.
- Added a blockquote note explaining that prettier/`format:check` arrives with `task.1`, so the shipped `.prettierignore` is inert-but-correct until then.

## Files Modified

- `docs/development/dogfood-test-repo.md` (the deliverable)
- `docs/tasks/task.45.dogfood-prettierignore-vendored/task.45.dogfood-prettierignore-vendored.md` (status, checkboxes, QA/DoD sections)

## Testing & QA

- Documentation-only change — no code under test.
- QA gate PASS (100/100), 0 issues, all NFRs PASS. Review by direct tools (small / single-module / low-risk); Step 3b diff code-review N/A (all-markdown diff).

## Known Limitations / Future Work

- **Phase 1 (external, manual):** add the `.prettierignore` entries in `Gamaroff/syntact-dogfood` and verify `npm test` + `npm run format:check` are green from a fresh clone once task.1 introduces prettier. Tracked in task §6 Phase 1 / §12.

## Impact

Removes the root cause of the 3 QA cycles + `prettier --write .` blast radius (322 vendored files) observed in the live dogfood run — freshly-scaffolded dogfood repos will be green out of the box.
