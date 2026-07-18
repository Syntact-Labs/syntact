---
id: task.130.plan
title: "Implementation Plan: Remote CI gate + image build/scan"
type: plan
task-ref: task.130.remote-ci-gate-and-image-scan.md
---

# Implementation Plan: Remote CI gate + image build/scan

> Requirements and success criteria: [task.130.remote-ci-gate-and-image-scan.md](task.130.remote-ci-gate-and-image-scan.md)

## Overview

Stand up a non-bypassable remote gate (Bitbucket Pipelines) mirroring the four-gate chain, plus a Docker build +
image scan, with branch protection.

## Phase-by-Phase Implementation Guide

### Phase 1: Four-gate remote pipeline

**File:** `bitbucket-pipelines.yml` (new) — or re-enable `.github/workflows/ci.yml` if Actions credits arrive.

- Node 22.x image; steps: `npm ci` → `npm run typecheck` → `npm run lint` → `npm run sync-registry -- --check`
  → `npm test` (→ `npm run format:check` once task.129 lands). Reuse the exact npm scripts so there's no drift
  from the local hook.

### Phase 2: Image build + scan

- Add a step: `docker build -t syntact:ci .` (the multi-stage Dockerfile), then run a scanner (Trivy/Grype) on
  the image; fail on high/critical with a justified allowlist for unfixable transitive CVEs.

### Phase 3: Branch protection

- Require the pipeline to pass before merge to the integration branch (`develop`); document the repo-admin
  setting. Keep `.githooks/pre-push` as a fast local pre-flight.

## Key Patterns and References

- `.github/workflows/ci.yml` — the four-gate `verify` job to mirror.
- `.githooks/pre-push` — the local chain (keep in sync via shared npm scripts).
- `Dockerfile` — the multi-stage build to exercise in CI.
- roadmap A1 / R8 — the governance requirement this closes.

## Testing Approach

- A PR triggers the gates + build/scan; a red change fails; the image builds; the scanner flags a seeded CVE.
