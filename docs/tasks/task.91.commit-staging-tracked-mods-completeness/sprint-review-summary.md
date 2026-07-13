# Sprint Review Summary — Task 91

**Task:** Stop dropping tracked source modifications outside `lastFilesModified` from the pipeline commit
**Status:** ✅ Accepted — 2026-07-09
**PR:** [#378](https://github.com/Gamaroff/syntact/pull/378) → `develop`
**Issue:** [#374](https://github.com/Gamaroff/syntact/issues/374)
**QA Gate:** PASS (90/100)

## Summary

The pipeline's scoped commit staging only staged tracked files inside `scope = [workItemDir, ...lastFilesModified]`, silently dropping any tracked source file the agent modified but did not self-report — so the committed PR could differ from the QA-tested working tree (a correctness/traceability hole behind a green QA). This task makes scoped staging include **all** tracked modifications repo-wide (minus vendored trees + the in-progress report) while keeping untracked additions allowlist-constrained, so the committed diff equals the QA-tested tree.

## Key Changes

- `src/mastra/pipeline/tools/commit.ts` — `stageChanges` scoped path stages every tracked modification (enumerate-then-add over `git diff --name-only`, excluding vendored + report); `assertStagedWithinScope` receives a widened `guardScope` so repo-wide tracked staging doesn't trip the over-scope leak throw, while untracked/vendored leaks still abort the commit (task.39 backstop intact).
- `src/mastra/pipeline/tools/commit.spec.ts` — 3 pre-fix specs rewritten to the completeness semantics; new real-git cases (out-of-scope tracked mod committed; untracked vendored not staged; report excluded).

## Testing & QA

- `commit.spec` 56/56; full suite **1572/1572**; `tsc --noEmit` 0; `biome lint` 0.
- Adversarial diff review: **0 high-confidence bugs**; 4 advisory findings recorded.

## Notable Decisions

- **Plan deviation (documented):** implemented as enumerate-then-add rather than the plan's literal `git add -u -- . :(exclude)…` — the pathspec form fatals on an empty clone (task.84 fatal-safety). Identical staged set.
- **Behavioural note:** an explicitly-scoped vendored **tracked** mod is now excluded (intentional per task §Scope/§10); vendored **untracked** additions remain stageable via the allowlist.

## Known Limitations / Follow-ups (non-blocking)

1. **SC3 live verification** — `dogfood:cycle:story` + task-pipeline live check deferred to post-merge (heavyweight/outward; mechanism proven at unit level).
2. **CR-2** — out-of-scope rename could half-apply (old-side deletion staged, new untracked side scope-bounded); low probability, recommended follow-up task.

## Bundled (per maintainer decision)

The PR also carries 4 preparatory vendored-skill commits unrelated to task.91: `${CLAUDE_PROJECT_DIR}` hook-path robustness, jira-sync inline-comment fix, github-estimate config resolution, and a doc-standards plan-filename rule.
