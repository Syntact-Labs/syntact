# QA Traceability Matrix

**Story**: story.7.2.commit-push-tool.md
**Generated**: 2026-06-07

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: Stage intended changes excluding the in-progress implementation report | `src/mastra/tools/develop-story/commit.spec.ts` (lines 59-85) | `src/mastra/tools/develop-story/commit.ts` (lines 81-87) | full | — |
| AC2: Commit message is a valid Conventional Commit per CR5; invalid type or empty description rejected before any git mutation | `src/mastra/tools/develop-story/commit.spec.ts` (lines 36-55) | `src/mastra/tools/develop-story/commit.ts` (lines 31-59) | full | — |
| AC3: Change is committed in clone and pushed to origin using GitAuth-resolved credential from requestContext; never re-resolves or logs token | `src/mastra/tools/develop-story/commit.spec.ts` (lines 87-100) | `src/mastra/tools/develop-story/commit.ts` (lines 64-126), `src/mastra/tools/develop-story/commit-push-tool.ts` (lines 30-42) | full | — |
| AC4: Tool returns commit hash, validated message, and pushed branch name | `src/mastra/tools/develop-story/commit.spec.ts` (lines 59-100) | `src/mastra/tools/develop-story/commit.ts` (lines 89-126), `src/mastra/tools/develop-story/commit-push-tool.ts` (lines 40-42) | full | — |
| AC5: Tool rooted at per-run clone via repoRoot(requestContext); runs git with cwd:workingDir; dryRun flag skips network push | `src/mastra/tools/develop-story/commit.spec.ts` (lines 59-100) | `src/mastra/tools/develop-story/commit-push-tool.ts` (lines 30-42), `src/mastra/tools/develop-story/commit.ts` (lines 89-126) | full | — |
| AC6: No staged changes raises CommitToolError before invoking git commit | `src/mastra/tools/develop-story/commit.spec.ts` (lines 101-115) | `src/mastra/tools/develop-story/commit.ts` (lines 100-106) | full | — |
| IV1: Dry-run path on cloned-repo fixture; report excluded; commit lands; no push without credential | `src/mastra/tools/develop-story/commit.spec.ts` (lines 59-85) | `src/mastra/tools/develop-story/commit.ts` (lines 81-126) | full | — |
| IV2: Assembled commit message validates; disallowed type throws CommitToolError before any git mutation | `src/mastra/tools/develop-story/commit.spec.ts` (lines 38-40) | `src/mastra/tools/develop-story/commit.ts` (lines 35-59) | full | — |
| IV3: tsc --noEmit clean; index.ts unchanged; additive-only (no mutation to existing workflows) | `src/mastra/tools/develop-story/commit-push-tool.ts` (type-check surface) | `src/mastra/tools/develop-story/commit-push-tool.ts`, `src/mastra/tools/develop-story/commit.ts` | partial | Compilation verified; `index.ts` edit verification manual step |
