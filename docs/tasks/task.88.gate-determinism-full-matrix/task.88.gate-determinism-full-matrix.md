---
id: task.88
title: "Gate-determinism study: full model×fixture matrix + DeepSeek propagation arm"
type: task
description: "Extend the task.87 judge-replay determinism study to the full {deepseek, google} × {task, story} matrix and add a DeepSeek borderline high-vs-0 arm to test temperature propagation on the committed review primary — not just the gemini/OpenModel gateway path. Outcome: no flip was elicitable on DeepSeek, so propagation there is characterised as empirically stable (SC1 fallback), not proven by an elicited flip."
tags: [qa-loop, evals, determinism, dogfood, follow-up]
category: testing
status: accepted
priority: Medium
created: 2026-07-08
updated: 2026-07-08
completed_date: 2026-07-08
pr_number: 370
assignee: TBD
estimated_effort_hours: 6
dependencies: [task.87]
github_issue: 369
---

# Technical Task: Gate-determinism study — full matrix + DeepSeek propagation arm

**Status:** Accepted

**Review**: ✅ All review recommendations from `task.88.review.1.gate-determinism-full-matrix.md` implemented 2026-07-08

**GitHub Issue**: [#369](https://github.com/Gamaroff/syntact/issues/369)

**Origin:** Follow-up to **task.87** (QA gate-decision determinism study + `temperature: 0` pin), accepted
2026-07-08 (PR #368). task.87 ran a **bounded** study and proved temperature propagation on the
**gemini/OpenModel** gateway only; the DeepSeek arm's residual `CONCERNS↔FAIL` severity wobble was
non-suppressing but did not independently demonstrate that `temperature: 0` reaches the DeepSeek gateway.
This task closes that gap and scales the study to the full matrix the task.87 success criteria scoped as a
documented follow-up (see `docs/testing/gate-determinism-study.md` §3, §5, §6).

---

## 1. Overview

Run the existing `scripts/e2e/judge-replay.ts` harness across the **full `{deepseek, google} × {task, story}`
matrix** at N≥5 per cell, and add a **DeepSeek borderline `high` (temperature 1.5) vs `after` (temperature 0)
contrast** so the temperature-propagation proof holds on the committed review primary. Append the new rows to
`docs/testing/gate-determinism-trend.jsonl` and extend the study write-up.

**Scope:** measurement + a story-derived borderline fixture only. **No** change to the judge, the pin, or any
pipeline code — this is a study-completion task built entirely on task.87's committed harness.

---

## 2. Motivation

### Current Problems

1. **Propagation is proven on one gateway only.** task.87 demonstrated `temperature: 0` controls verdict
   variance on `google/gemini-2.5-flash` (borderline `flipRate 0.20 → 0.00`). For the committed review primary
   `deepseek/deepseek-v4-pro`, the temp-0 arm left the substantive-severity wobble unchanged (`0.20 → 0.20`),
   so DeepSeek-gateway propagation is *consistent with* but not *independently proven*.
2. **The matrix is incomplete.** task.87 covered `{deepseek, google}` × task-shaped fixtures + a borderline.
   The `{story}` column (a dogfood-story-derived QA-loop input) was deferred, so the study does not yet reflect
   the story pipeline's judge behaviour.
3. **The historical flip anecdote is unreproduced.** The post-task.84 "2 accept / 1 reject" observation was on
   a full `dogfood:cycle` run over `dogfood-task1` (google). The study has not re-derived a flip on a
   dogfood-derived input at the models' default temperature.

### Benefits

1. **The DeepSeek-gateway caveat is resolved on the actual production primary** — characterised directly
   rather than left as "consistent with but not independently proven". (Outcome: no flip was elicitable on
   DeepSeek at 1.5 or 2.0 → documented as empirically stable, SC1 fallback; see study §4b/§5.)
2. **Complete matrix** → the pin's effect is characterised across both models and both work-item shapes.
3. **Higher-confidence guarantee** that the shipped `temperature: 0` pin is doing what task.87 claims in
   production (where DeepSeek is the primary).

---

## 3. Technical Background

### Current state (post-task.87)

- Harness: `scripts/e2e/judge-replay.ts` (+ pure core `judge-replay-core.ts`, spec, `npm run judge:replay`).
- Fixtures: `scripts/e2e/fixtures/judge-replay/{task-cosmetic, task-substantive, task-borderline}/qa-input.md`.
- Trend: `docs/testing/gate-determinism-trend.jsonl` (11 rows).
- The harness selects the model via `MODEL_TIER_REVIEW` and records it in each trend row; a `--temperature`
  flag drives the before/high/after arms. Everything needed for the matrix already exists.

### Target state

- New **story-shaped** fixtures (at minimum a `story-borderline`, ideally `story-cosmetic` +
  `story-substantive`) derived from a real dogfood-story QA-loop input.
- Trend rows for the full `{deepseek, google} × {task, story}` matrix at N≥5, plus a **DeepSeek borderline
  high(1.5)-vs-0** contrast.
- `docs/testing/gate-determinism-study.md` §4/§5 updated with the DeepSeek propagation result and the matrix.

---

## 4. Scope

### In Scope
- ✅ Story-derived judge-replay fixtures (`scripts/e2e/fixtures/judge-replay/story-*`).
- ✅ Full `{deepseek, google} × {task, story}` matrix runs (N≥5/cell) via the existing harness.
- ✅ A DeepSeek borderline `high` (temp 1.5) vs `after` (temp 0) propagation arm.
- ✅ Extend `gate-determinism-study.md` + append `gate-determinism-trend.jsonl`.

### Out of Scope
- ❌ Any change to `qaStoryAgent`, the `temperature: 0` pin, `qa-loop-body-step.ts`, or the harness logic
  (task.87 owns these; this is measurement only). A pure-core/harness *bugfix* is allowed only if the matrix
  surfaces one.
- ❌ Phase 2b bounded cosmetic re-vote (separate follow-up if severity-label determinism is ever required).
- ❌ A full-token `dogfood:cycle` confirmation run (optional; the isolated layer is the primary signal).

---

## 5. Breaking Changes

None — measurement + fixtures + docs only.

---

## 6. Implementation Plan

### Phase 1 — Story-shaped fixtures
**Risk:** Low
**Files:** `scripts/e2e/fixtures/judge-replay/story-*/qa-input.md`
- [x] Derive a `story-borderline` fixture from a real dogfood-story QA-loop input (story text + implemented
  artifacts + test results inline), mirroring the `task-borderline` design (a debatable advisory nit).
  Derived from dogfood-story-1 (`story.1.1.add-and-list-tasks`, todo-app): empty/whitespace-title edge on `addTask`.
- [x] (Optional) add `story-cosmetic` (`remainingCount`) + `story-substantive` (`toggleTask` in-place mutation) for full column symmetry.
- [x] Update `scripts/e2e/fixtures/judge-replay/README.md` (added story rows + the previously-missing `task-borderline` row).

### Phase 2 — Full matrix + DeepSeek propagation arm
**Risk:** Low (live tokens/wall-clock; MEDIUM-risk flake per task.87 §10)
- [x] Run `{deepseek-v4-pro, gemini-2.5-flash} × {task-*, story-*}` before/after at N≥5 via
  `MODEL_TIER_REVIEW=<model> npm run judge:replay -- --fixture <f> --n 5 --label <arm> [--temperature 0]`.
  Full story column (both models × 3 fixtures × before/after) + gemini/deepseek `story-borderline high` (1.5). 0 skips.
- [x] Add the **DeepSeek borderline** `--label high --temperature 1.5` and `--label after --temperature 0`
  arms; **result: no flip elicitable on DeepSeek** at 1.5 *or* 2.0 (`vhigh`) — DeepSeek is empirically
  high-temp-stable (SC1 fallback). temp-0 left a single residual flip (reasoning-model non-determinism). See study §4b.
- [x] Commit trend rows to `docs/testing/gate-determinism-trend.jsonl` (29 rows: task.87's 11 + task.88's 18).

### Phase 3 — Write-up
**Risk:** Low
- [x] Update `docs/testing/gate-determinism-study.md` §4 (per-cell matrix table) + §5 (resolve the
  DeepSeek-propagation caveat — resolved as "empirically stable", per SC1 fallback) + §2c/§3/§6/header.
- [x] Update `docs/tasks/task-registry.md` task.88 row.

---

## 7. Files Summary

1. ✅ `scripts/e2e/fixtures/judge-replay/story-*/qa-input.md` — new story-shaped fixtures.
2. ✅ `scripts/e2e/fixtures/judge-replay/README.md` — fixture table extended.
3. ✅ `docs/testing/gate-determinism-trend.jsonl` — appended matrix + DeepSeek-propagation rows.
4. ✅ `docs/testing/gate-determinism-study.md` — matrix results + caveat resolution.
5. ✅ `docs/tasks/task-registry.md` — task.88 row.

---

## 8. Testing Strategy

**Live (the study is the test).** The isolated judge-replay is the measurement instrument; success = the
DeepSeek borderline high(1.5)-vs-0 contrast either shows `flipRate > 0 → 0` (propagation proven) **or**, per
SC1's fallback, characterises DeepSeek as empirically stable when no flip is elicitable (the actual outcome —
see study §4b/§5), and the full matrix is committed with the non-suppression invariant (`allNonAccepting=true`)
intact on every substantive cell. The pure-core roll-up (`judge-replay-core.spec.ts`) already guards the metric
math and must stay green.

---

## 9. Success Criteria

- [x] DeepSeek borderline high(temp 1.5)-vs-after(temp 0) arm committed — **satisfied via the fallback**: no
  flip was elicitable on DeepSeek at 1.5 *or* 2.0 (`task-borderline` and `story-borderline` both stable
  `PASS×5`), so DeepSeek is documented as **empirically stable at high temperature** (study §4b/§5). The
  bounded second attempt at temp 2.0 was made per the fallback. A single residual `PASS↔CONCERNS` flip at
  temp-0 (`task-borderline`) is recorded as reasoning-model non-determinism (honest superseding caveat).
- [x] Full `{deepseek, google} × {task, story}` matrix committed at N≥5/cell with a per-cell write-up (study §4).
- [x] Every substantive cell remains `allNonAccepting=true` (non-suppression holds across the full matrix — §4c).
- [x] `format:check` / lint / typecheck / unit tests green **for this change** (touched only biome-ignored
  `.md`/`.jsonl` paths → no TS regression; typecheck clean, lint no-errors, core spec 13/13). Pre-existing
  repo-wide `format:check` failures are unrelated (scoped to task.89 "format:check cleanup").
- [x] `docs/testing/gate-determinism-study.md` updated; task.88 registry row updated.

---

## 10. Risk Assessment

**MEDIUM**
1. **Live study cost/flake.** Probability: Medium · Impact: Low (tokens + wall-clock; reasoning-model latency;
   may need reruns for N). Mitigation: reuse the task.87 harness (already handles 402/429 skip + `process.exit`);
   bound N≥5; commit incrementally; sequence per model.
2. **A flip cannot be elicited even at temp 1.5.** Probability: Low · Impact: Low. Mitigation: tune the
   borderline fixture's ambiguity (the `high` arm exists precisely to force the boundary); document if a given
   model is simply stable.

---

## 11. Rollback Plan

Pure additive study — nothing to roll back. If a fixture or trend row is wrong, delete/regenerate it; the
committed task.87 harness and pin are untouched.

---

## Progress Tracking

- [x] Phase 1 — Story-shaped fixtures
- [x] Phase 2 — Full matrix + DeepSeek propagation arm
- [x] Phase 3 — Write-up

---

## References

- **Parent task:** `docs/tasks/task.87.qa-gate-determinism-study-and-reduction/`
- **Study:** `docs/testing/gate-determinism-study.md` (§3 scope, §5 caveat, §6 reproduce/extend)
- **Harness:** `scripts/e2e/judge-replay.ts`, `scripts/e2e/judge-replay-core.ts`
- **Baseline anecdote:** `docs/testing/live-trend.jsonl` (post-task.84 2-accept/1-reject)

---

## Notes

### Important Reminders
- This is **measurement only** — do not touch the judge, the pin, or the harness logic (parent task.87 owns
  them). The `MODEL_TIER_REVIEW` env var masks committed defaults — set it explicitly per model per run.
- `deepseek-v4-pro` reps are slow via the gateway; run models sequentially in the background.

### Future Improvements
- Optional Phase 2b bounded cosmetic re-vote (task-level severity determinism) — separate task if ever needed.
- Optional full-token `dogfood:cycle` confirmation run tying the isolated layer back to end-to-end behaviour.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Report**: `task.88.qa.1.gate-determinism-full-matrix.md` · **Gate File**: `task.88.gate.1.gate-determinism-full-matrix.yml` · **Gate Status**: ✅ PASS (98/100)

All Definition of Done criteria verified:

- ✅ **Success Criteria:** 5/5 met (SC1 via the documented empirically-stable fallback — no flip elicitable on DeepSeek at 1.5/2.0; SC2 full 29-row matrix; SC3 non-suppression 100%; SC4 core spec 13/13 + typecheck clean + lint no-errors; SC5 study + registry updated)
- ✅ **Tests:** `judge-replay-core.spec.ts` 13/13; typecheck clean; lint no-errors (repo-wide format:check failures are pre-existing → task.89)
- ✅ **Documentation:** study §2c/§3/§4/§5/§6 + fixture README + registry row
- ⚠️ **Security:** NOT_APPLICABLE (docs/fixtures only; no secrets, no code path)
- ⚠️ **Compliance:** NOT_APPLICABLE (no data/UI/payment/health surface)
- ✅ **QA:** 2 cycles — CONCERNS (2 doc-accuracy findings) → qa-fix → PASS

**Detailed Verification Log:** See `task.88.dod.1.gate-determinism-full-matrix.md`.

**Task marked as ACCEPTED on:** 2026-07-08

---

## QA Testing Results

**QA Status**: PASS (cycle 1 CONCERNS resolved in qa-fix cycle 1) · **QA Engineer**: QA Engineer · **Testing Date**: 2026-07-08
**Quality Score**: 98/100 · **Gate Decision**: PASS

- **QA Report**: [task.88.qa.1.gate-determinism-full-matrix.md](./task.88.qa.1.gate-determinism-full-matrix.md)
- **Gate File**: [task.88.gate.1.gate-determinism-full-matrix.yml](./task.88.gate.1.gate-determinism-full-matrix.yml)

### Test Coverage Summary
- **Tests Executed**: core spec 13/13; typecheck clean; lint no-errors
- **Phases Verified**: 3/3
- **NFR Status**: Security PASS · Performance PASS · Reliability PASS · Maintainability PASS
- **Key Findings**: DOC-1 (§4d cosmetic-vs-substantive data contradiction, medium) + DOC-2 (description overclaims DeepSeek propagation, low) — both doc-accuracy, **fixed in qa-fix cycle 1**; re-review PASS.

---

**Status:** Accepted

**Next Steps**: `/develop-task docs/tasks/task.88.gate-determinism-full-matrix/task.88.gate-determinism-full-matrix.md`
