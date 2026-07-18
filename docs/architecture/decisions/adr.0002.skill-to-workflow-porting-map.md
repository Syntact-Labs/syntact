---
title: "ADR 0002: Skill-to-workflow porting map"
status: Accepted
date: 2026-06-16
applies_to:
  - prd.develop-story-workflow (Epics 6–13)
  - epic.14 (pipeline framework extraction)
  - epic.15 (develop-task pipeline)
tags: [porting, skill-to-workflow, migration, decision-template]
---

# ADR 0002: Skill-to-workflow porting map

## Status

Accepted — 2026-06-16.

> **Path note (post-decision).** The `src/mastra/workflows/develop-story/` compatibility shim cited in
> a few evidence rows below has since been **removed**. `state.ts` now lives at
> `src/mastra/pipelines/develop-story/state.ts`; the porting *decisions* are unchanged.

See also: [ADR 0001 — Pipeline lifecycle & side-effect ownership](adr.0001.pipeline-lifecycle-and-side-effect-ownership.md),
[ADR 0003 — Library-skill standards enforcement seam](adr.0003.library-skill-standards-enforcement-seam.md),
[ADR 0004 — Skills as single source of truth for standards rules](adr.0004.skills-single-source-of-truth.md).

## Context

The `developStoryWorkflow` is a deterministic Mastra port of the legacy **skill-based** develop-story
pipeline — the markdown/bash skills under `.agents/skills` / `.claude/skills`. That legacy framework
has no real control plane: a lock file (`current_step`) plus `advance-pipeline-lock.sh` self-advanced
the step counter, Claude Code `PreCompact`/`Stop` hooks fought context loss, and prose instructions
asked the agent to "clear context between steps." The Mastra port replaces that scaffolding with an
engine-owned typed state model, a workflow graph, durable suspend/resume, and deterministic tool
side-effects.

[ADR 0001](adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) governs the **lifecycle &
side-effect ownership invariants** of that port (who owns sequencing; single-owned, idempotent
side-effects; artifacts as deterministic step I/O; suspend-before-irreversible). It flags the lock +
`advance-pipeline-lock.sh` + `PreCompact` as "explicitly NON-portable scaffolding" but does **not**
enumerate the rest of the mechanism-by-mechanism mapping.

This ADR fills that gap. It records, for each legacy skill mechanism, its **translation decision** —
PORT, REPLACE, or OMIT — with the in-repo evidence for that decision, and then distils the inventory
into a reusable **porting template** for the next `/develop-*` port (epic.15 / develop-task). The
motivation is the same one ADR 0001 was created for, applied one level up: porting decisions are
currently scattered across the remediation plan, the Epic 6–13 narratives, ADR 0001's "non-portable"
note, and commit history; deliberate omissions are invisible (a reader of `src/mastra/` sees an
absence, not a reasoned decision); and without a template, epic.15 will re-litigate settled choices.

Where ADR 0001 governs *lifecycle & side-effect invariants*, **ADR 0002 governs the
skill→workflow translation decisions** — which mechanism became what, or was deliberately dropped.

## Decision

Two halves: **(A)** a mechanism inventory (the decisions), and **(B)** a porting template (the
reusable method). Every disposition cites a concrete in-repo artifact — no mapping is asserted that
cannot be pointed to in code, an epic, ADR 0001, or a precursor task.

Disposition vocabulary:

- **PORT** — real pipeline behaviour that must survive the port; re-expressed as a deterministic step
  side-effect or descriptor-supplied behaviour, honouring ADR 0001's invariants.
- **REPLACE** — expressed natively by a Mastra engine feature (typed state, step boundary,
  observability span, suspend/resume gate).
- **OMIT** — CLI / context-survival scaffolding the durable engine makes unnecessary; recorded as a
  deliberate omission with its reason.

### (A) Mechanism inventory

