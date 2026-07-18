---
name: project-completion-roadmap
title: Syntact — Project Completion Roadmap
type: guide
status: active
created: 2026-07-13
updated: 2026-07-13
---

# Syntact — Project Completion Roadmap

**Purpose**: The single, ordered backlog of **everything still outstanding** to take the Syntact
`develop-story` / `develop-task` pipelines from "dogfood-proven on a workstation" to a finished,
production-deployable product. Every item is one task (or a task's residual live-run gate) —
enumerated so an agent can pick it up, run the named command, and check it off.

**Sources**: [Task Registry](../tasks/task-registry.md) · [Production Roadmap](../production/production-roadmap.md) (strategic plan + `A#` finding IDs) · [Eval Harness Runbook](eval-harness-runbook.md) · [Deployment contracts](../deployment/) *(authored by the Phase-2 tasks below)*.

**Driver**: this file is the input to the [`/develop-next`](../../.agents/skills/develop-next/SKILL.md) orchestrator — see [Driven by `/develop-next`](#driven-by-develop-next) below. The row format here is a *contract* the skill's deterministic selector parses; keep to it.

**Relationship to the Production Roadmap**: [`docs/production/production-roadmap.md`](../production/production-roadmap.md)
is the *strategic* two-track plan (framework hardening ‖ infra deployment) with the verdict, risk
register, and open decisions. **This document is its actionable checklist** — the flat, tickable
backlog of the syntact-owned work. Each item cross-references its Production-Roadmap `A#` item.

---

## How to use this document

1. **Work top-to-bottom within a phase.** Phases (1 → 2 → 3) are soft boundaries; within a phase, respect each item's `deps:`.
2. **Obey `deps:`** — never start an item until every dependency listed is `accepted`. Dependencies already shipped are marked *(shipped)*.
3. **`‖` means parallelizable, `→` means sequential.** Items with no unmet deps and a `‖` sibling can be developed concurrently (separate agents / git worktrees).
4. **Run the named command.** Tasks → `/develop-task <path>`. Planning gaps → `/create-task` first, then develop. Or let [`/develop-next`](#driven-by-develop-next) pick + run the next item for you.
5. **Tick the box `[x]` only when the item is `accepted`** (QA gate PASS + DoD verified + merged). Add a Change Log row when you do.
6. **A "live-run gate" (⏸️) is not a code task** — it's a pending validation that runs against a deployer-supplied endpoint/tracker. The in-repo work is finalisable now; the gate stays open until the substrate exists.

### Legend
- `[ ]` outstanding · `[x]` accepted · `⏸️` deferred / blocked on an external input · **deps:** blocking prerequisites · **gate:** a validation that must PASS before go-live (may build in parallel, must not ship before the gate is green).
- Item format: `- [ ] **N** task.N <title> — [task](link) · deps: … · \`/develop-task\` · (Production-Roadmap A#) · [#issue]`
  - **`N` is the row id and must lead the row** (bare task number, e.g. `108`) — the `/develop-next` selector keys on it. The full `task.N` label follows as prose; the runnable path comes from the `[task](…)`/`[story](…)` link. `deps:` reference the same bare ids (`deps: 96/99 *(shipped)*`).

---

## Driven by `/develop-next`

This roadmap is **not just a human checklist** — it is the machine-readable backlog that the
[`/develop-next`](../../.agents/skills/develop-next/SKILL.md) skill orchestrates. One invocation takes
the next unblocked item from "outstanding" to "merged + ticked":

1. **Selects** the next item deterministically — never by eye — via
   `node .agents/skills/develop-next/scripts/select-next.mjs --roadmap docs/development/project-completion-roadmap.md`.
   The selector honours phases (hard boundaries), `deps:`, `‖`/`→` ordering, and the marker vocabulary below.
2. **Dispatches** the row's named pipeline (`/develop-story` or `/develop-task`) fully autonomously —
   Upfront-Setup questions are auto-answered with the recommended option and logged.
3. **Merges** the green PR (story → epic branch; epic → `develop` once the epic completes) after re-verifying
   the QA gate, head-SHA, and quality command.
4. **Ticks** the item `[x]`, rewrites its row to the accepted convention, and appends a Change Log row.

Invocation:
- `/develop-next` — do the next single item.
- `/develop-next --dry-run` — read-only: report which item *would* be selected and why (no checkout, no pipeline).
- `/loop /develop-next` — continuous: one item per iteration until a stop condition.

**The loop STOPS (and notifies) at:** an epic boundary (per-epic review checkpoint), a `manual`/`🚧`
operator-gated row, a planning-gap row (`/create-story` / `/create-epic` / `/create-task` — authoring is
attended), a `phase-blocked` deadlock, or any pipeline HALT / merge / quality-gate failure. `⏭️ SKIP` rows
are stepped past silently. Full selection semantics: [`references/roadmap-selection.md`](../../.agents/skills/develop-next/references/roadmap-selection.md).

**Format contract (why the ids look the way they do):** the selector requires each work-item row to lead
with a **numeric** id (`**108**`, `**101-live**`) — a row that leads with letters (`**task.108**`) is
invisible to it and HALTs the run. That is why every row below leads with the bare task number and carries
`task.N` as a following label. When you add or edit rows, run `select-next.mjs --lint` (non-zero exit = a real
error; warnings are advisory) before relying on `/develop-next`.

---

## Status snapshot (what's already shipped)

| Area | State |
|------|-------|
| **Both pipelines (`develop-story` + `develop-task`)** | ✅ One shared spine, dogfood-proven end-to-end, green test suite. On the validated substrate (GitHub repos, DeepSeek via the Anthropic-protocol gateway, a workstation) they reliably produce correct results. |
| **QA-loop acceptance reliability** (tasks 80→81→83→84) | ✅ Complete — DoD-bookkeeping parity, pre-judge format pass, staging pathspec fix. Task-path acceptance live-proven both model families. |
| **Story-path reliability** (tasks 90–93) | ✅ Complete — epic-branch push, tracked-mod staging, story QA gate at finalise, Dev Agent Record population. |
| **Early-accept + cross-cycle ledger** (tasks 98, 99) | ✅ Complete — early-accept live-proven; decision ledger reaches the cycle-2 judge (multi-cycle verified). |
| **Transport / structured-output resilience** (tasks 96 → 110 → 111) | ✅ Complete — `isTransportError` + `withTransportRetry` / `generateStructuredResilient` at every model seam; graceful `infra-error` terminal at every model-calling step; review-agent empty-object + 200-with-no-object resilience. |
| **Artifact-quality eval harness** (task 109) | ✅ Complete — `eval-scorecard` / `rubric-grader` / `eval:matrix` / `eval:grade-pr`; intra- & cross-family model comparison run. |
| **CI governance** (task 100) | ✅ Complete — enforced via local git hooks. A non-bypassable **remote** gate (Bitbucket Pipelines + image scan) is now scoped as **task.130** (Phase 3); GitHub Actions re-enable stays deferred until credits exist. |

Full delivery record lives in the [Task Registry](../tasks/task-registry.md) and per-task implementation reports.

---

# PHASE 1 — Framework hardening finish (no external inputs; autonomously develop-task-able now)

Self-contained cleanups that close residual seams from the resilience/reliability lineage. None of
these need a deployer, an endpoint, or a stakeholder decision — they can be picked up today.

- [x] **108** task.108 Debug-seam & auxiliary-agent retry hardening cleanup — [task](../tasks/task.108.debug-seam-aux-retry-cleanup/task.108.debug-seam-aux-retry-cleanup.md) · deps: 96/99 *(shipped)* · ✅ **accepted + merged** ([PR #419](https://github.com/Gamaroff/syntact/pull/419), QA PASS 100/100) · (Production-Roadmap **A12**) · [#405](https://github.com/Gamaroff/syntact/issues/405)
  Gate the `QA_LEDGER_DEBUG_DIR` hook behind an explicit debug flag (out of the acceptance hot path) + wrap the two un-retried develop-loop auxiliary calls (`surfaceMapAgent` stale-plan re-map, `loopAuditAgent` stall detection) in `withTransportRetry` for parity. **Directly completes the task.96 resilience story.** Low, ~4h, no behavioural change in the default path.
- [x] **85** task.85 ‖ NUL-safe scoped staging in `commit.ts` — [task](../tasks/task.85.commit-staging-nul-safety/task.85.commit-staging-nul-safety.md) · deps: 84 *(shipped)* · ✅ **accepted + merged** ([PR #420](https://github.com/Gamaroff/syntact/pull/420), QA PASS 100/100) · [#365](https://github.com/Gamaroff/syntact/issues/365)
  Make the scoped-staging path NUL-safe so a non-ASCII / control-char filename can't fatal `git add` or false-leak the task.42 guard (task.84 CR-2 follow-up; shared C-quoting edge). Low, standalone bugfix.
- [x] **78** task.78 Activate the testing feedback loop — [task](../tasks/task.78.activate-feedback-loop/task.78.activate-feedback-loop.md) · deps: 70/71/79/109 *(shipped)* · ✅ **SUPERSEDED — close as completed** (verified 2026-07-13). *Registry still says In Progress; every SC's substantive goal is already met on `develop`:*
  - **SC1** ✅ code landed (commit `7978c86`: `e2e.yml` runs on `push:['**']` + `pull_request:[develop]` with trend-step guards). Only `gh workflow enable` remains — blocked by the operator's Actions-credit decision (task.100 moved governance to local hooks), **not** a task.78 gap.
  - **SC2** ✅ met incidentally — `live-trend.jsonl` grew from N=2 → **51 rows across 7 model configs** incl. **28 `dogfood-story1` first-proof rows** (SC2's "≥3 develop-story rows" far exceeded); task.109's `eval:matrix` cross-family quality comparison (`eval-scorecard-trend.jsonl`) supersedes the never-run "12-cell DeepSeek×Google campaign".
  - **SC3** ✅ delivered by **task.79** — `live-report` surfaces observer-scorer aggregates in table + `--json` (empty-coverage handled); runbook labels it "(task.78 SC3)".
  - **SC4** ✅ `docs/runbooks/live-e2e-dogfood-run.md` documents the push/PR trigger + tier benchmarking + SC3.
  → **Action: mark the registry row + frontmatter `accepted`; no development needed.**
- [x] **113** task.113 Universal per-run + per-stage token consumption ledger — [task](../tasks/task.113.universal-token-consumption-ledger/task.113.universal-token-consumption-ledger.md) · deps: 105 *(shipped)* · ✅ **accepted + merged** ([PR #441](https://github.com/Gamaroff/syntact/pull/441), QA PASS 95/100) · (Production-Roadmap **A9/A10** follow-up) · [#440](https://github.com/Gamaroff/syntact/issues/440)
  One durable, crash-safe token-consumption record for **every** live run (not just the dogfood harness) — a shared `recordLiveRunTokens` funnel writing a central `token-ledger.jsonl` + per-stage enrichment of the in-repo `token-cost-ledger.md` + a Dev/Implementation-Record token summary. Reuses task.73 per-stage capture (no new counter). Low–Medium, ~10–14h.

---

# PHASE 2 — Production / target-environment fit (infrastructure-agnostic deployment contracts)

The four "kept + genericized" deployment tasks. Each produces a **portable seam + an env-driven
contract doc under [`docs/deployment/`](../deployment/)** — no company/infra specifics baked in.
The in-repo seam + contract + unit + connectivity-smoke of every item is **autonomously finalisable
now**; the *live capability run* against a real deployed substrate is the Phase-3 gate below.

**Flow: `task.101` is the long pole (Critical, highest risk) — start it first. `103`, `104`, `105`
are mutually independent → fully parallel.** No hard in-repo deps among the four.

- [x] **101** task.101 Local vLLM model & protocol fit — [task](../tasks/task.101.local-vllm-model-protocol-fit/task.101.local-vllm-model-protocol-fit.md) · deps: none · ✅ **accepted + merged** ([PR #421](https://github.com/Gamaroff/syntact/pull/421), QA PASS 100/100) · (Production-Roadmap **A2**, Risk **R1**) · **Critical** · [#398](https://github.com/Gamaroff/syntact/issues/398) · _Phases 1/2/4 finalised; Phase 3 (live capability run) is a PENDING follow-up gated on a deployer endpoint_
  The **principal technical risk**: can local vLLM models sustain the QA-loop's structured output / tool-calling the way DeepSeek-via-Anthropic-protocol does? In-repo: model-provider seam + `docs/deployment/model-provider-contract.md` + unit + connectivity-smoke. Keep the `jsonStructuredOutput` / tool-call-repair seams. **Live capability run against a specific endpoint = Phase-3 gate (§ below).**
- [x] **103** task.103 ‖ Runtime containerization & secrets contract — [task](../tasks/task.103.runtime-containerization-secrets-contract/task.103.runtime-containerization-secrets-contract.md) · deps: none · ✅ **accepted + merged** ([PR #422](https://github.com/Gamaroff/syntact/pull/422), QA PASS 100/100) · (Production-Roadmap **A7/A8**) · High · [#400](https://github.com/Gamaroff/syntact/issues/400)
  Dockerfile + `docker-compose` example + a store-agnostic secrets contract (the *list* of required secrets/env, not the mechanism) under `docs/deployment/`.
- [x] **104** task.104 ‖ Runtime dependency contract — state/storage & MCP surface — [task](../tasks/task.104.runtime-dependency-contract-state-mcp/task.104.plan.runtime-dependency-contract-state-mcp.md) · deps: none · ✅ **accepted + merged** ([PR #423](https://github.com/Gamaroff/syntact/pull/423), QA PASS 100/100) · (Production-Roadmap **A5/A6**) · Medium · [#401](https://github.com/Gamaroff/syntact/issues/401)
  Document the state/storage requirements + the MCP dependency surface of a production run (least-privilege list, likely minimal/none) as env-driven contracts.
- [x] **105** task.105 ‖ In-run cost/rate controls & observability metric contract — [task](../tasks/task.105.in-run-cost-controls-metric-contract/task.105.in-run-cost-controls-metric-contract.md) · deps: none · ✅ **accepted + merged** ([PR #424](https://github.com/Gamaroff/syntact/pull/424), QA PASS 100/100) · (Production-Roadmap **A9/A10**) · Medium · [#402](https://github.com/Gamaroff/syntact/issues/402)
  In-run cost/rate caps + the observability metric contract (what the pipeline emits for a deployer's dashboards).

---

# PHASE 3 — Staging-readiness hardening (autonomously develop-task-able now)

The staging-readiness assessment (2026-07-17, `docs/production/production-roadmap.md`) surfaced the
operational + test-thoroughness gaps that stand between "dogfood-proven on a workstation" and a real
staging deployment on the K8s / vLLM / Bitbucket+Jira substrate. Each row below is a scoped `/develop-task`
with a co-located task doc + plan. **P0 blockers first; the two seam-validation long poles (`120`, `121`)
should start early. `131`/`132` are stakeholder *decisions* — the loop stops and hands off (marked `manual`).**

- [x] **119** task.119 Server API authentication seam — [task](../tasks/task.119.server-api-authentication-seam/task.119.server-api-authentication-seam.md) · deps: none · ✅ **accepted + merged** ([PR #465](https://github.com/Gamaroff/syntact/pull/465), QA PASS 100/100) · (assessment **P0-1**) · **Critical** · [#450](https://github.com/Gamaroff/syntact/issues/450)
  The Mastra REST trigger surface (`/api/*`, Studio) is unauthenticated in-repo. Add a config-driven auth provider (default static bearer/API-key), keeping `/metrics` open. Inert-by-default so keyless local boot still works.
- [ ] **120** task.120 vLLM / openai-compatible seam behavioural validation — [task](../tasks/task.120.vllm-openai-compatible-seam-validation/task.120.vllm-openai-compatible-seam-validation.md) · deps: none · `/develop-task` · ⏭️ SKIP (live vLLM/Ollama endpoint unavailable — remove when one exists) · (assessment **P0-2**, Production-Roadmap **A2**) · **Critical** · [#451](https://github.com/Gamaroff/syntact/issues/451)
  Prove structured-output + tool-calling on the vLLM seam (a `gateway-smoke` arm + a recorded fixture + a full dogfood cycle). Long pole — start early. Live capability run is the PHASE-4 gate (`101-live`).
  ⏸ **Live A2 validation blocked (2026-07-17):** no vLLM/Ollama endpoint reachable in the dev env (`OPENAI_COMPATIBLE_BASE_URL` unset; ports 11434/8000 dead). Phases 1/2/4 (smoke arm, recorded fixture + deterministic fence-recovery test, docs) are CI-safe and buildable now; **Phase 3 live dogfood run outstanding** until a local endpoint exists. `/develop-next` deferred the item rather than accept a partial A2 close.
- [ ] **121** task.121 Bitbucket + Jira tracker-seam validation — [task](../tasks/task.121.bitbucket-jira-tracker-seam-validation/task.121.bitbucket-jira-tracker-seam-validation.md) · deps: none · `/develop-task` · ⏭️ SKIP (no Bitbucket workspace + Jira project available — remove when one exists) · (assessment **P0-3**, Production-Roadmap **A3**) · **Critical** · [#452](https://github.com/Gamaroff/syntact/issues/452)
  Ground the Bitbucket+Jira adapters in recorded-cassette contract fixtures (kill mock drift) + an opt-in live smoke. Long pole — start early.
- [x] **122** task.122 Unattended job-intake trigger — [task](../tasks/task.122.unattended-job-intake-trigger/task.122.unattended-job-intake-trigger.md) · deps: 123 *(shipped)* · ✅ **accepted + merged** ([PR #467](https://github.com/Gamaroff/syntact/pull/467), QA PASS 100/100) · (assessment **P0-4**) · High · [#453](https://github.com/Gamaroff/syntact/issues/453)
  Async run submission (queue/webhook) returning a run id — distinct from task.118's model transport. Needs durable state (`123`) for resumable background runs.
- [x] **123** task.123 Durable storage backend + observability retention — [task](../tasks/task.123.durable-storage-backend-observability-retention/task.123.durable-storage-backend-observability-retention.md) · deps: none · ✅ **accepted + merged** ([PR #466](https://github.com/Gamaroff/syntact/pull/466), QA PASS 100/100) · (assessment **P0-5**, Production-Roadmap **A5**) · High · [#454](https://github.com/Gamaroff/syntact/issues/454)
  Implement one non-`local` `SYNTACT_STORAGE_BACKEND` (Postgres `default` domain) + a bounded/rotated observability sink. Closes the unbounded-DuckDB / lost-on-restart gap.
- [x] **124** task.124 Correlated run observability — [task](../tasks/task.124.correlated-run-observability/task.124.correlated-run-observability.md) · deps: none · ✅ **accepted + merged** ([PR #468](https://github.com/Gamaroff/syntact/pull/468), QA PASS 92/100) · (assessment **P1-6/7**) · High · [#455](https://github.com/Gamaroff/syntact/issues/455)
  Stamp `runId` on every log line, emit structured JSON logs, and document a supported trace-query path so an operator can pivot log → trace → metric for one run.
- [x] **125** task.125 Metrics coverage + server-layer contract tests — [task](../tasks/task.125.metrics-coverage-and-server-contract-tests/task.125.metrics-coverage-and-server-contract-tests.md) · deps: 119, 122 · ✅ **accepted + merged** ([PR #469](https://github.com/Gamaroff/syntact/pull/469), QA PASS 95/100) · (assessment **P1-8/P2-14**) · Medium · [#456](https://github.com/Gamaroff/syntact/issues/456)
  Add HTTP/latency/error-rate + in-flight-run + per-stage metrics, resolve the CLI-run blind spot, and add the missing `/metrics` HTTP contract + auth-boundary tests.
- [x] **126** task.126 Code-coverage measurement + threshold gate — [task](../tasks/task.126.code-coverage-measurement-gate/task.126.code-coverage-measurement-gate.md) · deps: none · ✅ **accepted + merged** ([PR #470](https://github.com/Gamaroff/syntact/pull/470), QA PASS 95/100) · (assessment **P2-12**) · Medium · [#457](https://github.com/Gamaroff/syntact/issues/457)
  Wire native Node coverage (or c8) into the gate chain + populate the scorecard's defined-but-null `coveragePct`. Makes thoroughness measured, not assumed.
- [ ] **127** task.127 Concurrency / load test harness — [task](../tasks/task.127.concurrency-load-test-harness/task.127.concurrency-load-test-harness.md) · deps: 122, 125 · `/develop-task` · (assessment **P2-13**) · Medium · [#458](https://github.com/Gamaroff/syntact/issues/458)
  Prove the server survives N simultaneous file:// pipeline runs (no workspace/state collisions, in-flight gauge race-free) + measure API/`/metrics` latency under load.
- [ ] **128** task.128 Remote-mutation + credential step unit tests — [task](../tasks/task.128.remote-mutation-step-unit-tests/task.128.remote-mutation-step-unit-tests.md) · deps: none · `/develop-task` · (assessment **P2-15**) · Medium · [#459](https://github.com/Gamaroff/syntact/issues/459)
  Co-located specs for commit/branch/PR steps + `resolve-credentials-step` (the surfaces that mutate real remotes + resolve real creds in staging), incl. scrub coverage.
- [ ] **129** task.129 Re-enable format:check as a gate — [task](../tasks/task.129.format-check-gate-reenable/task.129.format-check-gate-reenable.md) · deps: none · `/develop-task` · (assessment **P1-10**) · Low · [#460](https://github.com/Gamaroff/syntact/issues/460)
  Clear the 13 current `biome format` offenders + add `format:check` to `ci.yml` + the pre-push hook. Quick hygiene win.
- [ ] **130** task.130 Remote CI gate + container image build/scan — [task](../tasks/task.130.remote-ci-gate-and-image-scan/task.130.remote-ci-gate-and-image-scan.md) · deps: 129 · `/develop-task` · (assessment **P1-9**, Production-Roadmap **A1**) · High · [#461](https://github.com/Gamaroff/syntact/issues/461)
  A non-bypassable remote gate (Bitbucket Pipelines) running the four-gate chain + a Docker build + image scan, replacing the bypassable local pre-push hook.
- [ ] **131** task.131 Autonomy / approval policy decision — [task](../tasks/task.131.autonomy-approval-policy-decision/task.131.autonomy-approval-policy-decision.md) · 🚧 manual (stakeholder decision) · deps: none · (assessment **P1-11**, Production-Roadmap **D3/A4**) · High · [#462](https://github.com/Gamaroff/syntact/issues/462)
  Decide whether unattended-staging HITL gates are auto-approved or a human is required before accept/merge/transition, then wire the chosen gate set. **Stakeholder call — the loop stops and hands off.**
- [ ] **132** task.132 Secrets-store decision (Vault vs native k8s Secrets) — [task](../tasks/task.132.secrets-store-decision/task.132.secrets-store-decision.md) · 🚧 manual (stakeholder decision) · deps: none · (assessment **P1-11**, Production-Roadmap **D1/A7**) · Medium · [#463](https://github.com/Gamaroff/syntact/issues/463)
  Resolve Vault vs native Kubernetes Secrets + record the concrete injection wiring the store-agnostic `CRED_*` contract binds to. **Platform-owner call — the loop stops and hands off.**

---

# PHASE 4 — Live validation gate (GO/NO-GO — gated on a deployer-supplied substrate)

These are **not code tasks** — they are the pending live-run validations that prove Phase-2's
contracts against a real environment. They stay ⏸️ until a deployer supplies an endpoint / tracker.
Do **not** auto-select or plan them without that substrate; the roadmap loop advances past them.

- [ ] **101-live** ⏸️ vLLM live capability run — deps: 101 · gate · (Production-Roadmap Phase 4 / **RAPP-546 / T10**)
  Run the full QA-loop against the actual deployed vLLM endpoint; prove structured-output / tool-calling holds. **This is where A2 is ultimately proven — no production sign-off without a recorded PASS.**
- [ ] **101-105-live** ⏸️ (`e2e-live`) Full `develop-story` + `develop-task` on the real substrate — deps: 101, 103, 104, 105 · gate · (Production-Roadmap Phase 4)
  End-to-end dogfood run on the production substrate (local models + the deployer's tracker + container). Records the go/no-go verdict. **← project completion gate.**

---

# Deferred (out of scope until reconsidered)

- [ ] ⏸️ **35** task.35 Non-lintable standards rules — repo-supplied rule definitions for what a linter can't express — [task](../tasks/task.35.repo-authored-standards-rules/task.35.plan.repo-authored-standards-rules.md) · Low · Deferred 2026-06-24
  Deliberately deferred to *non-lintable rules only* (ADR 0003/0004). The lintable-standards enforcement seam (`runLintGate`, task.34) already covers the common case via the target repo's own linter. Re-scope only if a concrete non-lintable rule need surfaces.

---

## Change Log

| Date | Item | Note | By |
|------|------|------|-----|
| 2026-07-13 | — | Roadmap created. Snapshot: resilience lineage (96→110→111), reliability lineage (80–99), eval harness (109), CI governance (100) all shipped. Outstanding: Phase 1 (108, 85, 78), Phase 2 deployment contracts (101, 103, 104, 105), Phase 3 live gates, deferred (35). | Claude |
| 2026-07-13 | — | **Made `/develop-next`-consumable.** Added the "Driven by `/develop-next`" section; converted every work-item row to lead with a numeric id (`**108**` not `**task.108**`) with `task.N` as a following label + bare-number `deps:`, so the deterministic selector parses the file (it HALTed before — no parseable ids). Phase-3 gates: `101-live`, `101-105-live` (`e2e-live`). Verified: selector now returns `selected: 108`, lint clean. | Claude |
| 2026-07-13 | task.78 | **Verified SUPERSEDED** — SC1 code landed (`7978c86`), SC3 delivered by task.79, SC2 met via 51-row/7-config trend + task.109 quality matrix, SC4 runbook done. Only the discrete 12-cell benchmark campaign was never run (now redundant) + `gh workflow enable` (blocked by operator Actions-credit policy). Recommend closing the registry row as `accepted`; removed from Phase-1 development scope. | Claude |
| 2026-07-13 | task.108 | **Accepted + merged** (PR #419 → develop, QA gate PASS 100/100) via `/develop-next`. Gated the QA-ledger `QA_LEDGER_DEBUG_DIR` debug seam behind a non-production flag (new pure `ledger-debug-gate.ts` + 9-test spec); wrapped the two un-retried develop-loop aux agent calls (`surfaceMapAgent` re-map, `loopAuditAgent`) in `withTransportRetry` for resilience parity. Closes production-roadmap **A12**. | Claude |
| 2026-07-13 | task.85 | **Accepted + merged** (PR #420 → develop, QA gate PASS 100/100) via `/develop-next`. Made the scoped-staging path NUL-safe: new `splitGitLinesNul` helper + `-z` on the five scope-relevant reads in `stageChanges`/`assertStagedWithinScope`, so a non-ASCII/control-char filename can no longer fatal `git add` or false-leak the task.42 guard (guard semantics byte-identical). Two real-repo `café.ts` cases + `\0`/`-z` fakeRunner migration; full suite 1743/0. Completes task.84 CR-2 (staging never crashes on any filename shape). | Claude |
| 2026-07-13 | task.101 | **Accepted + merged** (PR #421 → develop, QA gate PASS 100/100) via `/develop-next`. Added a portable env-driven `openai-compatible/<id>` model-provider seam (keyless-default `viaOpenAiCompatible`, wired into both resolvers) + catalogue lister + connectivity smoke + `models:show` readout; published the self-contained deploy contract `docs/deployment/model-provider-contract.md`; extended provider-prefix enumerations. 11 new unit tests incl. a provider-neutrality byte-identical assertion; full suite 1754/0; connectivity live-proven against an OpenRouter stand-in (345 models, `pong`). Phases 1/2/4 of production-roadmap **A2** finalised. **Phase 3 (live capability dogfood run) remains a PENDING follow-up** gated on a deployer-supplied endpoint (SC6–SC8 deferred by design; adapter question answered in writing — none needed). | Claude |
| 2026-07-13 | task.103 | **Accepted + merged** (PR #422 → develop, QA gate PASS 100/100) via `/develop-next`. Shipped the portable, cloud-agnostic runtime container + deployment contract: multi-stage `Dockerfile` (`node:22.13-slim`/glibc, self-launching `.mastra/output/` bundle entrypoint, non-root, `HEALTHCHECK GET /api/agents` on `:4111`), `.dockerignore`, `docker-compose.yml` (optional `.env`, named `/app/data` volume), and `docs/deployment/{index,deployment-contract.md}` (full env/secret surface + `CRED_<REF>_*` triples + port/healthcheck/storage/egress, all generic). Additive — zero source changes. Verified end-to-end on Docker 29.4.1 (build exit 0, container healthy, `GET :4111/api/agents`→200, storage persisted); full suite 1754/0. Completes production-roadmap **A7/A8**. | Claude |
| 2026-07-13 | task.104 | **Accepted + merged** (PR #423 → develop, QA gate PASS 100/100, 2 cycles) via `/develop-next`. Added the additive `SYNTACT_STORAGE_BACKEND` storage-backend selection seam (new `src/mastra/storage-backend.ts`: `resolveStorageBackend`/`createCompositeStorage`, `local` default = byte-for-byte the current LibSQL + DuckDB composite store; non-`local` fails fast) mirroring the sandbox `resolveProvider` precedent, wired `index.ts` through it; ran the exhaustive MCP-surface audit (surface = **none**, all 11 tool-bearing agents inspected, direct-SDK tracker clients); published `docs/deployment/storage-state-contract.md` (two-domain backend contract traced to code, seam + local default, observability retention/rotation requirement, deploy-time injection). Kept the resolver in its own module (index.ts not import-safe); qa-fix cycle strengthened the local-branch test to pin composite id + per-domain backend engine. Full suite 1759/0. Completes production-roadmap **A5/A6**. | Claude |
| 2026-07-14 | task.113 | **Added to Phase 1** (Framework hardening). New observability item — universal per-run + per-stage token-consumption ledger (reviewed, issue [#440](https://github.com/Gamaroff/syntact/issues/440), Ready for Development). `develop-task`-able now: deps `105` shipped, no external inputs. Continuation of the A9/A10 observability lineage. | Claude |
| 2026-07-13 | task.105 | **Accepted + merged** (PR #424 → develop, QA gate PASS 100/100, 1 cycle) via `/develop-next`. Added an in-spine, uncapped-by-default token/duration budget mechanism (roadmap **A9** / risk **R4**): pure zero-import `isRunOverBudget` predicate + env-resolved ceiling (`PIPELINE_MAX_TOKENS`/`PIPELINE_MAX_DURATION_MS`, seeded once into durable `state.runBudget`) enforced at the develop-loop & QA-loop checkpoints; on breach the run degrades to a clean, **non-interactive** `budget-exceeded` INCONCLUSIVE terminal (task.96 `infra-error`-class preserve-return, out of `NON_ACCEPT_TERMINAL_REASONS`, enum-synced) — bounds cost before the next agent call without polluting accept-rate. Authored the provider-neutral Prometheus token/cost metrics contract (names/types/labels + 3 alert conditions), exporter/sink ADR-note (recommended `/metrics` route; existing exporters aren't drop-in scrape targets), and deployer ceiling-derivation guidance in `docs/deployment/observability-metrics-contract.md`; updated roadmap A9/A10/R4 + `.env.example`. Adversarial diff review 0 correctness bugs; full suite 1772/0. Completes production-roadmap **A9/A10** — **Phase 2 deployment contracts (101/103/104/105) now all shipped**. | Claude |
| 2026-07-14 | task.113 | **Accepted + merged** (PR #441 → develop, QA gate PASS 95/100, 1 cycle) via `/develop-next`. Shipped the universal per-run + per-stage token-consumption ledger: a shared crash-safe `recordLiveRunTokens` funnel writing a central committed `docs/testing/token-ledger.jsonl` (idempotent-by-`runId`, `partial` crash rows w/ partial→final promotion, `entrypoint` tag) wired into every live entrypoint (`run-e2e-live`/`dogfood-cycle`/`pipeline` in a `finally`; eval-matrix transitive), per-stage `:data:v2` enrichment of the in-repo `token-cost-ledger.md` (tolerant v1 parse), a deterministic `### Token Usage` block in the Dev/Implementation Record (gated by `PIPELINE_WRITE_DEV_RECORD_TOKENS`, inverse axis of `writeCentralLedger` so golden docs stay untouched), a durable `npm run token-report`, and annotation of the 3 unrecoverable null `live-trend.jsonl` rows. Composes 4 existing assets (usage-accounting + live-trend + token-cost-ledger + task.73 stage-events) with no new counter/append/capture path. Adversarial diff review 0 high-confidence bugs (2 cleanups fixed forward); full suite 1801/0. Continues the A9/A10 observability lineage. | Claude |
| 2026-07-17 | 119–132 | **Added PHASE 3 — Staging-readiness hardening** (14 rows; live-validation gate renumbered to PHASE 4). Derived from the 2026-07-17 staging-readiness assessment: P0 blockers (`119` API auth, `120` vLLM-seam validation, `121` Bitbucket/Jira validation, `122` unattended trigger, `123` durable storage), P1 (`124` correlated observability, `125` metrics + server tests, `129` format gate, `130` remote CI), P2 (`126` coverage, `127` load/concurrency, `128` remote-mutation step tests), and two `manual` stakeholder decisions (`131` autonomy policy, `132` secrets store). All 14 have co-located task docs + plans (`docs/tasks/task.119…132`), GitHub issues [#450–#463], and registry rows. `deps:` encode sequencing (`122`→`123`; `125`→`119,122`; `127`→`122,125`; `130`→`129`). Verified: `select-next.mjs` lints clean and returns `selected: 119`. | Claude |
| 2026-07-17 | task.121 | **⏭️ SKIP** — marked skip (mirrors `120`) during a `/develop-next` run: task.121 requires cassettes/live-smoke/dogfood against a **real Bitbucket workspace + Jira project**, its DoD explicitly bars synthesised cassettes, and provisioning that substrate is out of scope (deployer). No Bitbucket/Jira credentials or `JIRA_URL` exist in the environment, so the pipeline HALTed pre-branch (nothing created). Remove the SKIP marker when a throwaway Bitbucket workspace + Jira project + `CRED_*` are available. | Claude |
| 2026-07-17 | task.125 | **Accepted + merged** (PR #469 → develop, QA gate PASS 95/100, 2 cycles) via `/develop-next`. Expanded the `/metrics` surface (task.117) with operational metrics — an in-flight-run gauge (`syntact_pipeline_runs_in_flight`, leak-free by symmetric inc/dec + 0-clamp, server-scoped), HTTP request-rate/latency (`syntact_http_requests_total{method,route,status}` + `_duration_seconds` via a `server.middleware` with a cardinality-bounded route label; error-rate = the `status=~"5.."` share), and per-stage timing (`syntact_pipeline_stage_duration_seconds{kind,stage}` folded at the terminal from `state.stageEvents`) — the four §2 metrics render first, byte-stable. Added `src/mastra/server/`'s first HTTP-layer contract tests (`/metrics` exposition + `requiresAuth:false`, and the `/api/*` auth boundary — runs routes inherit task.119). Resolved the CLI-run durability blind spot by routing decision (staging runs go through the task.122 server surface; push-gateway/persisted-registry considered + rejected), documented in `observability-metrics-contract.md` §2/§3/§6 with starter alert expressions. QA cycle 1 (CONCERNS) caught the error-rate metric mislabeling uncaught 5xx as `status="200"` (Hono onError ordering) → qa-fix recorded 500 on the throw path + regression test; cycle 2 PASS, adversarially verified. Full suite 1931/0. Closes staging-readiness **P1-8/P2-14**. | Claude |
| 2026-07-17 | task.123 | **Accepted + merged** (PR #466 → develop, QA gate PASS 100/100, 2 cycles) via `/develop-next`. Shipped the `postgres` durable storage backend (roadmap **A5**): a single `@mastra/pg@^1.15.1` `PostgresStore` (peer-compatible with core 1.50.x) bound to BOTH domains via `SYNTACT_STORAGE_BACKEND=postgres` + `SYNTACT_STORAGE_POSTGRES_URL` (fail-fast, lazy construction) — run state survives restarts and observability becomes retention-capable. Added framework-native table-granular retention (`SYNTACT_STORAGE_RETENTION` JSON → `RetentionConfig`, threaded additively so `local` stays byte-for-byte) applied by `pruneStorage()` / `npm run prune-storage` (bounded/resumable cron entry point, per-pass caps, `--drain`). Answered the "backends required + why" determination (both domains need durability) in `storage-state-contract.md` §1; documented the DuckDB-`local` no-native-retention caveat (bounded observability ⇒ postgres). 21 unit tests incl. a network-free `prune()` bounded-growth proof + an opt-in live-Postgres integration spec (durable-across-restart + prune), **live-proven against a Docker `postgres:16-alpine`**; QA cycle 1 CONCERNS (dead `--drain` loop + retention shape guard) → qa-fix → PASS. Full suite 1857/0/2-skip; typecheck 0; lint clean. | Claude |
| 2026-07-17 | task.119 | **Accepted + merged** (PR #465 → develop, QA gate PASS 100/100, 1 cycle) via `/develop-next`. Shipped the config-driven, fail-closed API auth seam for the Mastra trigger surface (P0-1): new `src/mastra/server/auth-backend.ts` `resolveApiAuth()` (dependency-free discriminated union mirroring the storage/sandbox resolve-seam; `SYNTACT_API_AUTH_MODE` `none`-default + `SYNTACT_API_AUTH_TOKEN`), wired into `index.ts` as a conditional `server.auth = SimpleAuth` (built-in, EE-license-exempt) with a null-prototype tokens map + explicit headers, a loud boot WARNING when unauthenticated, and `/metrics` kept open (`requiresAuth:false`). Review corrected the `experimental_auth`→`server.auth` API-drift (installed `@mastra/core@1.50.1`). Docs: `.env.example` group, `deployment-contract.md` §3a + healthcheck-interaction note, `SECURITY.md`. Live-verified boot-and-curl matrix (no-bearer/wrong/`__proto__`/`toString`→401, Bearer + X-Playground-Access→200, `/metrics`→200 open); 12 unit tests; full suite 1841/0. Unblocks the least-privilege review (T9). | Claude |
| 2026-07-17 | task.124 | **Accepted + merged** (PR #468 → develop, QA gate PASS 92/100, 2 cycles) via `/develop-next`. Shipped correlated run observability (P1-6/P1-7): three seams making one run traceable across logs→traces→metrics by `runId`. New pure `@mastra/*`-free `src/mastra/logging.ts` — config-driven log FORMAT (`resolveLoggerOptions`: `LOG_FORMAT`/`NODE_ENV`→JSON in prod, pretty in dev; `LOG_LEVEL` validated against the accepted set → `info` fallback so a typo can't crash boot) wired at `index.ts`, plus a `runId` child-logger (`bindRunLogger`) stamping the run-boundary terminal line at the factory `onFinish`/`onError`. New `src/mastra/evals/trace-query.ts` `queryRunTraces` (observability first-class `runId` filter) + `npm run trace-by-run` CLI over the DuckDB store. Docs: new `docs/runbooks/troubleshoot-run-by-runid.md`, observability-contract §6a, `.env.example`, CHANGELOG. **QA cycle 1 FAIL — a CLI integration smoke + adversarial code-review subagent (verified against installed `@mastra/duckdb`) caught two real HIGH bugs the unit tests missed:** the trace-query read `res.traces` instead of Mastra's `spans` field and passed the schema-rejected `perPage: false`, making Phase 3 non-functional against the real store (plus a MEDIUM boot-crash on an invalid `LOG_LEVEL`); qa-fix cycle 1 fixed all four (re-smoke also surfaced a follow-on `perPage` cap of 100) → **PASS**, re-proven functional against the real DuckDB store. +24 unit tests; full suite 1907/1909 (0 fail); typecheck + lint clean. Security: only `runId` bound — `SensitiveDataFilter` covers traces not log lines, sink-side redaction documented as the operator's responsibility. Residual follow-up: broad per-call-site `runId` propagation + the pre-existing `report.ts` `res.traces` pattern. | Claude |
| 2026-07-17 | task.122 | **Accepted + merged** (PR #467 → develop, QA gate PASS 100/100, 2 cycles) via `/develop-next`. Shipped the async unattended job-intake trigger (P0-4): `POST /api/runs` (validate `{kind,input}` → start the workflow in the background → return `{runId}` with 202) + `GET /api/runs/:id` (poll → `{status, phase, accepted, terminalReason, inconclusive, outcomeLabel, tokenUsage}`), on new `src/mastra/server/runs-route.ts` + pure `@mastra/core`-free helpers `pipeline/job-intake/{submit-run,run-status,queue-consumer}.ts`, registered additively. Routes inherit the task.119 auth (fail-closed); reuse Mastra's run lifecycle + `runId` — **no parallel state store**. Optional broker-gated queue-consumer seam (`SYNTACT_JOB_QUEUE_URL`, inert default, DI broker binding — no AMQP dependency shipped). Review corrected a stale `amqplib`-installed claim. **QA cycle 1 FAIL — adversarial diff review caught a real HIGH bug (CR-1):** `GET /runs/:id` read state via the workflow-level `getWorkflowRunById` projection, which strips the `__state` carrying `terminalReason`/`tokenUsage`, so a `bail()`ed non-acceptance would falsely report `accepted:true`; qa-fix cycle 1 read the raw snapshot's `context.__state` via storage (+ CR-1 regression test) → **PASS**. 25 job-intake tests; full suite 1885/0/2-skip; typecheck + lint clean. Docs: runbook async section, `deployment-contract.md` §3b, `.env.example`. Distinct from task.118 model transport; needs durable state (`123`, shipped). | Claude |
| 2026-07-18 | task.126 | **Accepted + merged** (PR #470 → develop, QA gate PASS 95/100, 1 cycle) via `/develop-next`. Shipped code-coverage measurement + a threshold gate (assessment **P2-12**): `npm run test:coverage` runs the existing suite under Node's native `--experimental-test-coverage` — **no new dependency**, because the task's headline MEDIUM risk (that the flag is incompatible with `--experimental-strip-types`) was **empirically disproven during review**, so the planned `c8` fallback was dropped rather than added speculatively. Baseline **96.84% lines** (91.69% branches / 93.58% functions, 1,933 tests); **95% line floor** enforced via `--test-coverage-lines=95`, with spec/harness files excluded from the denominator (the unfiltered 98.29% was the suite scoring itself). The gate **replaces** rather than supplements the `npm test` step in both `ci.yml` and `.githooks/pre-push` — coverage is a strict superset, so a second run would double suite wall-clock on every push. Two honest residuals, both documented rather than hidden: (1) **Phase 3 narrowed a stated deliverable** — SC3 ("non-null `coveragePct`") was rewritten because `scripts/e2e/eval-{matrix,grade-pr}.ts` grade **dogfood-repo** artifacts, so syntact's own coverage would score the wrong subject; challenged in QA and **upheld**, with rationale comments left at both call sites; (2) the reported figure spans only the **strip-types-loadable subset (135/245 files, ~55%)**, not the repo. QA additionally demonstrated a **coverage denominator ratchet** — deleting a spec *raises* the reported number (72.53%→82.30%) and `--test-coverage-include` cannot mitigate it — and measured the previously-unbudgeted **1.74×** pre-push instrumentation cost; both are now documented in `tech-stack.md` with a reviewer instruction, and a mechanical guard is recorded as **open follow-up**. Finalise caught that the gate change had made `README.md` and `AGENTS.md` state something *factually false* about what CI runs, and left `CONTRIBUTING.md` + the PR template naming a stale gate — all four corrected. Full suite 1933/0; four-gate merge check green. | Claude |
