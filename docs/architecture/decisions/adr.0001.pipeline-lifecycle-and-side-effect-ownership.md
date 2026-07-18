---
title: "ADR 0001: Pipeline lifecycle & side-effect ownership"
status: Accepted
date: 2026-06-08
applies_to:
  - prd.develop-story-workflow (Epics 6–13)
tags: [control-flow, state-model, resume, idempotency, tracker, commit]
---

# ADR 0001: Pipeline lifecycle & side-effect ownership

## Status

Accepted — 2026-06-08.

## Context

The `developStoryWorkflow` (and its sibling task workflow) is a deterministic Mastra port of the
legacy **skill-based** develop-story / develop-task pipeline (the markdown/bash skills under
`.agents/skills` / `.claude/skills`). That legacy framework has no real control plane: pipeline
position is reconstructed from a flat, mutable lock file (`.claude/state/develop-pipeline.lock`, field
`current_step`) that each LLM-driven skill **self-advances by name** via
`advance-pipeline-lock.sh --skill <name>`.

A concrete bug in that design (the motivating example for this ADR): the `commit-changes` skill is
**reused at three pipeline points** — inside `create-pr` (Step 4), inside each `qa-fix` cycle (Steps
5–6), and as the terminal commit (Step 8). Its self-advance hook **unconditionally removed the lock**
("pipeline complete"). When `create-pr` invoked it mid-pipeline, the lock was destroyed at Step 4,
silently disabling the pause/resume and stall-recovery hooks for the entire back half of the run. The
fix was to make removal conditional on `current_step >= 8`.

The bug is not really about one shell script — it is four reinforcing anti-patterns that any
re-implementation can reproduce:

1. **No engine-owned control plane** — step position reconstructed from a shared mutable file instead
   of owned by the workflow runtime.
2. **A reusable action embeds a one-shot lifecycle side-effect** — a *commit* tool deciding "the run
   is done" and tearing down control state.
3. **State reconstructed from a fragile mutable counter** rather than from ground-truth artifacts.
4. **Mutating side-effects (commit, tracker comment/close/transition/board-move) that are neither
   single-owned nor idempotent** — so a retry or a resume re-entry duplicates or corrupts them.

The deterministic port dissolves #1–#3 *by construction* (typed engine-owned `stateSchema`, a workflow
graph that owns sequencing, and artifact-reconstructing read-only tools). #4 does **not** dissolve
automatically: because the port makes **resume first-class** (Epic 11), stages get **re-entered**, so
every mutating side-effect must be idempotent on re-entry or it duplicates. This ADR records the
invariants once so the still-on-paper epics (8, 9, 10, 11, 13) do not each re-derive them and
reintroduce a subtle exception.

## Decision

Four invariants hold across the `developStoryWorkflow` and every step, tool, and agent it composes:

1. **The engine owns lifecycle and step position.** Step sequencing, loop bounds, branch/skip
   decisions, HALT points, and "the run is complete/aborted/halted" live in the workflow graph and the
   typed `stateSchema` (`terminalReason`, pipeline-progress fields) — never in a tool, agent, or a
   self-advancing side file. No reusable action carries a hidden lifecycle side-effect.

2. **Tools and agents stay pure / single-purpose.** Deterministic tools perform one scoped unit of
   work and return; they do not manage orchestration state. Agents are pure reasoning nodes — they
   return structured results and are **never** given the deterministic tracker/commit tools as
   agent-callable. Consequential side-effects are performed only by deterministic step code (wired in
   Epic 10).

3. **State is reconstructed from artifact ground truth, not a mutable counter.** Resume re-verifies
   completed-stage artifacts in the re-materialized clone (Epic 11) and reconstructs derived signals
   (QA-cycle count, plan freshness, status) from on-disk artifacts via the Epic 7 read-only tools —
   never from a self-reported step number.

4. **Every mutating side-effect is single-owned and idempotent on re-entry.** Exactly one stage owns
   each side-effect. Each must be safe to re-run after a resume/retry:
   - **Tracker comments** — marker-keyed upsert (edit-in-place, never duplicate).
   - **Status transitions** — no-op when the issue is already in the target state.
   - **Board moves** — setting the same option is a no-op; an absent/failed move emits an
     operator-facing warning rather than silently degrading.
   - **Commit/push** — the deterministic commit tool (global Story 7.2) intentionally **throws** on
     empty staging (its AC6); therefore the *commit stage wiring* (not the tool) owns re-entry: a stage
     re-entered after its commit already landed must **detect committed-but-unpushed → push** (closing
     the crash-between-commit-and-push window) and **committed-and-pushed → no-op**, rather than
     propagating `No staged changes to commit`.
   The owner of any verify-then-retry loop is the **adapter / stage**, and callers invoke it **once** —
   verify/retry is never split across caller and adapter.

## Consequences

- **Positive:** the class of bug above cannot recur; resume/retry is safe because re-entered
  side-effects converge rather than duplicate; ownership boundaries are explicit, so reviewers can
  check a single invariant instead of re-reasoning per epic.
- **Cost:** every mutating side-effect must carry an explicit idempotency mechanism (marker, target-
  state check, ahead-of-remote check). This is intentional and is enforced per-story in Epics 8 and 11.
- **The legacy lock + `advance-pipeline-lock.sh` + PreCompact mechanism is explicitly NON-portable
  scaffolding** — superseded by Mastra durable state + the Epic 6 re-materialize gate + the Epic 7
  reconstruction tools. Do not port a `current_step` counter, a self-advancing step hook, or a commit
  tool that finalizes the run.

## References

- Epic 7 — Deterministic Tool Layer (read-only reconstruction tools; Story 7.2 commit/push throw-on-empty).
- Epic 8 — Tracker Integration Adapter (idempotent, single-owned tracker side-effects).
- Epic 9 — Functional Agents ("No agent is given the deterministic tracker/commit tools as agent-callable").
- Epic 10 — Control Flow & Loops (engine-owned loop bounds, HALT-with-snapshot).
- Epic 11 — Resume, Durability & Observability (artifact re-verification; commit-stage re-entry).
- Epic 12 — Workflow Foundation & State Model (typed `stateSchema` port of `develop-pipeline.lock`).
- Epic 13 — Supervised Execution & Approvals (gates suspend *before* irreversible side-effects).
- See also: [ADR 0002 — skill-to-workflow porting map](adr.0002.skill-to-workflow-porting-map.md) (the translation decisions these invariants govern).
