---
id: story.1.2.plan
title: "Implementation Plan: TypeScript & ESM configuration"
type: plan
story-ref: story.1.2.typescript-esm-config.md
---

# Implementation Plan: TypeScript & ESM configuration

> Requirements and acceptance criteria: [story.1.2.typescript-esm-config.md](story.1.2.typescript-esm-config.md)

## Overview

Create the single, exact strict-ESM `tsconfig.json` the Mastra bundler requires (ES2022 / `moduleResolution: bundler` / `noEmit`), then prove it type-checks clean. Config-only; no source files.

## Task-by-Task Implementation Guide

### Task 1: Create `tsconfig.json`

**File to create:** `tsconfig.json` (repo root)

**Exact content** (verbatim from PRD Integration Approach / CR3 / manual-install guide):

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ES2022",
    "moduleResolution": "bundler",
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "strict": true,
    "skipLibCheck": true,
    "noEmit": true,
    "outDir": "dist"
  },
  "include": ["src/**/*"]
}
```

- Do not add `lib`, `types`, `paths`, or any CommonJS-flavored option. The shape above is exhaustive per CR3.

### Task 2: Verify

```bash
npx tsc --noEmit     # AC2 — pre-1.4 expect TS18003 "No inputs were found" (exit 2); a clean run is verified once Story 1.4 populates src/
git status --short   # IV1 — only tsconfig.json should appear
```

## Key Patterns and References

- The bundler emits; `tsc` only type-checks (`noEmit: true`). [tech-stack.md#languages]
- Extension-less relative imports are a consequence of `moduleResolution: bundler` — relevant to Story 1.4's code, enforced by this config. [coding-standards.md#modules-imports]
- Conventional Commit example: `chore(mastra): add strict ESM tsconfig`.

## Testing Approach

- No unit tests. The clean `tsc --noEmit` run is the verification gate (NFR1), mapped to AC2. Note: with the CR3 `include:["src/**/*"]` and no `.ts` files under `src/` (pre-1.4), `tsc` returns `TS18003: No inputs were found` (exit 2) — expected; the clean gate is first reachable in Story 1.4.
