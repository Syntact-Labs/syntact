---
title: "ADR 0003: Library-skill standards — deterministic enforcement seam"
status: Accepted
date: 2026-06-24
applies_to:
  - prd.develop-story-workflow (Epics 6–13)
  - epic.14 (pipeline framework extraction)
  - epic.15 (develop-task pipeline)
tags: [porting, skill-to-workflow, standards, validators, decision-template]
---

# ADR 0003: Library-skill standards — deterministic enforcement seam

## Status

Accepted — 2026-06-24.

> **Realisation (post-decision).** The `runLintGate` seam has since **shipped**: the gate
> (`src/mastra/pipeline/gates/lint-gate.ts`), its pure core (`gates/run-lint.ts` +
> `gates/lint-scope.ts` for changed-file scoping), and a sibling format gate (`gates/format-gate.ts`)
> are wired into the QA loop alongside `test-runner-gate.ts`. The non-lintable declarative-rule fallback
> (task.35) remains deferred until a concrete such rule exists.

See also: [ADR 0001 — Pipeline lifecycle & side-effect ownership](adr.0001.pipeline-lifecycle-and-side-effect-ownership.md),
[ADR 0002 — Skill-to-workflow porting map](adr.0002.skill-to-workflow-porting-map.md),
[ADR 0004 — Skills as single source of truth for standards rules](adr.0004.skills-single-source-of-truth.md).

## Context

[ADR 0002](adr.0002.skill-to-workflow-porting-map.md) maps the **dev-pipeline orchestration** skills
(develop / qa / review / finalise / commit) onto the Mastra workflow — each mechanism classified
PORT / REPLACE / OMIT. It does **not** cover the project's wider catalogue of **library skills** —
the validator / enforcer / standards skills that encode *engineering judgment an agent applies while
writing or reviewing code*:

- `platform-separation-validator` — client (`/client`) vs server import paths; crypto/auth server-side only; no Node modules in React Native
- `response-envelope-enforcer` — HTTP endpoints wrap in `StandardSuccessResponse`; DTOs are payloads
- `api-endpoint-validator` — RESTful semantics, DTO validation, pagination conventions
- `error-handling-enforcer` — `AppError` hierarchy, `ErrorType`/`ErrorCode` enums, PII-safe logging
- `test-co-location-enforcer` — `.spec.ts` co-located with source; no `__tests__/` dirs
- `nestjs-patterns` — PassportStrategy DI, `forwardRef`, dual-factory anti-patterns
- `code-smell-validator`, `performance-optimizer` — refactoring / perf heuristics

Today these reach a workflow run only as **prose**: an agent *may* discover the repo's copy at
runtime via the `workspace-skill` tool ([ADR 0002 row "Workspace skills"](adr.0002.skill-to-workflow-porting-map.md); task.28/29) and read it. Prose is **advisory** — the model
may skip or misapply it. The requirement that prompted this ADR is to make a chosen subset of these
standards **deterministic engine behaviour**: reliably checked on every develop/QA iteration, with
structured findings the agents must address, not guidance they may ignore.

**The tension.** The workflow is **work-item- and repo-agnostic** — the generic `pipeline/` layer
clones and edits *arbitrary target repos*
([`work-item-descriptor.ts` header](../../../src/mastra/pipeline/descriptor/work-item-descriptor.ts):
"The layering direction is one-way: `pipelines/` → factory → `pipeline/`, never the reverse"). But
most of these validators encode **syntact's own product conventions** — e.g.
`platform-separation-validator`'s "Client (React Native) and Server (NestJS) have fundamentally
different capabilities" (`.agents/skills/platform-separation-validator/SKILL.md`), and
`StandardSuccessResponse` in `response-envelope-enforcer`. **Porting their content into the engine
would hardcode one product's stack into a generic engine** — a direct violation of ADR 0001 inv. 1
(single-owned, generic side-effects) and ADR 0002's `pipelines/` → `pipeline/` direction.

This ADR resolves that tension and records the disposition for the library-skill catalogue.

## Decision

> **Revised 2026-06-24 (premise review).** The original decision built a bespoke check engine
> (hand-coded checks, then rule definitions) inside the pipeline. That reinvented linting: the
> deterministic validators (`test-colocation`, import boundaries, wrapper-usage) are exactly what
> **ESLint / Biome / dependency-cruiser / tsc** already express — and the rules already live in the
> *target repo's own lint config*, run in its CI and editors. **The single source of truth for a
> lintable standard is the repo's lint config, not a bespoke engine.** The corrected decision:
> **enforce deterministic standards by running the target repo's own linter as a gate**
> (`runLintGate`, task.34); reserve bespoke rule definitions for the narrow set of standards a linter
> genuinely cannot express (task.35, deferred). See **Alternatives considered** below.

