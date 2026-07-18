---
id: task.112
title: "Decouple the eval dataset and registry from the docs/ PM tree"
type: task
description: "Relocate the eval golden dataset and remove the sync-registry hard dependency on docs/tasks|prd so the internal project-management history can be excluded from the shippable/public tree without breaking CI or evals."
category: infrastructure
status: planned
priority: Medium
created: 2026-07-13
updated: 2026-07-13
assignee: unassigned
tags: [evals, registry, docs, decoupling, open-source, publish]
---

# Task 112 — Decouple the eval dataset and registry from the docs/ PM tree

**Status:** Planned

## Overview

The offline eval harness and the registry-drift gate both read the internal project-management
tree (`docs/tasks/`, `docs/prd/`, `docs/testing/`). That makes ~1,748 internal files
**load-bearing** for CI and evals, which in turn means the public mirror (`Syntact-Labs/syntact`)
**cannot** exclude them without turning its own `ci.yml` red. This task breaks that coupling so the
internal development history becomes *optional* to the shippable tree.

> Scope note: this task does **not** delete any docs from the private repo — all task/PRD/epic/
> story/aged folders stay in full there (owner decision, 2026-07-13). It only removes the *hard
> dependency* so those folders can be omitted from a snapshot when desired.

## Motivation

Concrete coupling points found during the OSS-readiness pass (2026-07-13):

1. **Registry gate.** `scripts/sync-registry.ts` throws when a `task.{id}.*.md` is missing under
   `docs/tasks/` (`sync-registry.ts:150`), and `npm run sync-registry -- --check` is part of the
   public `ci.yml`. Remove `docs/tasks/` and the public CI fails immediately.
2. **Eval golden dataset.** The offline eval harness (`src/mastra/evals/`) grades agents against the
   recorded `*.gate.*.yml` (~82) and `*.review.*.md` (~127) artifacts scattered across `docs/tasks/`
   and `docs/prd/`.
3. **Specs.** Several specs run by `npm test` (also in `ci.yml`) read `docs/{tasks,prd,testing}`
   (e.g. `src/mastra/evals/{run-report,live-report,live-trend,run-report-diff}.spec.ts`,
   `src/mastra/pipeline/**` path/format specs).

The result: the framework's test/eval infrastructure is entangled with the project's own PM
history, and the world-class-polish goal of a clean public tree is blocked ([ADR 0005](../../architecture/decisions/adr.0005.public-distribution-model.md)).

## Success criteria

- **SC1** — The eval golden dataset (`*.gate.*.yml` / `*.review.*.md` corpus) is available to the
  harness from a **dedicated, stable location** (e.g. `src/mastra/evals/dataset/` or a generated
  manifest) rather than by globbing `docs/tasks|prd`. Eval results are unchanged (same corpus).
- **SC2** — The registry-drift gate no longer hard-fails when `docs/tasks/` is absent: either the
  registry + its check move out of the shippable tree, or the gate is scoped/guarded so a
  docs-less snapshot is still `--check`-green.
- **SC3** — With SC1–SC2 in place, a snapshot that **excludes** `docs/{tasks,prd,testing,production}`
  passes the full `ci.yml` gate (`typecheck && lint && sync-registry --check && test`).
- **SC4** — No regression on the private repo: `npm run eval`, `npm run sync-registry -- --check`,
  and `npm test` all remain green with the full `docs/` tree present.
- **SC5** — `scripts/publish-public.sh` gains an (optional, default-off until decided) exclusion of
  the internal PM folders, documented alongside the existing workflow-stripping.

## Scope / approach (proposed)

1. **Inventory** the exact read paths (grep for `docs/tasks`, `docs/prd`, `docs/testing` across
   `src/` + `scripts/`); classify each as dataset vs registry vs incidental fixture.
2. **Dataset:** introduce a loader indirection — a committed dataset directory or a build step that
   materialises the corpus — so `evals/` no longer depends on the docs tree layout.
3. **Registry:** decide whether `task-registry.md`/`epic-registry.md` + `sync-registry` belong in
   the shippable tree at all; if kept, guard the missing-file path so an intentionally docs-less
   snapshot is tolerated.
4. **Specs:** repoint any spec fixtures off `docs/` onto the new dataset location or self-contained
   fixtures.
5. **Publish script:** add the internal-docs exclusion behind a flag; wire it once SC3 holds.

## Non-goals

- Deciding mirror-vs-canonical — that is [ADR 0005](../../architecture/decisions/adr.0005.public-distribution-model.md).
- Deleting any docs from the private repo (they stay in full).
- Changing what the evals measure or the registry's semantics.

## Risks & notes

- The dataset is large and scattered; relocation touches many paths — do it as a mechanical move
  plus a loader indirection, verified by identical eval output before/after.
- `sync-registry` semantics are relied on by CI; guard changes must keep the private-repo drift
  check strict (SC4).
- Sequencing: this is an **enabler**, valuable regardless of the ADR 0005 outcome, but only *pays
  off* for the public tree if Option A keeps the mirror or Option B chooses to omit PM history.
