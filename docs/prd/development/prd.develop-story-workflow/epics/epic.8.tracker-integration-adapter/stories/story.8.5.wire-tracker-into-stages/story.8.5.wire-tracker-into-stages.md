---
epic: epic.8.tracker-integration-adapter
epic_number: 8
story_number: 5
title: "Wire adapter calls into stages (non-blocking)"
status: "accepted"
priority: "High"
prd_source: "prd.develop-story-workflow.md (relative Story 3.5)"
story_type: "backend / integration wiring"
risk_level: "medium"
estimated_effort_hours: 8
created: 2026-06-08
updated: 2026-06-08
completed_date: 2026-06-08
pr_number: 85
dependencies:
  - "story.8.1.tracker-adapter-interface (TrackerAdapter interface, resolveTracker(), noTrackerAdapter, TrackerAdapterFactory, TrackerContext)"
  - "story.8.2.github-tracker-adapter (githubTrackerFactory + shared with-retry.ts)"
  - "story.8.3.jira-tracker-adapter (jiraTrackerFactory)"
  - "story.8.4.bitbucket-tracker-adapter (bitbucketTrackerFactory)"
  - "story.6.4.credential-resolver (trackerToken published on requestContext by resolve-credentials-step)"
  - "epic.6.workspace-provisioning-multi-repo-isolation (repoOwner/repoName/repoUrl state)"
github_issue: 80
---

# Story 8.5: Wire adapter calls into stages (non-blocking)