**Run the deterministic check the repo already owns; do not rebuild it.** Enforce standards via a
generic gate that executes the target repo's lint/typecheck command (the rule definitions stay in the
repo's lint config — zero drift, broad coverage). No validator content, and no product strings, enter
the generic `pipeline/` layer. For the rare non-lintable, repo-supplied architectural rule, a small
declarative rule loaded into the same gate path is the fallback.

### (A) Catalogue disposition

| Skill bucket | Examples | Disposition | Reason |
| --- | --- | --- | --- |
| Deterministic + lint-expressible | `test-co-location-enforcer`, `platform-separation-validator`, `response-envelope-enforcer` | **ENFORCE via `runLintGate`** | These are ESLint/Biome/dependency-cruiser/tsc rules; the repo's lint config is the single source of truth, run as a QA-loop gate (task.34). No bespoke check |
| Deterministic but **not** lint-expressible | (none yet — architectural/semantic, repo-supplied) | **Bespoke rule (deferred, task.35)** | Only when a concrete rule no linter can express appears; declarative rule at a skill's `references/rules.yaml`, loaded into the gate path |
| Needs LLM judgment | `nestjs-patterns`, `error-handling-enforcer`, `code-smell-validator`, `performance-optimizer` | **REPLACE (QA-judge-rubric guidance)** | Not deterministically checkable; an extra dimension in the **QA judge's** rubric (post-code), not the pre-develop doc-review rubric |
| Operator / PM ceremonies | `create-task`, `create-epic`, `architect`, `sync-jira-*`, `create-pr` | **OMIT** | Human-driven ceremonies, not develop/QA-loop behaviour |

> Row 1 is the bulk of the value and ships in task.34. Row 2 is deferred until a real non-lintable
> rule exists. Whether a gate failure blocks (vs advisory) is per-work-item config via the DoD seam.

### (A′) Alternatives considered

- **Bespoke check engine in the pipeline (hand-coded checks, then a rule-definition loader).**
  *Rejected as the primary path.* Reinvents linting for the deterministic cases; creates a second,
  inferior place to author lint rules (drift from the repo's real config); narrow coverage (a few
  hand-built checks vs the repo's whole ruleset); higher cost (schema + evaluator + loader). Retained
  only as the deferred fallback for non-lintable rules (task.35).
- **An agent-invoked tool that the agent must call.** *Rejected* — a tool cannot enforce (the agent
  owns the verdict; ADR 0001). See review 1.
- **A post-hoc scorer.** *Rejected* — advisory, ratio-sampled, runs after the agent finishes; cannot
  gate (ADR 0001). Fine as optional telemetry only.
- **Run the repo's own linter as a gate (chosen).** Single source of truth = the repo's lint config;
  zero drift; broad coverage; minimal new code; mirrors the existing `runTestRunnerGate`. Adds
  in-loop auto-remediation (`qaFixAgent`) so the pipeline fixes lint before opening a PR rather than
  the repo's CI rejecting it later.

### (B) The enforcement seam — three coordinated pieces

> **Revision history.** *Review 1 (tool→gate):* enforcement must be a deterministic gate, not an agent tool (a tool result is advisory; ADR 0001). *Premise review (engine→lint-gate):* the gate runs the **repo's own linter**, not a bespoke check engine (single source of truth = the repo's lint config). Both corrections are folded in below.

All three reuse already-shipped patterns; none adds a new architectural primitive.

1. **`runLintGate`** — a deterministic **gate**, the **direct sibling of `runTestRunnerGate`**
   ([`test-runner-gate.ts`](../../../src/mastra/pipeline/gates/test-runner-gate.ts)): wired into the
   **QA loop** before the LLM judge, it runs the **target repo's own lint/typecheck script**
   (`npm run lint`) via an **injected `runner` seam** (NFR9-safe) and returns a `PASS|FAIL|SKIP`
   verdict (`SKIP` when the repo has no lint script). On a blocking FAIL it synthesizes a `QaGate` and
   sets `skipJudge=true`, routing to `qaFixAgent` for in-loop remediation (the test-runner-gate
   pattern). The pure core (`run-lint.ts`: `extractLintCommand` + `classifyLintRun`) mirrors
   `run-tests.ts` and is unit-testable without a sandbox. *The rules are the repo's lint config — the
   gate carries none.* (The narrow non-lintable residue is a declarative rule loaded into the same
   gate path — ADR 0004 / task.35, deferred.)

