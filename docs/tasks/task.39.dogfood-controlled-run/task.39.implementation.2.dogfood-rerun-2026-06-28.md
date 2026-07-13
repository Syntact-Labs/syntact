---
id: task.39.implementation.2
title: "Observation report — develop-task live dogfood run (2026-06-28)"
type: implementation
task-ref: task.39.dogfood-controlled-run.md
created: 2026-06-28
author: gamaroff@gmail.com
---

# Observation report — develop-task end-to-end dogfood run (2026-06-28)

A fresh controlled live run of `developTaskWorkflow` against `Gamaroff/syntact-dogfood`,
following the [task.39 runbook](task.39.plan.dogfood-controlled-run.md). Purpose: validate the
develop-task pipeline end-to-end and fix problems surfaced. This is the `.2` companion to the
[initial run](task.39.implementation.1.dogfood-controlled-run-initial-run.md).

## Run metadata

| Field | Value |
|---|---|
| Workflow | `developTaskWorkflow` (via `npm run pipeline -- --kind task`) |
| Repo | `https://github.com/Gamaroff/syntact-dogfood.git` |
| Task ref | `docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md` |
| credentialsRef | `gamaroff` (`CRED_GAMAROFF_*` in `.env`) |
| baseBranch | `develop` |
| Approval gates | none (fully autonomous) |
| Model tiers | code `deepseek-v4-pro`, review/analysis `deepseek-v4-flash`, structured-output `gemini-2.5-flash` |
| **Terminal status** | **`success`** (exit 0) |
| Wall-clock | ~15 min (06:41:18Z → 06:56:22Z) |
| Token cost | **1,738,488 total** (1,674,081 in + 64,407 out) across 18 agent calls |
| PR produced | [syntact-dogfood#8](https://github.com/Gamaroff/syntact-dogfood/pull/8) → `develop` |
| Run id | `afe52091-701d-4cca-9546-1168f79e6bb0` |

## Entry gates (run first, per runbook)

- **Full-spine harness** (`npm run harness`): 52/53 pass. The single failure
  (`resume-run.harness.ts`) is a concurrency/timeout flake — passes clean in isolation (1/1, 3.4s vs
  52.9s under parallel load) and is not on the autonomous (no-gate) path.
- **Agent-contract smoke** (`npm run smoke:agents -- --run`): **6/6 PASS**. One yellow flag — the
  `develop` (code) agent recovered via the fence/retry fallback on 1 call (expected DeepSeek
  JSON-fencing; the fallback worked).

## Healthy-run stage timeline

```
phase-1 provision   clone syntact-dogfood @ develop                 OK
stage-1 create-branch  feature/task.1.eslint-prettier-config        OK
stage-2 review         task review agent                            OK
stage-3 develop        iteration 1/5 — converged first try          OK
stage-4 create-pr      → develop, PR #8                             OK (⚠ lockfile drop, see A)
stage-5-6 qa           cycle 1 CONCERNS → 2 CONCERNS → 3 CONCERNS → 4 PASS (score 100)
stage-7 finalise       "verifying definition of done"               n/a (see E)
stage-8 commit         task.1 on feature branch                     OK (⚠ lockfile drop)
→ status=success, 18 agent calls, 1.74M tokens
```

The spine composes and routes correctly end-to-end. The QA anti-loop indicator fired at cycle 4/5
("stagnant failure pattern — escalation imminent") and the loop then converged — the bounded loop +
stagnation detector behaved as designed.

## Findings

### A — `package-lock.json` dropped from every commit (High) — FIXED

`npm install` (Phase 1 of the task) regenerates `package-lock.json`, but the develop agent records
only the `package.json` it edited in `lastFilesModified`. The scoped staging allowlist (task.18/42)
therefore dropped the lockfile at **create-pr, all three qa-fix commits, and the final commit** —
the `⚠️ staging drop: package-lock.json` warning fired 5×. **Result: PR #8 ships new
`devDependencies` in `package.json` with no lockfile update → `npm ci` (used by CI) breaks.** The
PR's 24 changed files do not include `package-lock.json`; in the clone it remained `M` (modified,
uncommitted) across all four commits.

**Root cause:** scope is `[workItemDir, ...lastFilesModified]`; a lockfile is a side effect the agent
never opened, so it is structurally out of scope.

**Fix (this PR):** `lockfileCompanions(normScope, trackedMods)` in `commit.ts` deterministically
pulls a tracked-modified lockfile (`package-lock.json` / `npm-shrinkwrap.json` / `yarn.lock` /
`pnpm-lock.yaml`) into scope when the `package.json` in its own directory is in scope. Monorepo-safe;
the over-scope leak guard and vendored backstop are unaffected. +6 co-located tests.

### B — `format:check` stalls QA on pipeline-written docs artifacts (Medium) — FIXED (fixture)

The consumer's new `format:check` (`prettier --check .`) walks the pipeline's own unformatted
artifacts under `docs/tasks/task.1.../` (the implementation report, `*.gate.*.yml`, `*.review.*.md`,
bug report). It failed every cycle, producing **3 wasted QA cycles** (gate.1/2/3 CONCERNS, TEST-001)
that burned tokens, because each cycle generated a *new* unformatted gate file. The qa-fix agent
eventually self-healed in cycle 3 by adding `docs` to `.prettierignore` (cycle 4 PASSed) — resilient
but slow.

**Fix (already pushed to syntact-dogfood `develop`, commit `e82f980`):** the `task.1` fixture's
Phase 3 now generates a `.prettierignore` that includes `docs` + `AGENTS.md`, so a run is
format-clean from its first commit. Fixture-only (dogfood invariant).

### D — `prettier --write .` reformatted the entire docs tree into the PR (High) — FIXED (fixture)

