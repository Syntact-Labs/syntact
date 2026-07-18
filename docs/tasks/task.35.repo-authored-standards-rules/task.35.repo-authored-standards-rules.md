---
id: task.35
title: "Non-lintable standards rules — repo-supplied rule definitions for what a linter can't express"
status: deferred
category: tooling
priority: Low
created: 2026-06-24
deferred: 2026-06-24
epic: 14
depends_on: task.34
implements_adr: adr.0004.skills-single-source-of-truth
---

# Task 35 — Non-lintable Standards Rules (DEFERRED — build only on concrete need)

**Review**: ✅ Line-anchor drift fixes from `task.35.review.1.repo-authored-standards-rules.md` implemented 2026-07-14.

> **⏸ DEFERRED 2026-06-24 — do NOT build speculatively.** This was originally the bespoke standards-rule engine. After the premise review (see [task.34](../task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md) and [review 1 addendum](../task.34.standards-enforcement-seam/task.34.review.1.standards-enforcement-seam.md)), the **repo's own linter is the single source of truth** for deterministic code standards — run as a gate by task.34 (`runLintGate`). A bespoke rule engine for *lintable* rules would reinvent ESLint/Biome/dependency-cruiser and add a second, inferior place to define lint rules. **Build this task only when a concrete standard appears that (a) must be enforced in-pipeline, (b) the target repo wants enforced, and (c) no linter/tsc can express** — i.e. a genuinely architectural/semantic rule. Until then it stays deferred.

> Implements [ADR 0004](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md) (the *narrow* residue: non-lintable rules only). Depends on [task.34](../task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md).

## Overview

**Conditional scope.** *If* a concrete non-lintable rule materialises, add a small declarative rule-definition format (shipped at a skill's `references/rules.yaml`) plus a loader that discovers it via the existing `workspace-skill` machinery (task.28/29) and evaluates it as an extra deterministic check in the QA loop — repo-authored, single-sourced, fed into the same gate path as `runLintGate`.

**Trigger to revisit (any of):**
- A target repo needs an architectural constraint enforced in-pipeline that its linter genuinely cannot express (e.g. a cross-module dependency rule no eslint plugin covers, a domain invariant).
- `runLintGate` (task.34) proves insufficient for a real, recurring standard.

If the rule *can* be expressed as a lint rule, the answer is "add it to the repo's lint config", not this task.

## Motivation

### Why deferred (not cancelled)
The *principle* (ADR 0004: author a standard once; the workflow loads it; no hand-maintained twin) is sound and survives. The *application* — a bespoke engine for rules a linter already handles — is not worth its complexity. Cancelling would lose the recorded design for the legitimate narrow case (non-lintable rules); deferring keeps it ready without building speculative infrastructure.

### Benefits *if* triggered
- **Single source of truth** for the non-lintable rule — prose (`SKILL.md`) + machine rule (`references/rules.yaml`) authored together, in the target repo.
- **Repo-driven, enforced** — loaded via `workspace-skill` discovery (repo-wins over baseline), fed into the QA-loop gate path so it actually blocks.

## Technical Background (verified 2026-07-14 — re-verify at build time)
- Discovery API exists with exact names: `resolveRunSkills` (`skill-tools.ts:53`), `listSkills`/`readSkillFile` (`skill-ops.ts:57/93`), repo-wins dedupe (`skill-ops.ts:62`).
- **Read constraint:** the adapter permits only `references/`/`scripts/` prefixes (prefix constants `skill-adapter.ts:18-20`; enforcing guard `skill-adapter.ts:83-91`) — so rules live at **`references/rules.yaml`**, read via the existing API with **no adapter change**.
- The QA-loop gate path (task.34) is where a loaded check would run.

## Scope (if built)

### In Scope
- ✅ A minimal declarative schema for the *specific* non-lintable rule kind that triggered the task (NOT a general policy engine).
- ✅ `evaluateRule(def, files) => CheckResult` (pure, type-strip-safe).
- ✅ A loader reading `references/rules.yaml` via `readSkillFile`, feeding the QA-loop gate.
- ✅ One real authored rule + tests (schema, evaluator, discovery/precedence).

### Out of Scope
- ❌ Anything a linter/tsc can express — belongs in the repo's lint config (enforced by task.34's `runLintGate`).
- ❌ A general rules engine; speculative rule kinds.
- ❌ Judgment-only standards — QA-judge rubric (ADR 0003 REPLACE).

## Breaking Changes
**None — additive, and not built until triggered.**

## Implementation Plan (sketch — flesh out when triggered)
1. **Schema + evaluator** for the one concrete non-lintable rule kind (pure, strip-safe).
2. **Loader** via `resolveRunSkills`/`listSkills`/`readSkillFile(providers, name, 'references/rules.yaml')`, repo-wins, feeding the task.34 gate.
3. **Author** the real rule (baseline + example repo) + tests; assert no hand-coded twin.

## Success Criteria (if built)
- [ ] The concrete non-lintable rule is authored once (`references/rules.yaml`) and enforced by the QA-loop gate.
- [ ] Loaded via the existing discovery API (no new capability) with repo-over-baseline precedence.
- [ ] No product string in `src/mastra/pipeline/`; evaluator strip-safe.

## Risk Assessment
- **Building speculatively (the main risk).** *Mitigation*: this task is `deferred`; the trigger conditions above are the gate. If in doubt, prefer adding a lint rule to the repo and closing this.

## References
- ADR: [adr.0004](../../architecture/decisions/adr.0004.skills-single-source-of-truth.md)
- Supersedes-its-own-lintable-scope via: [task.34](../task.34.standards-enforcement-seam/task.34.standards-enforcement-seam.md) (`runLintGate`)
- Discovery API (verified 2026-07-14): `skill-tools.ts:53`, `skill-ops.ts:57/74/93`; read constraint `skill-adapter.ts:18-20` (prefixes) / `skill-adapter.ts:83-91` (guard)
- Plan: [task.35.plan.repo-authored-standards-rules.md](task.35.plan.repo-authored-standards-rules.md)
