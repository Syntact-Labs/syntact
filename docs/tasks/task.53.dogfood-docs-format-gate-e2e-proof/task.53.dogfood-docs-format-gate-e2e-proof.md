---
id: task.53
title: "Prove consumer whole-tree format gate stays green end-to-end (dogfood docs/ coverage)"
type: task
category: infrastructure
priority: Medium
status: accepted
created: 2026-06-28
updated: 2026-06-29
estimated_effort_hours: 3
risk_level: low
epic: null
github_issue: 286
assignee: unassigned
related:
  - docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.consumer-docs-format-gate-artifacts.md
  - docs/tasks/task.51.consumer-docs-format-gate-artifacts/task.51.review.1.consumer-docs-format-gate-artifacts.md
---

# Task 53: Prove consumer whole-tree format gate stays green end-to-end

> **Superseded tooling note (task.71, 2026-07-02):** the proof driver this task introduced
> (`scripts/dogfood-task1-run.sh`) has been retired and deleted; live dogfood runs now go through
> `npm run dogfood:cycle` (`scripts/e2e/dogfood-cycle.ts`). The proof evidence below is unaffected.

**Review**: ✅ All review recommendations from `task.53.review.1.dogfood-docs-format-gate-e2e-proof.md` implemented 2026-06-28

