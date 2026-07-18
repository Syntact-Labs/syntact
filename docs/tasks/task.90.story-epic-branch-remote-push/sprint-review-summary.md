# Sprint Review Summary — Task 90

**Task:** Push the parent epic branch to the remote before opening the story PR
**Status:** ✅ Accepted (2026-07-09)
**PR:** [#377](https://github.com/Gamaroff/syntact/pull/377) → develop
**Issue:** [#373](https://github.com/Gamaroff/syntact/issues/373)
**QA Gate:** WAIVED (90/100)

---

## Summary

The develop-story pipeline created the parent epic branch **locally only** and never pushed it, so on a clean remote the story PR's base (`feature/epic.{n}.*`) 422'd (`base:invalid`) and the PR silently never opened — yet the run still reported `accepted=true`. This task publishes the epic branch to `origin` before `openPR` and makes a PR-open miss a loud, recorded signal.

## Key Changes

- **`pushBranch` helper** (`src/mastra/pipeline/tools/commit.ts`) — idempotently publishes a branch **ref by name** (`refs/heads/<b>:refs/heads/<b>`, never `HEAD:<b>`), no `--force`; `--set-upstream` on the plain named-remote path only; the credentialed path omits `-u` so the token-bearing URL is never persisted into `.git/config` (NFR8); token scrubbed from push errors.
- **`create-pr-step.ts`** — calls `pushBranch(state.epicBranch)` before `openPRHook`, guarded by `state.epicBranch && state.epicBranch !== state.baseBranch` (story path only; task base = develop → skipped).
- **PR-miss surfacing** — a story with an empty `prRef.url` now emits `console.warn` + an `appendStageTransition` report note; `accepted` is not flipped (FR16 preserved).

## Files Modified

| File | Change |
|------|--------|
| `src/mastra/pipeline/tools/commit.ts` | New `pushBranch` helper |
| `src/mastra/pipeline/steps/create-pr-step.ts` | Epic-branch push + PR-miss surfacing |
| `src/mastra/pipeline/tools/commit.spec.ts` | 4 `pushBranch` unit specs |
| `src/mastra/pipelines/develop-story/develop-story-fullspine.harness.ts` | Origin-side assertions + corrected header comment |
| `docs/tasks/task.90.*` | Task/plan/review/QA/DoD artifacts |

## Testing & QA

- `npm run typecheck` · `npm run lint` · `npm run format:check` · full `npm test` · `npm run harness` — all green.
- 4 `pushBranch` unit specs (ref-by-name / no-HEAD / no-`-u`-on-authed-URL / token-scrub / real-repo epic-not-HEAD + idempotent).
- Fullspine harness now asserts the epic branch reaches origin **before** the PR (and is an ancestor of the story branch).
- Adversarial diff code review: 0 correctness bugs.

## Security & Compliance

- **Security:** NFR8 preserved and strengthened — token scrubbed on error; no token-bearing URL written to `.git/config`.
- **Compliance:** N/A (internal pipeline tooling).

## Known Limitations / Future Work

- **SC2 live proof waived (user-approved):** the live `npm run dogfood:cycle:story` end-to-end acceptance proof was deferred as outward-facing/heavyweight. The deterministic `file://` fullspine harness proves the exact fixed behaviour (epic branch on origin before the PR). Optionally run the live cycle post-merge as a confidence check.

## Impact

The develop-story pipeline now produces a reviewable PR on a clean remote (its core purpose), a PR-open failure is visible instead of masked as `accepted=true`, and the hidden dependency on leftover remote epic branches between runs is removed.
