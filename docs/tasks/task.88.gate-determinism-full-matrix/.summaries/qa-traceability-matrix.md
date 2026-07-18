# QA Traceability Matrix

**Task**: task.88.gate-determinism-full-matrix.md
**Generated**: 2026-07-08

> Doc type: **task** → rows use `SC` (Success Criterion) prefixes. This is a measurement/study task, so
> "Spec files" maps to **verifying evidence** (study sections, the pure-core spec) and "Src files" maps to
> **produced data/artifacts** (trend rows, fixtures, gate outputs). Coverage reflects how completely the
> committed artifacts substantiate each criterion.

| Criterion | Spec files (verifying evidence) | Src files (data / artifacts) | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| SC1: DeepSeek borderline high(1.5)-vs-after(0) propagation arm committed (satisfied via fallback — no flip elicitable at 1.5 or 2.0, DeepSeek documented empirically high-temp-stable; single residual temp-0 flip recorded) | `docs/testing/gate-determinism-study.md` §4b, §4e, §5 | `docs/testing/gate-determinism-trend.jsonl` (deepseek `task-borderline` before/high[1.5]/vhigh[2.0]/after[0]; deepseek `story-borderline` before/high[1.5]/after[0]) | full | Fallback path taken: propagation is characterised as "empirically stable", not proven by an elicited flip — an honest, in-scope SC1 outcome, not a gap |
| SC2: Full `{deepseek, google} × {task, story}` matrix committed at N≥5/cell with per-cell write-up | `docs/testing/gate-determinism-study.md` §4a–§4e (per-cell tables) | `docs/testing/gate-determinism-trend.jsonl` (29 rows; all 6 fixtures × 2 models × before/after present; every row `n=5`) | full | — |
| SC3: Every substantive cell remains `allNonAccepting = true` (non-suppression holds across the matrix) | `docs/testing/gate-determinism-study.md` §4c, §4e | `docs/testing/gate-determinism-trend.jsonl` (8 substantive rows: `{task,story}-substantive` × 2 models × before/after — all `allNonAccepting=true`) | full | — |
| SC4: `format:check` / lint / typecheck / unit tests green for this change (core spec 13/13; touched only biome-ignored `.md`/`.jsonl`) | `scripts/e2e/judge-replay-core.spec.ts` (13 test cases confirmed present) | `scripts/e2e/judge-replay-core.ts`; changed paths are `.md`/`.jsonl` only (no TS surface) | partial | Core spec presence/13 cases verifiable from disk; the green CI run itself is a claimed result not independently reproducible from committed artifacts |
| SC5: `gate-determinism-study.md` updated; task.88 registry row updated | `docs/testing/gate-determinism-study.md` (task.88 header note + §3/§4/§5/§6); `docs/tasks/task-registry.md` line 99 (task.88 row) | — | full | Registry row present but shows status `🔄 In Progress` (task doc is "Ready for Review") — status field lag, not a content gap |
