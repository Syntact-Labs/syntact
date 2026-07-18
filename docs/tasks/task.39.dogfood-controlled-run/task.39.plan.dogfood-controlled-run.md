---
id: task.39.plan
title: "Implementation Plan / Runbook: Controlled dogfood run of develop-task"
type: plan
task-ref: task.39.dogfood-controlled-run.md
---

# Runbook: Controlled live run of develop-task against syntact-dogfood

> Requirements and success criteria: [task.39.dogfood-controlled-run.md](task.39.dogfood-controlled-run.md)

## Overview

A repeatable procedure to drive **one** smallest real item through the live `developTaskWorkflow` against the already-stood-up `syntact-dogfood` repo, under supervision gates, capturing an observation report + go/no-go checklist. This is the bridge between the deterministic/agent confidence (task.37/38) and an unattended multi-item dogfood sweep.

**Entry gate (do not start until both hold):**
- task.37 green: `node --import tsx --test src/mastra/pipelines/develop-task/develop-task-fullspine.harness.ts` (and `npm run harness`).
- task.38 green: `npm run smoke:agents -- --run` → all six task agents PASS on the configured tier.

## Phase-by-Phase Implementation Guide

### Phase 1 — Pre-flight

**Credentials (.env).** Set the per-run secrets for the chosen `credentialsRef` (e.g. `dogfood-bot`):
```
CRED_DOGFOOD_BOT_GIT_TOKEN=<PAT with push to syntact-dogfood>
CRED_DOGFOOD_BOT_TRACKER_TOKEN=<PAT with issues/PR scope on syntact-dogfood>
```
(`UPPER_SNAKE(credentialsRef)` → env name; see `pipeline/tracker/auth/secret-backend.ts`.)

**Dogfood repo greenness.** In a local checkout of `syntact-dogfood`: `npm install && npm test && npm run lint` all pass; `main` + `develop` exist on origin.

**Pick the smallest item + confirm the ref resolves.** Use the worked-example standalone task `task.1.eslint-prettier-config`. The develop-task ref resolver is `classifyTaskRef` / `resolveTaskRef` in `src/mastra/pipelines/develop-task/resolve-task.ts` (the task analogue of the story `classifyRef`/`resolve-story.ts`; see the dogfood doc's task-resolution note). Resolve by **full path** (unambiguous, classifies as `rel-path`) or **bare id**:
```
docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md
```
- **Bare id** (`1`) → `bare-id` form → exact recursive glob `**/task.1.*.md` (NOT a story-style substring match; ambiguity arises only from multiple `task.1.*` docs / registry cross-check, `resolve-task.spec.ts:139`).
- ⚠️ **NOT** the dotted `task.1.eslint-prettier-config` form — `classifyTaskRef` classifies any basename matching `^task.\d+.` as a **directory** ref (`'dir'`, `resolve-task.spec.ts:69`), looked up as a literal path → HALTs unless it is a real dir.

Sanity-check its frontmatter `status` is non-terminal (`ready-for-development`).

### Phase 2 — Controlled execution

**Command (supervised):**
```bash
npm run pipeline -- \
  --kind task \
  --file docs/tasks/task.1.eslint-prettier-config/task.1.eslint-prettier-config.md \
  --repo-url https://github.com/<owner>/syntact-dogfood.git \
  --credentials-ref dogfood-bot \
  --base-branch develop \
  --gates qa-clarifications,pre-finalise,on-halt
```

**Observe + record (capture verbatim into the implementation report):**
- Phase -1/0: clone OK · tracker resolved as `github` · ref resolved (no HALT).
- Stage 1: `feature/task.1.eslint-prettier-config` branch created.
- Stage 3 develop loop: iterations, `testStatus`, any strike/stall; stays within `MAX_ITER`.
- Stage 4: PR opened — capture the real PR URL.
- Stage 5–6 QA loop: Static/Test/Lint gate verdicts; qa-fix cycles within `MAX_QA_CYCLES`.
- Stage 7 finalise: DoD result; **`pre-finalise` gate fires → approve deliberately**.
- Stage 8: commit hash + push status.
- Cost: total tokens + wall-clock; per-stage timing if available.
- Any HALT: record `terminalReason` + the finalised report artifact path. Do **not** force past a HALT.

### Phase 3 — Verify, record, decide, clean up

**Verify on the remote (`syntact-dogfood`):**
- feature branch pushed; PR open against `develop`; PR diff is coherent and free of stray files (confirms task.18 staging allowlist holds live); QA ran the repo's real `npm test`/`npm run lint`; dogfood task doc → `accepted`; commit pushed.
- Spot-check no token/secret appears in logs, PR body, or commit (NFR8).

**Write `task.39.implementation.1.dogfood-controlled-run.md`:**
- Healthy-run baseline (stage timeline, token cost, expected log lines).
- Anomalies / HALTs and their causes.
- **Go/No-Go checklist** for the full sweep:
  - [ ] success (or cleanly-handled HALT) · [ ] PR coherent · [ ] no leakage · [ ] loops bounded · [ ] cost acceptable · [ ] cleanup repeatable.

**Cleanup (make it repeatable):**
```bash
# in syntact-dogfood
gh pr close <num> --delete-branch          # or merge if you want the change kept
# reset the item status back to ready-for-development if it was flipped to accepted
git push origin --delete feature/task.1.eslint-prettier-config   # if not already deleted
```
Then re-resolve the ref to confirm the item is runnable again.

## Key Patterns and References

- **Live runner + flags:** `scripts/pipeline.ts` (USAGE block; `--env-file-if-exists=.env`; in-session clarification resume).
- **Repo contract + ref rules:** `docs/development/dogfood-test-repo.md` — five layout rules, Step 5b ref gotchas (story `classifyRef` + the task-resolution note), Step 5c invocation input.
- **Task ref resolver:** `src/mastra/pipelines/develop-task/resolve-task.ts` (`classifyTaskRef` / `resolveTaskRef`) + `resolve-task.spec.ts` — the develop-task path (distinct from the story `classifyRef`/`resolve-story.ts`).
- **REST/Postman alternative:** `docs/runbooks/trigger-develop-pipeline.md` (camelCase REST id `developTaskWorkflow`).
- **Gates:** `src/mastra/pipeline/gates/approval-gates.ts` — `qa-clarifications`, `pre-finalise`, `on-halt`.
- **Credential env:** `src/mastra/pipeline/tracker/auth/secret-backend.ts`.

## Testing Approach

- Supervised, single-item, reversible: gates provide human checkpoints; cleanup reverses external state.
- Verify against the live remote, not just the runner exit code.
- Capture a baseline so future runs (and the full sweep) have a regression reference.
- Any syntact bug → separate fix task; this runbook only observes, records, and cleans up.
