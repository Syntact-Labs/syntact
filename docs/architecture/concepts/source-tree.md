# Source Tree

> Always-loaded development context. Where code, config, and docs live, and the conventions that
> keep new modules consistent with the existing scaffold.

## Top-level layout

```
.
├── src/
│   └── mastra/                 # all application code lives under the mastra root
│       ├── index.ts            # the Mastra instance — single registration point
│       ├── agents/             # Agent definitions (one file per agent)
│       │   ├── openmodel-env.ts          # OpenModel gateway routing — imported FIRST in index.ts (before any agent resolves)
│       │   ├── model-config.ts           # per-role model tiers (code/review/analysis) + provider seams (OpenModel/DeepSeek/OpenRouter) — task.8
│       │   ├── weather-agent.ts          # reference agent (gated behind ENABLE_REFERENCE_AGENTS)
│       │   ├── develop-story/            # the 6 story-pipeline agents registered on the instance (review, develop, qa-story, qa-fix, finalise, commit)
│       │   ├── develop-task/             # the 6 task-scoped agents (review-task, develop-task, …) — NOT registered; consumed internally by the task descriptor
│       │   └── shared/                   # cross-work-item agents (surface-map, loop-audit, test-triage, traceability-mapper, qa-code-review, tracker-poll, resume-detector, pr-body-summariser) + the pure structured-output schema modules (*-output.ts, clarification.ts, work-item-stem.ts)
│       ├── tools/              # createTool definitions
│       │   ├── weather-tool.ts
│       │   └── develop-story/          # pipeline-facing tools (e.g. bug-report)
│       ├── scorers/            # eval scorers (answer-relevancy, gate-consistency, review-completeness) + pure cores (gate-consistency.ts, review-completeness.ts)
│       ├── pipeline/           # REUSABLE pipeline framework (work-item-agnostic) — see below
│       │   ├── factory/        # createDevelopPipeline (assembles a workflow from a WorkItemDescriptor)
│       │   ├── descriptor/     # the WorkItemDescriptor contract (one-way layering: pipelines/ → factory → pipeline/)
│       │   ├── state/          # pipeline-owned state schema + DoD seam (pipeline-state, work-item-extension, work-item-dod, input-schema)
│       │   ├── steps/          # generic spine steps (resolve, branch, review, review-skip, lite-mode, finalise, commit, resume-detector, …)
│       │   ├── agents/         # instruction assembly + agent-call plumbing (instruction-baselines/templates, require-agent-object, review-tools, run-outcome, usage-accounting)
│       │   ├── loops/          # develop + qa loop bodies and their bound checks (loop-audit agent lives in agents/shared/)
│       │   ├── gates/          # static / test-runner / lint / format gates + approval, on-halt, resume, clarification gates + payloads/ (suspend-schema builders)
│       │   ├── tracker/        # GitHub/Jira/Bitbucket adapters + factories + resolve/publish + creds + with-retry + auth/ (git-auth, secret-backend) + steps/
│       │   ├── workspace/      # provision/cleanup/resume + re-materialize + sandbox + remote-filesystem seam + steps/ (provision, bind-sandbox, rematerialize-gate, resolve-credentials, parse-repo-url)
│       │   └── tools/          # deterministic git/test/lint tools (branch, commit-push, run-tests, run-command) + workspace file-edit tools + skill tools + tool-call-repair + path guards
│       ├── pipelines/          # CONCRETE registered workflows (one dir per work-item type)
│       │   ├── develop-story/  # developStoryWorkflow — descriptor + agent fragments + assembly + resolve-story
│       │   └── develop-task/   # developTaskWorkflow — descriptor + agent fragments + assembly + resolve-task + branch strategy + artifact naming
│       ├── skills/             # host-resident syntact baseline skill (repo-conventions/) surfaced under a target repo's own skills — task.29
│       ├── evals/              # offline eval harness (dataset-loaders, run-evals, report) — task.9
│       └── public/             # generated runtime DBs — not authored
│                               #   mastra.db (LibSQL, incl. memory threads), observability.duckdb (DuckDB)
├── docs/
│   ├── architecture/
│   │   ├── index.md
│   │   ├── concepts/{coding-standards,tech-stack,source-tree,agent-loops}.md   # always-load context (this tree)
│   │   └── decisions/          # ADRs 0001–0004 (lifecycle, porting map, standards-enforcement seam, single-source-of-truth)
│   ├── development/            # getting-started, git-strategy, CI, naming, pipeline-runner, dogfood repo
│   ├── runbooks/               # run-mastra-server, trigger-develop-pipeline
│   ├── prd/                    # PRDs/epics/stories (agent-skills doc convention)
│   └── tasks/                  # standalone technical tasks + task-registry.md
├── scripts/                    # repo tooling — sync-registry (registry drift gate), pipeline runner, lite-mode, model listers, baseline-skill copy, agent-contract smoke
├── skills-config.yaml          # agent-skills config: PRD/architecture roots, devLoadAlwaysFiles
├── skills-lock.json
├── project.yml                 # GitHub tracker-sync config (consumed by sync sub-skills)
├── AGENTS.md                   # agent/contributor guidance (cross-links the README procedure)
├── README.md                   # project entry point + canonical verification procedure
├── package.json / package-lock.json
├── tsconfig.json
├── biome.jsonc                 # Biome lint/format config
├── .env / .env.example
├── .github/workflows/          # ci.yml (per-PR gate) + harness.yml (nightly)
└── .mastra/                    # build/runtime cache (generated): bundler-config.mjs, output/
```

