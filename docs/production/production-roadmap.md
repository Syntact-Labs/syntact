# Production Roadmap — Syntact develop-task / develop-story Pipelines

**Purpose:** The single master plan for taking the `develop-story` and `develop-task` workflow
pipelines from "dogfood-proven on a workstation" to "running in production on company Kubernetes."
It bridges two bodies of work that today live apart: the **framework hardening** owned by the
`syntact` team, and the **infrastructure deployment** already scoped as tasks RAPP-537…RAPP-551 in
the `rebirth-wallet` repo.

**Audience:** syntact engineers, the platform/infra owner (Daniel), and the stakeholders who sign
off go-live.

**Status:** Draft v1 — 2026-07-10. Owner: syntact team. Supersedes ad-hoc readiness notes.

**How to read this:** §1–2 give the verdict and the current state. §3 is the model (two tracks).
§4 is the syntact-owned hardening work. §5 points at the existing infra plan. **§6 is the
highest-value section** — it answers, deliverable by deliverable, every question the rebirth-wallet
cards defer to "the syntact team." §7 sequences everything into phases; §8–10 are risks, open
decisions, and the exit criteria.

> **Update — 2026-07-11: the deployment track was genericized.** The syntact-owned
> deployment-readiness work has been reshaped to keep this repo **infrastructure-agnostic** —
> it must deploy to *any* Docker/Kubernetes setup, not one company's stack. Portable seams +
> env-driven contracts now live in a neutral **`docs/deployment/`** tree (Dockerfile,
> `docker-compose` example, and per-concern contract docs); company/infra specifics
> (Hetzner, Nexus, Helm/Argo, named endpoints/backends) and any source-control / project-tracker
> dependency were removed from the deployment tasks and pushed out to the deployer's own infra
> repo. Task outcome: **kept + genericized** — `task.101` model-provider seam, `task.103`
> containerization + deployment contract, `task.104` storage/state contract, `task.105`
> observability-metrics contract; **removed as out-of-scope for infra-agnostic deployment** —
> `task.102` (Bitbucket/Jira tracker fit), `task.106` (approval-gate policy), `task.107`
> (pipeline E2E acceptance criteria). The A-items below (A3 tracker, A4 autonomy, A11
> acceptance, and the infra specifics in A7/A8/A9/A10) remain the historical company-track
> record; they are superseded for the syntact repo by the generic `docs/deployment/` contracts.

---

## 1. Verdict

**The pipeline *logic* is production-grade; the *operational surface and the target-environment fit*
are not yet.** These are separable problems.

- What works: both pipelines are one well-factored shared spine, dogfood-proven end-to-end, with a
  green test suite and real resilience work behind it. On its validated substrate (GitHub repos,
  DeepSeek via the Anthropic-protocol gateway, a workstation) it reliably produces correct results.
- What's missing is **not correctness** — it's (a) operational packaging (container, GitOps,
  secrets, observability, storage), which the rebirth-wallet tasks already scope, and (b)
  **target-environment fit**: the production substrate differs from the validated one in two ways no
  dogfood run has exercised — the **model/protocol** (local vLLM vs. DeepSeek/Anthropic-protocol) and
  the **tracker** (Bitbucket + Jira vs. GitHub). Those two seams are the principal technical risk and
  are called out explicitly below.

We do **not** recommend calling the pipelines production-ready until the Track A hardening items and
the Wave-4 validation gate (RAPP-546) both pass on the real substrate.

---

## 2. Where we are today (evidence)

