# Sprint Review Summary — Task 18

**Task:** Scope Mastra-pipeline commit staging to an allowlist
**Status:** Accepted — 2026-06-19
**PR:** [#214](https://github.com/Gamaroff/syntact/pull/214) → develop

## Summary

The Mastra develop-pipeline staged commits with a denylist (`git add -A` minus the in-progress report). Because each run works in an isolated full-repo clone, any untracked loop artifact was swept into the work item's commit/PR. This task replaces that with an **opt-in allowlist**: when callers pass a `scope`, staging is `git add -u` (tracked mods) + the named work-item paths, never `git add -A`. Default (no-scope) behaviour is byte-identical.

## Key Features Implemented

- `scope?: string[]` allowlist mode in `stageChanges` (`commit.ts`), with report-exclusion precedence preserved.
- `reportOutOfScopeUntracked()` — pure-read observability helper logging untracked paths left out of scope.
- Scope wired at all three staging stages (create-PR, commit, QA-fix) from `storyDir` + `lastFilesModified`.
- `stageScope` input added to `commitPushTool` (distinct from the commit-message `scope`).

## Technical Details

- **Files modified:** `commit.ts`, `commit-push-tool.ts`, `create-pr-step.ts`, `commit-step.ts`, `qa-loop-body-step.ts`, `commit.spec.ts`.
- **Commits:** `40ae940` feat(pipeline), `850d0cc` docs(task.18).

## Testing & QA

- Full suite: **913/913 pass**; `commit.spec.ts`: 24/24 (7 new). `tsc --noEmit` + `biome lint` clean.
- QA gate: **PASS, 100/100** (`task.18.gate.1`), QA cycles: 1. NFRs all PASS.
- Traceability: 9/9 success criteria covered, 0 gaps.

## Impact

Pipeline commits/PRs now contain only the work item's tracked changes + in-scope new artifacts by construction. Retires the manual hold-aside as the primary runtime mitigation (kept as a skill-surface note). No breaking changes (opt-in).

## Known Limitations / Future Work

- `lastFilesModified` reflects only the latest iteration; `git add -u` + the observability line mitigate this. Accumulating it across iterations is a noted follow-up (out of scope).
- The `.agents/skills` markdown `--scope` change remains the agent-skills repo's concern (Architectural Note §5).
