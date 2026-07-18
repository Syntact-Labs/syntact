---
id: task.34.review.1
title: "Review 1 — Standards enforcement seam (task.34) + repo-authored rules (task.35)"
type: review
task-ref: task.34.standards-enforcement-seam.md
reviewed: 2026-06-24
verdict: revise — decisions sound, mechanism mis-specified (tool → gate)
---

# Review 1 — task.34 / task.35

> Evidence-based review against the actual pipeline code. **Verdict: the ADR decisions (0003/0004) hold, but the task specs as written would not reach the optimum.** task.34's core mechanism (an agent-invoked tool) **cannot enforce**; enforcement must be a deterministic **gate** (the project's tasks 24–26 pattern). Plus mis-placement (review vs QA), a parallel config channel, an unbuilt diff seam, and a `readSkillFile` capability gap in task.35. All correctable; this review records the corrected architecture the task/plan rewrites adopt.

## Findings (severity-ranked, with evidence)

### F1 — CRITICAL: a tool cannot enforce; enforcement must be a gate
task.34 specified `checkStandardsTool` (agent-invoked) and claimed *"`failOnViolation` blocks the review verdict."* It cannot.
- A tool runs at the **agent's discretion**; its result is advisory; the **agent owns the verdict** — it can skip the call or ignore findings. This re-introduces exactly the non-determinism ADR 0003 set out to escape, and violates ADR 0001 (deterministic side-effects belong to steps/gates; LLMs are pure reasoning nodes).
- The project already has the right mechanism — deterministic gates in the QA loop:
  - `runStaticGate` (`src/mastra/pipeline/gates/static-gate.ts`) → FAIL = terminal HALT (`qa-loop-body-step.ts:562-595`).
  - `runTestRunnerGate` (`src/mastra/pipeline/gates/test-runner-gate.ts`) → FAIL = synthesize a `QaGate`, `skipJudge=true`, route to `qaFixAgent` for recovery (`qa-loop-body-step.ts:597-617`).
- **Precedent to mirror:** `run-tests.ts` (pure `classifyTestRun`) is shared by **two surfaces** — `runTestRunnerGate` (enforcement) and `runTestsTool` (agent self-check). Standards must do the same.

**Fix:** `runCodeStandardsGate` (enforcement, QA-loop "Step 2e", recovery via `qaFixAgent`) sharing a pure core with an **optional** `checkStandardsTool` (develop-loop self-check, advisory). Enforcement = the gate, never the tool.

### F2 — HIGH: wrong stage — code standards belong to the QA judge, not the pre-develop review
ADR 0003 and task.34 said "review-rubric dimension" / `buildReviewInstructions`. But **review (Stage 2) runs before develop (Stage 3)** — there is no code yet. The review agent scores the *document* (`instruction-templates.ts:120-122`, seven categories). Code standards — deterministic and judgment-only — belong to the **QA judge** (post-code, Stage 5–6).
**Fix:** deterministic checks → the QA-loop gate; judgment-only validators (`nestjs-patterns`, `error-handling`) → the **QA-judge** rubric (`buildQaInstructions`/judge), not the doc-review rubric.

### F3 — MEDIUM: reuse the task.27 DoD seam for gate constraints; drop the parallel channel
`runStaticGate` resolves constraints from the **WorkItemDoD** seam: `resolveStaticGateConstraints(workItemDod, fallback, workingDir)` (`work-item-dod.ts:99-114`) — a **descriptor/`fallback` default overridden by a per-doc ` ```dod-json``` ` block** (`WorkItemDoDSchema.deterministicConstraints`). task.34 invented a standalone `validationStandards?` resolution path.
**Fix:** keep `validationStandards?` only as the descriptor **fallback**, and resolve it through a `resolveStandardsConstraints` sibling of `resolveStaticGateConstraints` so per-work-item `dod-json` can override/waive — one constraint channel, not two.

### F4 — MEDIUM: changed-files detection doesn't exist; gate needs an injected reader seam
No changed-files helper exists (verified). Two corrections:
- Build it via `runRepoCommand(sandbox, 'git', ['diff','--name-only', '<baseBranch>...HEAD'])` — **base-relative, not `HEAD`** (the QA loop commits per cycle, so changes are committed). Reuse the loop's existing diff infrastructure (`qa-loop-diff.ts` `buildDiffPathspecs`, which already knows base + exclusions).
- A **gate** does not receive `requestContext`; it takes **injected seams** (like `runTestRunnerGate(runner, …)`). The standards gate takes an injected changed-file lister + file reader (NFR9-safe via `runRepoCommand`/workspace filesystem, never host `readFileSync`), which also makes it unit-testable.

