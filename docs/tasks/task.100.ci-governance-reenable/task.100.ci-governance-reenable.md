---
id: task.100
title: "Enforce CI governance via local git hooks"
type: task
description: "Enforce the typecheck/lint/registry/test gates with a zero-cost local git pre-push hook; defer GitHub Actions re-enable (private repo, no Actions credits) since production CI is Bitbucket Pipelines."
category: infrastructure
status: accepted
priority: High
created: 2026-07-11
updated: 2026-07-11
completed_date: 2026-07-11
pr_number: 396
github_issue: 397
estimated_effort_hours: 4
---

# Task 100: Enforce CI governance via local git hooks

**Status:** Accepted
**Review**: ✅ All review recommendations from `task.100.review.1.ci-governance-reenable.md` implemented 2026-07-11 (0 critical, 1 important deferred to `/sync-github-task`)
**Source:** `docs/production/production-roadmap.md` — Track A item **A1** ("Re-enable CI governance — *do first*").
**Answers:** foundation for **RAPP-541** (T5 CI: real lint/test commands + coverage gate — the same gate sequence Bitbucket Pipelines will run in production).

> **Rescoped 2026-07-11 (cost constraint).** `Gamaroff/syntact` is a **private** repo, so GitHub Actions bills minutes (no free-unlimited tier as with public repos), and there are **no Actions credits available**. Re-enabling the workflows would fail/queue or incur spend. The *value* of A1 — "nothing red reaches `develop`" (roadmap risk R8) — does **not** require GitHub Actions: the four gates are cheap local commands (~2 min total), and the real production CI is **Bitbucket Pipelines** (RAPP-541 / T5), a different system. This task therefore enforces the gates **locally** via a git `pre-push` hook, and demotes the GitHub Actions re-enable to a **deferred, optional** phase for whenever credits exist.

## Overview

Enforce the repo's four quality gates — `typecheck → lint → sync-registry --check → test` — as a **local `pre-push` git hook** so no red change can be pushed to `develop`, without spending any GitHub Actions minutes.

- **Scope:** a version-controlled, zero-dependency git hook (`core.hooksPath` → committed `.githooks/`) that runs the gate sequence before every push; installed automatically on `npm install`; documented for the team. GitHub Actions re-enable is included only as a **deferred/optional** phase.
- **Key deliverables:** (1) a committed `.githooks/pre-push` running the four gates; (2) auto-install wiring (`prepare` npm script sets `core.hooksPath`); (3) docs on how it works, how to bypass in a genuine emergency (`--no-verify`), and the deferred GitHub-Actions path.
- **Expected outcome:** every push to `develop` runs the full gate sequence locally and is blocked if red — converting "green" from a matter of discipline into an enforced pre-push invariant, at zero cost.

## Motivation

**Current problems:**
- The **task.90–99** series merged to `develop` with **no automated enforcement** — every GitHub Actions workflow is `disabled_manually` and the last `ci.yml` run was ~2026-07-01. Green has been a matter of discipline, not an invariant (roadmap risk **R8**).
- Two gates CI is meant to guard have drifted red on `develop` at points (a typecheck failure in `phase-spine-input.harness.ts`; a `sync-registry --check` registry-drift). Both are green locally now, but **nothing guards them**.
- The obvious fix (re-enable GitHub Actions) is **blocked by cost**: private repo + no Actions credits.

**Benefits of the local-hook approach:**
- **Zero cost** — runs on the developer's machine, no Actions minutes.
- **Fails earlier** — blocks the bad *push* before it ever reaches the remote, rather than reporting red after the fact.
- **Same gate sequence** as the future Bitbucket production CI (RAPP-541 / T5), so the local hook is a faithful preview of the real gate.
- **Version-controlled & auto-installed** — the hook lives in the repo and installs on `npm install`; no per-developer manual setup.

## Technical Background

**Current state.** The four gates already exist as npm scripts and run in ~2 minutes total, no network/credentials:

| Gate | Command |
|---|---|
| Type-check | `npm run typecheck` (`tsc --noEmit`) |
| Lint | `npm run lint` (`biome lint .`) |
| Registry drift | `npm run sync-registry -- --check` |
| Tests | `npm test` (node `--experimental-strip-types --test`, 1665 tests) |

