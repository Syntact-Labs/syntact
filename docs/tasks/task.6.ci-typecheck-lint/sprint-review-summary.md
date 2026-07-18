# Sprint Review Summary — Task 6: CI, typecheck, and lint

**Status:** ✅ ACCEPTED · **Date:** 2026-06-14 · **PR:** [#175](https://github.com/Gamaroff/syntact/pull/175) → develop · **Issue:** [#157](https://github.com/Gamaroff/syntact/issues/157)

## Summary

Stood up the project's missing engineering safety net (remediation finding **F3**): a `typecheck` script, **Biome** for lint + format, a `harness` script, and GitHub Actions CI — a fast per-PR `typecheck + lint + test` gate plus a nightly, secret-gated integration-harness job.

## Key deliverables

- **Scripts:** `typecheck`, `lint`, `lint:fix`, `format`, `format:check`, `harness` (+ `@biomejs/biome ^2.5.0`).
- **`biome.jsonc`:** recommended ruleset scoped to `src/**/*.ts`; two opinionated rules off with rationale; `noExplicitAny` kept at `warn`.
- **`.github/workflows/ci.yml`:** per-PR/push `typecheck → lint → test` on Node 22.x. **First live run passed in 57s.**
- **`.github/workflows/harness.yml`:** nightly + `workflow_dispatch`, gated on `RUN_HARNESSES` (green-skip when unset).
- **Directives:** the 3 legacy `eslint-disable` comments now map to a real linter — 2 converted to active `biome-ignore`, 1 removed (rule satisfied).
- **Docs:** `AGENTS.md` + `README.md` updated with the pre-PR sequence and CI contract.

## Testing & QA

- **QA Gate:** PASS (100/100) — `task.6.gate.1.ci-typecheck-lint.yml`
- **Tests:** 661 / 56 spec files green (unchanged vs develop — the format pass is whitespace-only)
- **Gates:** typecheck 0 · lint 0 errors · format:check clean · 12 harnesses resolve
- **Live CI:** `verify` check PASS (57s)

## Impact

Every PR is now automatically typechecked, linted, and tested before merge. Unblocks downstream work (task.10 registry-drift check plugs into this CI; epic.14 leans on these gates to prove behavioural equivalence).

## Known limitations / follow-ups

- 38 accepted `noExplicitAny` warnings (documented in `biome.jsonc`) — optional future cleanup.
- Branch protection requiring the `verify` check must be enabled in the GitHub UI (out of scope — cannot be automated here).
