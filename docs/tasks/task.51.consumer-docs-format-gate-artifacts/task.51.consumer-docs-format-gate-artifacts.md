---
id: task.51
title: "Keep pipeline-generated docs artifacts out of consumer format gates"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-28
updated: 2026-06-28
completed_date: 2026-06-28
pr_number: 279
estimated_effort_hours: 4
risk_level: low
epic: null
github_issue: 282
assignee: pipeline
related:
  - docs/tasks/task.39.dogfood-controlled-run/task.39.implementation.2.dogfood-rerun-2026-06-28.md
  - docs/tasks/task.18.scope-commit-staging-allowlist/task.18.scope-commit-staging-allowlist.md
---

# Task 51: Keep pipeline-generated docs artifacts out of consumer format gates

**Source**: Finding F1 of the 2026-06-28 live develop-task dogfood run —
[task.39.implementation.2](../task.39.dogfood-controlled-run/task.39.implementation.2.dogfood-rerun-2026-06-28.md).

**GitHub Issue**: [#282](https://github.com/Gamaroff/syntact/issues/282)

**Review**: ✅ Post-merge audit `task.51.review.1.consumer-docs-format-gate-artifacts.md` (2026-06-28) —
doc hygiene fixes applied; end-to-end proof → task.53, gate-aware formatter detection → task.54.

> **Decision (2026-06-28): Option A — format artifacts with the consumer's own formatter**, implemented
> at the **staging chokepoint**. A new strip-safe helper `formatGeneratedArtifacts`
> (`src/mastra/pipeline/workspace/format-artifacts.ts`) detects the consumer's formatter
> (`node_modules/.bin/prettier` → `biome`) via the NFR9 sandbox seam (`runRepoCommand`) and runs it,
> scoped to the work-item's generated-artifact files only, **immediately before `stageChanges`** in the
> three commit seams (`create-pr-step`, `commit-step`, qa-fix in `qa-loop-body-step`). The staging
> chokepoint (rather than per-writer hooks) is used because the artifacts are heterogeneous — the
> **review** artifact is agent-written with no deterministic write seam, and the implementation report is
> appended dozens of times — so the single point where every artifact converges before entering the
> format-gated tree is the robust seam. Best-effort + non-blocking: no sandbox / no formatter / non-zero
> exit / thrown error all no-op (a formatting hiccup must never fail the run). **Out of scope:** the
> consumer's own source story/task `.md` (edited for status promotion) is NOT reformatted — generated
> artifacts only.

## 1. Overview

The develop pipeline writes its own work-tracking artifacts **into the consumer repo's `docs/` tree** —
the implementation report (`*.implementation.*.md`), QA gate files (`*.gate.*.yml`), QA assessments
(`*.qa.*.md`), review reports (`*.review.*.md`), DoD verifications (`*.dod.*.md`), and bug reports
(`*.bug.*.md`), all under `docs/tasks/<task>/` (or the story dir). (All six artifact types are matched
by `isGeneratedArtifact`, mirroring `ArtifactType` in `tools/develop-story/artifacts.ts`.)
These artifacts are **not** formatted with the consumer's formatter. Any consumer repo whose format
gate covers the whole tree (`prettier --check .`, `biome format .`, etc.) will therefore fail on the
pipeline's own output — and a `format --write .` step will reformat unrelated docs.

Make the pipeline-generated artifacts **inert with respect to the consumer's format/lint gates**, so a
consumer can run a whole-tree format gate without the pipeline sabotaging it.

## 2. Motivation

In the dogfood run (`task.1.eslint-prettier-config`), the freshly-introduced `npm run format:check`
(`prettier --check .`) failed on the pipeline-written `task.1.implementation.1.md` and
`task.1.gate.N.qa-task.yml`. Because each QA cycle generates a **new** gate file, the failure
re-armed every cycle:

- **3 wasted QA cycles** (gate.1/2/3 CONCERNS on TEST-001) before the qa-fix agent self-healed by
  excluding `docs` — burning tokens and tripping the anti-stagnation indicator.
- The Phase-6 `prettier --write .` reformatted **16 unrelated docs** (PRD, stories, epic,
  `naming-conventions.md`, `AGENTS.md`) into the PR before `docs` was excluded.

The dogfood fixture was patched to exclude `docs` (syntact-dogfood `develop` @ `e82f980`), but that is
a per-repo workaround. The general problem — *the pipeline emits unformatted files into the consumer's
formatted tree* — is unaddressed and will bite every real consumer repo with a whole-tree format gate.

## 3. Implementation Approach

### Option A — Format artifacts with the consumer's formatter ✅ CHOSEN — implemented (PR #279)
Run the consumer's own formatter over the generated artifacts (detect the formatter from the repo, e.g.
a `prettier`/`biome` binary in `node_modules/.bin`), so the artifacts match the gate. Robust for the
common (prettier/biome) case; no-op when no formatter is detected. Implemented at the **staging
chokepoint** (before `stageChanges`) rather than per-writer — see the decision block above for why.
> **Follow-up resolved (task.54, 2026-06-29):** `detectFormatter()` is now **gate-aware** — it follows the
> consumer's `format`/`format:check` script (then config-file presence, then binary presence) instead of
> preferring whichever binary resolves first, so a biome-gated consumer carrying transitive prettier is
> formatted with biome.

### Alternatives considered (not chosen)

**Option B — Onboarding-documented exclusion.** Document in `dogfood-test-repo.md` / consumer
onboarding that the artifact globs (`**/*.implementation.*.md`, `**/*.gate.*.yml`, `**/*.qa.*.md`,
`**/*.review.*.md`, `**/*.dod.*.md`, `**/*.bug.*.md`) — or the whole `docs/` tree — must be in the
consumer's format-ignore. **Rejected as the primary fix:** per-repo workaround, not general (every
consumer must repeat it). The dogfood fixture applies this as a stopgap (`e82f980`).

**Option C — Emit pre-formatted artifacts.** Have the artifact writers emit canonically-formatted
markdown/YAML (stable key order, fixed wrapping) so common formatters accept them as-is. **Rejected:**
brittle across formatter configs; the agent-written review artifact has no deterministic write seam.

Artifact writers live around `src/mastra/pipeline/steps/` and `src/mastra/tools/develop-story/`
(report, gate, review, bug-report writers).

## 4. Success Criteria

- A consumer repo with a whole-tree format gate (`prettier --check .`) stays green across a full
  develop-task / develop-story run **without** a per-repo ignore workaround (if Option A/C), OR the
  required exclusion is clearly documented and applied by the scaffold guidance (if Option B).
- No develop run reformats unrelated consumer docs into a PR (Finding D class) — verified by a
  re-run of the dogfood `task.1` after task.50/this task land.
- Unit/harness coverage for the chosen mechanism.

## 5. Dependencies

None hard. Complements the task.18/42 staging allowlist (which governs *what is committed*, not *how
artifacts are formatted*). Re-verify against the dogfood repo after the fixture fix (`e82f980`).