| Skill mechanism | Disposition | Mastra replacement / reason | Evidence |
| --- | --- | --- | --- |
| Lock file `current_step` + `advance-pipeline-lock.sh` (self-advancing step counter) | **OMIT** | Engine-owned typed `stateSchema` + workflow graph own sequencing; the numeric `current_step` (1..8) is superseded by a string `currentStage` label, not a counter | `src/mastra/workflows/develop-story/state.ts` (`currentStage` replaces `current_step`); ADR 0001 inv. 1 §Consequences; Epic 12 |
| PreCompact / Stop hooks (context-survival) | **OMIT** | Durable workflow state + native suspend/resume remove the need to survive context loss; the hooks exist only as `.claude/` CLI scaffolding and are **not** wired into `src/mastra/` | absent from `src/mastra/` (present only in `.claude/settings.json` as control-plane scaffolding); Epic 11 |
| Context-hygiene prose ("clear context between steps") | **REPLACE** | Step boundaries / fresh step inputs in the workflow graph — each step receives typed inputs, no manual hygiene | workflow graph in `src/mastra/pipelines/develop-story/develop-story-workflow.ts`; Epics 10/12 |
| `commit-changes` skill self-advance ("pipeline complete") | **OMIT** | The engine owns "run complete"; commit is a pure deterministic stage with stage-owned idempotency guards, no self-trigger | `src/mastra/pipeline/steps/commit-step.ts` (deterministic; no self-advance); ADR 0001 inv. 1 & 4 |
| Q3 / high-risk gate ("Pause at that gate") | **OMIT (silent skip)** | Per step-0's contract: "No Q3 — qa-planning skip is silent"; the pipeline always auto-skips. Epic 13's gate system is the future home for a *supervised* variant | step-0 silent-skip contract; task.5 (✅ complete — fixed the step-3 text so it now agrees with step-0); Epic 13 |
| Bug-report artifacts (`.bug.N.*.md`) | **PORT (step side-effect)** | Deterministic QA-loop step I/O (ID-keyed upsert), not an agent tool; written before exit checks so they persist on every exit | `src/mastra/tools/develop-story/bug-report.ts` + `src/mastra/pipeline/loops/qa-loop-body-step.ts`; delivered by **task.3**; ADR 0001 inv. 2 & 4 |
| Workspace file edits ("write code edits") | **PORT (workspace tools)** | FR6-guarded `@mastra/core/workspace` filesystem tools (write/edit/read) attached to developAgent & qaFixAgent — never host-process writes | `src/mastra/pipeline/workspace/workspace.ts` + tools on `agents/develop-story/{develop-agent,qa-fix-agent}.ts`; delivered by **task.2** |
| Workspace skills (repo `.agents/skills/` over a syntact baseline) | **PORT (hand-rolled tools, ordered providers)** | Hand-rolled `workspace-skill` / `workspace-skill-read` tools resolve `requestContext`'s per-run `Workspace.skills`; an ordered provider list `[repo, baseline]` gives **repo-wins** precedence (first-match dedupe) with a host-resident syntact baseline beneath. Baseline reads off the host (never the clone) so it can't pollute a target PR; tolerates an absent dir (repo-only fallback) | `src/mastra/pipeline/tools/skill-{ops,tools,baseline}.ts`; `src/mastra/skills/`; repo discovery delivered by **task.28**, baseline layering by **task.29** |
| Banners / progress prose | **REPLACE** | Observability spans / structured run telemetry rather than printed banners | observability domain; Epic 11 |
| Lite-mode routing | **PORT** | Low-risk path classified in a Phase-0 step (FR3 three-condition rule) and propagated via state | `src/mastra/pipeline/steps/detect-lite-mode-step.ts`, wired in `pipelines/develop-story/develop-story-workflow.ts` |
| Tracker side-effects (comment / close / transition / board-move) | **PORT (idempotent adapters)** | Provider-agnostic, marker-keyed adapters; edit-in-place on the same marker; non-blocking hooks each make one idempotent call | `src/mastra/pipeline/tracker/tracker-adapter.ts` + `tracker-hooks.ts`; ADR 0001 inv. 4; Epic 8 |
| Resume / re-materialization | **PORT (first-class)** | Re-materialize gate (warm no-op vs cold credentialed re-clone) + artifact reconstruction + resume-choice resolution | `src/mastra/pipeline/workspace/re-materialize.ts` + `pipeline/workspace/steps/rematerialize-gate-step.ts` + `pipeline/steps/resume-detector-gate-step.ts`; Epics 6, 7, 11 |
| Approval gates | **PORT** | Suspend *before* irreversible side-effects via the engine's native `ctx.suspend` primitive; resume resolves via `resumeData` | `src/mastra/pipeline/gates/approval-gate-step.ts` + `approval-decision.ts`; Epic 13; ADR 0001 (suspend-before-irreversible) |

