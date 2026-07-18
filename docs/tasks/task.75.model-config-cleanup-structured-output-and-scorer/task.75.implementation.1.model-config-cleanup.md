# Implementation Report: Model-config cleanup (structuredOutput seam removal + scorer registry-fication)

**Task**: `task.75.model-config-cleanup-structured-output-and-scorer.md`
**Run Number**: 1
**Status**: Complete — merged
**PR**: [#344](https://github.com/Gamaroff/syntact/pull/344) — merged 2026-07-04
**Report authored**: 2026-07-06 (retroactive — see "Development method" below)

---

## Summary

Removed the dormant `structuredOutputModel` / `STRUCTURED_OUTPUT_MODEL` seam (and its misleading
run-report attribution), routed the last hardcoded model — the `answerRelevancyScorer` judge — through a
new `SCORER_MODEL` seam in `model-config.ts`, and refreshed `tech-stack.md` / `.env.example` to the
committed DeepSeek tier defaults. No behaviour change: the scorer keeps its original default id
(`google/gemini-2.5-flash`), and structured output continues to run on each agent's own tier chain via
`jsonPromptInjection`.

The `structuredOutput` seam was investigated and deliberately **deleted rather than wired in** — providing
`structuredOutput.model` flips Mastra into a second-LLM-call "processor" mode (cost/latency doubling across
14 call sites, prompt mutation, DeepSeek fence-recovery breakage, no fallback chain). Full rationale in the
task doc §2.

---

## Development method (why the pipeline artifacts are absent)

⚠️ **This task was implemented manually, NOT through the `/develop-task` pipeline.** As a result the
standard lifecycle artifacts (`.plan.`, `.qa.`, `.gate.`, `.dod.`, sprint-review summary) were never
produced. The frontmatter `status: accepted` / `completed_date` / `pr_number` were set by hand, not by
`/finalise`; there is therefore **no formal recorded QA gate decision or DoD checklist** for this task.

This report is a retroactive paper-trail backfill written after the fact (2026-07-06) so future readers
understand the record. It documents what shipped and how it was verified — it is **not** the output of a
live pipeline run.

**Git history** — the entire task is three commits:

| Commit | Description |
|--------|-------------|
| `6437b20` | `feat(model-config): remove dormant structuredOutput seam, add SCORER_MODEL seam (task.75)` |
| `289ffce` | Merge PR #344 → `develop` |
| `3a8a618` | `chore(registry): sync task 75 status → Completed (post-merge drift fix)` |

---

## Files changed (PR #344, commit `6437b20` — 16 files, +358 / −126)

**Source**
- `src/mastra/agents/model-config.ts` — deleted `STRUCTURED_OUTPUT_ENV_VAR` / `STRUCTURED_OUTPUT_DEFAULT_MODEL` / `structuredOutputModel` / `AttributedModelTier`; `modelTierIds()` now returns the three chain tiers only; added `SCORER_MODEL_ENV_VAR` / `SCORER_DEFAULT_MODEL` / `resolveScorerModel` / `scorerModel`.
- `src/mastra/scorers/answer-relevancy-scorer.ts` — `model: scorerModel` (same default id).
- `src/mastra/evals/run-report.ts` — retains legacy `structuredOutput` enum member so ≤task.74 archives still parse; `RUN_REPORT_SCHEMA_VERSION` unchanged (5).
- `src/mastra/evals/live-report.ts` — `modelFingerprint` appends ` so=…` only when present (historical fingerprints stay byte-identical).
- `src/mastra/evals/live-trend.ts` — `structuredOutput` made optional.
- `scripts/show-models.ts` — scorer line replaces the structuredOutput line.
- `src/mastra/agents/develop-story/qa-fix-agent.ts`, `qa-story-agent.ts` — stale structuredOutput doc-comment cleanup.

**Tests**
- `model-config.spec.ts`, `live-report.spec.ts`, `live-trend.spec.ts`, `run-report.spec.ts` — updated for the new seam and legacy-parse back-compat.

**Docs / config**
- `docs/architecture/concepts/tech-stack.md` — §Models & providers refreshed (DeepSeek defaults, `SCORER_MODEL` seam, structured-output removal note).
- `.env.example` — `SCORER_MODEL` entry + DeepSeek tier defaults.
- `docs/tasks/task-registry.md` — registry entry.

---

## Success-criteria verification (post-merge audit, 2026-07-06)

Verified against merged `develop` during the `/review-task` audit — see
`task.75.review.1.model-config-cleanup-audit.md` for the full evidence table.

| # | Criterion | Result |
|---|-----------|--------|
| 1 | Zero `structuredOutput`/`STRUCTURED_OUTPUT` production hits (Mastra error-code excepted) | ✅ only the excepted `STRUCTURED_OUTPUT_SCHEMA_VALIDATION_FAILED` string remains |
| 2 | Scorer has no hardcoded model id; `SCORER_MODEL` overrides it | ✅ `answer-relevancy-scorer.ts:10` → `model: scorerModel` |
| 3 | ≤task.74 v5 archives still parse; fingerprints byte-identical; new runs 3-tier / 3-part | ✅ legacy enum retained; ` so=…` suffix conditional; schema version still 5 |
| 4 | `npm test` / `typecheck` / `lint` / `format:check` pass; no schema bump | ✅ CI-gated via PR #344 |
| 5 | `tech-stack.md` matches DeepSeek defaults + documents the seams | ✅ `tech-stack.md:99–103` |

---

## Known gaps / follow-ups

- **No formal QA gate or DoD record.** If a gated acceptance trail is required for this task, run `/qa-task`
  and `/finalise` against the merged code to generate `task.75.qa.1.*`, `task.75.gate.1.*`, and the DoD
  artifact retroactively. Left undone deliberately (the code is merged; a backfill would be a documentation
  exercise, not re-development).
- **`github_issue: null`** — the task was never linked to a GitHub issue / project board. Fixable via
  `/sync-github-task`; low value for a closed task.