### F5 — MEDIUM (task.35): `readSkillFile` cannot read `rules.yaml` today
task.35's `loadRuleDefinitions` calls `readSkillFile(providers, name, 'rules.yaml')`, which **throws**: the adapter permits only `references/` and `scripts/` prefixes (`skill-adapter.ts:51-64`); Mastra's `WorkspaceSkills` exposes only `getReference/getScript/getAsset` (no arbitrary file handle).
**Fix (default, zero code):** author rules at **`references/rules.yaml`** and read with the existing API. (Alternative: extend the adapter with a `rules/` prefix, ~5–10 lines — only if a dedicated namespace is wanted.) task.35's loader must feed the **gate's** check set, not a tool registry.

## Confirmed accurate (no change)
- task.35 discovery API names are exact: `resolveRunSkills`, `listSkills`, `getSkill`, `readSkillFile` (`skill-tools.ts:39`, `skill-ops.ts:57/74/93`); repo-wins precedence (`skill-ops.ts:62`); baseline containment.
- Type-strip split (pure `.ts` core + `@mastra/core` wrapper) — correct; matches `run-tests.ts`/`run-tests-tool.ts`.
- `runRepoCommand` runs `git diff`/`cat`; `requestContext.get('sandbox')` valid for the (optional) tool.
- The ADR 0003 narrowing (test-colocation first; product checks deferred) and genericity guard remain correct.

## Corrected architecture (adopted by the task/plan rewrites)

```
check-standards.ts            ← pure, type-strip-safe rule logic (Finding/CheckResult)
   ├── runCodeStandardsGate    ← ENFORCEMENT. QA-loop Step 2e, before the judge.
   │      • constraints via resolveStandardsConstraints (descriptor fallback + dod-json override, task.27)
   │      • injected changed-file lister + reader seam (NFR9-safe, testable)
   │      • FAIL & failOnViolation → buildGateFromStandardsVerdict + skipJudge=true → qaFixAgent recovery
   │      • advisory (failOnViolation:false) → record finding, don't gate
   └── checkStandardsTool       ← OPTIONAL self-check. Develop loop, advisory (mirrors runTestsTool).
judgment-only validators        → QA-JUDGE rubric (buildQaInstructions), not the doc-review rubric.
task.35                         → rule definitions from references/rules.yaml feed the GATE's evaluator.
```

This keeps every prior decision (single-source-of-truth, narrowing to test-colocation, genericity guard) while making enforcement real and Mastra/ADR-0001-conformant.

## Addendum (premise review, 2026-06-24) — engine → lint-gate

After F1–F5 were applied (tool → bespoke gate), a **premise-level** review asked the prior question: *should the gate run a bespoke check engine at all?*

- **Finding (A1, methodology):** the deterministic validators (`test-colocation`, platform-separation = import boundaries, response-envelope = wrapper usage) are exactly what **ESLint / Biome / dependency-cruiser / tsc** already express — and the rules already live in the **target repo's own lint config**, run in its CI/editors. A bespoke check engine (rule schema + evaluator + loader) **reinvents linting** and creates a second, inferior, drift-prone place to author lint rules.
- **Finding (A2, value):** since syntact isn't developed via the pipeline, a bespoke engine's near-term value is one repo-agnostic check that rarely fires — speculative infra.
- **Decision:** the gate runs the **repo's own linter** (`runLintGate`), mirroring `runTestRunnerGate`. Single source of truth = the repo's lint config (zero drift, broad coverage, ~⅓ the code). The bespoke rule engine is **demoted to a deferred exception** (task.35) for genuinely non-lintable, repo-supplied architectural rules only.
- **Net:** the *correction work* (tool→gate, cancel task.33) was clearly net-positive; the *bespoke-engine premise* was not, and is replaced by lint-gate. Recorded in ADR 0003 **(A′) Alternatives considered** and ADR 0004 (single source = repo lint config).

## Required doc changes
- **task.34**: tool→gate re-architecture; QA-loop placement; DoD-seam constraint resolution; injected reader seam + base-relative diff; judgment-only → QA-judge rubric; optional self-check tool retained.
- **task.35**: loader feeds the gate; rules at `references/rules.yaml` via existing API (note adapter-extension alternative).
- **ADR 0003**: §B "checkStandardsTool … review-rubric" → "`runCodeStandardsGate` (a gate, not a tool — a tool cannot block per ADR 0001) + optional self-check tool; judgment-only → QA-judge rubric."
- **ADR 0004**: loader feeds the gate's evaluator (wording).
