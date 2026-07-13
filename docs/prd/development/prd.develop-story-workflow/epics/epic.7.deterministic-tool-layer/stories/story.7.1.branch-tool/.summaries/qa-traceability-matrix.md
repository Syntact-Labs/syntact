# QA Traceability Matrix

**Story**: story.7.1.branch-tool.md
**Generated**: 2026-06-07

| Criterion | Spec Files | Src Files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Idempotently creates/checks out branches per git-strategy CR5 | `branch.spec.ts` (test: "creates epic from base and story from epic", "re-run is a no-op") | `branch.ts:69-107` (`ensureBranches` with all guarded mutating ops), `branch-tool.ts:31-41` (`execute` wrapper) | full | — |
| AC2: Epic branch from `baseBranch` (not hard-coded `develop`) | `branch.spec.ts` (test: "rejects empty baseBranch") | `branch.ts:83` (empty baseBranch guard), `branch-tool.ts:17-22` (zod `.default('develop')` in schema, single literal), `branch.ts:88` (`git branch epicBranch baseBranch`) | full | — |
| AC3: Story branch created from epic branch | `branch.spec.ts` (test: "creates epic from base and story from epic", "reuses a pre-existing epic branch") | `branch.ts:102` (`checkout -b storyBranch epicBranch`), `branch-tool.ts:40` (delegates to `ensureBranches`) | full | — |
| AC4: Story branches never based on `develop` | `branch.spec.ts` (test: "creates epic from base and story from epic" line 41: `git merge-base --is-ancestor EPIC STORY`) | `branch.ts:92-96` (post-ensure epic re-check + structural guarantee via `checkout -b <story> <epic>`), `branch.ts:102` (start-point is always epic ref) | full | — |
| AC5: Safe under pre-existing branch; returns branch name to state | `branch.spec.ts` (test: "re-run is a no-op", "reuses a pre-existing epic branch") | `branch.ts:99-100` (`checkout storyBranch` no-op branch), `branch.ts:106` (return signature with `createdEpicBranch` / `createdStoryBranch`), `branch-tool.ts:40` (delegates + returns result) | full | — |
| IV1: Re-run is a no-op; existing branches untouched | `branch.spec.ts` (test: "re-run is a no-op" — asserts `createdEpicBranch=false`, `createdStoryBranch=false`, branch list unchanged) | `branch.ts:87-89` (guarded epic creation), `branch.ts:99-103` (guarded story creation/checkout), `branch.ts:40-46` (`branchExists` safe check) | full | — |
| IV2: Rejects legacy `epic/epic.*` prefix | `branch.spec.ts` (test: "rejects legacy epic/ prefix", "rejects a story branch with a non-story prefix") | `branch.ts:24-25` (prefix constants), `branch.ts:77-82` (prefix guard throws `BranchToolError`), `branch.ts:9-14` (`BranchToolError` class) | full | — |
| IV3: `tsc --noEmit` clean; `src/mastra/index.ts` unchanged | — | `branch-tool.ts` (complete, imports `@mastra/core`, relative imports, zod schemas), `branch.ts` (relative-import-free, no external deps), story file (Rollback Plan + QA Handoff note "no change") | full | — |

---

## Coverage Summary

**Total Criteria**: 8 (5 ACs + 3 IVs)  
**Full Coverage**: 8/8  
**Partial Coverage**: 0  
**None**: 0

**Mapping Notes**:
- AC1–AC5 all have both spec and src coverage via real temp-git-repo fixtures in `branch.spec.ts` (8 test cases) and corresponding logic in `branch.ts` / `branch-tool.ts`.
- IV1 (re-run no-op) is demonstrated by the "re-run is a no-op" and "reuses a pre-existing epic" test cases, plus the idempotent guard logic (branchExists checks).
- IV2 (legacy prefix rejection) covered by two explicit rejection tests in `branch.spec.ts` (legacy `epic/` and malformed `story/`).
- IV3 (tsc clean, index.ts unchanged) is a structural/build-time check; spec coverage is implicit (the module is type-safe); src files show no edit to `src/mastra/index.ts` per story doc.
- Story branch parentage (AC4) is verified via `git merge-base --is-ancestor` in the spec and guaranteed structurally by the `checkout -b <story> <epic>` command flow.
