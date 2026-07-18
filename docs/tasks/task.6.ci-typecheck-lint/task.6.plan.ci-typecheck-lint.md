---
id: task.6.plan
title: "Implementation Plan: CI, typecheck, and lint (Biome + GitHub Actions)"
type: plan
task-ref: task.6.ci-typecheck-lint.md
---

# Implementation Plan: CI, typecheck, and lint

> Requirements and success criteria: [task.6.ci-typecheck-lint.md](task.6.ci-typecheck-lint.md)

## Overview

Add the missing engineering safety net in five phases: a `typecheck` script over the existing
strict `tsconfig.json`, **Biome** for lint + format (one tool, one config), a `harness` script,
and two GitHub Actions workflows — a fast per-PR `typecheck + lint + test` gate and a nightly,
secret-gated harness job. The work is additive build tooling; no runtime/source-logic change. The
only code edits are comment-only (the three legacy `eslint-disable` directives) and a one-time
whitespace-only format pass.

**Ground truth verified 2026-06-13:** `tsc --noEmit` exits 0 on the current tree; there is no
`.github/`, no lint config, no `typecheck` script; 56 spec files; 12 `*.harness.ts` files; Node
`engines >=22.13.0`; 3 `eslint-disable` directives.

## Phase-by-Phase Implementation Guide

### Phase 1: Typecheck script

**Files to modify:** `package.json`

**Exact changes:** add to `scripts` (alongside the existing `test`/`dev`/`build`/`start`):

```jsonc
"typecheck": "tsc --noEmit",
```

`tsconfig.json` already sets `noEmit: true`, `strict: true`, `skipLibCheck: true`,
`moduleResolution: "bundler"`, `allowImportingTsExtensions: true`, `include: ["src/**/*"]` — so
`tsc --noEmit` is the typecheck with no further config. The `typescript` devDependency (`^6.0.3`)
provides `tsc`. Verify: `npm run typecheck` → exit 0 (confirmed clean today).

> Do **not** drop `--experimental-strip-types` from `test` — that runner is correct; it simply
> doesn't typecheck. `typecheck` is the complementary gate.

### Phase 2: Adopt Biome (lint + format)

**Files to modify:** `package.json`, `biome.json` (new), and the 3 directive sites.

**2a. Dependency + scripts.** Add `@biomejs/biome` to `devDependencies` (pin **2.x** — the
`biome.json` below uses the 2.x `files.includes` schema; verify the current stable 2.x on install
via Context7/Biome docs). Add scripts:

```jsonc
"lint":         "biome lint .",
"lint:fix":     "biome lint --write .",
"format":       "biome format --write .",
"format:check": "biome ci ."
```

(`biome ci .` runs lint + format-check + import-organize in check-only mode — ideal for CI.
Alternatively `biome check .` for the writable local equivalent.)

**2b. `biome.json`.** Start from the recommended ruleset; scope to `src/**`; respect `.gitignore`:

```jsonc
{
  "$schema": "https://biomejs.dev/schemas/<version>/schema.json",
  "vcs": { "enabled": true, "clientKind": "git", "useIgnoreFile": true },
  "files": { "includes": ["src/**/*.ts"] },
  "linter": {
    "enabled": true,
    "rules": {
      "recommended": true
      // Downgrade noisy rules here as needed, e.g.:
      // "suspicious": { "noExplicitAny": "warn" },
      // "style": { "noNonNullAssertion": "off" }
    }
  },
  "formatter": { "enabled": true, "indentStyle": "space", "indentWidth": 2, "lineWidth": 100 },
  "javascript": { "formatter": { "quoteStyle": "single", "semicolons": "always" } }
}
```

> **Match existing style before enforcing it.** Inspect a few source files (e.g.
> `model-config.ts`, `develop-story-workflow.ts`) for the de-facto quote style, indent, and
> line width, and set the formatter to match so the one-time `format --write` diff is minimal.
> The values above are placeholders — confirm against the codebase.

**2c. Triage + format pass.**
1. `npm run lint` → categorize: auto-fixable vs real errors vs noise.
2. `biome lint --write .` for safe auto-fixes.
3. `biome format --write .` — **commit this separately** (whitespace-only) so the functional diff stays reviewable.
4. For remaining errors: fix the genuine ones; for opinionated/noisy rules, set them to `warn`/`off` in `biome.json` **with a comment** and defer deep cleanup. Goal: `npm run lint` exits 0 (errors = 0).
5. Re-run `npm test` and `npm run typecheck` — both still green (format is whitespace-only; fixes must not change behaviour).

**2d. Disposition of the 3 legacy `eslint-disable` directives.** Biome ignore syntax is
`// biome-ignore lint/<group>/<rule>: <reason>` (per-line / next-line only — no block/range form).

