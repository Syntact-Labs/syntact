# QA Traceability Matrix

**Task**: task.45.dogfood-prettierignore-vendored.md
**Generated**: 2026-06-26

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: dogfood-test-repo.md documents both exclusions (scoped vitest config + .prettierignore) in the default Step 1 scaffold, with a note that format:check arrives via task.1 | `docs/development/dogfood-test-repo.md` (L129 vite.config.ts scoped test; L136 .prettierignore row; L160-168 inert-until-task.1 note) | — | full | — |
| SC2: Dogfood `npm run format:check` is green with vendored tree ignored (once prettier via task.1) | — | — | none | External/manual verification in dogfood repo; out of PR scope |
| SC3: A freshly-scaffolded dogfood repo is green out of the box (after task.1 introduces prettier) | — | — | none | External/manual verification in dogfood repo; out of PR scope |

**Notes:**
- SC1 is **PR-verifiable** — the syntact deliverable (`docs/development/dogfood-test-repo.md`) is updated with both exclusions and the task.1 note. Verified in PR #264 / commit `c7967f6`.
- SC2–SC3 are **external manual-verification criteria** — they require hands-on testing in the external `Gamaroff/syntact-dogfood` repository after Phase 1 (editing `.prettierignore` there) completes. These are NOT included in the syntact PR and are out of scope for this QA review.
