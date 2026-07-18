# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- **Public snapshot tagging** (task.133) — `npm run publish:public` now creates and pushes an annotated
  `snapshot-YYYY-MM-DD` tag with every published snapshot (`--tag=<name>` overrides, e.g. for a semver
  milestone). Because each publish force-pushes a fresh orphan commit that orphans its predecessor, a public
  `main` SHA is unreachable after the next publish and **cannot be a durable pin** — this already bit a
  downstream deployment, whose pinned `e328697c` is now reachable from neither remote. The tag gives consumers
  an immutable build input. Publishing untagged is no longer possible via any argument combination, and
  published tags are never force-moved: a same-day collision aborts and asks for an explicit `--tag=<name>`,
  checked against both the remote **and** the local ref so a re-run after a partial push fails cleanly in the
  preconditions rather than dying after the snapshot is built.

  **Consumers should pin the tag, not `main`** — the current pinnable ref is `snapshot-2026-07-18`.

- **Code-coverage measurement + threshold gate** (task.126 — roadmap P2-12) — test thoroughness is now measured
  rather than asserted. `npm run test:coverage` runs the existing suite under Node's native
  `--experimental-test-coverage` (verified to coexist with `--experimental-strip-types`, so no c8/nyc dependency
  was needed), writes an lcov report to the gitignored `coverage/`, and enforces a **95% line-coverage floor**
  against a measured baseline of **96.84%** (1,933 tests). Spec and harness files are excluded from the
  denominator so the suite cannot inflate its own score. The gate *replaces* the plain `npm test` step in both
  `.github/workflows/ci.yml` and `.githooks/pre-push` — coverage is a superset that still fails on any test
  failure, so running both would double the suite's wall-clock for no added signal.

  **Interpreting the number:** Node measures only modules the run actually loads, and the spec suite is
  deliberately `@mastra/core`-free, so ~45% of production files (those that cannot load under
  `--experimental-strip-types`) are structurally absent from the denominator — 135 of 245 files were measured at
  baseline. The figure is coverage *of the strip-types-loadable subset*, not repo-wide coverage; see
  `docs/architecture/concepts/tech-stack.md`.

  The eval scorecard's `coveragePct` deliberately remains `null`: `scripts/e2e/eval-matrix.ts` and
  `eval-grade-pr.ts` grade artifacts generated in the *dogfood* repo, so syntact's own coverage number would
  score the wrong subject. Both call sites now carry a rationale comment (matching the existing `acCoverage`
  precedent) so this is not re-filed as an unwired field.

- **Operational metrics + server-layer contract tests** (task.125 — roadmap P1-8/P2-14) — the `/metrics`
  surface (task.117) gains the operational signal an on-call operator needs: an in-flight-run gauge
  (`syntact_pipeline_runs_in_flight`, leak-free by symmetric inc/dec around the server-hosted run + a 0-clamp),
  HTTP request-rate/latency (`syntact_http_requests_total{method,route,status}` +
  `syntact_http_request_duration_seconds`, via a `server.middleware` that bounds the `route` label to the
  matched pattern), and per-stage timing (`syntact_pipeline_stage_duration_seconds{kind,stage}`, folded at the
  terminal from `state.stageEvents`). Error-rate is the `status=~"5.."` share of the request counter
  (Prometheus-idiomatic — no pre-computed error metric). The four §2 metrics are unchanged and render first, so
  existing scrapes stay byte-compatible. `src/mastra/server/` gains its first HTTP-layer contract tests
  (`metrics-route.spec.ts`, `runs-route.spec.ts`, `http-metrics-middleware.spec.ts`): exposition format,
  `requiresAuth:false` scrape-exemption, and the `/api/*` auth boundary (runs routes inherit the task.119
  provider). The CLI-run metric-durability blind spot is resolved by routing decision — staging runs go through
  the task.122 server surface (`POST /api/runs`) so they execute in the `/metrics` process; push-gateway /
  persisted-registry were considered and deliberately not built (`observability-metrics-contract.md` §2/§3/§6,
  incl. starter alert expressions for error-rate, latency-p90, and stuck in-flight load). Additive — no new
  dependency, no breaking change.

- **Correlated run observability** (task.124 — roadmap P1-6/P1-7) — a run is now traceable across all three
  observability planes by `runId`. Logs are config-driven (`src/mastra/logging.ts`): `LOG_FORMAT=json` (or
  `NODE_ENV=production`) emits newline-delimited JSON to stdout for aggregation; unset ⇒ pretty (the
  dev default, unchanged). `LOG_LEVEL` sets the pino level. The run-boundary terminal line is stamped with
  `runId` via a child logger, so JSON logs are greppable per run. A supported headless trace-query path
  ships: `npm run trace-by-run -- <runId> [--json]` reads the observability store's spans by `runId` (or
  enable Mastra Cloud via `MASTRA_PLATFORM_ACCESS_TOKEN` for the hosted UI). New runbook
  `docs/runbooks/troubleshoot-run-by-runid.md` documents the log→trace→metric pivot; the observability
  contract gains §6a. **Note (secret hygiene):** the `SensitiveDataFilter` covers trace/span attributes,
  not log lines — sink-side redaction is the operator's responsibility.

