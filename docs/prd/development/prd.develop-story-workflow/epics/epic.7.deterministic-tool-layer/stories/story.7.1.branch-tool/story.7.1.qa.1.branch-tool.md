# QA Report: Story 7.1 — Branch tool (guarded epic-branch ensure + story-branch create)

**Epic**: Epic 7 — Deterministic Tool Layer
**Story**: 7.1 — Branch tool
**QA Engineer**: QA Engineer (develop-story pipeline)
**Testing Completed**: 2026-06-07
**Status**: PASS

---

## Executive Summary

Story 7.1 ships a deterministic, idempotent branch tool (`branch.ts` core + `branch-tool.ts` createTool wrapper + `branch.spec.ts`). The implementation matches the review-vetted plan and the story spec exactly. All 5 acceptance criteria and all 3 integration verifications are fully covered by a real-git-fixture test suite. The full suite is green (68/68), `tsc --noEmit` is clean, and `src/mastra/index.ts` is untouched (IV3). No blocking or non-blocking issues found. **Gate: PASS (100/100).**

## Review Methodology

- Adaptive strategy override: **direct tools** — story is small (4 files changed, 285/-30 LOC), no auth/payment/security surface, tests present, first review, 5 ACs (not > 5). Parallel agents not warranted.
- Caller-supplied traceability matrix consumed (`.summaries/qa-traceability-matrix.md`) — AC/IV → test mapping not re-derived.
- First review (no prior gate) — not a re-review.

## Testing Scope

### Prerequisites Verified ✅

- [x] Code implemented and functional (3 new files)
- [x] Test suite exists and passes (`npm test` → 68/68)
- [x] Active PR exists (#68, OPEN, → epic branch)
- [x] Dependencies available (`@mastra/core@1.38.0`, native node test runner)

### Testing Approach

- [x] Automated testing (node:test, real temp git repos)
- [x] Static analysis (`tsc --noEmit`, grep for `any`/`@ts-ignore`/console)
- [x] Requirements traceability (caller-supplied matrix)
- [ ] Manual testing (documented scratch-fixture steps; not executed in pipeline)

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status  | Test Result | Notes |
| --- | ------- | ----------- | ----- |
| AC1 | ✅ PASS | Verified | Idempotent create/checkout in the clone via `ensureBranches`; every mutation guarded by `branchExists`. |
| AC2 | ✅ PASS | Verified | Epic branch ensured from `baseBranch` (`git branch <epic> <base>`); no hard-coded `develop` at the git layer (the only `develop` literal is the wrapper schema default). `rejects an empty baseBranch` test. |
| AC3 | ✅ PASS | Verified | Story branch created from the epic branch (`checkout -b <story> <epic>`); `creates epic from base and story from epic` asserts current branch == story. |
| AC4 | ✅ PASS | Verified | Start-point is structurally the epic ref + post-ensure re-check; `git merge-base --is-ancestor <epic> <story>` assertion proves descent (never `develop`). |
| AC5 | ✅ PASS | Verified | Re-run no-op (`created*: false`, branch list unchanged); pre-existing story branch is a safe `checkout`. |

### Integration Verifications

| IV  | Status  | Notes |
| --- | ------- | ----- |
| IV1 | ✅ PASS | `re-run is a no-op` test — both `created*` false, branch list identical. |
| IV2 | ✅ PASS | `rejects legacy epic/ prefix` + `rejects a story branch with a non-story prefix` — both throw `BranchToolError`. |
| IV3 | ✅ PASS | `git status src/mastra/index.ts` shows no change; additive-only (verified post-commit). `tsc --noEmit` exit 0 covers the wrapper. |

## Issues Found

None. No HIGH, MEDIUM, or LOW severity issues. No bug reports created.

## NFR Compliance Assessment

### Security ✅ PASS
No secrets read or logged (push/credential handling is Story 7.2). Thrown `BranchToolError` messages are secret-free. Prefix guards reject malformed/legacy refs before any git mutation. Git ref management runs via host `git` (local metadata), consistent with NFR9 (untrusted repo code → sandbox; git plumbing → host).

### Performance ✅ PASS
Minimal git plumbing per call; every mutating command is gated by a cheap `show-ref` existence check. No loops, no network. Negligible overhead.

### Reliability ✅ PASS
Idempotent by construction. `branchExists` swallows only the clean non-zero "absent" exit and returns `false`; the post-ensure epic re-check throws rather than silently basing the story on `develop`. Injectable `GitRunner` enables deterministic fixture testing.

### Maintainability ✅ PASS
Mirrors established codebase patterns (injectable runner from `provision.ts`/`re-materialize.ts`, local error class + relative-import-free from `git-auth.ts`, `repoRoot` FR21 seam, `weather-tool.ts` createTool shape). Co-located spec; named exports; every zod field `.describe`d. The single `baseBranch!` non-null assertion is documented with rationale (zod default guarantees runtime presence).

## Requirements Traceability

5/5 ACs + 3/3 IVs fully covered (see `.summaries/qa-traceability-matrix.md`). No coverage gaps.

## Test Artifacts

### Files Reviewed
- `src/mastra/tools/develop-story/branch.ts`
- `src/mastra/tools/develop-story/branch-tool.ts`
- `src/mastra/tools/develop-story/branch.spec.ts`
- `docs/.../story.7.1.branch-tool.md` (QA Handoff, tasks, change log)

### Commands Executed
```bash
npm test                          # 68/68 pass (branch suite = 7)
./node_modules/.bin/tsc --noEmit  # exit 0
git status src/mastra/index.ts    # no change (IV3)
grep -nE ':\s*any\b|@ts-ignore|console\.(log|debug|error)'  # none
```

## Final Assessment

### Gate Status: PASS

**Rationale**: All ACs and IVs implemented and test-covered; all four NFRs PASS; clean static analysis; additive-only with `index.ts` untouched. No issues at any severity.

### Deployment Recommendation: APPROVED

**Conditions**: None. (Note: tool is importable-only by design; workflow wiring is deferred to Epic 10 — not in scope here.)

### Next Steps
1. Proceed to `/finalise` (DoD verification) — pipeline Step 7.
2. Merge PR #68 into the epic branch once approved.

---

**QA Report Reference**: `story.7.1.qa.1.branch-tool.md` (co-located)
**Gate File**: `story.7.1.gate.1.branch-tool.yml` (co-located)
