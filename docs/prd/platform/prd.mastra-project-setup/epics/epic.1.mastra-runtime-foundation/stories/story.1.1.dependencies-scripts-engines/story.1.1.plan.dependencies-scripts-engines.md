---
id: story.1.1.plan
title: "Implementation Plan: Dependencies, scripts & engines"
type: plan
story-ref: story.1.1.dependencies-scripts-engines.md
---

# Implementation Plan: Dependencies, scripts & engines

> Requirements and acceptance criteria: [story.1.1.dependencies-scripts-engines.md](story.1.1.dependencies-scripts-engines.md)

## Overview

Make `syntact` a real npm project with a pinned dependency graph by installing the Mastra runtime + TS toolchain at `@latest`, adding lifecycle scripts and an `engines` constraint to the existing `package.json` (additively), and committing a reproducible `package-lock.json`. No `src/` is created here.

## Task-by-Task Implementation Guide

### Task 1: Install the runtime + TS toolchain

**Commands:**

```bash
# runtime dependencies
npm install @mastra/core@latest zod@^4
# dev dependencies
npm install -D mastra@latest typescript@latest @types/node@latest
```

**Notes:**

- This generates `node_modules/` and `package-lock.json`. Commit `package-lock.json`; `node_modules/` is git-ignored in Story 1.3 (until then it simply remains untracked).
- Record the resolved `@mastra/core` version (`npm ls @mastra/core`) — Story 1.5 consumes it for the operator-verification spike.
- Do **not** use `npm create mastra@latest` (the interactive scaffolder); it can clobber the existing repo. (PRD Integration Approach.)

### Task 2: Edit `package.json` additively

**File to modify:** `package.json` (repo root)

**Exact changes** — extend `scripts`, add `engines`; leave everything else byte-identical:

```jsonc
{
  // ...existing metadata (name, version, description, homepage, bugs,
  //    repository, license, author, type, main) unchanged...
  "type": "module",
  "scripts": {
    "test": "echo \"Error: no test specified\" && exit 1",
    "dev": "mastra dev",
    "build": "mastra build",
    "start": "mastra start"
  },
  "engines": {
    "node": ">=22.13.0"
  },
  "dependencies": {
    "@mastra/core": "<resolved @latest>",
    "zod": "^4.x"
  },
  "devDependencies": {
    "mastra": "<resolved @latest>",
    "typescript": "<resolved @latest>",
    "@types/node": "<resolved @latest>"
  }
}
```

- Keep the stub `test` script (do not delete it — IV2).
- `npm install` typically writes the dependency blocks for you; only `scripts.dev/build/start` and `engines` are hand-added.

### Task 3: Verify clean + isolated install

```bash
rm -rf node_modules && npm install      # AC3 — expect exit 0
npm ls @mastra/core mastra zod typescript @types/node   # AC1 — all present
git status --short                       # IV1 — no skills/.claude/.agents changes
```

- Re-run `npm install` a second time and confirm `git diff package-lock.json` is empty (reproducible — IV3).

## Key Patterns and References

- npm is the package manager; `package-lock.json` is the committed source of truth. [tech-stack.md#tooling-ops]
- Version policy is `@latest` then reconcile (PRD FR1 / change-log decision 3) — deliberately diverges from the `tech-stack.md` `1.36.0` pin.
- Conventional Commit for this work, e.g. `chore(mastra): install runtime + TS toolchain`. [git-strategy.md]

## Testing Approach

- No unit tests (no test runner — Out of Scope). Verification is the clean-install + `npm ls` + `git status` checks above, mapped 1:1 to AC1–AC3 and IV1–IV3.
