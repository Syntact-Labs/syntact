# Architecture

A one-screen orientation to how **syntact** is put together. For the deeper treatment see
[`docs/architecture/`](docs/architecture/) (concepts + ADRs); this file is the map that gets
you there.

## What it is

syntact runs a software-development lifecycle as a **bounded, deterministic multi-agent
pipeline**. It clones an arbitrary target repository and drives a work item (a *story* or a
*task*) through **review → develop → QA → PR → finalise**, with LLM agents doing the semantic
work and deterministic **code gates** doing structural enforcement. The workflow engine owns
sequencing and state — there is no self-advancing lock file (see
[ADR 0001](docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md)).

## The pipeline lifecycle

```mermaid
flowchart TD
    A[resolve work item<br/>clone + provision workspace] --> B[review<br/>pre-code doc review]
    B --> C[develop<br/>agent writes code via file-edit tools]
    C --> D{QA loop<br/>bounded, MAX_ITER=5}
    D -->|gates + judge| E[create PR]
    E --> F[finalise<br/>Definition of Done + status]
    F --> G[commit / report]

    D -.->|blocking gate or judge REJECT| C

    subgraph QA[QA loop internals]
      direction TB
      G1[Static gate — code] --> G2[Test / lint / format gates — code]
      G2 --> J[Judge — LLM<br/>semantic review, only after gates pass]
    end

    classDef gate fill:#eef,stroke:#66f;
    class G1,G2 gate;
```

Suspend-before-side-effect gates (approval / on-halt / clarification) can pause the run via
the engine's native `ctx.suspend` **before** anything irreversible, and resume is first-class
and idempotent.

## The convergence pattern

The pipeline is a concrete instance of a general pattern: **LLMs do semantic work, code does
structural enforcement, and the loop is always bounded.** No component grades its own work.

```mermaid
flowchart TD
    R[Researcher / analysis agents<br/>surface-map, test-triage, traceability] --> B[Builder<br/>develop / qa-fix agents]
    B --> SG[Static gate — code]
    SG -->|pass| RG[Test / lint / format gates — code]
    SG -->|fail| B
    RG -->|pass| JU[Judge — LLM]
    RG -->|fail: real error| B
    JU -->|REJECT| B
    JU -->|PASS| CB{Circuit breaker<br/>cycle ≤ 5?}
    B -.loop.-> SG
    CB -->|within bound| DONE[accept / open PR]
    CB -->|bound exhausted| ESC[halt / escalate]
```

Every handoff between steps is a **typed zod object** (via `jsonStructuredOutput` +
`generateStructured`), never a loose string. The full mapping of this pattern onto the code
lives in [`docs/architecture/concepts/agent-loops.md`](docs/architecture/concepts/agent-loops.md).

## Code layout — the two pipeline trees

The single most important thing to internalise is the split between the **framework** and its
**instances** (full map in
[`docs/architecture/concepts/source-tree.md`](docs/architecture/concepts/source-tree.md)):

| Directory | Role |
| --- | --- |
| `src/mastra/pipeline/` **(singular)** | The **framework** — work-item-agnostic, reusable machinery: the `createDevelopPipeline` factory, the `WorkItemDescriptor` contract, generic spine steps, gates, loops, tracker adapters, workspace/provisioning, deterministic git/test/lint tools. Holds **no** product-specific strings or rules. New *shared mechanics* go here. |
| `src/mastra/pipelines/` **(plural)** | The **instances** — one dir per concrete work-item type (`develop-story/`, `develop-task/`). Each assembles its descriptor + agent instruction fragments and produces the workflow that gets registered. A new work-item type (e.g. `develop-epic`) goes here. |
| `src/mastra/agents/` | Agent definitions — the 6 story-pipeline agents + shared cross-work-item agents (registered on the instance); `develop-task/` agents are consumed internally by the task descriptor. |
| `src/mastra/tools/`, `scorers/`, `evals/` | `createTool` definitions, eval scorers (observers — they never mutate pipeline state), and the offline eval harness. |

The layering direction is **one-way**: `pipelines/ → factory/ → pipeline/`, never the reverse.

## Composition root

[`src/mastra/index.ts`](src/mastra/index.ts) is the single registration point. It imports the
OpenModel gateway routing **first** (before any agent resolves a model), then constructs
`new Mastra({ agents, workflows, scorers, storage, logger, observability, editor })`.
Registration is **additive** — adding a module must never change existing entries. Storage is a
composite: LibSQL (`default` domain: memory/workflows/scores) + DuckDB (`observability`).

## Where to go next

- **Extend it** — [`docs/development/extending-the-pipeline.md`](docs/development/extending-the-pipeline.md)
  (add an agent / tool / scorer / gate / work-item type / model tier).
- **Architecture concepts** — [`docs/architecture/`](docs/architecture/) (coding standards, tech
  stack, source tree, agent loops) and the [ADRs](docs/architecture/decisions/).
- **Run it** — [README "Verify the runtime"](README.md#verify-the-runtime-repeatable-procedure)
  and [`docs/runbooks/`](docs/runbooks/).
- **All docs** — [`docs/README.md`](docs/README.md).
