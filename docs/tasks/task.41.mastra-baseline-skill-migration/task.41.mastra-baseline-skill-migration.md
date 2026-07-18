---
id: task.41
title: "Baseline-skill triage & disposition — keep the Mastra baseline minimal"
status: accepted
category: tooling
priority: Medium
created: 2026-06-24
updated: 2026-07-01
completed_date: 2026-07-01
estimated_effort_hours: 3
github_issue: 314
pr_number: 315
---

# Task 41 — Baseline-skill triage & disposition (keep the Mastra baseline minimal)

**GitHub Issue**: [#314](https://github.com/Gamaroff/syntact/issues/314)

> **Retitled & re-scoped 2026-07-01.** This task previously proposed *migrating 15 develop/QA
> implementation skills into the Mastra host baseline* (`src/mastra/skills/`). That premise is
> **superseded by ADR 0003 / ADR 0004** (both Accepted 2026-06-24, the same day this task was
> created — the task predated awareness of the revised ADRs). The migration is **not** performed.
> Instead this task records a **triage decision**: every candidate skill is routed to the seam the
> ADRs already designate, and the baseline **stays minimal** (`repo-conventions` only). The prior
> migration write-up is preserved in git history; the superseding review is
> `task.41.review.1.mastra-baseline-skill-migration.md` (see its header note).

## Overview

**One-sentence description:** Rather than copy 15 stack-specific NestJS/RN/Expo skills into the
host baseline, triage each develop/QA-relevant skill against the repo's own decision ladder
(ADR 0001 → 0003 → 0004) and record its disposition — the outcome being that **none** belongs in the
baseline, which stays minimal and repo-agnostic (`repo-conventions` only).

**Scope:** a documentation/decision task. No `src/` runtime code changes; no skill migration.

**Key deliverables:**
- A per-skill **disposition table** (below) reconciling all candidates against ADR 0003/0004 buckets.
- A short **"what does not belong here"** note added to `src/mastra/skills/README.md`.
- The prior review doc marked historical; the task registry row retitled + status flipped.

**Expected outcome:** The baseline remains `repo-conventions` only. Stack-specific standards are
enforced where the ADRs already put them — the target repo's own linter via `runLintGate` (lintable),
the QA-judge rubric (judgment), or deferred `references/rules.yaml` (non-lintable) — and advisory
stack skills stay in syntact's own `.agents/skills/` (discovered per-run when syntact is the target).
As a side benefit, the skill-drift problem (updating `.agents/skills/` not updating a baseline copy)
never arises, because these skills live in exactly one place.

---

## Motivation

### Why the original migration premise fails

1. **It contradicts the baseline's own charter.** `src/mastra/skills/README.md`: *"Keep this set
   minimal and develop-relevant… repo-specific guidance belongs in that repo's `.agents/skills/`,
   not here."* The 15 candidates are NestJS/RN/Expo-specific and carry `{api-service}` /
   `@your-org/*` placeholders — the opposite of repo-agnostic.
2. **It duplicates work the pipeline already does.** ADR 0003's disposition table routes the
   lintable enforcers to `runLintGate` (built in task.34), which runs the **target repo's own
   linter** — the single source of truth. Shipping the same rules as a baseline skill is a second,
   inferior surface (ADR 0004: "no new hand-maintained surface").
3. **It would hardcode one product's stack into a generic engine.** ADR 0001 inv. 1 forbids product
   strings entering the repo-agnostic `pipeline/` layer; ADR 0004 notes syntact is **not** developed
   via the pipeline, so syntact-flavored baseline skills are inert against arbitrary target repos.

### Benefits of the triage decision

- **One source of truth per standard** — repo lint config, QA-judge rubric, or the repo's own
  `.agents/skills/`; never a baseline twin.
- **Zero drift** — no baseline copies to keep in sync with `.agents/skills/`.
- **Minimal, honest baseline** — `repo-conventions` (which itself just tells the agent to discover
  and honour the *repo's* real conventions) is the correct repo-agnostic default.

---

## The triage (disposition per candidate)

Buckets follow ADR 0003 §(A) + ADR 0004. **None is added to the baseline.**

| Skill | Archetype | Disposition | Where the standard actually lives |
| --- | --- | --- | --- |
| `test-co-location-enforcer` | lintable enforcer | **Already native** | repo lint config → `runLintGate` (task.34) |
| `platform-separation-validator` | lintable (import boundary) | **Already native** | repo lint config → `runLintGate` |
| `response-envelope-enforcer` | lintable enforcer | **Already native** | repo lint config → `runLintGate` |
| `navigation-pattern-validator` | lintable enforcer | **Already native** | repo lint config → `runLintGate` |
| `api-endpoint-validator` | lintable subset | **Already native** | repo lint config → `runLintGate` |
| `nestjs-patterns` | judgment enforcer | **QA-judge rubric** (follow-up) | `buildQaInstructions` dimension |
| `error-handling-enforcer` | judgment enforcer | **QA-judge rubric** (follow-up) | `buildQaInstructions` dimension |
| `performance-optimizer` | judgment / heuristic | **QA-judge rubric** (follow-up) | `buildQaInstructions` dimension |
| `offline-first-enforcer` | architecture judgment | **QA-judge rubric** (follow-up) | `buildQaInstructions` dimension |
| `testing-setup-shared` | advisory scaffolding | **Advisory-only** | stays in `.agents/skills/` (per-run repo discovery) |
| `testing-setup-nestjs` | advisory scaffolding | **Advisory-only** | stays in `.agents/skills/` |
| `testing-setup-react-native` | advisory scaffolding | **Advisory-only** | stays in `.agents/skills/` |
| `building-components` | advisory design guide | **Advisory-only** | stays in `.agents/skills/` |
| `nestjs-debug` | interactive playbook | **Drop** (asks-user, writes `.ai/` artifacts) | inoperable in an unattended pipeline agent |
| `react-native-debug` | interactive playbook | **Drop** (interactive choice prompts) | inoperable in an unattended pipeline agent |
| `code-smell-validator` | sub-agent orchestration | **Drop** (sub-agents, doc-gen, asks-user) | inoperable in the Mastra agent |
| `enforce-standards` | orchestration / mutation | **Drop** (slash-cmd, `mv`/commit git side-effects) | engine single-owns side-effects (ADR 0001) |
| `documentation-standards-validator` | docs governance | **Drop** (out of scope for a code agent) | — |

**Net baseline change: none.** `src/mastra/skills/` remains `repo-conventions` only.

### Bucket reasoning

- **Already native (lintable).** These encode ESLint/Biome/dependency-cruiser/tsc-expressible rules.
  ADR 0003 §(A) row 1: enforce by running the *repo's own* linter via `runLintGate` — the repo's
  lint config is the single source of truth, run in the QA loop before the LLM judge with in-loop
  `qaFixAgent` remediation. No baseline skill, no bespoke gate code.
- **QA-judge rubric (judgment).** Not deterministically checkable. ADR 0003 §(A) row 3: a dimension
  in the **post-code** QA judge rubric (`buildQaInstructions`), not a skill. Unbuilt — see follow-ups.
- **Advisory-only.** Genuinely useful how-to guidance but stack-specific scaffolding; per the README
  charter it belongs in a repo's `.agents/skills/`, not a cross-repo baseline. Already present in
  syntact's `.agents/skills/` and discovered per-run when syntact is the target repo (task.28).
- **Drop.** Harness-coupled (interactive prompts, sub-agent spawning, slash commands, git/file
  side-effects) — inoperable in the unattended Mastra agent, or engine-owned per ADR 0001.

> **Reconciliation with ADR 0003 §(A).** This table extends and, in one place, refines ADR 0003's
> examples — the buckets are the ADR's, but membership is not one-to-one:
> - `code-smell-validator` appears in ADR 0003 §(A) row 3 (LLM judgment → QA-judge rubric). Its **skill
>   artifact** is placed in **Drop** here because it is harness-coupled (sub-agent orchestration, `.ai/`
>   doc-gen, asks-user) and inoperable in the unattended Mastra agent. Its **concern** (code-smell
>   detection) is *not* discarded — it is retained as a QA-judge-rubric dimension per ADR 0003 and is
>   listed in the follow-ups below.
> - `offline-first-enforcer` is a task-originated addition to the judgment bucket (architecture
>   judgment); ADR 0003 §(A) did not classify it. `navigation-pattern-validator` and
>   `api-endpoint-validator` are likewise extensions of ADR 0003 row 1's lint-expressible examples.

---

## Scope

### In Scope
- ✅ Record the disposition table above with per-bucket ADR citations (this document).
- ✅ Add a short "what does **not** belong in the baseline" note to `src/mastra/skills/README.md`.
- ✅ Mark the prior review doc historical; retitle + flip the task-registry row.

### Out of Scope
- ❌ Copying any skill into `src/mastra/skills/` — the migration is cancelled by this decision.
- ❌ Any change to the skill-loading code (`skill-baseline.ts`, `skill-ops.ts`, `skill-tools.ts`,
  `copy-baseline-skills.ts`) — untouched.
- ❌ Building the QA-judge-rubric dimensions — a separate follow-up (see below).
- ❌ Any change to `.agents/skills/` source or the `Gamaroff/agent-skills` repo.

---

## Recommended follow-ups (not built here)

- **QA-judge rubric dimensions** for the judgment bucket (`nestjs-patterns`, `error-handling-enforcer`,
  `performance-optimizer`, `offline-first-enforcer`, and `code-smell-validator`'s code-smell concern per
  ADR 0003 §(A) row 3). Seam: `buildQaInstructions`
  (`src/mastra/pipeline/agents/instruction-templates.ts`) + `qaCodeReviewAgent`. **Design caveat:**
  the rubric lives in the generic `pipeline/` layer, so any dimension must be phrased
  repo-agnostically (e.g. "flag framework DI anti-patterns / unsafe error handling") — **not**
  syntact's specific `AppError` hierarchy — or be sourced from the target repo, to respect ADR 0001.
- **task.35** (non-lintable declarative `references/rules.yaml`) stays deferred by design — build only
  when a concrete non-lintable rule appears.

---

## Success Criteria

- [x] Every candidate from the original migration list (15) plus the 3 comparison skills appears in
  the disposition table with a bucket + rationale — no orphans.
- [x] The baseline is unchanged: `src/mastra/skills/` still contains only `repo-conventions`.
- [x] `src/mastra/skills/README.md` gains a "what does not belong here" note pointing at
  `runLintGate` / QA-judge rubric / ADR 0003 / ADR 0004.
- [x] The review doc is marked superseded; the registry row is retitled and its status flipped
  (`npm run sync-registry --check` clean).
- [x] No edits to the skill-loading code or to `.agents/skills/` source.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All applicable Definition of Done criteria verified (docs-only decision task):

- ✅ **Success Criteria:** 5/5 met and independently verified (review.2 live-tree table, review.3, surface-map audit).
- ✅ **QA Gate:** PASS — 100/100 (`task.41.gate.1.mastra-baseline-skill-migration.yml`).
- ✅ **PR:** #315 (base `develop`, `Closes #314`) — review READY TO IMPLEMENT (10/10).
- ✅ **Documentation:** the deliverable itself — README exclusion note added; task/plan/registry updated; review lineage preserved.
- ⚠️ **Security / Compliance:** N/A — no `src/` runtime code, no auth/crypto/data/accessibility surface.

**Detailed Verification Log:** See [task.41.dod.1.mastra-baseline-skill-migration.md](./task.41.dod.1.mastra-baseline-skill-migration.md).

**Task marked as ACCEPTED on:** 2026-07-01

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-07-01
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.41.qa.1.mastra-baseline-skill-migration.md](./task.41.qa.1.mastra-baseline-skill-migration.md)
- **Gate File**: [task.41.gate.1.mastra-baseline-skill-migration.yml](./task.41.gate.1.mastra-baseline-skill-migration.yml)

### Test Coverage Summary
- **Tests Executed**: 0 (docs-only decision task — no runtime code)
- **Phases Verified**: 5/5
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No issues. All five In-Scope success criteria met and verified against the live tree; baseline unchanged;
`sync-registry --check` clean; zero new format errors (the repo's 41 pre-existing biome errors are all in
unrelated `.ts` files, none in this task's changed markdown).

---

## References
- Decision ladder: ADR 0001 (`docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`),
  ADR 0002 (`adr.0002.skill-to-workflow-porting-map.md`),
  ADR 0003 (`adr.0003.library-skill-standards-enforcement-seam.md`) — the disposition table this task applies,
  ADR 0004 (`adr.0004.skills-single-source-of-truth.md`) — no-new-hand-maintained-surface.
- Enforcement seam (built): `runLintGate` — `src/mastra/pipeline/gates/lint-gate.ts` + `gates/run-lint.ts`
  (task.34); sibling `runTestRunnerGate` — `gates/test-runner-gate.ts`.
- QA-judge rubric seam (unbuilt follow-up): `src/mastra/pipeline/agents/instruction-templates.ts`
  (`buildQaInstructions`); `qaCodeReviewAgent`.
- Baseline provider + charter: `src/mastra/pipeline/tools/skill-baseline.ts`, `src/mastra/skills/README.md`.
- Discovery + dedup: `src/mastra/pipeline/tools/skill-ops.ts`, `skill-tools.ts` (`resolveRunSkills`).
- Extends: task.28 (per-run repo skill discovery), task.29 (host baseline provider).
- Superseded migration review: `task.41.review.1.mastra-baseline-skill-migration.md`.
- Plan: [task.41.plan.mastra-baseline-skill-migration.md](task.41.plan.mastra-baseline-skill-migration.md)
