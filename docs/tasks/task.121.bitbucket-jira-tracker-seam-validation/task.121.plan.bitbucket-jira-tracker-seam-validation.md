---
id: task.121.plan
title: "Implementation Plan: Bitbucket + Jira tracker-seam validation"
type: plan
task-ref: task.121.bitbucket-jira-tracker-seam-validation.md
---

# Implementation Plan: Bitbucket + Jira tracker-seam validation

> Requirements and success criteria: [task.121.bitbucket-jira-tracker-seam-validation.md](task.121.bitbucket-jira-tracker-seam-validation.md)

## Overview

Ground the Bitbucket + Jira adapter tests in real payloads (recorded cassettes) and add an opt-in live smoke +
dogfood run, so the production tracker path is proven rather than assumed from fakes.

## Phase-by-Phase Implementation Guide

### Phase 1: Capture cassettes

**Files:** new fixture dir under `src/mastra/pipeline/tracker/` (e.g. `fixtures/cassettes/`).

- Trace the tracker path to enumerate calls: `bitbucket-adapter.ts` (createPullRequest, addComment, resolve
  repo) and `jira-adapter.ts` (find/create issue, add comment, list transitions, transition). Cross-check
  against `resolve-tracker.ts` and the sync skills.
- Against a throwaway Bitbucket workspace + Jira project, capture the real HTTP responses (status, headers,
  JSON body) for each call into cassette files.

### Phase 2: Contract tests off cassettes

**Files:** `bitbucket-adapter.spec.ts`, `jira-adapter.spec.ts` (augment).

- Add cases that replay the cassettes as the client's responses and assert (a) the adapter builds the correct
  request (path, method, body/ADF), (b) it parses the real response correctly.
- Where a hand-rolled `fakeClient` shape differs from the cassette, fix the fake (or the adapter if the adapter
  was wrong) — this is the mock-drift reconciliation.

### Phase 3: Opt-in live smoke

**Files:** a script under `scripts/` (mirror the `e2e-live.yml` gating pattern).

- Gated on `RUN_TRACKER_LIVE=1` + a throwaway-namespace `CRED_<REF>_*`. Steps: open a PR, add a DoD comment,
  find + transition an issue, then delete/close everything. Idempotent + self-cleaning.

### Phase 4: Bitbucket+Jira dogfood run

- Stand up a Bitbucket+Jira equivalent of `Gamaroff/syntact-dogfood`; run `npm run dogfood:cycle -- --kind all`
  with `trackerOverride`/`jiraBaseUrl` pointing at it; capture the RunReport + write the report doc.

## Key Patterns and References

- `src/mastra/pipeline/tracker/{bitbucket-adapter,jira-adapter,resolve-tracker}.ts` — the code under test.
- `src/mastra/pipeline/tracker/*.spec.ts` — existing fake-based specs to augment (not delete).
- `.github/workflows/e2e-live.yml` — the opt-in-gating + secret-mapping pattern to mirror.
- `scripts/e2e/dogfood-cycle.ts` — the live-cycle runner.
- The `sync-jira-*` / `sync-github-*` skills — reference for the exact tracker operations.

## Testing Approach

- Cassette-driven contract tests run in CI (no network); live smoke + dogfood are opt-in for the substrate proof.
- Keep the fast fake-based unit specs; cassettes are the drift guard against the real APIs.