| Dimension | State | Evidence |
|---|---|---|
| Pipeline logic | Dogfood-proven, both paths | `docs/testing/dogfood-run-2026-07-10-run4.md` — task + story both accepted, exit 0, no regressions/transport errors/fallbacks |
| Recent reliability work | task.90–99 all landed & merged to `develop` | Staging drops, story QA-gate parity, NFR parity, transport resilience (task.96), early-accept + cross-cycle ledger (task.98/99) |
| Unit tests | **1665 / 1665 pass**, 0 fail | `npm test` (node `--experimental-strip-types --test`), 138 suites, ~110s |
| Typecheck / lint / registry | All pass locally | `tsc --noEmit` 0 errors; `biome lint` 0 errors; `sync-registry --check` in sync |
| Resilience | Transport retry wired into **both** paths at all primary model seams | task.96 — `generateStructuredResilient` = structured-output retry + `withTransportRetry`; graceful `infra-error`/INCONCLUSIVE terminal class |
| Cost visibility | Token usage tracked & surfaced per run | `readRunTokenUsage`, `state.tokenUsage` |
| Deploy surface (today) | `mastra build` → `.mastra/output/`; `mastra start` serves it; REST API on :4111 | `docs/runbooks/run-mastra-server.md`, `trigger-develop-pipeline.md` |
| Approval / autonomy | Opt-in HITL gates already built; default empty = fully autonomous | `docs/runbooks/hitl-pr-approval-gates.md` (task.82) |

**Known gaps carried into this roadmap (from the readiness assessment):**

1. **CI governance is off** — every GitHub Actions workflow (`ci.yml`, `e2e*.yml`, `harness.yml`) is
   `disabled_manually`; the entire task.90–99 series merged with **no automated enforcement**. Green
   state is currently verified only by local runs.
2. **No unattended production trigger** — only an in-memory single-session CLI (`npm run pipeline`)
   and the Mastra server REST API. No queue/webhook/cron.
3. **Local-file storage** — LibSQL `mastra.db` + a multi-GB `observability.duckdb`, CWD-relative.
   Not durable/shared.
4. **No in-run cost/rate cap** — only loop caps (`MAX_ITER=5`, `MAX_QA_CYCLES=5`); token budget
   ceilings live only in the e2e harness, not the spine.
5. **No real remote sandbox provider** — `SYNTACT_SANDBOX_PROVIDER` has only `local` and
   `remote-stub`.
6. **Validated against exactly one repo + one model family + one tracker** — GitHub
   `Gamaroff/syntact-dogfood`, DeepSeek via OpenModel (Anthropic protocol). Production is Bitbucket +
   Jira + local vLLM.
7. **Residual seams** — a live `QA_LEDGER_DEBUG_DIR` debug hook in the QA path; two auxiliary
   develop-loop agent calls (`surfaceMapAgent`, `loopAuditAgent`) bypass the resilient retry wrapper.

---

## 3. The two-track model

```
Track A — Framework production-hardening        Track B — Infra deployment
(syntact repo, this document §4)                (rebirth-wallet RAPP-537…551, §5)
──────────────────────────────────────          ──────────────────────────────────
A1  Re-enable CI governance                     T13 Cluster access & RBAC
A2  Model/protocol fit (vLLM, local models)  ──▶ T2  Local LLM endpoint
A3  Tracker fit (Bitbucket + Jira)           ──▶ T9/T10 (validation)
A4  Autonomy/approval policy                 ──▶ T9  Security review
A5  State/storage contract                   ──▶ T14 State & data backends
A6  MCP tool-surface audit                   ──▶ T15 MCP server scoping
A7  Secrets contract                         ──▶ T3  Secrets onboarding
A8  Container inputs (image, entrypoint…)    ──▶ T4/T6 Container + Helm
A9  Cost / rate controls                      ──▶ T8  Observability & cost
A10 Observability metric contract            ──▶ T8
A11 E2E pass/fail criteria                    ──▶ T10 Validation gate
A12 Debug-seam & aux-retry cleanup
```

**The tracks are coupled by §6.** Nearly every rebirth-wallet card ends with "defer to the syntact
team" for a framework internal. Track A's job is to *produce those answers as concrete artifacts* so
Track B is unblocked. Do not treat them as sequential — Track A answers are Track B's inputs, so they
run largely in parallel, converging on the Helm chart (T6) and the validation gate (T10).

---

## 4. Track A — Framework production-hardening (syntact-owned)

Ordered by leverage. Effort estimates are engineering-days for the syntact team; "Answers" names the
rebirth-wallet card each item unblocks.