> Agent-tooling dirs `.agents/` (canonical) and `.claude/` (symlinks) also live at the repo root; they
> are the CLI-side skill scaffolding and are intentionally omitted from the application-layout view
> above. See [project memory: `agent-agnostic-tooling-layout`].

## The two pipeline trees (don't confuse them)

The develop-story/develop-task system is split deliberately. (The old `workflows/develop-story/`
compatibility shim from the pre-pipeline reorg has since been **removed** — don't look for it.)

- **`pipeline/` (singular) — the framework.** Work-item-agnostic, reusable machinery: the
  `createDevelopPipeline` factory, the `WorkItemDescriptor` contract, the generic spine steps, gates,
  loops, tracker adapters, and workspace/provisioning. New shared mechanics go here. It clones and edits
  **arbitrary target repos**, so it must hold no product-specific strings or rules (ADR 0003/0004).
- **`pipelines/` (plural) — the instances.** One directory per concrete work item
  (`develop-story/`, `develop-task/`). Each assembles its descriptor + agent instruction fragments and
  produces the workflow that `index.ts` registers. A new work-item type (e.g. develop-epic) goes here.

The layering direction is **one-way**: `pipelines/` → `factory/` → `pipeline/`, never the reverse
(see the header of `pipeline/descriptor/work-item-descriptor.ts`).

## Where things go

- **A registered pipeline agent** → `src/mastra/agents/develop-story/<name>-agent.ts` (story-pipeline
  agents) or `src/mastra/agents/shared/<name>-agent.ts` (cross-work-item analysis/utility agents);
  default-wired tools imported relatively.
- **A work-item-scoped agent** (consumed internally by a descriptor, NOT registered on the instance) →
  `src/mastra/agents/develop-task/<name>-task-agent.ts`.
- **A structured-output schema / prompt-stem** (pure, `@mastra/core`-free so it loads under
  `--experimental-strip-types` in tests) → `src/mastra/agents/shared/<name>-output.ts`.
- **A new shared pipeline mechanic** → under `src/mastra/pipeline/<area>/`.
- **A new concrete workflow** → `src/mastra/pipelines/<work-item>/` (descriptor + fragments +
  `<name>-workflow.ts`); steps via `createStep`, composed with
  `.then()`/`.branch()`/`.dountil()`/`.map()` and finalized with `.commit()`.
- **A tool** → `src/mastra/tools/<name>-tool.ts` (or a deterministic pipeline tool under
  `pipeline/tools/`), exporting a `createTool(...)` / helper named const.
- **A scorer** → `src/mastra/scorers/<name>-scorer.ts` (keep any pure heuristic in a sibling
  `<name>.ts` core so it is unit-testable without the scorer harness).
- **Generated DBs** live in `src/mastra/public/` — do not edit by hand; they are runtime artifacts.

## Registration

`src/mastra/index.ts` is the **single composition root**. The very first line imports
`./agents/openmodel-env` (it must run before any agent module resolves a model, so `anthropic/*` ids are
routed through the OpenModel gateway). The instance then registers
`new Mastra({ agents, workflows, scorers, storage, logger, observability, editor })`:

- **Agents** — **14 production agents**: the 6 story-pipeline agents (`agents/develop-story/`) plus 8
  cross-work-item agents (`agents/shared/`: surface-map, loop-audit, test-triage, traceability-mapper,
  qa-code-review, tracker-poll, resume-detector, pr-body-summariser). The reference `weatherAgent` is
  spread in **only** when `ENABLE_REFERENCE_AGENTS` is set. The 6 `agents/develop-task/` agents are
  **not** registered here — they are consumed internally by the develop-task descriptor.
- **Workflows** — `{ developStoryWorkflow, developTaskWorkflow }` (registered additively; Stories 10.1
  and 15.4).
- **Scorers** — `answerRelevancyScorer`, `gateConsistencyScorer`, `reviewCompletenessScorer`, plus the
  reference `weatherScorer` behind the same `ENABLE_REFERENCE_AGENTS` gate.
- **Storage** — a `MastraCompositeStore`: LibSQL `default` (memory/workflows/scores/agents) + DuckDB for
  the `observability` domain.

Registration is **additive** — adding a module must not change existing entries. **Tools** are typically
*not* registered on the instance; they are imported directly into the agent/workflow that consumes them.

## Documentation tree

The `docs/` tree follows the agent-skills convention: PRDs/epics/stories under `docs/prd/...`,
architecture concepts under `docs/architecture/concepts/`, ADRs under `docs/architecture/decisions/`,
and standalone tasks under `docs/tasks/`. Roots are configured in `skills-config.yaml`
(`prdShardedLocation`, `architectureShardedLocation`); the nested structure under each root is fixed.
</content>
