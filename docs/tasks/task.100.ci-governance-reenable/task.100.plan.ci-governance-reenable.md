---
id: task.100.plan
title: "Implementation Plan: Enforce CI governance via local git hooks"
type: plan
task-ref: task.100.ci-governance-reenable.md
---

# Implementation Plan: Enforce CI governance via local git hooks

This plan adds the **how** for [task.100.ci-governance-reenable.md](task.100.ci-governance-reenable.md). The task doc owns the *what* and *why*.

> **Rescoped (2026-07-11):** `Gamaroff/syntact` is a private repo with no GitHub Actions credits, so the primary deliverable is a **zero-cost local `pre-push` git hook**, not a GitHub Actions re-enable. Production CI is Bitbucket Pipelines (RAPP-541 / T5). Phase 3 (GitHub Actions) is deferred/optional.

**Preconditions:**
- Working from a clone of `Gamaroff/syntact`; default branch `develop`.
- The four gates pass locally right now: `npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test`.
- `git --version` ≥ 2.9 (needed for `core.hooksPath`).

---

## Phase 1 — Add the committed pre-push hook + auto-install

**Goal:** a version-controlled hook that runs the four gates before every push and self-installs on `npm install`.

1. **Create the hook directory + script.** Add `.githooks/pre-push` (make it executable, `chmod +x`):
   ```sh
   #!/usr/bin/env sh
   # task.100 — local CI governance: block a push if any gate is red.
   # Bypass in a genuine emergency with:  git push --no-verify
   set -e
   echo "▶ pre-push gate: typecheck → lint → registry → test"
   npm run typecheck
   npm run lint
   npm run sync-registry -- --check
   npm test
   echo "✓ pre-push gate passed"
   ```
   `set -e` makes the hook exit non-zero on the first failing gate, which aborts the push.

2. **Wire auto-install via `package.json`.** Add (or extend) a `prepare` script so the hook path is set on every `npm install`:
   ```jsonc
   {
     "scripts": {
       "prepare": "git config core.hooksPath .githooks"
     }
   }
   ```
   If a `prepare` script already exists, chain it: `"prepare": "<existing> && git config core.hooksPath .githooks"`. `prepare` runs automatically after `npm install` (and is skipped in production `--omit=dev` installs, which is fine — the hook is a dev-time guard).

3. **Activate it now** in the working clone:
   ```bash
   npm install            # runs prepare → sets core.hooksPath
   git config core.hooksPath   # → .githooks   (verify)
   ```

4. **Confirm the baseline is green** so the hook doesn't block on a pre-existing failure:
   ```bash
   npm run typecheck && npm run lint && npm run sync-registry -- --check && npm test
   ```
   Triage any red gate (the historically-flaky ones are `phase-spine-input.harness.ts` typecheck and `sync-registry --check` drift) or file a follow-up before relying on the hook.

**Exit:** `.githooks/pre-push` committed + executable; `core.hooksPath` = `.githooks`; all four gates green locally.

---

## Phase 2 — Verify green / red / bypass

**Goal:** prove the hook enforces, can be bypassed, and installs cleanly.

1. **Green-path:**
   ```bash
   git commit --allow-empty -m "chore: pre-push hook smoke"
   git push        # runs the four gates, then pushes
   ```
2. **Red-path:** on a scratch branch, introduce a deliberate TS error (e.g. `const x: number = "nope"` in a `.ts` file) and attempt to push:
   ```bash
   git switch -c chore/hook-redpath
   # add the TS error, commit
   git push -u origin chore/hook-redpath   # EXPECT: typecheck fails → push aborted
   ```
   Confirm the push is blocked and the error names the failing gate. Revert the error.
3. **Bypass:**
   ```bash
   git push --no-verify    # EXPECT: hook skipped, push proceeds
   ```
4. **Fresh-clone install proof:** in a throwaway clone, `npm install` then `git config core.hooksPath` returns `.githooks` with no manual step.
5. Record the observed hook duration (≈ the ~110s test suite + a few seconds) as the pre-push baseline in the report; delete scratch branches.

**Exit:** green-path pushes, red-path is blocked, `--no-verify` bypasses, fresh clone auto-installs.

---

## Phase 3 (DEFERRED / OPTIONAL) — GitHub Actions, only when credits exist

Do **not** start this without GitHub Actions credits. Kept for completeness; the local hook (Phases 1–2) plus the future Bitbucket CI (RAPP-541 / T5) cover enforcement without it.

1. **Enable the per-PR gate:**
   ```bash
   gh workflow enable ci.yml
   # open a trivial PR into develop; watch:
   gh pr checks <pr> --watch      # capture the exact reported check-context name (job is `verify`)
   ```
2. **(optional) Require it on `develop`** (needs repo-admin token):
   ```bash
   gh api -X PUT repos/Gamaroff/syntact/branches/develop/protection \
     -f 'required_status_checks[strict]=true' \
     -f 'required_status_checks[contexts][]=verify' \
     -f 'enforce_admins=true' -f 'required_pull_request_reviews=' -f 'restrictions='
   ```
3. **(optional) Scheduled canaries:** `gh workflow enable e2e.yml harness.yml e2e-live.yml`; set `RUN_HARNESSES` / `RUN_E2E_LIVE` variables (they stay `vars.RUN_*`-gated so an unconfigured context skips cleanly — ADR-0001). `e2e-live.yml` needs `DEEPSEEK_API_KEY` / `GOOGLE_API_KEY` / `CRED_GAMAROFF_GIT_TOKEN` secrets and spends real tokens — only enable once secrets exist and spend is intended.

**Exit (if run):** `ci.yml` green on a PR; optionally required on `develop`; canaries gated. Otherwise: mark deferred in the report.

---

## Key Patterns / References

- **Gate scripts (`package.json`):** `typecheck` = `tsc --noEmit`; `lint` = `biome lint .`; `sync-registry` = `node --experimental-strip-types scripts/sync-registry.ts` (run with `-- --check`); `test` = `node --experimental-strip-types --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`. The hook runs these verbatim — the same sequence `.github/workflows/ci.yml`'s `verify` job uses, and the same Bitbucket Pipelines will run in production.
- **`core.hooksPath`:** git ≥ 2.9 lets a repo point at a committed hooks dir, so hooks are version-controlled (unlike `.git/hooks/`). `prepare` sets it on install; no dependency needed.
- **Alternatives (if the team prefers a tool):** `lefthook` (single fast binary, `lefthook.yml`) or `husky` (`.husky/pre-push`) — both dev-dependencies. The zero-dep `core.hooksPath` route is recommended to avoid adding a dependency.
- **Known pre-existing red gates (memory):** `phase-spine-input.harness.ts` typecheck TS2739 and a `sync-registry --check` task.93 drift — green locally at time of writing, but exactly what a first full gate run may resurface; triage in Phase 1.
- **Deferred workflow files:** `.github/workflows/{ci,e2e,harness,e2e-live}.yml` — currently `disabled_manually`; untouched by this task.
- **Roadmap context:** `docs/production/production-roadmap.md` — A1, risk R8, exit-criterion #1, and the RAPP-541 (T5) row for which this gate sequence is the foundation.

## Testing Approach

Operational verification (mirrors the task's Testing Strategy):

1. **Green-path:** clean `git push` runs the four gates and completes.
2. **Red-path:** a deliberately-broken branch has its `git push` blocked by the hook — proof of enforcement.
3. **Bypass:** `git push --no-verify` skips the hook.
4. **Auto-install:** fresh clone + `npm install` sets `core.hooksPath` to `.githooks`.
5. **Baseline:** record the hook's wall-clock duration in the report.
