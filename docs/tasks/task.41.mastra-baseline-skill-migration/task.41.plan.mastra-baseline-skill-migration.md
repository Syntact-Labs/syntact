---
id: task.41.plan
title: "Implementation Plan: Baseline-skill triage & disposition"
type: plan
task-ref: task.41.mastra-baseline-skill-migration.md
---

# Implementation Plan: Baseline-skill triage & disposition

> Requirements and success criteria: [task.41.mastra-baseline-skill-migration.md](task.41.mastra-baseline-skill-migration.md)

## Overview

**Re-scoped 2026-07-01.** The original plan copied 15 skills into `src/mastra/skills/`. That is
cancelled — superseded by ADR 0003/0004. This is now a **docs-only decision task**: record the
disposition table, add a baseline README note, mark the prior review historical, and update the
registry. No `src/` runtime code, no skill migration.

## Why (one paragraph)

Applying the repo's own ladder (ADR 0001 → 0003 → 0004) to each candidate: lintable enforcers are
already enforced by the target repo's linter via `runLintGate` (task.34, built); judgment enforcers
belong in the QA-judge rubric (`buildQaInstructions`, unbuilt follow-up); stack-specific advisory
skills belong in a repo's own `.agents/skills/` per the baseline charter; interactive/orchestration
skills are inoperable in the unattended agent or engine-owned. **Nothing routes to the baseline**, so
`src/mastra/skills/` stays `repo-conventions` only — and the earlier drift concern disappears.

## Phase-by-Phase

### Phase 1 — Record the disposition (done in the task doc)
The per-skill table lives in `task.41.mastra-baseline-skill-migration.md` › "The triage". Each row
carries an archetype, a bucket (Already native / QA-judge rubric / Advisory-only / Drop), and where
the standard actually lives, with ADR citations in the bucket-reasoning notes.

### Phase 2 — Baseline README note
Add a short "What does **not** belong here" note to `src/mastra/skills/README.md` (near "Adding a
baseline skill"): stack-specific enforcers are handled by `runLintGate` (lintable) or the QA-judge
rubric (judgment) per ADR 0003/0004 and must not be added as baseline skills; link task.41 + the ADRs.
Leave the precedence / off-switch / "not the orchestration set" guidance intact.

### Phase 3 — Mark the review historical
Add a one-line "superseded by the re-scope" note to the top of
`task.41.review.1.mastra-baseline-skill-migration.md`. Do **not** delete it — it is lineage.

### Phase 4 — Registry
- Manually update the Title cell of the task.41 row in `docs/tasks/task-registry.md` (the sync only
  reconciles the Status column, not the Title).
- Set the task frontmatter `status: accepted` → `npm run sync-registry` flips the Status column to
  `✅ Completed`. No next-available bump (row already seeded; Next Available stays `64`).

### Phase 5 — Verify
- Coverage: all 15 + 3 comparison skills present in the table, no orphans.
- Baseline untouched: `src/mastra/skills/` contains only `repo-conventions/` (+ README).
- `npm run sync-registry --check` clean; repo `format:check` clean on the edited markdown.
- Cross-links (task ↔ ADR 0003/0004 ↔ README, review superseded note) resolve.

## Key references
- ADR 0003 §(A) disposition table; ADR 0004 single-source-of-truth priority order.
- `runLintGate`: `src/mastra/pipeline/gates/lint-gate.ts` (+ `run-lint.ts`); sibling `test-runner-gate.ts`.
- QA-judge rubric seam: `src/mastra/pipeline/agents/instruction-templates.ts` (`buildQaInstructions`).
- Baseline charter: `src/mastra/skills/README.md`; provider `skill-baseline.ts`.
