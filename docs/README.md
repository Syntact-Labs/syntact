# syntact documentation

This is the curated entry point to the docs. The `docs/` tree is large, but most of it is
**internal project history** (see the note at the bottom) — the guides below are the ones an
external developer or contributor actually needs.

New to the project? Read the [root README](../README.md) first (what it is + a fast "verify the
runtime" quickstart), then [`ARCHITECTURE.md`](../ARCHITECTURE.md) for the mental model.

## Start here

- [Root README](../README.md) — what syntact is, prerequisites, and the repeatable verify-the-runtime procedure.
- [ARCHITECTURE.md](../ARCHITECTURE.md) — one-screen map of the pipeline, the convergence pattern, and the code layout.
- [development/getting-started.md](development/getting-started.md) — clone → `npm run setup` → a verified runtime.
- [CONTRIBUTING.md](../CONTRIBUTING.md) — how to propose changes (this repo is a public mirror).

## Architecture & design

- [architecture/index.md](architecture/index.md) — architecture hub.
- [architecture/concepts/source-tree.md](architecture/concepts/source-tree.md) — **the directory map**; where everything lives and where new code goes.
- [architecture/concepts/agent-loops.md](architecture/concepts/agent-loops.md) — the convergence pattern (agents + deterministic gates + circuit breaker) and how syntact realises it.
- [architecture/concepts/tech-stack.md](architecture/concepts/tech-stack.md) — runtime, the `@mastra/*` set, storage/observability, model tiers.
- [architecture/concepts/coding-standards.md](architecture/concepts/coding-standards.md) — ESM/zod/naming conventions and the structured-output helpers every agent call uses.
- [architecture/decisions/](architecture/decisions/) — ADRs 0001–0005 (lifecycle & side-effect ownership, skill→workflow porting, standards-enforcement seam, single source of truth, public distribution model).

## Extending the framework

- [development/extending-the-pipeline.md](development/extending-the-pipeline.md) — task-oriented recipes: add an agent, tool, scorer, gate, model tier, or a whole new work-item type.
- [development/agent-tooling.md](development/agent-tooling.md) — the agent-agnostic `.agents/` layout and the component-scaffolding skill.
- [development/pipeline-runner.md](development/pipeline-runner.md) — the interactive `npm run pipeline` terminal driver.

## Running & operating

- [runbooks/run-mastra-server.md](runbooks/run-mastra-server.md) — build, boot, Studio, and invoke (the deep reference behind the README procedure).
- [runbooks/trigger-develop-pipeline.md](runbooks/trigger-develop-pipeline.md) — kick the pipeline against a target repo via REST.
- [runbooks/hitl-pr-approval-gates.md](runbooks/hitl-pr-approval-gates.md) — enable opt-in human-approval gates.
- [development/eval-harness-runbook.md](development/eval-harness-runbook.md) — measure generated-code quality and compare models.

## Deployment

- [deployment/index.md](deployment/index.md) — deployment overview (cloud-agnostic) + the contract set.
- [deployment/deployment-contract.md](deployment/deployment-contract.md) — env/secrets, port, healthcheck, storage/egress.
- [deployment/model-provider-contract.md](deployment/model-provider-contract.md) — provider surface + tier↔model routing.
- [deployment/observability-metrics-contract.md](deployment/observability-metrics-contract.md) · [deployment/storage-state-contract.md](deployment/storage-state-contract.md).

## Contributing conventions

- [development/git-strategy.md](development/git-strategy.md) — branching, PR, and commit conventions.
- [development/naming-conventions.md](development/naming-conventions.md) · [development/documentation-standards.md](development/documentation-standards.md) — file-naming and doc-tree conventions.
- [development/github-actions-ci.md](development/github-actions-ci.md) — the CI workflows.

---

## Internal project history (safe to ignore)

The following directories are the project's **development record** — per-run implementation/QA
reports, PRDs, sprint reviews, roadmaps, and registries. They're retained for provenance and as
the golden dataset the evals grade against, but they are **not product documentation** and an
external reader can skip them:

- `docs/tasks/` — per-task implementation & QA artifacts + `task-registry.md`
- `docs/prd/` — PRDs, epics, stories, and sprint-review summaries
- `docs/testing/` — dated dogfood/eval run reports and trend logs
- `docs/production/` — production roadmap
- `docs/development/{project-completion-roadmap,epic-registry,pipeline-review-remediation-plan}.md` — internal registries/roadmaps
