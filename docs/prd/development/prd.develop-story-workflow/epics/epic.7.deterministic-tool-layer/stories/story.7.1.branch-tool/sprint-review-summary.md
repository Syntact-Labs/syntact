# Sprint Review Summary — Story 7.1: Branch tool

**Epic:** Epic 7 — Deterministic Tool Layer
**Story:** 7.1 — Branch tool (guarded epic-branch ensure + story-branch create)
**Status:** ✅ Accepted (2026-06-07)
**PR:** [#68](https://github.com/Gamaroff/syntact/pull/68) → `feature/epic.7.deterministic-tool-layer`
**Issue:** [#63](https://github.com/Gamaroff/syntact/issues/63)

## Summary

Delivered the first deterministic tool of Epic 7: an idempotent branch tool that ensures the parent epic branch exists (cut from `baseBranch`) and creates/checks out the story branch from the epic branch ref, per `git-strategy.md` CR5. Importable-only; composition-root wiring is deferred to Epic 10.

## Acceptance Criteria Met

- AC1 — Idempotent branch create/checkout in the per-run clone ✅
- AC2 — Epic branch ensured from `baseBranch` (no hard-coded `develop` at the git layer) ✅
- AC3 — Story branch created from the epic branch (matches filename) ✅
- AC4 — Story branch never based on `develop` (structurally guaranteed) ✅
- AC5 — Safe under pre-existing branches; returns resolved story branch name ✅
- IV1/IV2/IV3 — re-run no-op / legacy-prefix rejection / `index.ts` untouched + `tsc` clean ✅

## Key Features Implemented

- `branch.ts` — relative-import-free core: injectable `GitRunner` + `defaultGitRunner`, `ensureBranches`, `branchExists`, prefix guards (`BranchToolError`), `epicBranchName`/`storyBranchName` helpers.
- `branch-tool.ts` — `createTool({ id: 'ensure-branches' })` wrapper wiring the FR21 `repoRoot(requestContext)` seam.
- `branch.spec.ts` — 7 `node:test` cases over real temp git repos.

## Files Modified

- `src/mastra/tools/develop-story/branch.ts` (new)
- `src/mastra/tools/develop-story/branch-tool.ts` (new)
- `src/mastra/tools/develop-story/branch.spec.ts` (new)
- `src/mastra/index.ts` — **not** modified (IV3)

## Testing & QA

- Full suite: **68/68 passing** (branch suite = 7); `tsc --noEmit` exit 0.
- QA gate: **PASS (100/100)** — `story.7.1.gate.1.branch-tool.yml`. All NFRs PASS. 0 QA fix cycles.

## Security & Compliance

- Security: PASS — no secrets read/logged; secret-free error messages; validated inputs.
- Compliance: N/A — backend git-plumbing tool, no PII/payments/UI surface.

## Known Limitations / Future Work

- Tool is importable-only; wiring into the develop-story workflow / composition root is **Epic 10** (Control Flow & Loops).
- Branch push + credentials are **Story 7.2**'s scope.

## Demo Notes

Run against a scratch repo: `ensureBranches({ epicBranch, storyBranch, baseBranch: 'develop', workingDir })` → both branches created, story descends from epic (`git merge-base --is-ancestor`); re-run returns `created*: false`.
