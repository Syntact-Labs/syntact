# Bug Report: dogfood-task1-run.sh `stream` mode 400s — `/stream` POSTed without required `runId`

**Task**: [task.53.dogfood-docs-format-gate-e2e-proof.md](./task.53.dogfood-docs-format-gate-e2e-proof.md)
**Bug ID**: TASK-53-BUG-1
**Severity**: MEDIUM
**Priority**: P2
**Status**: Fixed
**Found By**: Dogfood proof run (`bash scripts/dogfood-task1-run.sh stream`)
**Date Found**: 2026-06-28
**Run**: developTaskWorkflow against syntact-dogfood task.1 (later completed via poll path → PR #12, `status=success`)

## Description

`scripts/dogfood-task1-run.sh` (added in `96d2f5a`) defaults to `stream` mode
(`MODE="${1:-stream}"`), and the script header documents the streaming invocation as the
canonical "task.53 proof run". In `stream` mode the script does:

```bash
curl -N -X POST "$BASE/stream" -H "Content-Type: application/json" -d "$PAYLOAD"
```

The Mastra 1.15 workflow `/stream` endpoint streams an **existing** run and requires a
`runId` query parameter. Because the script POSTs to `/stream` with no `runId`, the request
is rejected immediately — no run is ever created.

## Steps to Reproduce

1. `npm run dev` on :4111 with `CRED_GAMAROFF_GIT_TOKEN` / `_USERNAME` in env.
2. `bash scripts/dogfood-task1-run.sh stream` (or with no arg — `stream` is the default).

## Actual Behavior

The preflight passes, then the stream POST returns instantly:

```json
{"error":"Invalid query parameters","issues":[{"field":"runId","message":"Invalid input: expected string, received undefined"}]}
```

Server-side log:

```
ERROR (Mastra): Error parsing query params
  ZodError: [{ "expected": "string", "path": ["runId"], "message": "Invalid input: expected string, received undefined" }]
      at MastraServer.parseQueryParams (.mastra/output/index.mjs)
```

No run is created; the "proof run" never starts.

## Expected Behavior

`stream` mode should start a run and stream its events end-to-end, the same way `poll` mode
already does (`create-run` → `start`).

## Impact

- The **default**, documented proof path is broken. Anyone following the task.53 runbook with
  the script as written gets a hard 400 and no run.
- `poll` mode is unaffected — it `create-run`s first, so it works. The full pipeline run for this
  report was driven via the equivalent create-run → `POST /stream?runId=$RUN_ID` sequence, which
  streamed correctly. This proves the fix is purely the missing `runId`.

## Recommendation

Mirror `poll` mode: create the run first, then stream it by id.

```bash
if [ "$MODE" = "stream" ]; then
  RUN_ID=$(curl -s -X POST "$BASE/create-run" -H "Content-Type: application/json" -d '{}' \
    | python3 -c "import sys,json;print(json.load(sys.stdin)['runId'])")
  echo "runId=$RUN_ID"
  curl -N -X POST "$BASE/stream?runId=$RUN_ID" -H "Content-Type: application/json" -d "$PAYLOAD"
fi
```

(Confirmed working in this run: `create-run` → `POST /stream?runId=<id>` streamed the full
`workflow-start` → `workflow-step-*` event sequence.)