| Field | Value |
|-------|-------|
| GitHub Issue | [#80](https://github.com/Gamaroff/syntact/issues/80) |
| Parent Epic | [#44](https://github.com/Gamaroff/syntact/issues/44) |
| Depends on | Stories 8.1–8.4 (adapter + three provider factories), Story 6.4 (trackerToken seam) |

## Status

Accepted

**Review**: ✅ Critical/Important recommendations from `story.8.5.review.1.wire-tracker-into-stages.md` implemented 2026-06-08 — see review report for details.

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

**QA Report**: `story.8.5.qa.1.wire-tracker-into-stages.md`
**Gate File**: `story.8.5.gate.1.wire-tracker-into-stages.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 100/100

All Definition of Done criteria have been verified:

✅ **Acceptance Criteria:** 7/7 met (IV1–IV4 each mapped to a dedicated test)
✅ **Unit Tests:** 176/176 specs pass (11 new co-located `node:test` tests); `tsc --noEmit` exit 0
✅ **PR:** #85 → `feature/epic.8.tracker-integration-adapter` (open, QA-approved)
✅ **Documentation:** Dev Agent Record + Change Log complete (external docs N/A — additive internal seam)
✅ **Security:** PASS — live token confined to `requestContext` (NFR8); never logged or snapshotted
✅ **Compliance:** N/A — no user-facing/PII/payment surface
✅ **AC6 invariants:** `src/mastra/index.ts` and `package.json` unchanged

**Detailed Verification Log:** See `story.8.5.dod.1.wire-tracker-into-stages.md`.

**Story marked as ACCEPTED on:** 2026-06-08

## Story

**As a** workflow author,
**I want** each pipeline stage's tracker side-effects routed through the adapter,
**so that** the pipeline signals progress to the tracker yet proceeds on any tracker error.

## Acceptance Criteria

Transcribed from epic 8 §"Story 8.5" (the epic states one compound Given/When/Then; it is split into discrete, testable criteria here without changing meaning) [Source: docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/epic.8.tracker-integration-adapter.md#story-85].

1. **A single resolution seam publishes the adapter once per run.** A deterministic Phase-resolution step calls `resolveTracker()` exactly once — building its `TrackerContext` from state (`repoUrl`, `repoOwner`, `repoName`, `jiraBaseUrl`, `trackerOverride`, `credentialsRef`) plus the `trackerToken` already published on `requestContext` by the Story 6.4 `resolve-credentials-step` — and stashes the resolved `TrackerAdapter` on `requestContext` (`requestContext.set('trackerAdapter', adapter)`), mirroring how `gitCredential` / `trackerToken` / `sandbox` are published. The three real provider factories (`githubTrackerFactory`, `jiraTrackerFactory`, `bitbucketTrackerFactory` from 8.2–8.4) are passed in via the `factories` map so detection resolves to a real adapter; a missing factory / token / provider still yields `noTrackerAdapter` (Story 8.1 contract) [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:54-58 (requestContext.set('trackerToken', …)); src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts:47 (requestContext.set('sandbox', …)); story.8.1 §API/Interface Specification (resolveTracker factories map + noTrackerAdapter fallback)].
2. **Every stage tracker side-effect is invoked through the adapter — never a raw provider SDK/REST call from stage code.** The five side-effect purposes the epic enumerates — **start signal, status transition, PR open, PR comment, issue close** — are each routed through one of the adapter methods (`signalStart`, `transitionStatus`, `openPR`, `postPRComment`, `closeIssue`) via the non-blocking stage-hook helpers this story ships (Task 2). No stage imports `octokit` / `jira` / Bitbucket `fetch` directly [Source: epic.8 §"Story 8.5" ("When a stage performs a tracker side-effect … Then it is invoked through the adapter"); adr.0001 invariant 2 ("Consequential side-effects are performed only by deterministic step code")].
3. **The pipeline proceeds on any tracker error (non-blocking — FR16 / NFR2).** Each stage-hook helper is wrapped so a thrown/rejected adapter call **logs and returns** without propagating — the hook never bubbles an exception into the stage's control flow, so a stage's `ok`/blocking outcome is decided by its own work, never by a tracker failure. (The provider adapters themselves are already non-blocking per 8.2–8.4; the hook is a second, stage-side guard so even a `noTrackerAdapter` or a programming error cannot halt a stage.) [Source: epic.8 §"Story 8.5" ("the pipeline proceeds on any tracker error (non-blocking — FR16 / NFR2)"); epic.8 §Risk Mitigation (FR16 / NFR2)].
4. **Each stage calls its tracker side-effect exactly once and relies on the adapter's idempotency (ADR 0001) for resume safety — the stage does NOT wrap the adapter in its own verify/retry.** Each hook performs a single adapter call; it contains no read-before-write, no poll-then-retry, and no duplicate-suppression of its own — that ownership lives entirely in the adapter (Story 8.1 contract / ADR 0001 invariant 4) [Source: epic.8 §"Story 8.5" ("each stage calls its tracker side-effect exactly once and relies on the adapter's idempotency … the stage does not wrap the adapter in its own verify/retry"); adr.0001 invariant 4 ("the adapter … owns any verify-then-retry loop")].
5. **A stage re-entered after its side-effect already landed converges to a no-op rather than re-firing.** Because the hook calls the adapter exactly once and the adapter's mutating methods are idempotent (marker-keyed comment upsert, no-op-when-already-in-target transition, set-same-option board move), a kill-and-resume that re-enters a stage whose tracker side-effect already landed produces **no duplicate comment / transition / board move** [Source: epic.8 §"Story 8.5" Integration Verification ("a kill-and-resume that re-enters a stage whose tracker side-effect already landed produces no duplicate comment / transition / board move"); adr.0001 invariant 4].
6. **Existing workflows are unaffected and the resolution step is purely additive.** This story adds the resolution step + hook helpers (+ their factory registration) under the existing develop-story tree; it does not rewrite the `weatherAgent` / `weather-tool` / composite-store composition, and it does not register anything new into `src/mastra/index.ts` (the develop-story workflow is not yet assembled — that is the Workflow Foundation / Control-Flow epics' job). `./node_modules/.bin/tsc --noEmit` is clean [Source: epic.8 §"Story 8.5" Integration Verification ("existing workflows are unaffected; tsc --noEmit is clean"); epic.8 §Enhancement Details ("purely additive to src/mastra/index.ts"); src/mastra/index.ts (composition root — weatherAgent only); grep: no `createWorkflow`/`developStoryWorkflow` assembly exists yet].
7. **An end-to-end run with tracker credentials absent completes successfully.** When `resolveTrackerToken` returns `null` (no tracker token in the run's secrets), the resolution step publishes `noTrackerAdapter`, every stage-hook becomes a logged no-op, and a representative stage sequence driven over the resolved adapter completes without throwing — proving a tracker-less run is a first-class success path [Source: epic.8 §"Story 8.5" Integration Verification ("an end-to-end run with tracker credentials absent completes successfully"); story.8.1 AC7 (noTrackerAdapter fallback on null token)].

**Integration Verification:**

- **IV1 (credentials-absent e2e):** With `resolveSecret` returning `undefined` for `'tracker-token'`, the resolution step publishes `noTrackerAdapter`; a scripted sequence calling every hook (`signalStart` → `transitionStatus` → `openPR` → `postPRComment` → `closeIssue`) completes and returns, never throwing (AC7).
- **IV2 (non-blocking under a failing adapter):** Inject a `TrackerAdapter` whose every method rejects; each hook **logs and returns** (the scripted stage sequence still reaches its end), proving a tracker failure never halts a stage (AC3 / FR16).
- **IV3 (resume re-entry is a no-op):** Drive the hook sequence **twice** against a recording fake adapter that itself applies ADR-0001 idempotency (upsert comment / no-op transition); assert the second pass produces **zero** new comments / transitions / board moves — the stage re-fires the call but the adapter converges (AC4 / AC5).
- **IV4 (exactly-once + adapter-routed):** Assert each hook invokes its adapter method **exactly once** per call and that **no hook performs its own verify/retry** (the fake records one call per hook invocation, no read-before-write) (AC4); `./node_modules/.bin/tsc --noEmit` is clean and `git status src/mastra/index.ts` shows no change (AC6).

**Rollback:** purely additive — the resolution step + hook helpers + their specs only; nothing is registered into `src/mastra/index.ts`. `resolveTracker()` still defaults to `noTrackerAdapter` when factories are absent (Story 8.1 contract), so reverting this story simply removes the seam and leaves the providers (8.2–8.4) un-wired but intact [Source: epic.8 §"Rollback Plan"; story.8.1 AC7].

## Tasks / Subtasks

> Detailed implementation guide: [story.8.5.plan.wire-tracker-into-stages.md](story.8.5.plan.wire-tracker-into-stages.md)

- [x] **Task 1: Add the `resolve-tracker-step` — resolve the adapter once, publish to `requestContext`** (AC: 1, 6, 7; IV1)
  - [x] Create `src/mastra/workflows/develop-story/steps/resolve-tracker-step.ts` as a deterministic `createStep` (no agent), mirroring `resolve-credentials-step.ts`'s shape (`inputSchema` = `developStoryInputSchema`, `stateSchema` = `developStoryStateSchema`, a `{ ok: true }` output) [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:36-43]
  - [x] In `execute`, assemble the detection inputs from `inputData`/`state` and call `resolveTracker({ repoUrl, repoHost, jiraBaseUrl, trackerOverride, credentialsRef, resolveSecret, factories })` passing the **real provider factories** map (`{ github: githubTrackerFactory, jira: jiraTrackerFactory, bitbucket: bitbucketTrackerFactory }`) so detection resolves to a real adapter. (`resolveTracker` resolves the token internally via the injected `resolveSecret` — the canonical single source — so the step does not separately read `trackerToken`.) [Source: story.8.1 §API/Interface Specification (resolveTracker args + factories seam); src/mastra/tools/develop-story/tracker/resolve-tracker.ts:116-144]
  - [x] `requestContext.set('trackerAdapter', adapter)` — ephemeral, never snapshotted. Return `{ ok: true }`. The step **never blocks**: a defensive `try/catch` in `publishTrackerAdapter` resolves any unexpected throw to `noTrackerAdapter` (FR16) [Source: src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts:47; epic.8 §Risk Mitigation (FR16)]
  - [x] Keep `resolveSecret` imported from `../../../tools/develop-story/auth/secret-backend` exactly as `resolve-credentials-step` does (workflow-layer real backend import) [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:5]
  - [x] **Deviation (forced by the test runner):** the publish logic was extracted into a type-strip-safe helper `src/mastra/tools/develop-story/tracker/publish-tracker-adapter.ts` so it is unit-testable. `resolve-tracker-step.ts` imports `@mastra/core/workflows` + the real provider factories (octokit / jira.js), **none of which load under `node --experimental-strip-types`** — which is exactly why every existing `createStep` step carries no co-located spec. The step is a thin wrapper delegating to the helper; IV1/AC1/AC7 coverage lives in `publish-tracker-adapter.spec.ts`.
- [x] **Task 2: Ship the non-blocking stage-hook helpers (`tracker-hooks.ts`)** (AC: 2, 3, 4; IV2, IV4)
  - [x] Create `src/mastra/tools/develop-story/tracker/tracker-hooks.ts` exporting one helper per side-effect purpose: `signalStartHook`, `transitionStatusHook`, `openPRHook`, `postPRCommentHook`, `closeIssueHook`. Each takes the resolved `TrackerAdapter` (+ optional logger) and the method's args, calls the adapter method **exactly once**, and is wrapped in a `nonBlocking` guard so a rejection logs-and-returns (FR16) [Source: epic.8 §"Story 8.5"; story.8.2.plan §Task 1 (nonBlocking guard contract)]
  - [x] The **comment hook supplies a stable per-purpose marker.** `postPRCommentHook` forwards a stable `TRACKER_MARKERS` constant (e.g. `<!-- tracker:pr-opened -->`) so the adapter's marker-keyed upsert converges on re-entry. `signalStart`/`openPR`/`closeIssue` take **no** marker param [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts (MarkerComment + per-method args); adr.0001 invariant 4]
  - [x] **No verify/retry in the hook.** Each hook is a single adapter call + the `nonBlocking` wrap — no read-before-write, no poll, no de-dup. IV4 asserts the fake records exactly one call per hook and zero other method calls [Source: epic.8 §"Story 8.5" AC; adr.0001 invariant 4]
  - [x] Add a `resolveTrackerAdapter(requestContext): TrackerAdapter` reader helper returning the published `trackerAdapter` or `noTrackerAdapter` when absent [Source: src/mastra/tools/develop-story/repo-root.ts; story.8.1 §Task 3 (noTrackerAdapter)]
  - [x] Keep `tracker-hooks.ts` relative-import-free at runtime apart from `./with-retry.ts` (`nonBlocking`), a value import of `noTrackerAdapter` from `./resolve-tracker.ts`, and `import type` of the 8.1 interface — so its co-located spec runs under `node --experimental-strip-types --test`. (Value sibling imports carry the `.ts` extension, matching `github-adapter.ts` → `./with-retry.ts`.) [Source: src/mastra/tools/develop-story/tracker/resolve-tracker.ts:12-15; story.8.4 §Technical Constraints]
- [x] **Task 3: Document the per-stage call-site contract (the Epic 10 hand-off)** (AC: 2, 4)
  - [x] The plan file (`story.8.5.plan...` Task 3) and the story Dev Notes "Per-stage call-site contract" table map each enumerated side-effect to its owning stage (create-branch/work-start → `signalStartHook` + `transitionStatusHook`; PR-open → `openPRHook` → `postPRCommentHook`; finalise → `transitionStatusHook` + `closeIssueHook`), each called once after the stage's own work, never inside a retry loop [Source: epic.8 §"Story 8.5"; epic.8 §Existing System Context]
  - [x] The Project Structure Note in Dev Notes states the consequential stages are assembled by global Epic 10/12 and do not exist yet; 8.5 ships the resolution step + hook seam + the call-site contract [Source: grep — only Phase-1 steps exist; epic.8 §Existing System Context]
- [x] **Task 4: Co-located unit tests (`node:test`)** (AC: 1–7; IV1–IV4)
  - [x] `src/mastra/tools/develop-story/tracker/tracker-hooks.spec.ts` drives each hook against a **recording fake `TrackerAdapter`**: exactly-one-call-per-hook + zero other calls (IV4); forced-rejection adapter → each hook logs-and-returns (IV2); twice-driven idempotent upsert fake → zero net new effects on the second pass (IV3); `noTrackerAdapter` fallback when `requestContext` lacks `trackerAdapter` (AC7) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:1-39; story.8.4 Task 7]
  - [x] `src/mastra/tools/develop-story/tracker/publish-tracker-adapter.spec.ts` drives the step's pure publish core with a stubbed `requestContext` (records `set`) + stub `resolveSecret` + fake `github` factory: token present → publishes a `provider: 'github'` adapter; token `undefined` → publishes `noTrackerAdapter` and returns `{ ok: true }` (IV1); asserts `set` (not `setState`) is used (NFR8). *(Replaces the planned `resolve-tracker-step.spec.ts`, which cannot run — see Task 1 deviation.)* [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts; story.8.1 §Testing]
  - [x] Import units under test with the `.ts` extension per the type-stripping convention [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3]
- [x] **Task 5: Verification** (AC: 6; IV4)
  - [x] Ran `npm test` → **176/176 specs green** (incl. the new hook + publish suites) and `./node_modules/.bin/tsc --noEmit` → **exit 0**; `git status src/mastra/index.ts` and `git diff --stat package.json` show **no change** (AC6 / IV4) [Source: epic.8 §"Story 8.5" Integration Verification; package.json test script]

## Dev Notes

### Previous Story Insights

This is the **terminal story of Epic 8** — it consumes the seam (8.1) and all three provider factories (8.2 GitHub, 8.3 Jira, 8.4 Bitbucket). Carry-forward facts from those drafts:

- **`resolveTracker()` is the single entry point; do not re-implement detection or token resolution.** Story 8.1 ships `resolveTracker({ repoUrl, repoHost?, jiraBaseUrl?, trackerOverride?, credentialsRef, resolveSecret, factories?, logger? })` which already calls `detectProvider` + `resolveTrackerToken` and falls back to `noTrackerAdapter` on `'none'` / null-token / missing-factory. 8.5 only **supplies the `factories` map** (the three real factories) and **publishes** the result [Source: story.8.1.tracker-adapter-interface.md §API/Interface Specification + §Task 4].
- **The three factories are the only new imports.** `githubTrackerFactory` (8.2), `jiraTrackerFactory` (8.3), `bitbucketTrackerFactory` (8.4) are each `TrackerAdapterFactory` (`(ctx: TrackerContext) => TrackerAdapter`). They are the modules that perform real `octokit` / Jira-REST / Bitbucket-`fetch` IO; 8.5 wires them into the `factories` map and otherwise stays IO-free [Source: story.8.2 Task 6 / story.8.3 Task 7 / story.8.4 Task 6 (factory registration); story.8.1 §API/Interface Specification (TrackerAdapterFactory)].
- **Marker tokens are caller-supplied on the comment methods only.** 8.2–8.4 implement marker-keyed *upsert*; the **marker string** is supplied by the caller via `MarkerComment = { marker; body }` — but **only `postPRComment`/`postIssueComment`** take a `MarkerComment`. `signalStart`/`openPR`/`closeIssue` take no marker param, so their markers (if any) are owned inside the provider adapter, not the hook. 8.5's comment hook supplies the stable per-purpose marker constant so the upsert converges on resume [Source: src/mastra/tools/develop-story/tracker/tracker-adapter.ts (MarkerComment `{ marker; body }` + per-method args); adr.0001 invariant 4].
- **`with-retry.ts` already exists by the time 8.5 lands.** One of 8.2/8.3/8.4 created `src/mastra/tools/develop-story/tracker/with-retry.ts` (`withRetry` + `nonBlocking`). 8.5's hooks **reuse `nonBlocking`** — do not fork a copy [Source: story.8.2.plan §Task 1; story.8.4 Task 1 (shared with-retry coordination)].
- **`requestContext` is the established ephemeral publish channel.** Phase-1 steps already publish run-scoped resolved resources to `requestContext` and never to `state` (NFR8): `gitCredential` + `trackerToken` (resolve-credentials), `sandbox` (bind-sandbox). 8.5 publishes `trackerAdapter` the same way — the adapter holds a live token and must NOT be snapshotted [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:54-58; src/mastra/workflows/develop-story/steps/bind-sandbox-step.ts:47].

### Data Models / State & Inputs

This story **reads** existing state/inputs and publishes one ephemeral `requestContext` value; it adds **no** `state` schema field (the adapter carries a live token — `requestContext` only, never snapshotted) [Source: src/mastra/workflows/develop-story/state.ts:5-50 (NFR8 — only references persisted)]:

- Detection + context inputs all already exist on the schemas: `repoUrl`, `repoHost`, `repoOwner`, `repoName`, `baseBranch`, `credentialsRef` (state) and `jiraBaseUrl`, `trackerOverride` (input) [Source: src/mastra/workflows/develop-story/state.ts:6-17; src/mastra/workflows/develop-story/input-schema.ts:22-33].
- `trackerToken` is **already** on `requestContext` after `resolve-credentials-step` (Story 6.4) — 8.5's resolution step reads it rather than re-resolving (single token resolution per run). If absent, `resolveTracker`'s own `resolveTrackerToken` call still yields `null` → `noTrackerAdapter` [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:54-58; src/mastra/tools/develop-story/tracker/creds.ts:17-25].
- **`TrackerContext`** (introduced minimal in 8.1: `{ token; repoOwner?; repoName?; jiraBaseUrl?; logger? }`) is assembled by the resolution step from state + the published token; 8.2 may have widened it (e.g. `projectBoardNumber` from the clone's `project.yml`) — read whatever fields the merged 8.2 left and pass them through [Source: story.8.1.plan Task 1 (TrackerContext); story.8.2 §Data Models (possible widening)].

### API / Interface Specification

**Resolution step — publish-the-adapter (AC1):**

```ts
// src/mastra/workflows/develop-story/steps/resolve-tracker-step.ts  (deterministic, no agent)
execute: async ({ inputData, state, setState, requestContext }) => {
  const credentialsRef = inputData?.credentialsRef ?? state?.credentialsRef;
  const trackerToken = requestContext.get('trackerToken') as string | undefined; // from 6.4 step
  const adapter = resolveTracker({
    repoUrl: state?.repoUrl ?? inputData!.repoUrl,
    repoHost: state?.repoHost ?? inputData?.repoHost,
    jiraBaseUrl: inputData?.jiraBaseUrl,
    trackerOverride: inputData?.trackerOverride,
    credentialsRef: credentialsRef ?? '',
    resolveSecret,                              // real backend (workflow layer)
    factories: { github: githubTrackerFactory, jira: jiraTrackerFactory, bitbucket: bitbucketTrackerFactory },
    logger: /* injected pino or undefined */,
  });
  requestContext.set('trackerAdapter', adapter); // ephemeral — NEVER setState (live token)
  return { ok: true as const };
};
```

> `resolveTracker` already resolves the token internally via `resolveTrackerToken` — passing `trackerToken` from `requestContext` is an optimisation/parity, not a second source of truth; the canonical contract is "the resolution step calls `resolveTracker` once and publishes the result". Final arg names follow whatever 8.1 shipped — verify against the merged `resolve-tracker.ts` [Source: story.8.1 §Task 4; src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:54-58].

**Stage-hook helpers — the exactly-once, non-blocking seam (AC2–4):**

```ts
// src/mastra/tools/develop-story/tracker/tracker-hooks.ts
import { nonBlocking } from './with-retry';
import { noTrackerAdapter } from './resolve-tracker';      // value import (type-strip-safe)
import type { TrackerAdapter, PullRequestRef } from './tracker-adapter';

// Markers are passed ONLY to the comment methods (postPRComment / postIssueComment).
// `prOpened` is supplied by postPRCommentHook below; `workStarted`/`finalised` are the
// canonical tokens the provider adapter (8.2–8.4) uses for its own signalStart/closeIssue
// comments — they are NOT consumed by the no-marker hooks (signalStart/openPR/closeIssue).
const MARKERS = {
  workStarted: '<!-- tracker:work-started -->',
  prOpened:    '<!-- tracker:pr-opened -->',
  finalised:   '<!-- tracker:finalised -->',
} as const;

/** Each hook: ONE adapter call, wrapped non-blocking. No read-before-write, no retry — the adapter owns that. */
export const signalStartHook = (a: TrackerAdapter, log, args: { issueRef: string }) =>
  nonBlocking(() => a.signalStart(args), log, { op: 'signalStart' }, undefined);

export const transitionStatusHook = (a: TrackerAdapter, log, args: { issueRef: string; candidates: readonly string[] }) =>
  nonBlocking(() => a.transitionStatus(args), log, { op: 'transitionStatus' }, undefined);

export const openPRHook = (a: TrackerAdapter, log, args: { head: string; base: string; title: string; body: string }) =>
  nonBlocking(() => a.openPR(args), log, { op: 'openPR' }, { url: '' } as PullRequestRef);

export const postPRCommentHook = (a: TrackerAdapter, log, args: { pr: PullRequestRef; marker: string; body: string }) =>
  nonBlocking(() => a.postPRComment(args), log, { op: 'postPRComment' }, undefined);

export const closeIssueHook = (a: TrackerAdapter, log, args: { issueRef: string }) =>
  nonBlocking(() => a.closeIssue(args), log, { op: 'closeIssue' }, undefined);

export const resolveTrackerAdapter = (rc): TrackerAdapter =>
  (rc?.get('trackerAdapter') as TrackerAdapter | undefined) ?? noTrackerAdapter;
```

> Signatures are indicative — match the exact `TrackerAdapter` method args from the merged 8.1 `tracker-adapter.ts`. The invariant the spec verifies: **one adapter call per hook, wrapped in `nonBlocking`, no extra reads** [Source: story.8.1 §API/Interface Specification (method args); story.8.2.plan §Task 1 (nonBlocking signature: `(fn, log, ctx, fallback)`)].

**Per-stage call-site contract (the Epic 10 hand-off — AC2):**

| Pipeline stage (assembled by Epic 10/12) | Side-effect purpose | Hook called once after the stage's own work succeeds |
| --- | --- | --- |
| create-branch / work-start | start signal + status → in-progress | `signalStartHook`, `transitionStatusHook({ candidates: ['In Progress', 'In Development'] })` |
| PR-open | PR open + PR comment | `openPRHook` → `postPRCommentHook({ marker: MARKERS.prOpened })` (+ optional `transitionStatus` to review candidates) |
| finalise / close | status → done + issue close | `transitionStatusHook({ candidates: ['Done', 'Closed', 'Resolved'] })`, `closeIssueHook` |

### File Locations

New files (co-located in the existing `tracker/` dir and the develop-story `steps/` dir) [Source: src/mastra/tools/develop-story/tracker/ listing; src/mastra/workflows/develop-story/steps/ listing; docs/architecture/concepts/source-tree.md]:

| File | Purpose |
| --- | --- |
| `src/mastra/workflows/develop-story/steps/resolve-tracker-step.ts` | deterministic step: builds `TrackerContext`, calls `resolveTracker()` once with the three real factories, publishes `trackerAdapter` to `requestContext` |
| `src/mastra/tools/develop-story/tracker/tracker-hooks.ts` | the five non-blocking, exactly-once stage-hook helpers + `resolveTrackerAdapter(requestContext)` reader (the seam stages call; relative-import-free apart from `./with-retry`, a value import of `noTrackerAdapter` from `./resolve-tracker`, and `import type`) |
| `src/mastra/workflows/develop-story/steps/resolve-tracker-step.spec.ts` | co-located `node:test` — stub `requestContext` + stub `resolveSecret` + fake factory |
| `src/mastra/tools/develop-story/tracker/tracker-hooks.spec.ts` | co-located `node:test` — recording fake `TrackerAdapter` |

**No `package.json` edit** — the three provider deps (`octokit`, Jira client) were added by 8.2/8.3; 8.5 adds no new dependency. **No `src/mastra/index.ts` edit** — the develop-story workflow is not assembled here (AC6) [Source: epic.8 §"Story 8.5" Integration Verification; docs/architecture/concepts/coding-standards.md#registration].

Naming: lower-`kebab-case` files; exported symbols `camelCase`; types/interfaces `PascalCase` [Source: docs/architecture/concepts/coding-standards.md#naming].

### Testing

- **Framework:** Node's native `node:test` + `node:assert/strict` — **not** Jest/Vitest. Co-located `*.spec.ts`; run via `npm test` (`node --experimental-strip-types --test "src/**/*.spec.ts"`) [Source: package.json test script; src/mastra/tools/develop-story/tracker/creds.spec.ts:1-3].
- **No external IO in this story's tests.** The hooks take an **injected `TrackerAdapter`** (a hand-written recording fake); the resolution-step spec injects a stub `requestContext` (records `set`/`get`), a stub `resolveSecret`, and a fake factory. No network, no real provider SDK, no token. `tracker-hooks.ts` performs no real IO; the resolution step's only "IO" is `resolveTracker` (pure selector) [Source: src/mastra/tools/develop-story/tracker/creds.spec.ts:3-9; story.8.1 §Testing].
- **Coverage targets (one per IV / key AC):** exactly-one-call-per-hook + no verify/retry (IV4 / AC4); forced-rejection adapter → every hook logs-and-returns (IV2 / AC3); twice-driven idempotent fake → zero net new effects on second pass (IV3 / AC5); `noTrackerAdapter` fallback when `requestContext` lacks `trackerAdapter` (AC7); resolution step publishes real adapter when token+factory present and `noTrackerAdapter` when token absent (IV1 / AC1). The provider-internal behaviour (octokit/Jira/Bitbucket) is 8.2–8.4's coverage, not retested here.

### Manual Testing Steps

This story ships **library + workflow-step code only** — no running-app surface, no UI, and (deliberately) no assembled workflow (`src/mastra/index.ts` untouched, AC6). Manual verification is the build/test gate, not an app walkthrough.

**Prerequisites**:
- `npm install` (no new dependency added by this story).
- Stories 8.1–8.4 merged (the `TrackerAdapter` interface, `resolveTracker`, `noTrackerAdapter`, `with-retry.ts`, and the three provider factories are present).

**Verification Steps**:
- **AC1–7 / IV1–IV3**: run `npm test` → the new `tracker-hooks` + `resolve-tracker-step` suites pass (exactly-once, non-blocking-under-failure, no-op-on-re-entry, credentials-absent publishes `noTrackerAdapter`).
- **AC6 / IV4**: run `./node_modules/.bin/tsc --noEmit` → exit 0; `git status src/mastra/index.ts` → no change; `git diff --stat package.json` → no change.

**Edge Cases / Key Risks**:
- A **resumed run** re-entering a stage whose `postPRComment` already landed must produce **no second comment** — the hook re-fires the single call, but the adapter's marker upsert edits-in-place. Assert the twice-driven idempotent fake records exactly one create across two passes.
- A **failing tracker** (every adapter method rejects) must leave each stage's outcome unaffected — the hook logs-and-returns; the scripted sequence still reaches its end (the regression to guard: a tracker throw escaping into stage control flow).
- The **credentials-absent** path must publish `noTrackerAdapter` (not crash) and every hook must be a logged no-op — the first-class tracker-less success path (AC7).
- The published `trackerAdapter` must **never** reach `setState`/the snapshot (it holds a live token) — assert the resolution-step spec calls `requestContext.set`, not `setState`, for the adapter.

### Rollback Plan

- **What to revert:** the new files — `steps/resolve-tracker-step.ts` (+ spec) and `tracker/tracker-hooks.ts` (+ spec). Nothing else.
- **Revert steps:** revert the PR (delete the new files). No migration, no config, no dependency, no constructor/`index.ts` edit to undo.
- **Impact of rollback:** none on existing behaviour — the develop-story workflow is not assembled, so nothing calls these yet. The providers (8.2–8.4) remain on disk un-wired; `resolveTracker()` still returns `noTrackerAdapter` when no factory map is supplied (Story 8.1 contract). The `weatherAgent` composition is unaffected.
- **Rollback complexity:** Simple (revert PR). Purely additive — no shared state touched [Source: epic.8 §"Rollback Plan"].

### Technical Constraints

- **Non-blocking is non-negotiable (FR16 / NFR2).** Every hook routes through the shared `nonBlocking` guard; a tracker error must never propagate into a stage's control flow. The stage's `{ ok }`/blocking outcome is decided by its own work only [Source: epic.8 §Risk Mitigation (FR16 / NFR2); story.8.2.plan §Task 1 (nonBlocking)].
- **Single-owned, exactly-once side-effects (ADR 0001 invariant 4).** Each hook calls the adapter once; the adapter owns idempotency + verify-then-retry. The stage must **not** add its own read-before-write or retry loop around the hook [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 4)].
- **ADR 0001 invariant 2 — never agent-callable.** The adapter and these hooks are deterministic step code; they are **never** given to an agent as agent-callable tools. No `createTool` wrapper ships in 8.5 for tracker side-effects [Source: docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md#decision (invariant 2)].
- **NFR8 — only references are snapshotted.** The resolved `trackerAdapter` (holding a live token) goes to `requestContext` only, never to `state`/`setState` — mirroring `gitCredential`/`trackerToken`/`sandbox` [Source: src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:54-58; src/mastra/workflows/develop-story/state.ts:5 (NFR8 comment)].
- **TypeScript:** strict ES2022, `moduleResolution: bundler` → **no file extensions on relative imports** in source; `noEmit` (tsc is the type-check gate). ESM, named exports only; no default exports, no CommonJS [Source: tsconfig.json; docs/architecture/concepts/coding-standards.md#modules--imports].
- **Type-stripping discipline (hooks module).** `tracker-hooks.ts` stays relative-import-free at runtime apart from `import { nonBlocking } from './with-retry'` (a sibling import-free module), `import { noTrackerAdapter } from './resolve-tracker'` (the `resolveTrackerAdapter` fallback — `./resolve-tracker` type-strips cleanly, importing only `./creds.ts` + type-only `./tracker-adapter`), and `import type` of the 8.1 interface — so `node --experimental-strip-types --test` resolves its co-located spec without any provider runtime [Source: src/mastra/tools/develop-story/tracker/resolve-tracker.ts:6-21; story.8.4 §Technical Constraints].
- **`@mastra/core` workflow API.** The resolution step uses `createStep({ id, description, inputSchema, outputSchema, stateSchema, execute })` — verify the shape against the pinned `@mastra/core ^1.38.0` (mirror `resolve-credentials-step.ts`), do not rely on the API from memory [Source: docs/architecture/concepts/coding-standards.md#workflows + #patterns-to-avoid; src/mastra/workflows/develop-story/steps/resolve-credentials-step.ts:36-43].

### Project Structure Note — scope boundary with global Epic 10 / 12

The epic's own wording places the **pipeline-stage assembly** in *global Epic 10 (Control Flow & Loops)*: *"its calls are wired into the pipeline stages (global Epic 10)."* Today `src/mastra/workflows/develop-story/` contains **only the Phase-1 provisioning steps** (`parse-repo-url`, `provision`, `bind-sandbox`, `resolve-credentials`, `rematerialize-gate`) — there is **no assembled `developStoryWorkflow`** and **no create-branch / develop / PR / QA / finalise stage** yet (confirmed: `grep` finds no `createWorkflow`/`developStoryWorkflow`).

Resolution adopted here (consistent with the epic's Story Flow, which makes 8.5 depend only on 8.1–8.4, never on Epic 10): **8.5 ships the adapter-side wiring seam** — the `resolve-tracker-step` (publishes the adapter) + the five non-blocking, exactly-once stage-hook helpers + the `resolveTrackerAdapter(requestContext)` reader — and **documents the per-stage call-site contract** (Task 3 table) that the Workflow Foundation / Control-Flow epics consume when they assemble the concrete stages. This keeps 8.5 buildable and fully tested **now** (against scripted stage sequences) without inventing stages that belong to another epic. The terminal epic IV ("end-to-end run with tracker credentials absent completes") is verified here as a **scripted hook sequence** over `noTrackerAdapter`; the *true* in-workflow e2e re-runs once Epic 10 assembles the graph [Source: epic.8 §Existing System Context ("global Epic 10"); epic.8 §Story Flow (8.2/8.3/8.4 → 8.5); grep — no workflow assembly exists].

### Flow

```yaml
title: Story 8.5 — resolve-and-publish tracker adapter + non-blocking stage hooks
type: sequenceDiagram
assumptions: >
  The resolve-tracker-step runs once after resolve-credentials-step (which already published
  trackerToken on requestContext). It calls resolveTracker once with the three real provider
  factories and publishes the adapter to requestContext. Each later pipeline stage (assembled by
  Epic 10/12) reads the adapter via resolveTrackerAdapter and calls exactly one hook after its own
  work; every hook wraps a single adapter call in nonBlocking, so a tracker error logs-and-returns
  and the stage proceeds. Idempotency lives in the adapter (ADR 0001 invariant 4), so a resumed
  stage re-fires its single call and the adapter converges (no duplicate).
```

```mermaid
sequenceDiagram
    participant RC as resolve-credentials-step (6.4)
    participant RT as resolve-tracker-step (8.5)
    participant Ctx as requestContext (ephemeral)
    participant Stage as Pipeline stage (Epic 10/12)
    participant Hook as tracker-hook (8.5, non-blocking)
    participant Ad as TrackerAdapter (8.2–8.4 / noTracker)

    RC->>Ctx: set('trackerToken', token?)
    RT->>RT: resolveTracker({ …state, factories, resolveSecret })
    RT->>Ctx: set('trackerAdapter', adapter)
    Note over RT: token/factory absent ⇒ noTrackerAdapter (still ok:true)

    Stage->>Ctx: resolveTrackerAdapter(get('trackerAdapter'))
    Stage->>Hook: signalStartHook / openPRHook / closeIssueHook (once, after own work)
    Hook->>Ad: <one adapter method> (wrapped nonBlocking)
    alt adapter rejects / noTracker
        Hook-->>Stage: log + return fallback (pipeline proceeds — FR16)
    else success
        Ad-->>Hook: applied (idempotent on re-entry — ADR 0001)
        Hook-->>Stage: return
    end
```

**Architectural assumptions:** the resolution step is the **single owner** of adapter construction (one `resolveTracker` call per run, published to `requestContext`); each stage hook is the **single, exactly-once** seam routing a side-effect through the adapter, wrapped non-blocking so a tracker failure logs-and-continues. Idempotency is the adapter's responsibility (8.1 contract / ADR 0001 invariant 4), so a resumed stage re-fires its one call and the adapter converges rather than duplicating — no stage-side verify/retry.

## Change Log

| Date | Version | Description | Author |
|------|---------|-------------|--------|
| 2026-06-08 | 1.0 | Initial draft created by Scrum Master | SM Agent |
| 2026-06-08 | 1.1 | Review 1 fixes applied: corrected marker-ownership narrative (markers only on `postPRComment`/`postIssueComment`), fixed type-strip import constraint to permit `noTrackerAdapter` from `./resolve-tracker`, refreshed stale source line anchors | Review-Story |
| 2026-06-08 | 1.2 | Review passed (8/10, READY) — status promoted Draft → Ready for Development | Review-Story |
| 2026-06-08 | 1.3 | Implemented: `publish-tracker-adapter.ts` (testable core) + `resolve-tracker-step.ts` (thin createStep wrapper) + `tracker-hooks.ts` (5 non-blocking hooks + `resolveTrackerAdapter` reader) + 2 co-located specs. 176/176 tests green, tsc clean, `index.ts`/`package.json` untouched. Status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

claude-opus-4-8 (develop-story pipeline, Step 3)

### Debug Log References

- `npm test` → 176 tests, 176 pass, 0 fail (incl. 11 new tests across the two new specs).
- `./node_modules/.bin/tsc --noEmit` → exit 0.
- `git status src/mastra/index.ts` + `git diff --stat package.json` → no change (AC6 / IV4).

### Completion Notes List

**Implementation Summary** — Story 8.5 ships the additive tracker-wiring seam: a `resolve-tracker-step` that publishes the per-run `TrackerAdapter`, plus five non-blocking, exactly-once stage-hook helpers and a `resolveTrackerAdapter` reader. No workflow is assembled; `src/mastra/index.ts` and `package.json` are untouched.

**Start / Completion Date** — 2026-06-08 (single session).

**Implementation Approach**
- **`publish-tracker-adapter.ts` (new, the testable core).** Holds the publish logic: build detection inputs from `inputData`/`state`, call `resolveTracker` once with the three real factories, `requestContext.set('trackerAdapter', adapter)`, return `{ ok: true }`. A defensive `try/catch` folds any unexpected throw to `noTrackerAdapter` (FR16). Depends only on the type-strip-safe `./resolve-tracker.ts` + type-only `./tracker-adapter`.
- **`resolve-tracker-step.ts` (new, thin `createStep` wrapper).** Imports `@mastra/core/workflows` + the three real provider factories + `resolveSecret`, and delegates to `publishTrackerAdapter`. Carries no co-located spec — consistent with every existing step, because `@mastra/core` and the provider SDKs (octokit / jira.js) do **not** load under the project's `node --experimental-strip-types` test runner (verified empirically).
- **`tracker-hooks.ts` (new).** Five hooks (`signalStartHook`, `transitionStatusHook`, `openPRHook`, `postPRCommentHook`, `closeIssueHook`), each a single adapter call wrapped in `nonBlocking`, plus `TRACKER_MARKERS` constants and the `resolveTrackerAdapter(requestContext)` reader. Two reconciliations against the plan's indicative snippets, both verified against the merged 8.1–8.4 source: (1) `nonBlocking`'s `ctx` is a **string**, not an object; (2) `nonBlocking`'s catch calls `log.warn?.()`, so the hooks coalesce `log ?? {}` via a `safeLog` guard to stay safe when a stage passes `undefined`.

**Key decision / deviation** — The story's planned `resolve-tracker-step.spec.ts` is replaced by `publish-tracker-adapter.spec.ts`. Rationale: importing the `createStep`-based step pulls in `@mastra/core` + provider SDKs, which crash the strip-types runner. Extracting the pure publish core preserves full IV1/AC1/AC7/NFR8 coverage while honouring the established "steps have no node:test spec" convention. The step wrapper is exercised transitively (it is a one-line delegation) and by `tsc`.

**Testing Results** — 176/176 specs pass (11 new). Per-IV coverage: IV1 (credentials-absent → `noTrackerAdapter`, returns `{ ok: true }`), IV2 (rejecting adapter → every hook logs-and-returns), IV3 (twice-driven upsert fake → one net create), IV4 (exactly-one-call-per-hook + zero other adapter methods), AC1 (token+factory → `provider: 'github'`), AC7 (`resolveTrackerAdapter` fallback), NFR8 (`set`, never `setState`).

**Deferred Work** — None. The true in-workflow e2e (stages calling these hooks) lands when Epic 10/12 assembles the develop-story graph; 8.5 verifies via scripted hook sequences as designed.

### File List

**Added:**
- `src/mastra/tools/develop-story/tracker/publish-tracker-adapter.ts`
- `src/mastra/tools/develop-story/tracker/publish-tracker-adapter.spec.ts`
- `src/mastra/tools/develop-story/tracker/tracker-hooks.ts`
- `src/mastra/tools/develop-story/tracker/tracker-hooks.spec.ts`
- `src/mastra/workflows/develop-story/steps/resolve-tracker-step.ts`

**Modified:**
- `docs/.../story.8.5.wire-tracker-into-stages.md` (Tasks, Dev Agent Record, Change Log, Status — authorized sections only)

**Unchanged (verified — AC6):** `src/mastra/index.ts`, `package.json`

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-08
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.8.5.qa.1.wire-tracker-into-stages.md](./story.8.5.qa.1.wire-tracker-into-stages.md)
- **Gate File**: [story.8.5.gate.1.wire-tracker-into-stages.yml](./story.8.5.gate.1.wire-tracker-into-stages.yml)

### Test Coverage Summary

- **Acceptance Criteria Tested**: 7/7 (IV1–IV4 each mapped to a dedicated test)
- **Tests Executed**: 176/176 pass (11 new)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No issues at any severity. Endorsed the helper extraction (`publish-tracker-adapter.ts`) and the `nonBlocking` ctx/`safeLog` reconciliations — both correct and fully covered. `tsc --noEmit` clean; `index.ts`/`package.json` unchanged (AC6).

## QA Report

- [story.8.5.qa.1.wire-tracker-into-stages.md](./story.8.5.qa.1.wire-tracker-into-stages.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
