# Sprint Review Summary — Task 88

**Task:** Gate-determinism study: full model×fixture matrix + DeepSeek propagation arm
**Status:** ✅ Accepted (2026-07-08)
**PR:** [#370](https://github.com/Gamaroff/syntact/pull/370) → develop
**Issue:** [#369](https://github.com/Gamaroff/syntact/issues/369)

## Summary

Extended the task.87 QA gate-determinism study to the full `{deepseek, google} × {task, story}` matrix
(N=5/cell) and added a DeepSeek borderline temperature-propagation arm. Measurement + fixtures + docs only —
the judge, the `temperature: 0` pin, and the harness are unchanged.

## Success Criteria Met (5/5)

- **SC1** — DeepSeek propagation arm: no `PASS↔CONCERNS` flip elicitable at temp 1.5 **or** 2.0 on either
  borderline fixture → DeepSeek documented **empirically high-temperature-stable** (SC1's documented
  fallback). A single residual temp-0 flip is recorded as reasoning-model non-determinism.
- **SC2** — Full matrix committed at N=5/cell (29 trend rows) with per-cell write-up (study §4a–§4e).
- **SC3** — Non-suppression holds on **every** substantive cell (both shapes, both models, both arms).
- **SC4** — Core spec 13/13; typecheck clean; lint no-errors (repo-wide format:check failures pre-existing → task.89).
- **SC5** — Study §2c/§3/§4/§5/§6 + fixture README + registry row updated.

## Key Findings

- **Gemini** reconfirms propagation on the **story** shape: `story-borderline` flip `0.40 → 0.00` at temp-0
  (task.87 proved this on the task shape; now extended to stories).
- **DeepSeek** (reasoning model) is temperature-insensitive on borderline inputs — temp-0 did not eliminate
  variance and high temp did not induce it. The pin is a *variance-reducer* on DeepSeek, not a determinism
  guarantee.
- **Cross-model divergence at temp-0 on `story-cosmetic`**: deepseek → clean PASS×5; gemini → a **substantive**
  CONCERNS×5. `story-cosmetic` is not a universally-clean anchor.

## Files

- `scripts/e2e/fixtures/judge-replay/story-{cosmetic,substantive,borderline}/qa-input.md` (new)
- `scripts/e2e/fixtures/judge-replay/README.md`
- `docs/testing/gate-determinism-trend.jsonl` (+18 rows → 29)
- `docs/testing/gate-determinism-study.md`
- `docs/tasks/task-registry.md`

## QA

2 cycles: CONCERNS (2 doc-accuracy findings from the diff code review) → qa-fix → PASS (98/100).

## Known Limitations / Future Work

- Optional: characterise the DeepSeek temp-0 reasoning-model residual at larger N to quantify its rate.
- Pre-existing repo-wide `format:check` failures are out of scope (task.89).