Because `docs` was not excluded when Phase 6 ran `npm run format` (`prettier --write .`), Prettier
reformatted 16 hand-written, unrelated files — the PRD, all four stories, the epic,
`naming-conventions.md`, `tech-stack.md`, `epic-registry.md`, `AGENTS.md`, the task doc itself — and
the agent recorded them in `lastFilesModified`, so they passed the allowlist and **leaked into PR #8
(+349/−78, 24 files, mostly reformat-only churn).** Confirmed pure-reformat by inspecting the
`naming-conventions.md` diff (markdown-table re-alignment only). The pipeline's own telemetry logged
this as a `filesModified discrepancy`.

**Fix:** same fixture change as B (excluding `docs`/`AGENTS.md` stops the reformat at the source).
See "Open follow-up F1" for the deeper syntact-side consideration.

### E — run `success` but work item left `In Progress`, not `accepted` (Medium) — FIXED (PR #278)

Final QA gate.4 was PASS (score 100) and the run terminated `success` with commit ✅, yet the
implementation report's stage table records **`finalise: n/a`** and the task doc on the feature
branch is `status: 'In Progress'` — not `accepted`. Investigation (PR #278) found two layers:
(1) the finalise `out.blocker.halted` path returned `ok:false` **without `bail()`**, so the
unconditional `.then(commitStep)` laundered an agent halt into a false `success`; and (2) the
deeper cause — `evaluateAcceptance` gated acceptance on the finalise **agent's** five DoD
dimensions, but the agent reports `ac:FAIL`/`nfr:NEEDS_MANUAL_REVIEW` on a QA-gate-PASS run
because its workspace read tool-calls don't fire (it can't see the gate the *step* loaded as PASS)
and it reads the not-yet-promoted "In Progress" status as "not done" — a **circular** veto.
**Fix:** gate-authoritative acceptance — the deterministic QA gate (PASS/WAIVED) decides; the
agent's dimensions + halt are advisory (logged, still in the DoD artifact, never block). task.43
made the *write* side deterministic; this completes it for the *verdict* side.

### C — task commits scoped `fix(story--1): …` (Low) — FIXED (PR #278)

A standalone **task** run produced commits `fix(story--1): qa-fix cycle N`. Cause:
`qa-loop-body-step.ts` hardcoded `story-${epicId}.${storyId}` on every path, so a task
(empty `epicId`, bare dotted `storyId`) sanitised to `story--1`. **Fix:** `workItemCommitScope`
in `commit.ts` → `task.{id}` for tasks, `story.{epic}.{story}` for stories.

## Re-verification (2026-06-28) — all five findings confirmed fixed in a clean live run

After the fixes landed (syntact PRs #276/#278 + the fixture fix on dogfood `develop`), an
integration branch (develop + both PRs) was run live against `syntact-dogfood`. Result: **PR #11**,
`status=success`, QA converged in **1 cycle**, 9 changed files, 796k tokens.

| Finding | Evidence in the re-run |
|---|---|
| **A** lockfile | `package-lock.json` present in PR #11 |
| **B** QA stall | converged cycle 1 (was 4) |
| **C** commit scope | `chore(task-1): …` (was `story--1`) |
| **D** docs churn | 9 files, zero unrelated docs (was 24) |
| **E** accepted | finalise verdict `accepted=true; gate=PASS` (agent still reported `ac/nfr:NEEDS_MANUAL_REVIEW` + `blocker.halted=true`, now advisory); doc `status: accepted`; DoD artifact written; commit stage ran |

## Go / No-Go for an unattended multi-item sweep

**GO (single-item proof).** All re-verification criteria met:

- [x] Pipeline reaches terminal `success`; loops bounded; no token/secret leakage.
- [x] **PR is mergeable** — lockfile present (A); no docs churn (D); coherent diff.
- [x] **Work item reaches `accepted`** — gate-authoritative finalise promoted the doc + wrote the DoD
      artifact (E); commit scope correct (C).
- [x] Cleanup repeatable (PRs closed, branches deleted, dogfood `develop` baseline unchanged).

Recommend running 2–3 more distinct items (and once the three syntact PRs merge to `develop`) before a
fully-unattended sweep, but the single-item bridge run is now clean.

## Fixes applied in this session

1. **syntact PR #276:** `lockfileCompanions` in `commit.ts` + tests — Finding A.
2. **syntact PR #278:** finalise gate-authoritative acceptance + halt-bail contract + verdict logging
   (E); `workItemCommitScope` (C) — `finalise-step.ts`, `finalise-output.ts`, `qa-loop-body-step.ts`,
   `commit.ts` + tests + fullspine harness scenarios.
3. **syntact PR #277:** task.51 (F1) + task.52 (E/C) docs + registry.
4. **syntact-dogfood (`develop` @ `e82f980`):** `task.1` fixture generates a `docs`/`AGENTS.md`-aware
   `.prettierignore` — Findings B + D.

## Open follow-ups

- **F1 (B/D, syntact-side) — task.51:** the pipeline writes unformatted `*.implementation.*.md` /
  `*.gate.*.yml` / `*.review.*.md` artifacts into the consumer's `docs/` tree — a hazard for *any*
  consumer repo with a whole-tree format gate, not just dogfood. (The fixture fix handles dogfood.)
- **Finalise agent quality (advisory):** the finalise agent's read tool-calls don't fire and it reads
  the pre-promotion status as "not done" — now harmless (advisory only), but worth improving so the
  DoD artifact detail is accurate. Low priority.

## Cleanup performed

- PRs #8 (initial), #9/#10 (re-runs), #11 (success proof) all closed + branches deleted; dogfood
  `develop` baseline `task.1` status unchanged at `ready-for-development` (runs mutate only the feature
  branch), so the item stays cleanly re-runnable.