- **Local-only model deployment guard** (task.116) — `MODEL_TIER_{CODE,REVIEW,ANALYSIS}_FALLBACK`
  lets a deployer override a tier's fallback model (symmetric with the existing `MODEL_TIER_*`
  primary override), and `MODEL_LOCAL_ONLY=1` makes model resolution fail fast at boot if any tier
  or the scorer would ever resolve to a non-locally-routable model — enforcing a zero-cloud-egress
  deployment instead of relying on config discipline. `npm run models:smoke-local-only` gives a
  deployment pipeline a scriptable pass/fail gate. Fully opt-in; unset ⇒ no behavior change.
- **Universal token-consumption ledger** (task.113) — every live run now writes one crash-safe, committed
  per-run row (with a per-stage token breakdown and a `partial` flag for pre-commit crashes) to
  `docs/testing/token-ledger.jsonl` via a shared recorder, regardless of entrypoint. The in-repo
  `docs/development/token-cost-ledger.md` gains a per-stage detail sub-table (tolerant `:data:v2`), a
  production run's Dev/Implementation Record gains a `### Token Usage` block, and `npm run token-report`
  renders per-run + per-stage cost aggregates (hotspots first) from committed history.
- **`GET /metrics` Prometheus endpoint** (task.117) — serves the four metrics specified in
  `docs/deployment/observability-metrics-contract.md` §2 (`syntact_pipeline_run_tokens_total`,
  `syntact_pipeline_run_duration_seconds`, `syntact_pipeline_qa_cycles`,
  `syntact_pipeline_run_terminal_total`) as Prometheus text exposition. Unauthenticated by design
  (`requiresAuth: false`) — Prometheus scrape clients cannot perform interactive auth; **network isolation
  is the intended control**. **No new dependency**: the exposition format is hand-written. Metrics cover
  runs executed in the serving process (a CLI-triggered run is not scrapeable — see the contract §6
  process-locality constraint).

### Fixed

- **`state.startedAt` is now written at run start** (task.117). The state schema documented it as
  "written once at run start", but no code path ever wrote it, so `elapsedSinceStart` always returned
  `NaN`. `parse-repo-url-step` now stamps it once (preserved across re-entry), which is the source signal
  for `syntact_pipeline_run_duration_seconds`.

### Changed

- **Publish divergence check is now blocking** (task.133). `scripts/publish-public.sh` previously printed the
  snapshot's divergence from the source branch for a human to eyeball, then published regardless — so the
  script header's claim that the mirror "diverges by exactly the removed private workflows" was asserted, not
  enforced. It now hard-fails on any path beyond the three private workflow deletions. **A publish from a tree
  containing un-ignored extra output will now stop where it previously shipped that output publicly**; fix by
  adding the path to `.gitignore`, or extend `PRIVATE_WORKFLOWS` if the divergence is intended. An allowlisted
  path that is *absent* warns instead of aborting — nothing private leaked, but the allowlist is stale.

  This gate is the only check that runs *after* the source branch is checked out, making it the only defence
  against a cross-branch `.gitignore` differential: the dirty-tree precondition evaluates the **current**
  branch's ignore rules, so a file ignored there but not on `develop` is invisible to `git status`, survives
  the checkout, and is then swept in by `git add -A` under `develop`'s ruleset. That is precisely how a
  `coverage/lcov.info` reached a snapshot on 2026-07-18.

  Also note `--dry-run` is **no longer fully offline** — the tag-collision precondition reads the public remote
  via `git ls-remote` (it still pushes nothing). Point `PUBLIC_REMOTE` at a local bare repo to validate offline.

- **`PIPELINE_MAX_DURATION_MS` is now enforced** (task.117). It has never been able to fire — it depended on
  the unwritten `state.startedAt` (above), so `isRunOverBudget`'s duration branch always saw `NaN` and
  returned `false`. **Deployments that already set this variable will begin seeing `budget-exceeded`
  terminals at a ceiling that previously had no effect.** The terminal is INCONCLUSIVE and re-runnable by
  design, but audit the value before deploying: re-derive it against
  `docs/deployment/observability-metrics-contract.md` §5, or unset it to restore the uncapped default
  (rollback needs no code deploy). Note the resumed-run interaction (contract §6) when choosing a value.

## [1.0.0] - 2026-07-13

Initial public, source-available release of syntact — an AI development framework that runs a
software-development lifecycle as an agentic pipeline on the [Mastra](https://mastra.ai) runtime.

### Added

- **Pipeline** — `develop-story` / `develop-task` workflows that clone a target repo and drive it
  through review → develop → QA → PR → finalise, with LLM agents fenced by deterministic gates and
  a bounded QA loop (see [`ARCHITECTURE.md`](ARCHITECTURE.md)).
- **Per-role model tiers** — `code` / `review` / `analysis`, each overridable via `MODEL_TIER_*`,
  with provider seams (DeepSeek, Google, OpenModel, OpenRouter, OpenAI-compatible).
- **Scorers & offline eval harness** — grade the pipeline's own agents against recorded decisions.
- **Open-source scaffolding** — `LICENSE` (MIT), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`,
  `SECURITY.md`, and GitHub issue/PR templates.
- **Developer documentation** — `ARCHITECTURE.md`, a curated [`docs/README.md`](docs/README.md)
  index, an [extending guide](docs/development/extending-the-pipeline.md), architecture concepts,
  ADRs, runbooks, and deployment contracts.

[Unreleased]: https://github.com/Syntact-Labs/syntact/commits/main
[1.0.0]: https://github.com/Syntact-Labs/syntact/releases/tag/v1.0.0
