# Architecture

Project architecture overview for **syntact** — a [Mastra](https://mastra.ai)-based system that ports
the legacy skill-based `develop-story` / `develop-task` pipelines into deterministic, engine-owned
workflows. The pipeline clones an arbitrary target repo, drives it through a
review → develop → QA → PR → finalise lifecycle with LLM agents fenced by deterministic gates, and
owns its own lifecycle state (no self-advancing lock file).

See [concepts/](concepts/) for the always-loaded context files that every development task should read
first.

## Concepts (always-loaded context)

- [Coding standards](concepts/coding-standards.md) — ESM/zod/naming conventions; the structured-output
  helpers (`jsonStructuredOutput` + `generateStructured`) every pipeline agent call must use.
- [Tech stack](concepts/tech-stack.md) — runtime, the `@mastra/*` package set (lockfile-pinned),
  storage/observability, model tiers, and the npm script surface.
- [Source tree](concepts/source-tree.md) — where code lives and the `pipeline/` (framework) vs
  `pipelines/` (instances) vs `agents/` (registered) split.
- [Agent loops](concepts/agent-loops.md) — the convergence pattern (4 agents + deterministic gates +
  circuit breaker) the pipeline is built on, and how syntact realises it.

## Decision records

- [ADR 0001 — Pipeline lifecycle & side-effect ownership](decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md)
  — the engine owns sequencing; tools/agents stay pure; every mutating side-effect is single-owned and
  idempotent on resume.
- [ADR 0002 — Skill-to-workflow porting map](decisions/adr.0002.skill-to-workflow-porting-map.md)
  — the PORT / REPLACE / OMIT inventory for each legacy skill mechanism, plus the reusable porting
  template.
- [ADR 0003 — Library-skill standards enforcement seam](decisions/adr.0003.library-skill-standards-enforcement-seam.md)
  — enforce deterministic standards by running the **target repo's own linter** as a QA-loop gate
  (`runLintGate`), not a bespoke check engine.
- [ADR 0004 — Skills as single source of truth for standards rules](decisions/adr.0004.skills-single-source-of-truth.md)
  — never maintain a hand-coded twin of a lint rule; the repo's lint config (or, for non-lintable rules,
  a single skill-authored rule) is the source of truth.
- [ADR 0005 — Public distribution model: mirror vs. canonical](decisions/adr.0005.public-distribution-model.md)
  — how syntact is published (`Syntact-Labs/syntact` mirror vs. making the public repo canonical); **proposed**, decision pending.

## Related documentation

- [Development guides](../development/) — getting-started, git strategy, CI, naming conventions, the
  pipeline runner, and the dogfood test repo.
- [Runbooks](../runbooks/) — running the Mastra server and triggering the develop pipeline.
- [Tasks](../tasks/) — standalone technical tasks and the `task-registry.md` index.
</content>
</invoke>
