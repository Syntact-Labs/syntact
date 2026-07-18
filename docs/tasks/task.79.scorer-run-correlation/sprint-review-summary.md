# Sprint Review Summary — Task 79: Run-correlate observer scorer scores

**Status:** ✅ Accepted (2026-07-06)
**PR:** [#356](https://github.com/Gamaroff/syntact/pull/356) → develop
**Issue:** [#355](https://github.com/Gamaroff/syntact/issues/355)
**QA Gate:** PASS (95/100)

## What shipped

Sampled observer-scorer scores are now attributable to a specific pipeline run and model tier. This closes
the correlation gap task.78 left behind, so `live-report`'s per-scenario `byModel` breakdown can answer
"does the cheaper model also review less completely?".

## Key features

- **Run correlation at the source.** The pipeline `runId` is threaded into the three scored-agent
  `.generate()` calls as `memory: { resource: runId, thread: runId }`, which persists as
  `mastra_scorers.resourceId`. (The modern `@mastra/core` agent path ignores a top-level `resourceId:` —
  verified at source; the `memory.resource` mechanism is the supported public API.)
- **Two-hop join in the reader.** `scorer-store.ts` reads `resourceId`; a new pure
  `aggregateScorersByModel` joins `resourceId → runId → model fingerprint`. Legacy/uncorrelated rows stay
  in the global bucket and are never miscounted per model.
- **Per-scenario, per-model surfacing.** `live-report` renders per-model scorer means under each
  scenario's `byModel` line and nests a `scorers` array in `--json scenarios[].byModel[]`.

## Testing & QA

- 130/130 evals specs pass (+7 new SC3 tests); `tsc`/`biome lint`/`biome format` clean; `--json` valid.
- QA cycle 1 found and fixed a per-scenario scoping issue and a pre-existing NUL-byte hazard (2 bytes in
  task.78 `groupKey`, 2 in new code) that made `scorer-aggregate.ts` git-binary.

## Files modified

- `src/mastra/pipeline/steps/review-story-step.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`,
  `src/mastra/pipeline/steps/finalise-step.ts` — runId → `memory.resource` wiring
- `src/mastra/evals/scorer-store.ts`, `scorer-aggregate.ts`, `live-report.ts` — read/aggregate/render
- `src/mastra/evals/scorer-aggregate.spec.ts` — SC3 specs

## Known limitations / follow-up

- **SC1 live confirmation deferred.** A LIVE dogfood run with scorer sampling forced to 1.0 should assert
  a persisted `mastra_scorers.resourceId == runId`. The write-path is already verified at `@mastra/core`
  source level, so this is a confirmation, not a de-risking, step.
- Optional: add `*.ts text` to `.gitattributes` to prevent a stray NUL ever making a source file
  git-binary again.
