# Sprint Review Summary — task.122: Unattended job-intake trigger

**Status:** ✅ Accepted (2026-07-17) · **PR:** [#467](https://github.com/Gamaroff/syntact/pull/467) → develop · **Issue:** [#453](https://github.com/Gamaroff/syntact/issues/453)

## Summary

Added an **asynchronous job-intake trigger** to the Mastra server so pipeline runs can be started **unattended** in staging (webhook / cron / queue) — submit a run, get a run id back immediately with no held connection, and poll a single status endpoint for the true terminal outcome.

## Key Features Delivered

- **`POST /api/runs`** — validates `{ kind: "story"|"task", input }`, starts the matching workflow in the **background** (`createRun` → `{ runId }` → detached `run.start`), returns `{ runId }` with **202**.
- **`GET /api/runs/:id`** — reads the raw persisted snapshot and maps it to `{ status, phase, accepted, terminalReason, inconclusive, outcomeLabel, tokenUsage }` via the existing `classifyRunOutcome` — so a `bail()`ed non-acceptance reports `accepted:false` and `infra-error`/`budget-exceeded` report `inconclusive` (no false success).
- **Optional broker-gated queue consumer** — `SYNTACT_JOB_QUEUE_URL`-gated seam, inert by default, DI broker binding (no AMQP dependency shipped), reuses the Phase-1 submission path.
- **Auth** — routes inherit the task.119 provider (fail-closed under `static-token`).
- **Docs** — runbook async section, deployment-contract §3b, `.env.example`.

## Technical Details

- New: `src/mastra/server/runs-route.ts`; `src/mastra/pipeline/job-intake/{submit-run,run-status,queue-consumer}.ts` (pure, `@mastra/core`-free, strip-types-testable). Registered additively in `src/mastra/index.ts`.
- Reuses Mastra's run lifecycle + `runId` and the existing composite storage — **no parallel state store**.
- 25 co-located tests (incl. a CR-1 regression); full suite 1885/0-fail; typecheck + lint clean.

## Testing & QA

- **2 QA cycles** (FAIL → PASS). Cycle 1's adversarial diff review caught a real high-confidence bug (CR-1): the status endpoint read run state via a Mastra projection that strips the `__state` carrying `terminalReason`/`tokenUsage`, which would have mis-reported a non-accepted run as accepted. Fixed by reading the raw snapshot's `context.__state` via storage, with a dedicated regression test. Final gate: **PASS (100/100)**.

## Known Limitations / Future Work

- Live HTTP end-to-end contract test (submit → poll to terminal) — **task.125**.
- Concurrency cap on background execution — **task.127**.
- Standing up a live queue consumer is a deployer step (no broker client shipped).

## Impact

Unblocks unattended, resilient run submission for staging autonomy (roadmap P0-4); gives the metrics/observability work a clean per-run boundary.