| File:line | Current | Disposition |
| --- | --- | --- |
| `src/mastra/workflows/develop-story/develop-story-workflow.ts:86` | `// eslint-disable-next-line @typescript-eslint/no-explicit-any` over a deliberate `LinkedStep` `any`-param type | Replace with `// biome-ignore lint/suspicious/noExplicitAny: state/input/RC links deliberately relaxed — see JSDoc above`. Keep the existing JSDoc. |
| `src/mastra/tools/develop-story/tracker/jira-adapter.spec.ts:65` | `/* eslint-disable @typescript-eslint/no-explicit-any */` (block) over `asDoc = (body) => body as any` | Biome has no block-disable. Either (a) add a single `// biome-ignore lint/suspicious/noExplicitAny: test cast for ADF doc shape` directly above the `asDoc` line, or (b) if `noExplicitAny` is set to `warn`/`off` in `biome.json`, just delete the comment. Prefer (a) if the rule stays an error. |
| `src/mastra/tools/develop-story/file-edit-ops.spec.ts:11` | `// eslint-disable-next-line @typescript-eslint/no-unused-vars` over `async writeFile(p, content, _opts?)` | Biome's `noUnusedVariables`/`noUnusedFunctionParameters` ignores `_`-prefixed names by default — the `_opts` param should pass **without** any directive. Delete the comment and confirm `npm run lint` stays green. |

Run `npm run lint` after each edit to confirm the directive is correct and no new error surfaces.

### Phase 3: Harness script

**Files to modify:** `package.json`

```jsonc
"harness": "node --experimental-strip-types --test \"src/**/*.harness.ts\""
```

Mirrors the `test` runner exactly, but targets `*.harness.ts`. Verify the glob resolves all 12
files (`find src -name '*.harness.ts' | wc -l` → 12). A green *run* is **not** required locally or
in per-PR CI — harnesses need credentials/network. This script only needs to *exist and discover
the files*; the nightly job runs it for real.

### Phase 4: GitHub Actions CI

**Files to create:** `.github/workflows/ci.yml`, `.github/workflows/harness.yml`
**Files to modify:** `AGENTS.md`, `README.md`

**4a. `ci.yml` — per-PR gate (fast, no secrets):**

```yaml
name: CI
on:
  pull_request:
  push:
    branches: [develop, main]
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22.x'   # matches package.json engines >=22.13.0
          cache: npm
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm test
```

**4b. `harness.yml` — nightly, secret-gated:**

```yaml
name: Harness (integration)
on:
  schedule:
    - cron: '0 3 * * *'   # nightly ~03:00 UTC
  workflow_dispatch:
jobs:
  harness:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22.x'
          cache: npm
      - run: npm ci
      - name: Run integration harnesses
        # Gate on a non-secret signal so secret-less runs (forks) skip cleanly instead of failing.
        if: ${{ vars.RUN_HARNESSES == 'true' }}
        env:
          # map the credentials the harnesses need, e.g.:
          CRED_GITHUB_GIT_TOKEN: ${{ secrets.CRED_GITHUB_GIT_TOKEN }}
          # …add the exact env vars the 12 harnesses read (audit each *.harness.ts first)…
        run: npm run harness
      - name: Notice when harnesses are skipped
        if: ${{ vars.RUN_HARNESSES != 'true' }}
        run: echo "::notice::Harnesses skipped — set repo variable RUN_HARNESSES=true and provide secrets to enable."
```

> **Audit the harnesses for their real env contract before finalizing** the `env:` block — grep
> each `*.harness.ts` for `process.env.` (the project's credential convention is `CRED_*_GIT_TOKEN`,
> see memory) and map only what's needed. Never echo secrets. The `if:` guards on a repo
> *variable* (not a secret) so the job is green-skip rather than red when unconfigured.

**4c. Docs.** In `AGENTS.md`, update the pre-PR sequence to:
`npm run typecheck && npm run lint && npm test`. In `README.md`, add the same to the verification
section and note CI runs them automatically on PRs, with harnesses nightly. Mention `npm run format`
for contributors.

### Phase 5: Verify

1. `npm run typecheck` → clean.
2. `npm run lint` → 0 errors.
3. `npm run format:check` (`biome ci .`) → no diff (after the format commit).
4. `npm test` → 56 specs green (same as HEAD).
5. `npm run harness` → glob resolves 12 files (run may fail on missing creds — that's fine).
6. Push the branch / open the PR → `ci.yml` triggers on Node 22.x and all steps pass; optionally
   `workflow_dispatch` `harness.yml` to confirm the skip/run gating behaves.

## Key Patterns and References

- **`tsconfig.json`** — already strict + `noEmit`; `typecheck` needs no new TS config.
- **`package.json` scripts** — follow the existing `node --experimental-strip-types --test "<glob>"`
  pattern for `harness` (copy the `test` script, swap the glob).
- **Credential convention** — harness env vars follow `CRED_*_GIT_TOKEN` (see project memory
  "Cold-resume harness via file:// origin"); audit each harness for its exact reads.
- **Biome docs** — confirm current schema URL, rule group names, and `biome ci` semantics via the
  Biome docs / Context7 before pinning (`noExplicitAny` lives under `lint/suspicious`).
- **Sequencing** — land **task.4** (deletes 3 orphan steps) before this, so the linter/CI never
  run over dead code (the deleted files would otherwise be linted/typechecked).

## Testing Approach

- **Regression guard:** `npm test` before and after — identical 56-spec pass count. The format
  pass is whitespace-only; directive edits are comment-only; neither changes behaviour.
- **Gate self-test:** deliberately introduce a type error / lint violation on a throwaway commit
  and confirm `ci.yml` goes red, then revert — proves the gate actually blocks (optional but
  recommended during development; do not leave the throwaway commit).
- **Workflow validation:** rely on the real PR check run (GitHub validates YAML on push). For
  `harness.yml`, use `workflow_dispatch` with and without `RUN_HARNESSES=true` to confirm the
  run/skip branches.
- **No new specs** — this is infrastructure; the deliverable is green CI, not new assertions.
</content>