2. **Policy config via the task.27 DoD seam** — the lint command override and whether a failure blocks
   (`failOnLint`) resolve through the existing `WorkItemDoD` seam
   ([`work-item-dod.ts`](../../../src/mastra/pipeline/state/work-item-dod.ts)): a `lintCommandOverride?`
   sibling of `testCommandOverride`, plus a descriptor-supplied `failOnLint` **fallback** overridden
   per-document by a ` ```dod-json``` ` block — resolved by a `resolveLintPolicy` sibling of
   `resolveStaticGateConstraints`. **One** constraint channel; `pipeline/` stays generic (it runs the
   repo's command, holds no rules).

3. **QA-judge-rubric injection (judgment-only standards)** — the non-deterministic validators are
   added as a dimension in the **QA judge's** rubric (`buildQaInstructions`, post-code) — *not* the
   pre-develop doc-review rubric (`buildReviewInstructions`), which runs before any code exists. This
   is the LLM backstop for the REPLACE bucket.

**Rejected: a bespoke check engine in the pipeline.** Reinvents linting for the deterministic cases
and creates a second, inferior place to author lint rules (drift from the repo's real config). See
(A′). Retained only as the deferred non-lintable fallback (task.35).

**Rejected: an agent tool as the enforcement mechanism.** A tool is invoked at the agent's
discretion and its result is advisory — the agent owns the verdict and may skip the call or ignore
findings. Only a gate wired into the loop blocks deterministically (ADR 0001).

**Rejected: a post-hoc scorer as the enforcement mechanism.** A scorer
([`gate-consistency-scorer.ts`](../../../src/mastra/scorers/gate-consistency-scorer.ts)) is
**advisory, ratio-sampled, and runs after the agent finishes** — it cannot gate a run and arrives
too late to fix anything (ADR 0001: scorers are pure observation). A `standards-compliance` scorer
for telemetry only is a fine *optional* add, but is not the enforcement path. Deferred.

**Rejected: embedding validator prose in agent instructions.** Prose is advisory; the model may skip
it. A gate with structured findings is the deterministic, auditable behaviour the requirement asks for.

### (C) How this composes with ADR 0002

This extends ADR 0002's (B) porting template with a decision ladder for *standards-bearing* skills,
after OMIT/REPLACE/PORT:
1. **Lint-expressible?** → enforce by running the repo's own linter (`runLintGate`); the rule lives in
   the repo's lint config (single source of truth). This is the common case.
2. **Deterministic but not lint-expressible?** → a declarative rule (`references/rules.yaml`) loaded
   into the gate path (ADR 0004 / task.35) — *deferred until a concrete such rule exists*.
3. **Needs judgment?** → **QA-judge-rubric guidance** (REPLACE).

The `workspace-skill` discovery path (task.28/29) is complementary: it surfaces a repo's skills as
prose; step 2's loader composes with it for the rare non-lintable rule — out of scope for this ADR.

## Consequences

**Positive:**

- Deterministic enforcement with **zero drift and broad coverage** — the gate runs the repo's own
  linter, so the rules are exactly what the repo already maintains; no bespoke rule library to keep in
  sync, and `pipeline/` holds no product strings by construction.
- In-loop auto-remediation — a lint failure routes to `qaFixAgent` before a PR is opened, instead of
  the repo's CI rejecting it later.
- The catalogue's disposition is recorded once; future validators run the decision ladder in (C).
- The seam is additive (CR1): no lint script → `SKIP` → develop-story byte-equivalent.

**Cost:**

- A whole-repo lint gate can FAIL on **pre-existing lint debt** the change didn't introduce —
  mitigated by shipping `failOnLint:false` (advisory) first and a later changed-file-scoping
  refinement (task.34 Risks).
- Standards a linter cannot express still need the deferred bespoke path (task.35) or stay
  judgment-only (QA-judge rubric).

## References

- [ADR 0001 — Pipeline lifecycle & side-effect ownership](adr.0001.pipeline-lifecycle-and-side-effect-ownership.md) — inv. 1 (single-owned, generic side-effects); scorers as pure observation.
- [ADR 0002 — Skill-to-workflow porting map](adr.0002.skill-to-workflow-porting-map.md) — the PORT/REPLACE/OMIT inventory and template this ADR extends; "Workspace skills" discovery row.
- Gate to mirror — `runTestRunnerGate`: `src/mastra/pipeline/gates/test-runner-gate.ts` + Step 2d wiring in `runTestGatePhase` (`src/mastra/pipeline/loops/qa-loop-body-step.ts`, task.115 Phase 3 unit 3 — referenced by symbol, not a line range, since the QA-loop body was decomposed into named phase functions and line numbers no longer pin a stable region); pure-core precedent `src/mastra/pipeline/tools/run-tests.ts`.
- DoD constraint seam: `src/mastra/pipeline/state/work-item-dod.ts:20` (`testCommandOverride`), `:99-114` (`resolveStaticGateConstraints`).
- QA-judge rubric injection point: `src/mastra/pipeline/agents/instruction-templates.ts` (`buildQaInstructions`).
- Scorer pattern (rejected as enforcement path): `src/mastra/scorers/gate-consistency-scorer.ts`.
- Workspace-skill discovery (complementary): task.28 / task.29; `src/mastra/pipeline/tools/skill-tools.ts`.
- Implementing task: task.34 — standards enforcement seam.