### A1. Re-enable CI governance — *do first, ~0.5d*
The cheapest, highest-leverage fix. **Enforced locally (task.100, 2026-07-11):** because
`Gamaroff/syntact` is a **private** repo with **no GitHub Actions credits**, A1 is delivered as a
zero-cost committed `pre-push` git hook (`.githooks/pre-push` via `core.hooksPath`, auto-installed by
the `prepare` npm script) that runs the same four gates (typecheck → lint → `sync-registry --check` →
test) and blocks a red push to `develop`. `--no-verify` is the documented emergency bypass. **GitHub
Actions re-enable is deferred** (Phase 3, optional — only when Actions credits exist; `ci.yml` and the
scheduled `e2e-live.yml`/`harness.yml`/`e2e.yml` stay `disabled_manually` until then). The hard,
non-bypassable remote gate is **Bitbucket Pipelines** (RAPP-541 / T5) at deploy time. Nothing should
merge to `develop` without a green gate run again. **Answers:** foundation for RAPP-541 (T5 CI).

### A2. Model / protocol fit — *the #1 technical risk, ~2–4d*
The pipeline was hardened against **DeepSeek served over the Anthropic protocol** (OpenModel
gateway). Production serves **local models over an OpenAI-compatible vLLM endpoint**
(`/v1`, chat/completions). Two sub-risks:
- **Protocol:** Mastra's `provider/model` router supports OpenAI-compatible base URLs, so this is
  likely configuration (custom provider + `baseURL`), not code — **but verify**, and confirm whether
  an OpenAI↔Anthropic adapter is needed for any agent that relies on Anthropic-specific behaviour.
- **Model capability (the real risk):** structured output and tool-calling robustness are
  model-sensitive. The codebase already carries scar tissue for this — `jsonStructuredOutput` +
  `extractJsonObject` for DeepSeek's fenced JSON, and the `tool-call-repair` seam for OpenModel
  tiers. **Each local model the vLLM serves must be re-validated** against the QA-loop's structured
  outputs and tool calls before it can back a tier. Map each agent tier → a local model and prove it
  on a full pipeline run. **Answers:** RAPP-538 (T2), gates RAPP-546 (T10).

### A3. Tracker fit — Bitbucket + Jira — *high risk, under-appreciated, ~2–3d*
Every live pipeline run to date targets **GitHub**. Production targets **Bitbucket** (workspace
`mediastream_ag`) for code and **Jira** (project `RAPP`) for issues. The pipeline has Bitbucket/Jira
adapters and sync skills, but the *develop-task/story end-to-end path* (open PR → comment DoD →
transition issue) has not been live-proven on them. Stand up a Bitbucket+Jira equivalent of the
dogfood repo and run both pipelines against it. **Answers:** RAPP-537 (T1 scopes), RAPP-546 (T10).

### A4. Autonomy / approval policy — *decision + wiring, ~0.5–1d*
The capability already exists (task.82): opt-in gates, default empty = fully autonomous;
`pre-finalise` suspends after the PR opens and QA is green, before the run accepts/closes. The open
question RAPP-545 (T9) raises is **policy**, not capability: when running unattended in production,
are the human gates auto-approved, or is a human still required before a PR is accepted and a Jira
issue transitioned? This is a stakeholder decision; wire the chosen gate set into the deployment
config. **Answers:** RAPP-545 (T9).

### A5. State / storage contract — *audit + migrate, ~1–2d*
Today: LibSQL `mastra.db` (Mastra state) + `observability.duckdb`, both local files. Decide the
production backend from the platform-provided set (MySQL/PostgreSQL/Redis/…). Concretely: does a run
need durable cross-process state at all, or is each run self-contained (clone → work → PR) with only
observability needing persistence? Produce the definitive "backends required + why" answer.
**Answers:** RAPP-550 (T14).

### A6. MCP tool-surface audit — *audit, ~0.5d*
The core pipeline drives git and the tracker via direct clients, not MCP servers. Audit the *actual*
MCP dependency of a production run and produce the least-privilege list (likely minimal/none for the
core loop). Don't over-grant. **Answers:** RAPP-551 (T15).

### A7. Secrets contract — *spec, ~0.5d*
Produce the exact secret list and injection shape the runtime needs: LLM key(s), git token(s),
tracker token(s), mapped via the `credentialsRef` → `CRED_<UPPER_SNAKE>_<KEY>` convention
(`secret-backend.ts`). State whether the runtime wants env vars or mounted files. Feeds the
Vault-vs-native-Secrets decision. **Answers:** RAPP-539 (T3).

