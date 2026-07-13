# GitHub Actions CI for syntact

**Purpose:** Explain the two Actions workflows in this repo and how to temporarily disable/re-enable
them (e.g. when Actions minutes are constrained on a free GitHub plan).
**Audience:** Anyone maintaining CI or hitting Actions billing/minutes limits.
**Last verified:** 2026-07-01 against `.github/workflows/ci.yml` and `.github/workflows/harness.yml`.

---

## The two workflows

| Workflow | File | Trigger | What it runs |
|---|---|---|---|
| `CI` | `.github/workflows/ci.yml` | every `pull_request`, and `push` to `develop`/`main` | `npm ci`, typecheck, lint, `sync-registry --check`, `npm test` |
| `Harness (integration)` | `.github/workflows/harness.yml` | nightly cron (`0 3 * * *`) + manual `workflow_dispatch` | `npm run harness` (the 13 `*.harness.ts` integration suites), but only if repo variable `RUN_HARNESSES=true` — otherwise it no-ops with a notice |

`CI` is the one that actually burns minutes on every push/PR; `Harness` is already mostly a no-op
unless `RUN_HARNESSES` is set.

## Temporarily disabling both

Disable at the GitHub API level rather than editing the YAML — no commit needed, and it's instantly
reversible:

```bash
gh workflow disable "CI" --repo Gamaroff/syntact
gh workflow disable "Harness (integration)" --repo Gamaroff/syntact
```

This flips their state to `disabled_manually` (visible via `gh workflow list --repo Gamaroff/syntact --all`).
Runs stop triggering on push/PR/schedule; no workflow files are touched, so there's nothing to
review or commit.

## Re-enabling

```bash
gh workflow enable "CI" --repo Gamaroff/syntact
gh workflow enable "Harness (integration)" --repo Gamaroff/syntact
```

## Why the API toggle over editing the YAML

- Zero diff — nothing to commit, review, or forget to revert.
- Symmetric: one `enable` call per `disable` call fully undoes it.
- Editing triggers (e.g. commenting out `on:`) risks being merged/forgotten and silently breaks CI
  for everyone else on the branch.