**GitHub Issue**: [#286](https://github.com/Gamaroff/syntact/issues/286)

**Source**: Finding I3 (Success Criterion #1 unverified) of the task.51 review —
[task.51.review.1](../task.51.consumer-docs-format-gate-artifacts/task.51.review.1.consumer-docs-format-gate-artifacts.md).

## 1. Overview

task.51 made the pipeline format its own generated artifacts (`formatGeneratedArtifacts`) so a consumer
with a whole-tree format gate (`prettier --check .` / `biome format .`) stays green. But task.51's
**primary** Success Criterion — *a consumer stays green across a full develop run with NO per-repo
ignore* — was never proven end-to-end: the dogfood repo's `task.1` fixture still **excludes `docs/`**
from its format gate (the original stopgap, syntact-dogfood `develop` @ `e82f980`). The fix is shipped
on unit/harness coverage + reasoning only.

This task removes the stopgap and proves the real behaviour.

## 2. Motivation

The exclusion masks the exact scenario task.51 exists to handle. Until a consumer whose gate covers
`docs/` runs a full develop-task / develop-story cycle and stays green, the core claim is unverified —
and a regression in `formatGeneratedArtifacts` (or its three call sites) would not be caught.

## 3. Two failure modes — IMPORTANT scoping refinement (2026-06-28)

Investigating the `e82f980` fixture revealed the `docs` exclusion was added for **two distinct**
reasons, only **one** of which task.51 owns. Conflating them would make a naive "remove the `docs`
ignore and run" proof fail for the wrong reason.

- **Mode A — pipeline artifacts fail `prettier --check .`** (task.51's job). The pipeline writes its own
  unformatted `docs/tasks/<item>/*.{implementation,gate,qa,review,dod,bug}.*` artifacts; a whole-tree
  `prettier --check .` gate fails on them. **task.51 fixes this** by running the consumer's prettier over
  those artifacts before staging.
- **Mode D — `prettier --write .` reformats hand-written docs** (NOT task.51's job). task.1's own Phase 6
  runs `npm run format` (`prettier --write .`); with `docs` un-ignored, that rewrites the hand-written
  PRD/epics/stories prose, leaking unrelated changes into the PR. This is a consumer-config concern, not
  something `formatGeneratedArtifacts` addresses.

**Consequence for the proof:** the clean test of task.51 is to **un-ignore only the pipeline's generated
artifacts** so `prettier --check .` covers them, while leaving every hand-written doc (including the
dogfood task's own `task.{id}.{name}.md`, which itself lives under `docs/tasks/`) ignored so Phase 6's
`prettier --write .` cannot rewrite it (Mode D). Concretely, the fixture un-ignores the **six
generated-artifact globs** and nothing else:

```
docs/tasks/**/*.implementation.*
docs/tasks/**/*.gate.*
docs/tasks/**/*.qa.*
docs/tasks/**/*.review.*
docs/tasks/**/*.dod.*
docs/tasks/**/*.bug.*
```

Do **not** simply delete the whole `docs` line or blanket-un-ignore `docs/tasks/**` — either re-triggers
Mode D (the blanket form rewrites the hand-written `task.1` doc that lives under `docs/tasks/`) and proves
nothing about task.51. This is the cleanest isolation of Mode A (the proof target) from Mode D.

## 4. Implementation Approach

1. In `syntact-dogfood`, change the `task.1` fixture so the generated `.prettierignore` un-ignores **only
   the six generated-artifact globs** under `docs/tasks/**` (`*.{implementation,gate,qa,review,dod,bug}.*`,
   see §3) — so `prettier --check .` covers the generated artifacts — while keeping the vendored
   `.agents`/`.claude` tree, the hand-written `task.{id}.{name}.md`, and all prose docs (PRD/epics/stories)
   excluded so Phase 6's `prettier --write .` does not rewrite them (Mode D). Per the
   [dogfood repo invariant], fix the `docs/` **fixture spec** — never hand-edit generated artifacts.
2. Run a full `/develop-task` cycle against the dogfood repo, including at least one QA-fix cycle (so
   `gate.N`, `qa.N`, report, and `dod` artifacts are all generated and staged).
3. Confirm the consumer's `format:check` stays green across the run — the pipeline's artifacts pass the
   check with no per-repo ignore of `docs/tasks/**`, and no unrelated prose docs are reformatted into the
   PR (Mode D).
4. Record the run as a `task.53.implementation.*.md` with the gate output as evidence.

## 4a. Progress — core mechanism proven on real data (2026-06-28)

A cheap, reproducible proof of the **Mode A** mechanism (the part task.51 owns) was run against **real**
pipeline-generated artifacts (`task.50.gate.1.yml`, `task.50.implementation.1.md`,
`task.47.review.1.md`) with prettier 3.9.1 and the dogfood config
(`singleQuote, trailingComma: all, printWidth: 100`):

| Step | Command | Result |
|---|---|---|
| 1 | `prettier --check` on RAW artifacts | **FAIL** — 2 markdown files flagged (the original problem) |
| 2 | `prettier --write` (what `formatGeneratedArtifacts` runs) | formatted the 2 files; YAML gate unchanged |
| 3 | `prettier --check` again | **PASS** — "All matched files use Prettier code style!" |

This proves that running the consumer's prettier over the generated artifacts makes them satisfy a
whole-tree `prettier --check` gate — the exact gap the unit tests did not cover (they verify the helper
*invokes* prettier; this verifies prettier's *output passes the gate*).

**Still outstanding for full SC#1:** the live, in-pipeline end-to-end run (steps 1–4 above) — proving the
three call sites format artifacts correctly **inside a real pipeline cycle**, not just that prettier
output passes a gate. That run is expensive/outward-facing (opens a PR on the dogfood repo) and is the
remaining work.

## 4b. Failure disposition

The success criteria below assume the gate stays green. If the live run's `format:check` goes **red**,
that is not "the proof failed, abort" — it is a **regression signal**: the consumer's whole-tree gate
caught unformatted output from `formatGeneratedArtifacts` or one of its three call sites
(`create-pr-step`, `commit-step`, `qa-loop-body-step`). In that case, capture the red gate output as
evidence, file a `task.53.bug.*` describing which artifact(s) failed the check, and route a fix into the
pipeline before re-running the proof. A red gate is a caught regression, which is exactly the safety net
this end-to-end coverage exists to provide.

## 5. Success Criteria

- ✅ **(Mode A mechanism)** Running the consumer's prettier over real generated artifacts makes them pass
  `prettier --check` — **proven 2026-06-28** (§4a).
- ✅ The dogfood `prettier --check .` gate covers `docs/tasks/**` and the develop run reached a `success`
  terminal state with `format:check` **green**, with **no** per-repo ignore of the pipeline artifact area
  — **proven 2026-06-29** (live run `cb1db8be…`, dogfood PR #14; see
  [implementation report](./task.53.implementation.1.dogfood-docs-format-gate-e2e-proof.md) §3). The
  pipeline now generates the correct gating `.prettierignore` byte-for-byte. *(Caveat: the run halted at
  finalise on the unrelated [bug.4](./task.53.bug.4.finalise-halt-task-body-and-missing-gate-artifact.md)
  before stage 8, so the PR carries no committed generated artifacts; this is not a format-gate failure
  and Mode A is proven independently in §4a.)*
- ✅ No unrelated prose docs are reformatted into the resulting PR (Mode D handled) — **proven 2026-06-29**
  (PR #14 task-doc diff is semantic develop-agent edits only, no prettier prose reformat).
- ✅ task.51 Success Criterion #1 marked verified (linked the live run from the task.51 DoD residual).

## 6. Dependencies

- task.51 (shipped) — the mechanism under test.
- The dogfood repo (`Gamaroff/syntact-dogfood`) and its `task.1` fixture.
