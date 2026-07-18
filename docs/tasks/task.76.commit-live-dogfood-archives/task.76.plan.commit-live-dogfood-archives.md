---
id: task.76.plan
title: "Implementation Plan: Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path"
type: plan
task-ref: task.76.commit-live-dogfood-archives.md
---

# Implementation Plan: Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path

> Requirements and success criteria: [task.76.commit-live-dogfood-archives.md](task.76.commit-live-dogfood-archives.md)

## Overview

Swap `e2e-live.yml`'s raw-runner invocations for `dogfood:cycle`/`dogfood:cycle:story`, then bolt on a CI-only guarded commit step that reuses `e2e.yml`'s existing bot-identity + fetch/rebase-retry pattern, extended to force-add the gitignored archive path alongside the trend log.

## Phase-by-Phase Implementation Guide

### Phase 1: Switch CI run commands

**Files to modify:**
- `.github/workflows/e2e-live.yml`

**Exact changes:**

In the `e2e-live` job (around line 35-47), change:
```yaml
      - name: Run live e2e (real tokens; invariant + budget gate)
        id: e2e_live
        if: ${{ vars.RUN_E2E_LIVE == 'true' }}
        env:
          GOOGLE_API_KEY: ${{ secrets.GOOGLE_API_KEY }}
          DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
          CRED_GAMAROFF_GIT_TOKEN: ${{ secrets.CRED_GAMAROFF_GIT_TOKEN }}
          CRED_GAMAROFF_GIT_USERNAME: ${{ secrets.CRED_GAMAROFF_GIT_USERNAME }}
        run: npm run e2e:live      # ← was this
```
to:
```yaml
        run: npm run dogfood:cycle   # ← now this
```
(keep the `id:`, `if:`, and `env:` block unchanged — only the `run:` line changes).

In the `e2e-live-story` job (around line 110-122), the same change:
```yaml
        run: npm run e2e:live:story   # ← was this
```
to:
```yaml
        run: npm run dogfood:cycle:story   # ← now this
```

**Why this is safe:** `dogfood:cycle` internally spawns the exact same `run-e2e-live.ts` runner via `spawnLiveRunner` (`scripts/e2e/dogfood-cycle.ts` lines 59-76) — it just wraps it with a reset before and archive/trend/analytics/findings after. All the secrets the current `env:` block injects are read the same way by the underlying runner; nothing about credential handling changes.

**Verify `id:` references still resolve:** the downstream steps (`On regression`, `Notice when...skipped`, `Upload...report`) reference `steps.e2e_live.conclusion` / `steps.e2e_live_story.conclusion`. Since the `id:` itself is unchanged, only the command it runs, these references remain valid — `conclusion` reflects the step's exit code regardless of which command ran.

---

### Phase 2: Add guarded commit step + tighten regression condition

**Files to modify:**
- `.github/workflows/e2e-live.yml`

**Exact changes:**

