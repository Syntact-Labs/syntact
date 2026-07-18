---
id: task.129.plan
title: "Implementation Plan: Re-enable format:check as a gate"
type: plan
task-ref: task.129.format-check-gate-reenable.md
---

# Implementation Plan: Re-enable format:check as a gate

> Requirements and success criteria: [task.129.format-check-gate-reenable.md](task.129.format-check-gate-reenable.md)

## Overview

Fix the 13 format offenders, then add `format:check` to CI + the pre-push hook.

## Phase-by-Phase Implementation Guide

### Phase 1: Clear offenders

- `npm run format` (`biome format --write .`) — applies fixes to the 13 files reported by `biome format .`.
- Re-run `npm run format:check` → expect 0 errors. Run `npm run typecheck && npm test` to confirm no behavioural drift.

### Phase 2: Gate it

- `.github/workflows/ci.yml`: add a `- name: Format check / run: npm run format:check` step in the `verify` job
  (alongside lint).
- `.githooks/pre-push`: add `npm run format:check` to the gate sequence (after `lint`, before `test`).

## Key Patterns and References

- `package.json` `format` / `format:check` scripts; `biome.jsonc` config (note: `format:check` = `biome format .`, NOT `biome ci .`).
- `.github/workflows/ci.yml` `verify` job + `.githooks/pre-push` — the four-gate chain to extend.

## Testing Approach

- Confirm 0 format errors; verify the gate fails on a deliberately unformatted file and passes when clean.
