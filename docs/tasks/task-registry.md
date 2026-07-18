# Task Registry

Central index of standalone technical tasks under `docs/tasks/`. Tasks are not user-facing features
(those live under `docs/prd/`); they are refactoring, infrastructure, tooling, and technical-improvement
work items.

**Next Available Task Number**: 134

## Tasks

| ID | Title | Category | Priority | Status | Created | Issue |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Answer-Relevancy Eval Scorer on the Weather Agent | infrastructure | Medium | ✅ Completed | 2026-06-04 | [#40](https://github.com/Gamaroff/syntact/issues/40) |
| 2 | Workspace file-edit tools for developAgent and qaFixAgent | infrastructure | Critical | ✅ Completed | 2026-06-12 | [#151](https://github.com/Gamaroff/syntact/issues/151) |
| 3 | QA bug-report artifact parity for the develop-story QA loop | infrastructure | High | ✅ Completed | 2026-06-13 | [#153](https://github.com/Gamaroff/syntact/issues/153) |
| 4 | Documentation truth pass — registry, AGENTS.md, orphan steps, stale comments, template code | documentation | Medium | ✅ Completed | 2026-06-13 | [#155](https://github.com/Gamaroff/syntact/issues/155) |
| 5 | Skill bundle fix — remove stale Q3 high-risk-gate text from develop-pipeline step-3 | documentation | Low | ✅ Completed | 2026-06-13 | [#156](https://github.com/Gamaroff/syntact/issues/156) |
| 6 | CI, typecheck, and lint — engineering infrastructure (Biome + GitHub Actions) | infrastructure | High | ✅ Completed | 2026-06-13 | [#157](https://github.com/Gamaroff/syntact/issues/157) |
| 7 | ADR 0002 — skill-to-workflow porting map | documentation | Medium | ✅ Completed | 2026-06-13 | [#158](https://github.com/Gamaroff/syntact/issues/158) |
| 8 | Per-role, env-overridable model configuration | infrastructure | Medium | ✅ Completed | 2026-06-13 | [#159](https://github.com/Gamaroff/syntact/issues/159) |
| 9 | Scorers and evals on production pipeline agents | infrastructure | Medium | ✅ Completed | 2026-06-13 | [#160](https://github.com/Gamaroff/syntact/issues/160) |
| 10 | Registry status automation — sync epic & task registries from frontmatter | infrastructure | Medium | ✅ Completed | 2026-06-13 | [#161](https://github.com/Gamaroff/syntact/issues/161) |
| 11 | NFR9 remote-filesystem provider — route file edits off the host process | infrastructure | Medium | ✅ Completed | 2026-06-13 | [#162](https://github.com/Gamaroff/syntact/issues/162) |
| 12 | Agent tooling hardening — guard hook, new-mastra-component skill, agent-agnostic creds-security-review | tooling | Medium | ✅ Completed | 2026-06-14 | [#171](https://github.com/Gamaroff/syntact/issues/171) |
| 13 | Scrub credentials from non-blocking tracker error logs (with-retry.ts) | infrastructure | Medium | ✅ Completed | 2026-06-14 | [#172](https://github.com/Gamaroff/syntact/issues/172) |
| 14 | Develop-pipeline task-aware lite-mode detection & traceability-mapper gate | refactoring | High | ✅ Completed | 2026-06-19 | [#206](https://github.com/Gamaroff/syntact/issues/206) |
| 15 | Wire tracker status transitions & stage comments into the develop pipeline | infrastructure | Medium | ✅ Completed | 2026-06-19 | — |
| 16 | Align /develop-task skill ↔ workflow/code: docs, status-vocabulary, deterministic lite-mode detection | tooling | Medium | ✅ Completed | 2026-06-19 | — |
| 17 | Reduce story-centric terminology on the generic develop-pipeline task path | refactoring | Low | ✅ Completed | 2026-06-19 | — |
| 18 | Scope pipeline-mode commit staging to an allowlist (stop create-pr sweeping unrelated untracked files) | tooling | Medium | ✅ Completed | 2026-06-19 | — |
| 19 | Align develop-pipeline QA-loop empty-diff safeguard with the /develop-task skill (check after qa-fix, not before) | tooling | Medium | ✅ Completed | 2026-06-20 | [#215](https://github.com/Gamaroff/syntact/issues/215) |
| 20 | Per-stage git/push observability ledger for the develop pipeline (commit hashes, push status, excluded files) | tooling | Medium | ✅ Completed | 2026-06-20 | [#216](https://github.com/Gamaroff/syntact/issues/216) |
| 21 | Align /develop-story skill ↔ workflow: Execution Surfaces section + Phase-0 dedup note (mirror task.16) | tooling | Medium | ✅ Completed | 2026-06-20 | — |
| 22 | Consolidate the develop-story workflow under pipelines/ and neutralise the shared pipeline/ layer (mirror task.17) | refactoring | Low | ✅ Completed | 2026-06-20 | — |
| 23 | Deduplicate the develop-task / develop-story resolve step + helper into a shared neutral module | refactoring | Low | ✅ Completed | 2026-06-20 | — |
| 24 | Implement runStaticGate() — zero-token structural validator before LLM QA agent | infrastructure | Medium | ✅ Completed | 2026-06-20 | — |
| 25 | Implement runTestRunnerGate() — deterministic test execution gate before LLM QA judge | infrastructure | Medium | ✅ Completed | 2026-06-20 | — |
| 26 | Wire StaticGate + TestRunnerGate into QA loop with anti-stagnation indicator | infrastructure | Medium | ✅ Completed | 2026-06-20 | — |
| 27 | Introduce WorkItemDoD schema-driven Definition of Done seam (task + story pipelines) | infrastructure | Low | ✅ Completed | 2026-06-20 | — |
| 28 | Per-run workspace skill discovery — target-repo .agents/skills via hand-rolled skill tools | infrastructure | Medium | ✅ Completed | 2026-06-21 | — |
| 29 | Curated syntact baseline skills layered under target-repo workspace skills | infrastructure | Medium | ✅ Completed | 2026-06-21 | — |
| 30 | Clarification surfacing core — shared renderer + answer-mapping helpers for review/QA gates | infrastructure | Medium | ✅ Completed | 2026-06-24 | — |
| 31 | Surface review/QA clarifications as PR/issue comments via the gate onSuspend transport | infrastructure | Medium | ✅ Completed | 2026-06-24 | — |
| 32 | Interactive CLI runner — draw the developer running the workflow into the clarification loop | tooling | Medium | ✅ Completed | 2026-06-24 | [#240](https://github.com/Gamaroff/syntact/issues/240) |
| 33 | Claude Code skill bridge — replay suspended clarifications through AskUserQuestion | tooling | Medium | ❌ Cancelled | 2026-06-24 | [#242](https://github.com/Gamaroff/syntact/issues/242) |
| 34 | Lint gate — run the target repo's own lint/typecheck as a deterministic QA-loop gate | tooling | Medium | ✅ Completed | 2026-06-24 | [#243](https://github.com/Gamaroff/syntact/issues/243) |
| 35 | Non-lintable standards rules — repo-supplied rule definitions for what a linter can't express | tooling | Low | ⏸️ Deferred | 2026-06-24 | — |
| 36 | Changed-file lint scoping — make the Lint Gate's blocking mode safe on repos with pre-existing lint debt | tooling | Medium | ✅ Completed | 2026-06-25 | [#245](https://github.com/Gamaroff/syntact/issues/245) |
| 37 | Full-spine deterministic harness for the develop-task Mastra workflow | testing | High | ✅ Completed | 2026-06-25 | [#248](https://github.com/Gamaroff/syntact/issues/248) |
| 38 | Live agent-contract smoke for the six develop-task agents | testing | High | ✅ Completed | 2026-06-25 | [#249](https://github.com/Gamaroff/syntact/issues/249) |
| 39 | Controlled single-item live run of develop-task against the syntact-dogfood repo | testing | High | ✅ Completed | 2026-06-25 | [#250](https://github.com/Gamaroff/syntact/issues/250) |
| 40 | Diff-level code-review agent in the Mastra QA loop (pipeline parity) | testing | High | ✅ Completed | 2026-06-25 | [#252](https://github.com/Gamaroff/syntact/issues/252) |
| 41 | Baseline-skill triage & disposition — keep the Mastra baseline minimal | tooling | Medium | ✅ Completed | 2026-06-24 | [#314](https://github.com/Gamaroff/syntact/issues/314) |
| 42 | Scope the develop-task commit stage to the work item (enforce the task.18 allowlist live) | bugfix | Critical | ✅ Completed | 2026-06-26 | — |
| 43 | Finalise stage must promote the work item to accepted and emit a DoD artifact | bugfix | Critical | ✅ Completed | 2026-06-26 | — |
| 44 | Eliminate story/task identity bleed in the develop-task pipeline (params, naming, id interpolation) | bugfix | High | ✅ Completed | 2026-06-26 | — |
| 45 | Dogfood scaffold: exclude vendored tooling from prettier/vitest so format:check + test are green | chore | Low | ✅ Completed | 2026-06-26 | — |
| 46 | Pipeline runner: surface token cost + fix Stage-8 commit log interpolation glitch | enhancement | Low | ✅ Completed | 2026-06-26 | — |
| 47 | Cognee knowledge-graph memory — per-run docs index + recall tool for the develop/QA agents (reverted by task.63) | infrastructure | Medium | ✅ Completed | 2026-06-26 | [#267](https://github.com/Gamaroff/syntact/issues/267) |
| 48 | PreCompact hook: snapshot resume state before removing the develop-pipeline lock | infrastructure | Medium | ✅ Completed | 2026-06-27 | [#269](https://github.com/Gamaroff/syntact/issues/269) |
| 50 | Pipeline-default code-review blocking + re-review on fix cycles (agent-skills v0.17.1 parity) | refactoring | High | ✅ Completed | 2026-06-27 | [#272](https://github.com/Gamaroff/syntact/issues/272) |
| 51 | Keep pipeline-generated docs artifacts out of consumer format gates | infrastructure | Medium | ✅ Completed | 2026-06-28 | [#282](https://github.com/Gamaroff/syntact/issues/282) |
| 52 | develop-task finalise & commit correctness — promote to accepted on PASS; fix story-shaped task commit scope | refactoring | High | ✅ Completed | 2026-06-28 | — |
| 53 | Prove consumer whole-tree format gate stays green end-to-end (dogfood docs/ coverage) | infrastructure | Medium | ✅ Completed | 2026-06-29 | [#286](https://github.com/Gamaroff/syntact/issues/286) |
| 54 | Gate-aware formatter detection in formatGeneratedArtifacts (stop prettier-always-wins) | refactoring | Medium | ✅ Completed | 2026-06-28 | — |
| 55 | Finalise reliability: doc-body read access + durable QA gate artifact | refactoring | High | ✅ Completed | 2026-06-29 | [#288](https://github.com/Gamaroff/syntact/issues/288) |
| 56 | Deterministic Format Gate — self-heal prettier/biome format failures in the QA loop | infrastructure | High | ✅ Completed | 2026-06-29 | — |
| 57 | Pipeline tool-call repair + finalise AC determinism + dogfood run observability | infrastructure | Critical | ✅ Completed | 2026-06-30 | [#295](https://github.com/Gamaroff/syntact/issues/295) |
| 49 | New-developer getting-started guide + dev-environment setup script (incl. local Cognee) | infrastructure | Medium | ✅ Completed | 2026-06-27 | [#270](https://github.com/Gamaroff/syntact/issues/270) |
| 58 | QA loop: escape an advisory CONCERNS with no fixable issues (stop unfixable dead-ends) | tooling | Medium | ✅ Completed | 2026-06-30 | [#298](https://github.com/Gamaroff/syntact/issues/298) |
| 59 | Document per-run token cost in the implementation report | tooling | Medium | ✅ Completed | 2026-06-30 | [#300](https://github.com/Gamaroff/syntact/issues/300) |
| 60 | Cross-task token-cost ledger for the Mastra develop pipeline | tooling | Medium | ✅ Completed | 2026-06-30 | [#304](https://github.com/Gamaroff/syntact/issues/304) |
| 61 | Autonomous acceptance fixes: unfixable-CONCERNS escape + task gate-file discovery + agent doc-completion | tooling | High | ✅ Completed | 2026-07-01 | [#307](https://github.com/Gamaroff/syntact/issues/307) |
| 62 | dogfood proof-script: fix F6 poll — execution-result 404s for all runs; use /runs/{runId} (or runs-list snapshot) | tooling | Medium | ✅ Completed | 2026-07-01 | [#309](https://github.com/Gamaroff/syntact/issues/309) |
| 63 | Remove Cognee integration from syntact | infrastructure | Medium | ✅ Completed | 2026-07-01 | [#312](https://github.com/Gamaroff/syntact/issues/312) |
| 64 | Closed-loop e2e (MVP): RunReport + zero-token file:// runner + baseline diff + nightly CI gate | infrastructure | Medium | ✅ Completed | 2026-07-01 | — |
| 65 | Closed-loop e2e: per-scenario baselines across all fullspine paths + persistent trend reporter | infrastructure | Low | ✅ Completed | 2026-07-01 | — |
| 66 | Closed-loop e2e: non-interactive live-token runner + tolerant/budget diff + opt-in secret-gated workflow | infrastructure | Low | ✅ Completed | 2026-07-01 | — |
| 67 | Closed-loop e2e: diff Findings → advisory draft task-doc stubs feeding create-task → develop-task | infrastructure | Low | ✅ Completed | 2026-07-01 | — |
| 68 | Closed-loop e2e for develop-story (MVP): net-new story fullspine harness + fixture, story-parameterised file runner, story-happy baseline | infrastructure | Medium | ✅ Completed | 2026-07-01 | — |
| 69 | Closed-loop e2e for develop-story: scenario baselines (epic-branch, review/qa clarification suspend-resume, bug-report emission, terminals) | infrastructure | Low | ✅ Completed | 2026-07-01 | — |
| 70 | Closed-loop e2e for develop-story: live-token runner vs dogfood epic.1 stories + epic/story teardown + first machine-verifiable live-accept proof | infrastructure | Medium | ✅ Completed | 2026-07-01 | — |
| 71 | One-command dogfood live cycle: reset (PR close + branch sweep + status precondition) → run → archive → trend; retire dogfood-task1-run.sh | infrastructure | High | ✅ Completed | 2026-07-02 | — |
| 72 | Live-run analytics report: cross-run aggregation + anomaly detection over archived dogfood run reports | infrastructure | High | ✅ Completed | 2026-07-02 | 2026-07-03 |
| 73 | Pipeline stage telemetry: per-stage completion events in state, RunReport v4 stageSequence, per-stage duration/token analytics | infrastructure | Medium | ✅ Completed | 2026-07-02 | — |
| 74 | Model attribution for live e2e runs: effective tier config in RunReport v5, trend rows, and a per-model live-report breakdown | infrastructure | Medium | ✅ Completed | 2026-07-03 | [#340](https://github.com/Gamaroff/syntact/issues/340) |
| 75 | Model-config cleanup: remove the dormant structuredOutput model seam, registry-fy the scorer model, refresh model docs | infrastructure | Low | ✅ Completed | 2026-07-03 | — |
| 76 | Commit live-dogfood archived RunReports to repo history + bring CI onto the cycle path | infrastructure | Medium | ✅ Completed | 2026-07-04 | [#345](https://github.com/Gamaroff/syntact/issues/345) |
| 77 | Trust boundary for target-repo workspace skills pulled into privileged pipeline agents | infrastructure | High | ✅ Completed | 2026-07-04 | [#347](https://github.com/Gamaroff/syntact/issues/347) |
| 78 | Activate the testing feedback loop — zero-token e2e on push, multi-LLM benchmark pass, scorer surfacing | infrastructure | High | ✅ Completed | 2026-07-13 | — |
| 79 | Run-correlate observer scorer scores — pipeline runId into scored agent generate calls + live-report byModel join | infrastructure | Medium | ✅ Completed | 2026-07-06 | — |
| 80 | Investigate + harden develop-task acceptance reliability (finalise DoD checkboxes/sections; model-sensitive QA-gate FAIL) | bugfix | High | ✅ Completed | 2026-07-06 | — |
| 82 | Easy-to-configure HITL for PRs: reuse pre-finalise gate via env/flag across the real pipeline and dogfood cycle + teardown keep-open control | infrastructure | Medium | ✅ Completed | 2026-07-05 | — |
| 83 | Format pipeline-generated doc artifacts before the QA judge so the develop-task path stops failing on its own unformatted implementation report | bugfix | High | ✅ Completed | 2026-07-07 | — |
| 84 | Harden qa-fix commit staging so a stale reported file path can't crash the develop-task pipeline with a git-add pathspec error | bugfix | High | ✅ Completed | 2026-07-07 | [#361](https://github.com/Gamaroff/syntact/issues/361) |
| 85 | Make the scoped-staging path in commit.ts NUL-safe so a non-ASCII/control-char filename can't fatal git add or false-leak the task.42 guard (task.84 CR-2 follow-up) | bugfix | Low | ✅ Completed | 2026-07-07 | [#365](https://github.com/Gamaroff/syntact/issues/365) |
| 86 | QA gate-reason capture: persist the terminal gate's top_issues into state/RunReport (volatile)/live-trend/findings so a non-acceptance is diagnosable without a re-run (split from determinism work → task.87) | infrastructure | High | ✅ Completed | 2026-07-07 | [#364](https://github.com/Gamaroff/syntact/issues/364) |
| 87 | QA gate-decision determinism: study + reduction — quantify qaStoryAgent gate variance (using task.86's gateReason.cosmetic) and reduce it at the judge (temperature pin / bounded cosmetic re-vote), with a hard non-suppression gate (depends on task.86) | infrastructure | High | ✅ Completed | 2026-07-08 | [#366](https://github.com/Gamaroff/syntact/issues/366) |
| 88 | Gate-determinism study: full {deepseek, google} × {task, story} matrix + a DeepSeek borderline high-vs-0 propagation arm to test temperature propagation on the committed review primary — outcome: DeepSeek empirically stable (SC1 fallback) (task.87 follow-up) | testing | Medium | ✅ Completed | 2026-07-08 | [#369](https://github.com/Gamaroff/syntact/issues/369) |
| 89 | Repo-wide format:check cleanup — apply biome format --write to the 47 tracked files that currently fail the format gate, restoring a green format:check without semantic change | refactoring | Low | ✅ Completed | 2026-07-08 | [#371](https://github.com/Gamaroff/syntact/issues/371) |
| 90 | Push the parent epic branch to the remote before opening the story PR (dogfood-story1 regression: openPR 422 base:invalid → PR never opens, run still reports accepted) | infrastructure | High | ✅ Completed | 2026-07-09 | [#373](https://github.com/Gamaroff/syntact/issues/373) |
| 91 | Stop dropping tracked source modifications outside lastFilesModified from the pipeline commit (dogfood-story1: src/setupTests.ts left unstaged → committed diff ≠ QA-tested tree) | infrastructure | High | ✅ Completed | 2026-07-08 | [#374](https://github.com/Gamaroff/syntact/issues/374) |
| 92 | Ensure the story QA gate .gate.*.yml is persisted and discoverable at finalise (dogfood-story1: nfr NEEDS_MANUAL_REVIEW while the task path reports nfr:PASS) | infrastructure | Medium | ✅ Completed | 2026-07-09 | [#375](https://github.com/Gamaroff/syntact/issues/375) |
| 93 | Populate the story Dev Agent Record so finalise can confirm AC coverage (dogfood-story1: ac FAIL — Dev Agent Record section absent) | infrastructure | Medium | ✅ Completed | 2026-07-08 | [#376](https://github.com/Gamaroff/syntact/issues/376) |
| 94 | Restore develop-task finalise NFR parity — loadFinaliseGate silently fell back to verdict-only, yielding nfr:NEEDS_MANUAL_REVIEW instead of the task-path nfr:PASS | infrastructure | Medium | ✅ Completed | 2026-07-09 | [#383](https://github.com/Gamaroff/syntact/issues/383) |
| 95 | Fix develop-task finalise NFR branch-3 parse mismatch — gate loads but parseNfrValidation returns undefined | infrastructure | Medium | ✅ Completed | 2026-07-09 | [#385](https://github.com/Gamaroff/syntact/issues/385) |
| 96 | Pipeline resilience to transient model-API transport errors: classify transport/infra failures, retry with bounded backoff at every model-calling seam, and degrade to an inconclusive infra-error terminal instead of crashing a live run or mis-reporting it as a QA FAIL (dogfood 2026-07-10) | infrastructure | High | ✅ Completed | 2026-07-10 | [#387](https://github.com/Gamaroff/syntact/issues/387) |
| 97 | Stop the recurring dogfood task.1 ac:FAIL advisory — reword the fixture Implementation-Plan checkboxes that describe a process the pipeline satisfies differently (Format Gate commits formatting, so the "separate chore commit" box is never ticked) so finalise stops counting them (Option A) | infrastructure | Low | ✅ Completed | 2026-07-10 | [#390](https://github.com/Gamaroff/syntact/issues/390) |
| 98 | QA-loop convergence: early-accept on PASS-with-only-low-issues + cross-cycle decision ledger to stop judge relitigation ping-pong (dogfood 2026-07-10 run3: 5 oscillating QA cycles / ~1.54M wasted tokens on a cycle-1 PASS) | infrastructure | Medium | ✅ Completed | 2026-07-10 | [#392](https://github.com/Gamaroff/syntact/issues/392) |
| 99 | QA-loop cross-cycle ledger — multi-cycle verification: make testTriageAgent injectable, add a deterministic ≥2-cycle harness proving the decision ledger reaches the cycle-2 judge, plus one engineered live oscillation to sight it end-to-end (task.98 run4 follow-up: early-accept LIVE-PROVEN, ledger branch not yet reached) | infrastructure | Medium | ✅ Completed | 2026-07-10 | — |
| 100 | Enforce CI governance via local git hooks | infrastructure | High | ✅ Completed | 2026-07-11 | — |
| 101 | Local vLLM model & protocol fit | infrastructure | Critical | ✅ Completed | 2026-07-11 | — |
| 103 | Runtime containerization & secrets contract | infrastructure | High | ✅ Completed | 2026-07-11 | — |
| 104 | Runtime dependency contract — state/storage & MCP surface | infrastructure | Medium | ✅ Completed | 2026-07-11 | — |
| 105 | In-run cost/rate controls & observability metric contract | infrastructure | Medium | ✅ Completed | 2026-07-11 | — |
| 108 | Debug-seam & auxiliary-agent retry hardening cleanup | refactoring | Low | ✅ Completed | 2026-07-11 | [#405](https://github.com/Gamaroff/syntact/issues/405) |
| 109 | Artifact-quality eval harness + model comparison | infrastructure | Medium | ✅ Completed | 2026-07-11 | [#407](https://github.com/Gamaroff/syntact/issues/407) |
| 110 | generateStructured resilience to a transient empty structured output (review-story crash, terminalReason=null) — task.96 sibling for the 200-with-no-object failure mode | infrastructure | Medium | ✅ Completed | 2026-07-12 | [#414](https://github.com/Gamaroff/syntact/issues/414) |
| 111 | Shared step-boundary helper: map empty- AND transport-output exhaustion to a graceful infra-error terminal at every pre-qa-loop model-calling step (+ optional tier fallback-failover) | infrastructure | Medium | ✅ Completed | 2026-07-12 | [#415](https://github.com/Gamaroff/syntact/issues/415) |
| 113 | Universal per-run + per-stage token consumption ledger for every live run (both mirrored) | infrastructure | Medium | ✅ Completed | 2026-07-14 | — |
| 114 | Prevent a half-applied out-of-scope rename in the pipeline scoped commit staging (task.91 CR-2: old-side deletion staged repo-wide while the untracked new side stays scope-bounded → lone deletion committed) | infrastructure | Medium | ✅ Completed | 2026-07-09 | [#379](https://github.com/Gamaroff/syntact/issues/379) |
| 115 | Behavior-preserving decomposition of the QA-loop body god-function: extract createQaLoopBodyStep's ~1,500-line inline execute closure into named phase sub-functions (gate → decide → suspend → commit → report) with zero behavior change (graphify structural finding: highest-degree node, c0 cohesion 0.05) | refactoring | Medium | ✅ Completed | 2026-07-14 | [#442](https://github.com/Gamaroff/syntact/issues/442) |
| 116 | Configurable per-tier model fallback (MODEL_TIER_*_FALLBACK) + MODEL_LOCAL_ONLY boot-time guard so a self-hosted/vLLM deployment can enforce zero cloud-provider egress instead of relying on config discipline | infrastructure | Critical | ✅ Completed | 2026-07-15 | [#444](https://github.com/Gamaroff/syntact/issues/444) |
| 117 | Wire a GET /metrics Prometheus endpoint serving the four §2 metrics of the observability contract (hand-written text exposition, no client library; in-memory counters fed from the pipeline factory's existing onFinish choke point) — closes the A10 Phase-3 scope decision and repairs the unwritten state.startedAt that left PIPELINE_MAX_DURATION_MS dead | infrastructure | High | ✅ Completed | 2026-07-16 | [#447](https://github.com/Gamaroff/syntact/issues/447) |
| 119 | Server API authentication seam — config-driven auth provider on the Mastra REST trigger surface (:4111 /api/*), default static bearer/API-key, `/metrics` stays open; closes the unauthenticated-trigger staging blocker | infrastructure | Critical | ✅ Completed | 2026-07-17 | [#450](https://github.com/Gamaroff/syntact/issues/450) |
| 120 | vLLM / openai-compatible model-seam behavioural validation — tool-calling + structured-output smoke arm and a full dogfood cycle against a local vLLM/Ollama, proving the roadmap A2 seam beyond string-routing unit tests | testing | Critical | 📋 Planned | 2026-07-17 | [#451](https://github.com/Gamaroff/syntact/issues/451) |
| 121 | Bitbucket + Jira tracker-seam validation — recorded-cassette contract fixtures + opt-in live smoke (create/comment/transition a throwaway PR+issue), closing the roadmap A3 mock-drift risk | testing | Critical | 📋 Planned | 2026-07-17 | [#452](https://github.com/Gamaroff/syntact/issues/452) |
| 122 | Unattended job-intake trigger — async run submission (queue/webhook) returning a run id, distinct from task.118's model transport; closes the no-unattended-trigger staging gap | infrastructure | High | ✅ Completed | 2026-07-17 | [#453](https://github.com/Gamaroff/syntact/issues/453) |
| 123 | Durable storage backend + observability retention — implement one non-`local` SYNTACT_STORAGE_BACKEND (Postgres default domain) and a bounded/rotated observability sink, closing the unbounded-DuckDB / lost-on-restart gap | infrastructure | High | ✅ Completed | 2026-07-17 | [#454](https://github.com/Gamaroff/syntact/issues/454) |
| 124 | Correlated run observability — stamp Mastra runId on every log line, emit structured JSON logs with a shipping sink, and document a supported trace-query path so an operator can pivot log → trace → metric for one run | infrastructure | High | ✅ Completed | 2026-07-17 | [#455](https://github.com/Gamaroff/syntact/issues/455) |
| 125 | Metrics coverage expansion + server-layer contract tests — add HTTP/latency/error-rate + in-flight-run + per-stage metrics, decide CLI-run metric durability, and add a /metrics HTTP contract test enforcing the observability-metrics contract | infrastructure | Medium | ✅ Completed | 2026-07-17 | [#456](https://github.com/Gamaroff/syntact/issues/456) |
| 126 | Code-coverage measurement + threshold gate — wire `node --experimental-test-coverage` (or c8) into the gate chain and populate the eval scorecard's defined-but-null coveragePct field | testing | Medium | ✅ Completed | 2026-07-17 | [#457](https://github.com/Gamaroff/syntact/issues/457) |
| 127 | Concurrency / load test harness — prove the server survives N simultaneous pipeline runs and measure `/metrics`/API latency under load | testing | Medium | 📋 Planned | 2026-07-17 | [#458](https://github.com/Gamaroff/syntact/issues/458) |
| 128 | Isolated unit tests for remote-mutation + credential steps — commit-step, create-branch-step, create-pr-step, resolve-credentials-step + workspace/steps (the surfaces that mutate real remotes and resolve real creds in staging) | testing | Medium | 📋 Planned | 2026-07-17 | [#459](https://github.com/Gamaroff/syntact/issues/459) |
| 129 | Re-enable format:check as a gate — clear the 13 current offenders and add `biome format` to ci.yml + the pre-push hook so framework-source format drift can't accumulate silently | tooling | Low | 📋 Planned | 2026-07-17 | [#460](https://github.com/Gamaroff/syntact/issues/460) |
| 130 | Remote CI gate + container image build/scan — a non-bypassable remote gate (Bitbucket Pipelines) running the four-gate chain plus a Docker build + image scan, replacing the local-only bypassable pre-push hook | infrastructure | High | 📋 Planned | 2026-07-17 | [#461](https://github.com/Gamaroff/syntact/issues/461) |
| 131 | Autonomy / approval policy decision for unattended runs — decide and wire whether HITL gates are auto-approved or a human is required before accept/merge/issue-transition in unattended staging (roadmap D3/A4) | documentation | High | 📋 Planned | 2026-07-17 | [#462](https://github.com/Gamaroff/syntact/issues/462) |
| 132 | Secrets-store decision (Vault vs native Kubernetes Secrets) — resolve roadmap D1 and record the concrete injection wiring the store-agnostic CRED_* contract binds to | documentation | Medium | 📋 Planned | 2026-07-17 | [#463](https://github.com/Gamaroff/syntact/issues/463) |
| 133 | Public snapshot tagging + publish divergence gate — tag every published snapshot so downstream consumers have a durable pin, hard-fail on unexpected snapshot divergence, and resolve ADR 0005 | infrastructure | High | ✅ Completed | 2026-07-18 | [#471](https://github.com/Gamaroff/syntact/issues/471) |

## Pre-process work (no formal task doc — by policy)

Two hardening PRs landed on 2026-06-08, **before** the formal task-tracking process existed, and are
intentionally not assigned task numbers. They are recorded here for traceability only:

- **PR [#72](https://github.com/Gamaroff/syntact/pull/72)** — `feature/design-hardening-pipeline-idempotency` (pipeline idempotency hardening).
- **PR [#73](https://github.com/Gamaroff/syntact/pull/73)** — `fix/advance-pipeline-lock-nested-commit-guard` (advance-pipeline lock / nested-commit guard).

Both are referenced as historical context in `epic.12.workflow-foundation-and-state-model.md`. Per
project policy, pre-process one-off fixes do not require retrospective task docs; this note exists so a
future audit does not re-flag them as untracked.
