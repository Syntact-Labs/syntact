# Runbook: Troubleshoot a Run by runId

**Purpose:** Pivot a single pipeline run across all three observability planes — logs → traces → metrics — using its `runId`, to diagnose a broken or slow staging run.
**Audience:** Operators debugging a live/staging syntact deployment.
**Last verified:** 2026-07-17 (task.124 — [#455](https://github.com/Gamaroff/syntact/issues/455)).

---

## When to use this

A pipeline run misbehaved (halted, crashed, spent too much, or produced a wrong gate) and you have — or
can find — its `runId`. This runbook ties the run's **log lines**, its **trace/spans**, and its **metric
contribution** together so you can localise the failure.

Background contract: [docs/deployment/observability-metrics-contract.md](../deployment/observability-metrics-contract.md) §6a.

---

## Prerequisites

- **Structured logs enabled** so log lines are machine-greppable and carry `runId`:
  ```bash
  # In the runtime's environment (staging), emit JSON logs:
  LOG_FORMAT=json        # or NODE_ENV=production; unset ⇒ pretty (dev-only, not greppable per run)
  # LOG_LEVEL=info       # optional: debug | info (default) | warn | error | silent
  ```
  The deployer owns shipping stdout to an aggregator (Loki / ELK / CloudWatch) — syntact only emits
  parseable lines. See [.env.example](../../.env.example) (`LOG_FORMAT`).
- **Access to the observability store** the runtime writes to: the DuckDB `observability.duckdb` file
  under the runtime CWD (`local` backend; under `mastra dev`, `src/mastra/public/`), or the Postgres
  backend (`SYNTACT_STORAGE_BACKEND=postgres`). See
  [storage-state-contract.md](../deployment/storage-state-contract.md).
- **Access to `GET /metrics`** for the run's aggregate outcome (optional — see step 3).

---

## Step 1 — Find the run's log lines (log plane)

With `LOG_FORMAT=json`, every terminal line for a run carries its `runId`. Grep your aggregator (or the
raw stdout capture) for it:

```bash
# The run-boundary terminal line — one JSON object per line:
#   {"level":30,"time":...,"name":"Mastra","runId":"<runId>","msg":"[pipeline] finished — status=success"}
#   {"level":50,"time":...,"name":"Mastra","runId":"<runId>","msg":"[pipeline] error — status=failed"}
grep '"runId":"<runId>"' <log-stream> | jq .
```

- A `finished — status=success` line: the run completed; move to traces/metrics to inspect quality/cost.
- A `finished — status=failed|bailed|tripwire|canceled` or an `error — status=…` line: a substantive or
  infra failure — the trace (step 2) shows which span failed.
- **No line at all** for the `runId`: the run terminated before the boundary hook fired (a very early
  crash), or `runId` was never assigned (early-crash runs log with a null runId — see
  `src/mastra/evals/token-run-ledger.ts`). Fall back to the trace store (step 2) and the CLI runner's
  stdout.

> **Scope note.** Broad `runId` stamping on *every* log line is a documented follow-up; today the run
> **boundary** line carries it. Steps that fetch the root logger (`mastra.getLogger()`) do not yet stamp
> `runId` — use the trace store (step 2) to reconstruct the intra-run timeline.

---

## Step 2 — Pull the run's traces (trace plane)

Read the run's spans from the observability store by `runId` — no hosted UI needed:

```bash
# Human-readable:
npm run trace-by-run -- <runId>
# Machine-readable (pipe to jq / an incident report):
npm run trace-by-run -- <runId> --json
```

Output is the run's root spans (trace id, span type, name) — e.g. the `develop-task-workflow` run span
plus each agent/step span. Use it to see **which stage** the run reached and where it errored.

- `trace count: 0` with `note: no traces found for this runId` → the store has no spans for that id
  (wrong id, a different backend/CWD than the one that ran it, or traces pruned by retention).
- `note: … unverified` → the adapter returned spans that carry no `runId` field; treat the result as
  best-effort (older/degraded adapter).

**Optional hosted UI:** if `MASTRA_PLATFORM_ACCESS_TOKEN` is set, the same traces are in the Mastra Cloud
UI. It is off by default; the `trace-by-run` helper is the supported headless default.

The pure query core is `queryRunTraces` in `src/mastra/evals/trace-query.ts`; the CLI wires it to the
runtime store via `createCompositeStorage()`.

---

## Step 3 — Read the run's metric contribution (metric plane)

`/metrics` is deliberately **not** labelled by `runId` (cardinality). To place the run in context, read
the aggregate series for its **outcome bucket**:

```bash
curl -s http://<runtime-host>/metrics | grep -E 'syntact_pipeline_run_terminal_total|syntact_pipeline_run_tokens_total|syntact_pipeline_qa_cycles'
```

Match the run's terminal status (from step 1) to its `reason`/`outcome` label to see how many runs share
that outcome, the cumulative token spend, and the QA-cycle distribution. Process-locality and
skipped-observation caveats apply — see the contract §6/§6a.

---

## Rollback / mitigation

- **Log volume or malformed JSON at the sink** → set `LOG_FORMAT=pretty` (or unset it) to restore the
  human-readable stdout format immediately (<1 min; no redeploy of code). Correlation on the boundary line
  is retained in pretty mode too (the `runId` still binds), it is just not newline-JSON.
- **`trace-by-run` misbehaves** → it is read-only and never mutates the store; safe to re-run. If the
  DuckDB file is locked by a running `mastra dev`, query against the Postgres backend or a copy.

---

## References

- [observability-metrics-contract.md](../deployment/observability-metrics-contract.md) §6a — the correlation contract.
- `src/mastra/logging.ts` — `resolveLoggerOptions` (format selection) + `bindRunLogger` (runId child logger).
- `src/mastra/evals/trace-query.ts` + `scripts/trace-by-run.ts` — the by-runId trace query.
- [run-mastra-server.md](./run-mastra-server.md) — booting the runtime.