### A8. Container inputs — *author Dockerfile + spec, ~1d*
There is **no Dockerfile today**. Author a multi-stage image and pin the runtime facts the rebirth
cards only assume: **Node ≥ 22.13.0** per `engines.node` and the CI matrix (the T4 card assumes
Node 24 — reconcile), entrypoint (`mastra start` against the built `.mastra/output/`), healthcheck
(`GET /api` on :4111), and the workload shape — is this a long-running **Service** (REST-triggered)
or a **Job/CronFile** per run? Recommend long-running Service given the REST trigger surface.
**Answers:** RAPP-540 (T4), RAPP-542 (T6).

### A9. Cost / rate controls — *implement, ~1d*
Add an in-run token/cost ceiling that halts a run cleanly (the only bounds today are the loop caps).
Reuse the harness's `E2E_LIVE_MAX_TOKENS` / `MAX_DURATION_MS` idea but enforce it inside the spine so
a pathological production run can't burn unbounded local-GPU time. **Answers:** RAPP-544 (T8).
**Status: ✅ done (task.105).** In-spine, uncapped-by-default budget (`PIPELINE_MAX_TOKENS` /
`PIPELINE_MAX_DURATION_MS`) enforced at the develop-loop & QA-loop checkpoints; on breach the run degrades
to a clean, non-interactive `budget-exceeded` INCONCLUSIVE terminal (task.96 `infra-error`-class). Ships
inert by default (mitigates **R4**). Deployer ceiling-derivation guidance in
`docs/deployment/observability-metrics-contract.md`.
**Correction (task.117):** the `PIPELINE_MAX_DURATION_MS` half was **inert** when task.105 landed — it
reads `state.startedAt`, which was declared but never written, so `elapsedSinceStart` returned `NaN` and the
duration ceiling could never fire. The token half worked; the duration half did not. task.117 wrote the
`startedAt` anchor, so the duration bound is **now genuinely enforced** (see A10 below and `CHANGELOG.md`
`Changed`).

### A10. Observability metric contract — *spec + wire, ~1d*
Define the token-usage/cost metric the framework emits and its format, so T8 can scrape it
(Prometheus) and alert on failures, stuck QA loops, and cost spikes. The optional
`MastraPlatformExporter` and the DuckDB exporter exist; decide the production sink. **Answers:**
RAPP-544 (T8).
**Status: ✅ done (task.105 spec; task.117 route).** Provider-neutral Prometheus token/cost metrics contract
(names/types/labels + three alert conditions) and the exporter/sink ADR-note authored in
`docs/deployment/observability-metrics-contract.md` (task.105). **task.117 wired the route** the ADR-note
recommended: `GET /metrics` serving the four §2 metrics as hand-written Prometheus text exposition with **no
new dependency** — closing the Phase-3 scope decision that had left the route "documented, not wired". The
concrete scrape topology and sink stay deployer-owned; metrics are per-serving-process (contract §6).

### A11. E2E pass/fail criteria — *define, ~0.5d (joint with stakeholders)*
The validation gate (T10) needs concrete thresholds: success rate over N runs, QA-loop convergence
bound, per-run cost bound, tracker-transition correctness, provider-neutrality. Propose these from
the dogfood trend data (`docs/testing/live-trend.jsonl`) and confirm with stakeholders. **Answers:**
RAPP-546 (T10).

### A12. Debug-seam & aux-retry cleanup — *hardening, ~0.5d*
Gate the live `QA_LEDGER_DEBUG_DIR` hook behind a build flag, and wrap the two un-retried auxiliary
develop-loop agent calls (`surfaceMapAgent` stale-plan re-map, `loopAuditAgent`) in
`withTransportRetry` for parity with the QA loop's aux agents. **Answers:** hardening for RAPP-546.

**Track A total: ~12–17 engineering-days**, heavily parallelisable. A2 and A3 dominate the risk.

---

## 5. Track B — Infra deployment (already scoped in rebirth-wallet)