> Every disposition above was verified against the shipped port (file-level evidence) before this ADR
> was written. The PORT/REPLACE rows point at present code; the OMIT rows correspond to a verified
> *absence* in `src/mastra/` (the absence is the evidence).

### (B) Porting template

For the next `/develop-*` port, classify each legacy skill mechanism with this 3-way decision
procedure:

```mermaid
flowchart TD
    M[Skill mechanism] --> Q1{Is it CLI/context-survival scaffolding<br/>the durable engine makes unnecessary?}
    Q1 -- yes --> OMIT[OMIT — record as deliberate omission + reason]
    Q1 -- no --> Q2{Does a Mastra engine feature<br/>express it natively?}
    Q2 -- yes --> REPLACE[REPLACE — map to engine feature<br/>state / step boundary / span / gate]
    Q2 -- no --> Q3{Is it real pipeline behaviour<br/>that must survive the port?}
    Q3 -- yes --> PORT[PORT — as deterministic step side-effect<br/>or descriptor-supplied behaviour, per ADR 0001]
    Q3 -- no --> OMIT
```

**How the next port applies this (epic.15 / `/develop-task`):** run each `/develop-task` *skill*
mechanism through the decision tree. CLI / context-survival scaffolding → **OMIT** (record the
reason); an engine-native expression → **REPLACE** (map to state / step boundary / span / gate);
surviving pipeline behaviour → **PORT** as a deterministic step side-effect or a
`WorkItemDescriptor`-supplied fragment, honouring ADR 0001's four invariants. The result is a
`taskDescriptor` mapping that *reuses* these decisions rather than re-arguing them — most develop-task
mechanisms are identical to develop-story's and inherit the same disposition.

## Consequences

**Positive:**

- Porting decisions are recorded once, in the project's canonical decision format — epic.14 and
  epic.15 cite this ADR instead of reasoning from scratch.
- Deliberate omissions become defensible, evidence-backed decisions; a future maintainer will not
  "restore" intentionally-dropped CLI scaffolding (locks, hooks, self-advance) thinking it an
  oversight.
- The (B) template turns the one-off develop-story port into a repeatable method for the next
  `/develop-*` workflow.

**Cost:**

- The map must be kept current as the port evolves. The [pipeline review remediation
  plan](../../development/pipeline-review-remediation-plan.md) (§Phase 2) is the living index that
  points at this ADR; new mechanisms or re-dispositions should be reflected here.

## References

- [ADR 0001 — Pipeline lifecycle & side-effect ownership](adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — the lifecycle & side-effect invariants this ADR's translation decisions honour.
- Epic 6 — workspace provisioning & multi-repo isolation (resume / re-materialization).
- Epic 7 — deterministic tool layer (artifact reconstruction).
- Epic 8 — tracker integration adapter (idempotent tracker side-effects).
- Epic 9 — functional agents.
- Epic 10 — control flow & loops (step boundaries; context-hygiene replacement).
- Epic 11 — resume, durability & observability (suspend/resume; spans replace banners; hook omission).
- Epic 12 — workflow foundation & state model (typed `stateSchema`; lock omission).
- Epic 13 — supervised execution & approvals (approval gates; future home of a supervised high-risk gate).
- task.2 — workspace file-edit tools (the PORT for workspace edits).
- task.3 — QA bug-report artifact parity (the PORT for bug-report artifacts).
- task.5 — skill step-3 Q3 staleness fix (✅ complete) — brought the step-3 text into agreement with step-0's silent-skip contract.
- [Pipeline review remediation plan](../../development/pipeline-review-remediation-plan.md) — §Phase 2 (the seed for this inventory; the living index for keeping it current).