1. Add `permissions` at the job level for both jobs (mirrors `e2e.yml`'s job-level scoping — narrower than a workflow-level grant):

```yaml
jobs:
  e2e-live:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      ...

  e2e-live-story:
    runs-on: ubuntu-latest
    permissions:
      contents: write
    steps:
      ...
```

2. New step, inserted after the run step (`Run live e2e...`) and before the `Upload live run report` step, in the `e2e-live` job:

```yaml
      - name: Commit archived report + trend row (guarded — no empty commits)
        if: ${{ always() && vars.RUN_E2E_LIVE == 'true' }}
        run: |
          # Force-add: .e2e/ stays gitignored for local/manual runs. -f bypasses the ignore for
          # just these explicit CI-produced paths — no .gitignore edit needed.
          git add -f .e2e/archive/live/dogfood-task1/*.report.json docs/testing/live-trend.jsonl 2>/dev/null || true
          # Guard AFTER staging: force-added files are untracked, so `git diff --quiet` (unstaged-tree
          # only, as e2e.yml uses) would miss them. Check the staged tree instead.
          if git diff --cached --quiet; then
            echo "No archive/trend change — skipping commit."
          else
            git -c user.name='github-actions[bot]' \
                -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
                commit -m "chore(e2e-live): archive dogfood-task1 run [skip ci]"
            pushed=false
            for attempt in 1 2 3; do
              if git push origin "HEAD:${GITHUB_REF_NAME}"; then pushed=true; break; fi
              echo "push rejected (attempt ${attempt}) — fetch + rebase and retry"
              git fetch origin "${GITHUB_REF_NAME}"
              git rebase "origin/${GITHUB_REF_NAME}" || { git rebase --abort; break; }
            done
            [ "$pushed" = true ] || echo "⚠️  archive push did not succeed after retries — the live-run gate result stands"
          fi
```

Same shape in `e2e-live-story`, with `dogfood-story1` in place of `dogfood-task1`:

```yaml
      - name: Commit archived report + trend row (guarded — no empty commits)
        if: ${{ always() && vars.RUN_E2E_LIVE == 'true' }}
        run: |
          git add -f .e2e/archive/live/dogfood-story1/*.report.json docs/testing/live-trend.jsonl 2>/dev/null || true
          if git diff --cached --quiet; then
            echo "No archive/trend change — skipping commit."
          else
            git -c user.name='github-actions[bot]' \
                -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
                commit -m "chore(e2e-live): archive dogfood-story1 run [skip ci]"
            pushed=false
            for attempt in 1 2 3; do
              if git push origin "HEAD:${GITHUB_REF_NAME}"; then pushed=true; break; fi
              echo "push rejected (attempt ${attempt}) — fetch + rebase and retry"
              git fetch origin "${GITHUB_REF_NAME}"
              git rebase "origin/${GITHUB_REF_NAME}" || { git rebase --abort; break; }
            done
            [ "$pushed" = true ] || echo "⚠️  archive push did not succeed after retries — the live-run gate result stands"
          fi
```

**Note on the `git add -f ... 2>/dev/null || true` guard**: on a run where the archive file was never written (e.g. the underlying runner crashed before `dogfood-cycle.ts`'s `archiveAndAnalyse` step ran), the glob won't match anything and `git add` would otherwise print a "no matches found" error and exit nonzero — the `|| true` keeps the step from failing on that case; the subsequent `git diff --cached --quiet` guard correctly reports "no change" either way.

3. Tighten the regression condition. Current (`e2e-live` job, ~line 52):

```yaml
      - name: On regression — surface the findings→task hint
        if: ${{ failure() && steps.e2e_live.conclusion == 'failure' }}
```

`dogfood:cycle`'s exit codes (`CYCLE_EXIT` in `scripts/e2e/dogfood-cycle-core.ts`) are `0` ok / `1` regression / `2` usage error / `3` precondition failure — all of 1/2/3 make the step `conclusion == 'failure'`, but only `1` is an actual structural/budget regression. Capture the real exit code from the run step and gate on it specifically:

```yaml
      - name: Run live e2e (real tokens; invariant + budget gate)
        id: e2e_live
        if: ${{ vars.RUN_E2E_LIVE == 'true' }}
        continue-on-error: true   # let this step "succeed" so we can inspect the exit code ourselves
        env:
          GOOGLE_API_KEY: ${{ secrets.GOOGLE_API_KEY }}
          DEEPSEEK_API_KEY: ${{ secrets.DEEPSEEK_API_KEY }}
          CRED_GAMAROFF_GIT_TOKEN: ${{ secrets.CRED_GAMAROFF_GIT_TOKEN }}
          CRED_GAMAROFF_GIT_USERNAME: ${{ secrets.CRED_GAMAROFF_GIT_USERNAME }}
        run: |
          # `set +e` is REQUIRED: GitHub Actions runs `run:` blocks under `bash -eo pipefail`, so
          # without it a nonzero `dogfood:cycle` (a real regression = exit 1) aborts the script here
          # and the exit-code capture below never executes — leaving `outputs.exit_code` empty, which
          # would misfire the "Fail the job" step on a genuine regression. Capture the code explicitly.
          set +e
          npm run dogfood:cycle
          code=$?
          echo "exit_code=$code" >> "$GITHUB_OUTPUT"
      - name: Fail the job on a real (non-regression) usage/precondition error
        if: ${{ vars.RUN_E2E_LIVE == 'true' && steps.e2e_live.outputs.exit_code != '0' && steps.e2e_live.outputs.exit_code != '1' }}
        run: |
          echo "::error::dogfood:cycle exited ${{ steps.e2e_live.outputs.exit_code }} (usage/precondition failure, not a structural regression)."
          exit 1
      - name: On regression — surface the findings→task hint
        if: ${{ vars.RUN_E2E_LIVE == 'true' && steps.e2e_live.outputs.exit_code == '1' }}
        run: |
          echo "::warning::live e2e structural regression detected — findings written to .e2e/findings/live.*.json (in the 'e2e-live-report' artifact below)."
          echo "To draft a fix task locally: download the artifact, place its findings/*.json under .e2e/findings/, then run:"
          echo "    npm run e2e:findings"
```

This is the one structural change beyond a literal copy of the `e2e.yml` pattern — it exists because `dogfood:cycle` (unlike the raw `e2e:live` runner `e2e.yml`'s sibling gates on) has a 4-way exit code contract, and blanket `failure()` would mislabel exit 2/3 as "regression detected". Apply the same 3-step shape (`continue-on-error` + explicit exit-code capture + a fail step + a regression-hint step) to the `e2e-live-story` job with `e2e_live_story` as the step id.

**Cross-check**: confirm the `Upload live run report` step's own `if:` (currently `always() && vars.RUN_E2E_LIVE == 'true'`) still fires correctly now that the run step uses `continue-on-error: true` — it should, since `always()` runs regardless of prior step outcome, and the explicit `Fail the job...` step is what now carries the job-failure signal forward.

---

### Phase 3: Docs

**Files to modify:**
- `docs/runbooks/live-e2e-dogfood-run.md`

**Exact changes:**

In the "Quick Reference" section's results table (added by a prior session change), add a row or footnote clarifying CI vs. local behavior:

```markdown
> **CI vs. local:** `e2e-live.yml` (CI) now runs the full `dogfood:cycle`/`dogfood:cycle:story` path and
> auto-commits the archived report + trend row on every run (guarded — no empty commits). Local/manual
> `dogfood:cycle` runs still archive locally only; committing the trend row locally remains a manual step
> (task.76).
```

In the "After the run" section (~line 182-193), amend the "Commit the trend row(s)" bullet to distinguish CI from local:

```markdown
- **Commit the trend row(s)**: on CI (`e2e-live.yml`), this is now automatic — the workflow force-adds
  the archived report + trend row and commits/pushes them itself (task.76). On a **local** run, this
  remains a manual step: commit `docs/testing/live-trend.jsonl` yourself if you want the row in the
  committed, cross-machine history.
```

In the "CI variant" section (~line 206-227), add a note near the re-enable instructions:

```markdown
> Since task.76, a re-enabled nightly run also produces a permanent, committed archive of the full
> `RunReport` (not just an expiring artifact upload) — `.e2e/archive/live/<scenario>/*.report.json` is
> force-added and committed alongside the trend row on every CI run.
```

## Key Patterns and References

- Reuse `e2e.yml`'s commit pattern verbatim where possible (bot identity string, retry-loop shape) — do not invent a new commit convention.
- `dogfood-cycle-core.ts`'s `CYCLE_EXIT` map is the source of truth for exit-code semantics (`0`/`1`/`2`/`3`) — the regression-condition tightening in Phase 2 depends on this contract staying stable.
- `archivePathFor` (`dogfood-cycle-core.ts`) already produces the exact filename pattern the `git add -f` glob targets (`<scenario>/<ts-with-colons-replaced>.<runId>.report.json`) — the glob `*.report.json` matches this without needing to know the timestamp/runId in advance.

## Testing Approach

- No unit tests — workflow-only change, not covered by the existing TypeScript test suite.
- Primary verification is a manual `gh workflow run "E2E Live (real-token dogfood)"` dispatch (with `RUN_E2E_LIVE=true` and the required secrets configured), inspecting the Actions run log for: the new commit step's guard behavior, the resulting commit's contents (`git show --stat` on the new commit), and a subsequent `npm run live-report` run locally after pulling to confirm full stage analytics appear for that run.
- Regression-condition tightening (Phase 2, step 3) is best sanity-checked by temporarily forcing a non-regression failure locally (e.g. `npm run dogfood:reset -- --kind task` against a fixture already in a terminal status, which exits 3) and confirming the workflow's new "Fail the job..." step — not the regression-hint step — is what fires, if a safe way to simulate this in CI is available; otherwise reason through the `if:` conditions statically before merging.