Track B is **already planned in full** as RAPP-537…RAPP-551, sequenced into 6 waves
(`~/Development/Rebirth/rebirth-wallet/docs/tasks/task-progress-tracker.md`). Do not duplicate it
here — this roadmap consumes it. Summary of the target and sequence:

- **Target substrate:** Hetzner `development-1` Kubernetes, namespace `rebirth-dev-1` (staging/prod
  namespaces TBD), fronted by Rancher + AzureAD SSO over corporate VPN. **vLLM** (OpenAI-compatible)
  for models, **Nexus** registry, **Argo CD** GitOps, **Bitbucket Pipelines** CI, **Longhorn**
  storage, **Vault or native k8s Secrets** (undecided), Prometheus/Loki observability. Hard
  constraint: **namespace-scoped only — no CRDs, no cluster-wide changes.**

| Wave | Tasks | Gist |
|---|---|---|
| 0 — Foundations | T13 cluster access, T1 service accounts, T4 containerize | Operator can reach the cluster; framework has its own identities; image builds |
| 1 — Provisioning | T2 vLLM, T3 secrets, T14 state backends, T15 MCP, T5 CI | Resolve every input the Helm chart needs (fan-out ×5) |
| 2 — Package | T6 Helm chart & manifests | The integration hub — consumes all Wave-1 outputs (8h, critical path) |
| 3 — GitOps/obs/sec | T7 Argo CD, T8 observability, T9 security review | Deploy path, telemetry, least-privilege audit (fan-out ×3) |
| 4 — Validation gate | T10 hardening & E2E | Full pipelines E2E in staging vs. agreed criteria; **go/no-go** (8h) |
| 5 — UAT & runbook | T11 | Stakeholder acceptance + operational runbook |
| 6 — Go-live | T12 | Production cutover + final sign-off |

Critical path ~36h wall-clock fully parallelised; ~60h total effort across the 15 cards.

---

## 6. The bridge — answering rebirth-wallet's "ask the syntact team" questions

This is the coupling layer. Each row is a question a rebirth-wallet card defers to the syntact team;
the deliverable is the Track A item that answers it. **Producing these unblocks Track B.**

| Rebirth card | Deferred question | Syntact deliverable (Track A) | Status |
|---|---|---|---|
| T2 / RAPP-538 | Tier → local-model mapping; OpenAI↔Anthropic adapter needed? | **A2** — validated tier→vLLM-model map + protocol config | ❑ open |
| T2 / RAPP-538 | Acceptable latency/cost on local models | **A2 + A11** — measured, threshold agreed | ❑ open |
| T3 / RAPP-539 | Exact secret list + env-vars-vs-files | **A7** — secret contract doc | ❑ open |
| T4 / RAPP-540 | Base image, runtime version, entrypoint, healthcheck | **A8** — Dockerfile + runtime spec (Node ≥22.13, not 24) | ❑ open |
| T5 / RAPP-541 | Real lint/test commands + coverage gate | **A1** — CI recipe (`typecheck→lint→registry→test`) | ✔ known, needs handoff |
| T6 / RAPP-542 | Workload shape (Service/Job/CronFile), Ingress, in-ns RBAC verbs, egress allow-list | **A8 + A6** — workload = long-running REST Service; egress = LLM + git + tracker + registry | ❑ open |
| T8 / RAPP-544 | Token/cost metric name + format | **A10** — observability metric contract | ❑ open |
| T9 / RAPP-545 | Unattended: gates auto-approved or human required? | **A4** — autonomy/approval policy decision | ❑ decision needed |
| T10 / RAPP-546 | Concrete E2E pass/fail criteria + fixtures | **A11 + A3** — thresholds + Bitbucket/Jira fixture repo | ❑ open |
| T14 / RAPP-550 | Which data backends does it need? | **A5** — state/storage contract | ❑ open |
| T15 / RAPP-551 | Which MCP servers/tools? | **A6** — MCP surface audit (likely minimal) | ❑ open |

**Two seams the rebirth cards do not yet capture — add them to T10's scope:**

1. **Tracker seam (A3).** All live validation is GitHub; production is Bitbucket + Jira. The
   end-to-end tracker path must be proven on the real trackers, not assumed from adapter existence.
