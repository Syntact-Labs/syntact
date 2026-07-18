# Sprint Review Summary — Task 76

**Task:** Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path
**Status:** ✅ Accepted (2026-07-04)
**PR:** [#346](https://github.com/Gamaroff/syntact/pull/346) → `develop`
**Issue:** [#345](https://github.com/Gamaroff/syntact/issues/345)
**Final QA Gate:** PASS (95/100) after 2 cycles

---

## Summary

CI's live-dogfood runs now produce a **permanent, committed** `RunReport` archive + trend row instead of an expiring artifact. Both `e2e-live.yml` jobs were switched from the raw runner to the packaged `dogfood:cycle`/`dogfood:cycle:story`, and a guarded CI-only commit step force-adds the archived report + trend row into git history — closing the gap where CI contributed nothing durable and full per-stage analytics silently degraded for CI-origin runs.

## Key Changes

- **CI onto the cycle path**: `e2e-live` → `npm run dogfood:cycle`, `e2e-live-story` → `npm run dogfood:cycle:story` (reset → archive → trend → analytics → findings in CI).
- **Guarded auto-commit** (both jobs): force-adds `.e2e/archive/live/<scenario>/*.report.json` + `docs/testing/live-trend.jsonl` past the blanket `.e2e/` gitignore; empty-commit guard; hermetic `github-actions[bot]` identity; fetch+rebase push retry.
- **Regression gate preserved**: run step is `continue-on-error` (to branch on the 4-way exit code) but any nonzero exit turns the job **red** — exit 1 (structural/budget regression) fails CI while the archive still commits first via `always()`.
- **Docs**: runbook documents the new CI auto-commit behavior and the local-run distinction.

## Testing & QA

- Workflow-only change — no application TypeScript, no unit tests. YAML validated; `sync-registry --check` green.
- **QA cycle 1 (FAIL, 70/100):** code review caught **CR-1**, a gate inversion where a structural regression (exit 1) passed CI green.
- **qa-fix cycle 1:** reordered both jobs + added a unified "Fail the job on any cycle failure" step (`exit_code != '0'`).
- **QA cycle 2 (PASS, 95/100):** CR-1 verified fixed; no new issues.
- Advisory / deferred: CR-2 (concurrent-push race — task's accepted Medium Risk #1), CR-3 (dedup commit block).

## Files Modified

- `.github/workflows/e2e-live.yml` — both jobs onto dogfood:cycle, permissions, guarded commit step, regression tightening (+ CR-1 fix).
- `docs/runbooks/live-e2e-dogfood-run.md` — CI auto-commit documentation.
- Task docs: registry, review.2, QA cycle 1/2 artifacts, DoD summary.

## Known Limitations / Follow-ups

- Live `workflow_dispatch` end-to-end confirmation is a documented manual post-merge step (requires `RUN_E2E_LIVE=true` + secrets; workflow currently `disabled_manually`).
- CR-2: serialize the two jobs (`needs:`) or replay the trend-row append after rebase (future).
- CR-3: extract the duplicated commit block into a composite action (future).
- Archive pruning/rotation if repo growth becomes a concern (future).

## Demo Notes

Not demoable in a running app — this is CI/observability infrastructure. Evidence: PR #346 diff + the QA cycle 1→2 audit trail. Post-merge, a dispatched `E2E Live` run will produce a committed `chore(e2e-live): archive <scenario> run` commit.
