---
title: "ADR 0004: Skills as single source of truth for standards rules"
status: Accepted
date: 2026-06-24
applies_to:
  - epic.14 (pipeline framework extraction)
  - epic.15 (develop-task pipeline)
tags: [standards, skills, single-source-of-truth, drift, decision-template]
---

# ADR 0004: Skills as single source of truth for standards rules

## Status

Accepted — 2026-06-24.

> **Realisation (post-decision).** task.34 has **shipped** — the target repo's own linter now runs as a
> QA-loop gate (`src/mastra/pipeline/gates/lint-gate.ts`), making the repo's lint config the single
> source of truth in practice. task.35 (the non-lintable, skill-authored `references/rules.yaml`
> exception) remains deferred until a concrete non-lintable rule appears.

See also: [ADR 0002 — Skill-to-workflow porting map](adr.0002.skill-to-workflow-porting-map.md),
[ADR 0003 — Library-skill standards: deterministic enforcement seam](adr.0003.library-skill-standards-enforcement-seam.md).

## Context

[ADR 0003](adr.0003.library-skill-standards-enforcement-seam.md) built a generic seam
(`runCodeStandardsGate` + the `validationStandards?`/DoD constraint seam) so library-skill standards become
deterministic engine behaviour. Its first increment ([task.34](../../tasks/task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md))
**hand-codes** each deterministic check (e.g. `check-test-colocation.ts`) from the prose in the
corresponding skill (`test-co-location-enforcer/SKILL.md`).

That leaves a **drift seam**: the skill is the human-readable spec *and* a hand-written check is its
machine twin, with **no link keeping them in sync**. Change the skill, the check silently lags — and
vice-versa. This is the same class of cost the project already pays elsewhere: the develop/qa/review
**SKILL.md orchestrators** and the **Mastra workflow** are two surfaces of the same logic, and the
backlog repeatedly spends tasks re-aligning them by hand (task.16, task.21, and the now-cancelled
task.33 was a fourth such surface). Every hand-maintained pair is a standing tax and a latent bug.

The question this ADR settles: **when a standard is expressed both as a skill and as workflow
behaviour, which is the source of truth — and how does the other stay in sync?**

A further constraint specific to this project: **syntact is not developed via the Mastra pipeline.**
The pipeline runs against *arbitrary target repos*. So syntact-authored product checks are inert here
(ADR 0003 narrowed task.34 accordingly); the standards that matter at runtime are the **target
repo's own**. That makes a build-time, hand-coded check library doubly weak — it can only ever encode
syntact's view, not the target repo's.

## Decision

> **Revised 2026-06-24 (premise review).** The original decision made *skill-supplied rule
> definitions* the single source of truth. The premise review corrected this: for the **lintable**
> majority, the single source of truth is the **target repo's own lint config**, consumed by running
> the repo's linter as a gate (`runLintGate`, task.34) — not a bespoke rule format. Skill-supplied
> rule definitions are reframed as the **narrow exception for non-lintable rules** (task.35, deferred).

**Single source of truth, in priority order — never maintain a twin:**

1. **Lintable standards → the repo's own lint config (primary).** Enforce by running the repo's
   linter/typecheck as a gate (`runLintGate`). The rules live where the repo's developers already
   maintain them and where its CI/editors already run them — zero drift, broad coverage. This covers
   the deterministic majority (`test-colocation`, import boundaries, wrapper usage).
2. **Non-lintable, deterministic standards → a declarative rule shipped *with the skill*
   (`references/rules.yaml`), loaded at runtime (exception).** Only for rules a linter genuinely
   cannot express. The skill carries prose + machine rule together, authored once; the gate loads it
   via the existing `workspace-skill` discovery (task.28/29). Deferred until a concrete such rule
   exists (task.35) — do not build speculatively.
3. **Judgment-only standards → QA-judge-rubric guidance (advisory).** Not deterministically checkable
   (`nestjs-patterns`, `error-handling`); this ADR does not pretend to make them enforceable.

This applies the ADR 0002 direction ("two surfaces, keep them aligned") as a stronger rule:
**don't maintain two surfaces — point at the one the repo already owns, or author once and load.** It
forbids *adding new* hand-maintained pairs: a new deterministic standard is a lint rule in the repo
(or, if non-lintable, a single repo-authored rule definition) — never a hand-coded engine twin.

## Consequences

**Positive:**

- The skill↔check drift seam is closed for deterministic standards — one artifact, authored once.
- Runtime standards reflect the **target repo's** rules (the ones that actually matter, given syntact
  doesn't dogfood the pipeline) — and for lintable rules, the *exact* config the repo already runs.
- **No bespoke rule format to design or maintain** for the common case — the linter is the engine.
- Establishes a "no new hand-maintained surface" principle that would have caught task.33 earlier.

**Cost / risk:**

- A whole-repo lint gate can fail on the repo's **pre-existing lint debt** — mitigated by
  advisory-first + changed-file scoping (task.34).
- The non-lintable exception still needs a (small, deferred) rule format if it ever triggers — the
  over-engineering risk is contained by *not building it until a concrete rule exists*.
- Judgment-only standards stay advisory; the deterministic win must not be oversold as covering them.

## Sequencing

- **task.34** (the realisation) — `runLintGate`: run the target repo's own lint/typecheck as a
  QA-loop gate (pure core + gate + DoD policy seam). The repo's lint config is the single source of
  truth. *This is the bulk of the value.*
- **task.35** (deferred exception) — a declarative rule loaded from a skill's `references/rules.yaml`
  for the narrow non-lintable case, composing with `workspace-skill` discovery. *Build only when a
  concrete non-lintable rule exists.* Depends on task.34.

## References

- [ADR 0002 — Skill-to-workflow porting map](adr.0002.skill-to-workflow-porting-map.md) — the "two surfaces, keep aligned" direction this ADR strengthens.
- [ADR 0003 — Library-skill standards: deterministic enforcement seam](adr.0003.library-skill-standards-enforcement-seam.md) — the seam this ADR makes rule-driven; §C ("future seam: load machine-checkable rules from a target repo's own skills") is the decision recorded here.
- Workspace-skill discovery (the loader composes with it): task.28 / task.29; `src/mastra/pipeline/tools/skill-tools.ts`.
- Bootstrap: [task.34 — standards enforcement seam](../../tasks/task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md).
- Realisation: [task.35 — repo-authored standards rules](../../tasks/task.35.repo-authored-standards-rules/task.35.repo-authored-standards-rules.md).
- Cancelled precedent (a hand-maintained surface this principle avoids): [task.33](../../tasks/task.33.clarification-skill-bridge/task.33.clarification-skill-bridge.md).