2. **Model seam (A2).** All live validation is DeepSeek/Anthropic-protocol; production is local vLLM
   models. Structured-output and tool-calling robustness are model-sensitive and must be re-proven.

---

## 7. Unified phased roadmap

Phases interleave the two tracks. Track A items feed Track B waves; the gate between "hardening" and
"deploy" is that §6's answers exist.

**Phase 0 — Baseline & governance (days 0–2)**
- A1 re-enable CI + branch protection on `develop`; confirm green.
- Wave 0 kickoff: T13 cluster access, T1 service accounts, T4 containerize (needs A8 draft).
- Resolve the two premise-changing decisions early (see §9): secrets store, autonomy policy.

**Phase 1 — Answer the inputs / provision (days 2–8, heavy parallelism)**
- Track A produces §6 answers: A2 (model fit), A3 (tracker fit), A5 (state), A6 (MCP), A7 (secrets),
  A8 (container), A10 (metric contract).
- Track B Wave 1 consumes them: T2, T3, T14, T15, T5.
- A2 and A3 are the long poles — start them day 0.

**Phase 2 — Deployment package (days 8–11)**
- Track B Wave 2: T6 Helm chart (consumes every Phase-1 answer). Single-threaded critical path.
- Track A finishes A9 (cost caps), A12 (seam cleanup) in parallel.

**Phase 3 — GitOps, observability, security (days 11–13)**
- Track B Wave 3: T7 Argo CD, T8 observability (consumes A10), T9 security (consumes A4 autonomy
  decision).

**Phase 4 — Validation gate (days 13–16) — GO/NO-GO**
- Track B Wave 4: T10 runs full `develop-story` + `develop-task` in staging against the A11 criteria,
  **on the real substrate** (vLLM local models + Bitbucket/Jira). This is where A2 and A3 are
  ultimately proven. No production without a recorded PASS.

**Phase 5 — UAT & runbook (days 16–18)**
- Track B Wave 5: T11 stakeholder UAT + operational runbook (extend the existing
  `docs/runbooks/` set — `run-mastra-server.md`, `trigger-develop-pipeline.md`,
  `hitl-pr-approval-gates.md` — with the K8s operational procedures).

**Phase 6 — Go-live (days 18–20)**
- Track B Wave 6: T12 production cutover, post-deploy verification, final sign-off.

*(Day numbers are relative ordering, not a committed schedule; they assume the cross-cutting
decisions in §9 are answered promptly and staffing allows the fan-outs.)*

---

## 8. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Local vLLM models can't sustain the QA-loop's structured output / tool-calling (model seam) | **Med–High** | **High** — blocks the whole value prop | A2 early; keep the `jsonStructuredOutput`/`tool-call-repair` seams; if a model fails, escalate model choice with Daniel; provider-neutral fallback |
| R2 | Bitbucket/Jira end-to-end path has latent defects (tracker seam) | Med | High | A3 — dedicated Bitbucket+Jira fixture run before T10 |
| R3 | Secrets premise flip (Vault → native k8s Secrets) re-scopes T3/T6/T9 | Med | Med | Resolve §9-D1 in Phase 0; A7 is store-agnostic (produces the *list*, not the mechanism) |
| R4 | Unbounded local-GPU cost from a runaway run | Med | Med | ✅ mitigated (task.105 tokens; task.117 duration) — A9 in-spine cost cap landed (uncapped by default; opt-in via `PIPELINE_MAX_TOKENS`/`PIPELINE_MAX_DURATION_MS`); loop caps already bound iterations. **Note:** the `PIPELINE_MAX_DURATION_MS` half was inert (dead `state.startedAt`) until task.117 wrote the anchor — the token half was live from task.105, the duration half only from task.117 |
| R5 | Autonomy policy unresolved → T9 stalls | Med | Med | A4 decision in Phase 0 (stakeholders) |
| R6 | Storage/state assumption wrong (needs a durable backend under load) | Low–Med | Med | A5 audit before T6; default to self-contained runs + persisted observability only |
| R7 | Staging/prod namespaces + envelopes unknown → Waves 2–6 stall | Med | Med | Daniel, §9-D2, resolve before Phase 2 |
| R8 | CI stays off / merges bypass gates again | Low | Med | A1 delivered as a local `pre-push` hook (task.100) — enforced, zero-cost, not optional; `--no-verify` is the only (documented, discouraged) escape. Hard remote gate arrives with Bitbucket Pipelines (T5) or a credited GitHub Actions re-enable |

