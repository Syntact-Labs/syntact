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
| **CI governance** (task 100) | ✅ Complete — enforced via local git hooks (GitHub Actions re-enable deferred to Phase 3 / when credits exist). |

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

# PHASE 3 — Live validation gate (GO/NO-GO — gated on a deployer-supplied substrate)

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
| 2026-07-13 | task.105 | **Accepted + merged** (PR #424 → develop, QA gate PASS 100/100, 1 cycle) via `/develop-next`. Added an in-spine, uncapped-by-default token/duration budget mechanism (roadmap **A9** / risk **R4**): pure zero-import `isRunOverBudget` predicate + env-resolved ceiling (`PIPELINE_MAX_TOKENS`/`PIPELINE_MAX_DURATION_MS`, seeded once into durable `state.runBudget`) enforced at the develop-loop & QA-loop checkpoints; on breach the run degrades to a clean, **non-interactive** `budget-exceeded` INCONCLUSIVE terminal (task.96 `infra-error`-class preserve-return, out of `NON_ACCEPT_TERMINAL_REASONS`, enum-synced) — bounds cost before the next agent call without polluting accept-rate. Authored the provider-neutral Prometheus token/cost metrics contract (names/types/labels + 3 alert conditions), exporter/sink ADR-note (recommended `/metrics` route; existing exporters aren't drop-in scrape targets), and deployer ceiling-derivation guidance in `docs/deployment/observability-metrics-contract.md`; updated roadmap A9/A10/R4 + `.env.example`. Adversarial diff review 0 correctness bugs; full suite 1772/0. Completes production-roadmap **A9/A10** — **Phase 2 deployment contracts (101/103/104/105) now all shipped**. | Claude |