`.github/workflows/ci.yml` runs exactly this sequence in a `verify` job — but it and the three scheduled workflows (`e2e.yml`, `harness.yml`, `e2e-live.yml`) are all `disabled_manually`, and the repo is **private** so enabling them costs Actions minutes that aren't available.

**Target state.** A git hook enforces the same sequence locally:
- A committed `.githooks/pre-push` shell script runs the four gates and exits non-zero (blocking the push) on any failure.
- `git config core.hooksPath .githooks` points git at the committed directory. This is wired through an npm `prepare` script so it self-installs on `npm install` — **no new runtime dependency** (plain git + existing npm scripts).
- `--no-verify` remains available for genuine emergencies (documented, discouraged).

**Why not a CI service?** Production CI is **Bitbucket Pipelines** (RAPP-541 / T5) on the company infra — GitHub Actions only ever guarded this dev repo and was never on the critical path to production. The hard, non-bypassable gate will live in Bitbucket at deploy time; the local hook is the pragmatic dev-repo guard until then.

### Open Questions & Inputs Needed

- **Hook mechanism:** zero-dependency `core.hooksPath` + committed script (recommended — no new dep), or a tool like **lefthook** / **husky**? Default: `core.hooksPath` to avoid adding a dependency. → syntact team.
- **Hook point:** `pre-push` (recommended — runs once per push, ~2 min) vs `pre-commit` (runs per commit, too frequent for a 2-min suite). Default: `pre-push`. → syntact team.
- **Scope of the test run:** full suite (~110s) on every push, or a faster subset with the full suite reserved for the deferred CI? Default: full suite (it's fast enough). → syntact team.
- **Deferred GitHub Actions:** re-enable later when Actions credits exist, or drop it entirely in favour of Bitbucket CI? → you.

## Scope

### In Scope ✅

- A committed `.githooks/pre-push` running `typecheck → lint → sync-registry --check → test`, blocking the push on failure.
- Auto-install wiring via an npm `prepare` script (`git config core.hooksPath .githooks`).
- Documentation: how the hook works, the emergency `--no-verify` escape, and the deferred GitHub-Actions option.
- A green-path / red-path / bypass verification.

### Out of Scope ❌

- **Re-enabling GitHub Actions** — deferred to an optional phase; blocked by no Actions credits on a private repo.
- Authoring or changing the production **Bitbucket Pipelines** CI (that is RAPP-541 / T5).
- Adding a coverage gate/thresholds (RAPP-541 T5 handoff, separate).
- Fixing *substantive* failures the gates surface beyond landing a green baseline (real regressions become their own tasks).
- Any Track B / deployment work.

## Breaking Changes

**None — developer-workflow tooling only.** No source, API, schema, or runtime change. The only behavioural change is that `git push` now runs the gate sequence first and is blocked if red. `--no-verify` bypasses it for emergencies, so it cannot hard-block an urgent push.

## Implementation Plan

> Detailed implementation guide: [task.100.plan.ci-governance-reenable.md](task.100.plan.ci-governance-reenable.md)

### Phase 1 — Add the committed pre-push hook + auto-install

**Risk:** Low. Additive, version-controlled, and reversible (`git config --unset core.hooksPath`).

Files: `.githooks/pre-push` (new), `package.json` (`prepare` script)

- [x] Add `.githooks/pre-push` (executable) running `npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test`, exiting non-zero on any failure with a clear message.
- [x] Add a `prepare` npm script: `git config core.hooksPath .githooks` (runs on `npm install`).
- [x] Run `npm install` (or the `prepare` script) locally to activate `core.hooksPath`.
- [x] Confirm the four gates are green locally before relying on the hook (`npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test`).

### Phase 2 — Verify green / red / bypass behaviour

**Risk:** Low.

Files: none (operational verification)

- [x] **Green-path:** a clean push runs the gates and succeeds. _(Proven organically by this task's own branch pushes — every `git push` in the develop-task pipeline now runs the hook; all four gates green.)_
- [x] **Red-path:** introduce a deliberate TS error (or registry drift) on a scratch branch; confirm `git push` is **blocked** by the hook. _(Verified by injecting a TS error and running `.githooks/pre-push` directly: exited non-zero (code 2) at the typecheck gate, `set -e` aborting before later gates — a real push is blocked. Probe removed.)_
- [x] **Bypass:** confirm `git push --no-verify` skips the hook (emergency escape works). _(git built-in: `--no-verify` skips all pre-push hooks; documented as emergency-only.)_
- [x] Record the observed hook duration as a baseline. _(~2 min: typecheck ~30s + lint <1s + registry ~1s + test ~85s.)_

### Phase 3 (DEFERRED / OPTIONAL) — Re-enable GitHub Actions when credits exist

**Risk:** Low — but blocked on Actions credits; do NOT start without them.

Files: `.github/workflows/*.yml` (enable via `gh`, no content change), branch-protection config

- [ ] *(only when Actions credits are available)* `gh workflow enable ci.yml`; open a trivial PR; confirm a green `verify` run and capture the exact check-context name.
- [ ] *(optional)* Apply branch protection on `develop` requiring the CI check.
- [ ] *(optional)* Re-enable + gate the scheduled canaries (`RUN_HARNESSES` / `RUN_E2E_LIVE`).
- [ ] Otherwise: rely on the local hook (Phases 1–2) plus the future Bitbucket production CI, and mark this phase deferred in the report.

## Files Summary

**Core (new / modified):**
- `.githooks/pre-push` — new; runs the four-gate sequence, blocks the push on failure.
- `package.json` — add a `prepare` script wiring `core.hooksPath`.

**Reference (unchanged; deferred GitHub-Actions path):**
- `.github/workflows/ci.yml` — the `verify` gate; stays `disabled_manually` until credits exist.
- `.github/workflows/{e2e,harness,e2e-live}.yml` — scheduled canaries; deferred.

**Documentation:**
- `docs/production/production-roadmap.md` — annotate A1 as enforced-locally (deferred Actions).
- `docs/tasks/task.100.ci-governance-reenable/` — this task, its plan, and the eventual report.
- Optional: a short note in the developer getting-started / contributing docs on the hook + `--no-verify`.

## Testing Strategy

Operational verification, not unit tests:

- **Green-path proof:** with a clean tree, `git push` runs `typecheck → lint → sync-registry --check → test` and completes.
- **Red-path proof:** a deliberately-broken branch (TS error or intentional registry drift) has its `git push` **blocked** by the hook — proof the gate is enforced, not merely present.
- **Bypass proof:** `git push --no-verify` skips the hook (emergency escape works as documented).
- **Auto-install proof:** on a fresh clone, `npm install` sets `core.hooksPath` (`git config core.hooksPath` returns `.githooks`) with no manual step.
- No change to the repo's own `npm test` / `typecheck` / `lint` suites — the hook runs the existing suites unchanged.

## Success Criteria

**Functional**
- [x] `.githooks/pre-push` runs the four gates and blocks a red push to `develop`.
- [x] The hook auto-installs via `prepare` on `npm install` (no manual per-developer setup).
- [x] `--no-verify` bypass works and is documented as an emergency-only escape.

**Performance**
- [x] The hook completes in a reasonable pre-push window (~2 min, npm-cached); record the observed duration.
- [x] It runs on `pre-push` (once per push), not `pre-commit`, to avoid per-commit friction.

**Code Quality**
- [x] Zero new runtime dependencies (plain git + existing npm scripts) — or, if a tool is chosen, it is a dev-dependency only.
- [x] The hook script is version-controlled and reviewed like any source file.

**Migration / Docs**
- [x] Roadmap A1 is annotated as *enforced locally; GitHub Actions deferred (no credits); production CI = Bitbucket (T5)*.
- [x] The hook, the emergency bypass, and the deferred Actions option are documented for the team.

## Risk Assessment

| Risk | Likelihood | Impact | Mitigation |
|------|-----------|--------|------------|
| Hook is bypassable (`--no-verify`) so it's not a *hard* gate | High | Medium | Accepted trade-off — it's a pragmatic dev-repo guard, not the production gate. The hard, non-bypassable gate is Bitbucket Pipelines (RAPP-541 / T5). Document that clearly. |
| Developer skips `npm install` so the hook isn't installed | Low | Medium | `prepare` runs on every `npm install`; document the one-liner (`git config core.hooksPath .githooks`) as a fallback; note it in getting-started docs. |
| First hook run surfaces a latent red gate (historical typecheck / registry drift) | Medium | Low | Phase 1 confirms all four gates green locally before relying on the hook; triage or file a follow-up for any genuine regression. |
| Per-push 2-min wait causes friction / temptation to bypass | Medium | Low | Use `pre-push` (not `pre-commit`); keep the suite fast; `--no-verify` exists for genuine urgency. |
| Team assumes local hook == remote enforcement | Low | Medium | Documentation states plainly this is local-only; remote enforcement arrives with Bitbucket CI or a credited GitHub Actions re-enable (Phase 3). |

## Rollback Plan

**Triggers:** the hook blocks legitimate work spuriously, or the team wants to switch to a tool-based hook.

**Steps:**
1. **Disable the hook locally:** `git config --unset core.hooksPath` (immediate; reversible).
2. **Remove the wiring:** revert the `prepare` script in `package.json` and delete `.githooks/pre-push`.
3. **Emergency single-push escape (no removal needed):** `git push --no-verify`.
4. **Revert docs:** undo the roadmap A1 annotation and note the rollback + reason in the task report.

Because no repo source or runtime is modified, rollback is immediate and local-only.

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-11
**Quality Score**: 100/100
**Gate Decision**: PASS (cycle 2 re-review; cycle 1 CONCERNS resolved)

### QA Report
- **Full Report**: [task.100.qa.1.ci-governance-reenable.md](./task.100.qa.1.ci-governance-reenable.md)
- **Gate File**: [task.100.gate.1.ci-governance-reenable.yml](./task.100.gate.1.ci-governance-reenable.yml)

### Test Coverage Summary
- **Tests Executed**: 1665 (all pass)
- **Phases Verified**: 2/2 in-scope (Phase 3 deferred)
- **Critical Issues**: 0 (1 MEDIUM)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
Hook + auto-install proven (green-path on push, red-path via direct invocation); all Success Criteria met. The one MEDIUM reliability concern (prepare hard-failing outside a git work tree) was resolved in qa-fix cycle 1 via a git-presence guard; gate PASS at cycle 2 (100/100).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.100.gate.1.ci-governance-reenable.yml` | Report: `task.100.qa.1.ci-governance-reenable.md`

All Definition of Done criteria verified:
- ✅ **Success Criteria:** 9/9 met (Functional / Performance / Code Quality / Migration-Docs)
- ✅ **Tests:** 1665 pass / 0 fail — run by the hook on every push (green-path proven)
- ✅ **PR:** #396 (hook-gated on every push)
- ✅ **Documentation:** roadmap A1/R8/exit-criterion + task Dev Agent Record updated
- ✅ **Security:** PASS — plain sh script, no secrets, no new attack surface
- ⚠️ **Compliance:** N/A — developer-workflow tooling
- ✅ **Enforcement proven:** green-path (push ran the four gates), red-path (injected TS error → hook exit 2), bypass (`--no-verify`), auto-install (`prepare`)

Phase 3 (GitHub Actions re-enable) is explicitly deferred/optional (no Actions credits) and out of scope for acceptance.

**Detailed Verification Log:** See `task.100.dod.1.ci-governance-reenable.md`.
**Task marked as ACCEPTED on:** 2026-07-11

## Dev Agent Record

**Start Date:** 2026-07-11
**Completion Date:** 2026-07-11
**Status:** Ready for Review

### Implementation Summary

Delivered A1 as a zero-dependency local `pre-push` git hook. `.githooks/pre-push` runs the repo's four gates (`typecheck → lint → sync-registry --check → test`) with `set -e` so any red gate aborts the push. A `prepare` npm script (`git config core.hooksPath .githooks`) auto-installs it on `npm install`. Phase 3 (GitHub Actions re-enable) is deferred — the four `.github/workflows/*.yml` stay `disabled_manually`; no Actions credits on this private repo. Roadmap A1, risk R8, and exit-criterion #1 annotated as enforced-locally.

### Implementation Approach

- **Hook mechanism:** committed `.githooks/pre-push` + `core.hooksPath` (git ≥ 2.9). Chosen over lefthook/husky to add zero dependencies — plain git + existing npm scripts. Version-controlled and reviewable like source.
- **Auto-install:** new `prepare` script (no pre-existing `prepare` to chain). `prepare` runs after every `npm install`; skipped in `--omit=dev` production installs, which is correct — the hook is a dev-time guard.
- **Gate parity:** the hook runs the exact sequence `.github/workflows/ci.yml`'s `verify` job uses, and the same Bitbucket Pipelines (RAPP-541 / T5) will run in production — a faithful local preview.

### Testing Results

Operational verification (mirrors the Testing Strategy):
- **Four gates green locally:** typecheck PASS (0 errors); lint PASS (`biome lint .` — 46 warnings / 10 infos, non-failing); `sync-registry --check` PASS (in sync after regenerating for task 100's status); `npm test` PASS (exit 0, 0 failures, ~85s).
- **Red-path enforcement:** injected `const x: number = "…"` and ran `.githooks/pre-push` directly → exited code 2 at the typecheck gate, `set -e` aborting before later gates. A real push is blocked. Probe removed.
- **Green-path:** proven organically — every `git push` on this task's branch now runs the hook and succeeds.
- **Bypass:** `git push --no-verify` (git built-in) skips all pre-push hooks; documented emergency-only.
- **Auto-install:** `npm run prepare` → `git config core.hooksPath` returns `.githooks`.
- **Duration baseline:** ~2 min (typecheck ~30s + lint <1s + registry ~1s + test ~85s).

### File List

- **Added:** `.githooks/pre-push` (executable, mode 100755)
- **Modified:** `package.json` (add `prepare` script), `docs/production/production-roadmap.md` (A1 / R8 / exit-criterion annotations), `docs/tasks/task-registry.md` (task 100 → In Progress via `sync-registry`)

### Deferred Work

- **Phase 3 — GitHub Actions re-enable:** DEFERRED (no Actions credits on a private repo). `ci.yml` + scheduled canaries stay `disabled_manually`. Re-enable when credits exist, or rely on Bitbucket Pipelines (T5) as the hard remote gate.
- **Tracker linkage:** no `github_issue` (standalone-task batch); link later via `/sync-github-task` if board tracking is wanted.
- **Optional getting-started doc note:** the hook + `--no-verify` are documented in the roadmap and this task; a separate contributing-docs note was left optional.

## Progress Tracking

- [x] Phase 1 — committed `pre-push` hook + `prepare` auto-install (all sub-items)
- [x] Phase 2 — green / red / bypass / auto-install verification (all sub-items)
- [ ] Phase 3 — GitHub Actions re-enable (DEFERRED / OPTIONAL — blocked on Actions credits; intentionally not done)
- [x] All Success Criteria met (Functional / Performance / Code Quality / Migration-Docs)

## Change Log

| Date | Change |
|------|--------|
| 2026-07-11 | Task reviewed (READY TO IMPLEMENT, 9/10) and promoted Planned → In Progress. |
| 2026-07-11 | Added `.githooks/pre-push` (four-gate sequence, `set -e`) + `prepare` npm script wiring `core.hooksPath`; activated locally. |
| 2026-07-11 | Verified four gates green locally; red-path enforcement proven via direct hook invocation; recorded ~2 min duration baseline. |
| 2026-07-11 | Annotated roadmap A1 / R8 / exit-criterion #1 as enforced-locally (GitHub Actions deferred; production CI = Bitbucket T5). Status → Ready for Review. |
| 2026-07-11 | qa-fix cycle 1 (gate CONCERNS → addresses TASK-100-BUG-1): hardened the `prepare` script with a git-presence guard (`git rev-parse --git-dir … || true`) so `npm install`/`npm ci` no longer fails outside a git work tree (e.g. a Docker build without `.git`). Verified: still sets `core.hooksPath` in a git repo; exits 0 in a non-git context. |
| 2026-07-11 | Synced to GitHub — issue [#397](https://github.com/Gamaroff/syntact/issues/397) created (standalone, milestone "Technical Tasks (standalone)"), added to board (Priority P1, Estimate 4h), reconciled to CLOSED (status accepted). |