---

## 9. Open decisions requiring an owner (resolve in Phase 0)

These gate multiple waves; unresolved, they turn downstream tasks red.

- **D1 — Secrets store: Vault or native Kubernetes Secrets?** → Daniel. The approved toolchain was
  Argo/Bitbucket/Nexus and native `create secrets` was granted; Vault was never confirmed. Affects
  T1, T3, T6, T9. If native, T3 may fold into T6. (A7 is written store-agnostically to survive
  either outcome.)
- **D2 — Staging & production namespace names + compute envelopes.** → Daniel. Only `rebirth-dev-1`
  and the Longhorn storage classes are known. Affects T6, T7, T10, T11, T12.
- **D3 — Autonomy policy: are approval gates auto-approved when unattended, or is a human required
  before accept/merge?** → stakeholders + syntact. Affects A4, T9. The capability exists (task.82);
  this is a policy call.
- **D4 — Model/protocol: which local vLLM models back which tier, and is an Anthropic-protocol
  adapter needed?** → syntact + Daniel. Affects A2, T2, T10 — the top technical risk.
- **D5 — Tracker of record for pipeline runs: Bitbucket + Jira confirmed?** → stakeholders. Affects
  A3, T1, T10.

---

## 10. Definition of production-ready (exit criteria)

The pipelines are production-ready when **all** hold:

1. CI governance is enforced on `develop` — locally via the `pre-push` gate hook (A1 / task.100, done); the hard remote gate follows with Bitbucket Pipelines (T5) or a credited GitHub Actions re-enable.
2. Both pipelines complete a full run **on the production substrate** — local vLLM models + Bitbucket
   + Jira — meeting the agreed E2E criteria over N runs (A2, A3, A11 → T10 PASS recorded).
3. The runtime is a scanned, versioned image in Nexus, deployed via Argo CD into the target
   namespace, with secrets injected at runtime (T4, T6, T7, T3).
4. Observability + per-run cost telemetry flow into the company stack with alerts on failure, stuck
   QA loops, and cost spikes (A10, T8); an in-run cost cap is enforced (A9).
5. The security/least-privilege review passes, including the `kubectl auth can-i` boundary matrix and
   the confirmed autonomy/approval policy (A4, T9).
6. Stakeholder UAT sign-off is recorded and an operational runbook exists (T11).
7. Production cutover completes with post-deploy verification and final sign-off (T12).

---

## 11. References

**Syntact (this repo):**
- Readiness evidence: `docs/testing/dogfood-run-2026-07-10-run4.md`, `docs/testing/live-trend.jsonl`
- Operational runbooks: `docs/runbooks/run-mastra-server.md`,
  `docs/runbooks/trigger-develop-pipeline.md`, `docs/runbooks/hitl-pr-approval-gates.md`,
  `docs/runbooks/live-e2e-dogfood-run.md`
- Pipeline spine: `src/mastra/pipeline/factory/create-develop-pipeline.ts`
- Composition root / registration: `src/mastra/index.ts`
- Input schema (REST contract): `src/mastra/pipeline/state/input-schema.ts`
- Credential mapping: `src/mastra/pipeline/tracker/auth/secret-backend.ts`
- Approval gates: `src/mastra/pipeline/gates/` (`resolve-approval-gates.ts`, `approval-gates.ts`)

**Rebirth-wallet (deployment plan):**
- Task registry: `~/Development/Rebirth/rebirth-wallet/docs/tasks/task-registry.md` (RAPP-537…551)
- Sequencing & waves: `~/Development/Rebirth/rebirth-wallet/docs/tasks/task-progress-tracker.md`
- Individual cards: `~/Development/Rebirth/rebirth-wallet/docs/tasks/task.{1..15}.*/`
