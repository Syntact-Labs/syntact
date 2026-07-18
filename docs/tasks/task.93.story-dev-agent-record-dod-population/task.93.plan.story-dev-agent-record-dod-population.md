---
id: task.93.plan
title: "Implementation Plan: populate the story Dev Agent Record for finalise AC coverage"
type: plan
task-ref: task.93.story-dev-agent-record-dod-population.md
---

# Implementation Plan: story Dev Agent Record population

> Requirements and success criteria: [task.93.story-dev-agent-record-dod-population.md](task.93.story-dev-agent-record-dod-population.md)

## Overview

> **Updated 2026-07-09 after review** (`task.93.review.1.dev-agent-record-ownership.md`). Root cause is
> confirmed and the approach is decided: **seed the empty `## Dev Agent Record` heading early so the
> existing `writeDevAgentRecord` agent tool fills it** (review Q1). No finalise-ac change. Keep both
> presence regexes in sync (review Q2).

Seed the story **Dev Agent Record** heading before the develop agent's writer runs, so the agent
populates it with real per-AC coverage — closing finalise's ac structural FAIL with real signal rather
than a hollow section.

## Phase-by-Phase Implementation Guide

### Phase 1: Confirm the intended owner

**Find the ac-dimension reader:**
- Grep the finalise step / DoD dimensions for `Dev Agent Record` and `implementation coverage` to locate
  exactly what section header + shape the ac dimension expects.
- Confirm it is story-only (the task path reported `ac:PASS` in the same cycle — tasks use Success
  Criteria, so the Dev Agent Record requirement is specific to the story DoD).

**Find the current writer (or absence):**
- Check the develop-story agent instructions (`src/mastra/pipeline/agents/instruction-baselines.ts`,
  `instruction-templates.ts`) for any directive to write a Dev Agent Record. The observed run produced
  none, so either the instruction is missing/weak or the agent ignored it.
- Note the existing deterministic precedent in the same run:
  `[pipeline:stage-3] develop — scaffolded absent '## Progress Tracking' section (task.81 Phase 2)`.
  Grep `scaffoldProgressTracking` (task.81) — it is the template for an idempotent "fill an absent
  section" seam and is the most reliable owner for a section finalise structurally depends on.

**Decision (made — review Q1):** the develop-story agent is *already* instructed to write the record
(`instruction-baselines.ts:97,119`) and `writeDevAgentRecord` (`dev-record.ts:188-219`) already fills a
pre-existing heading — but won't *create* it. So the fix is not a fully-populated scaffold; it is to
**seed the empty heading early** so the existing writer supplies real content. This keeps content
agent-authored (real signal) and leaves finalise-ac untouched.

**Confirm-first:** does `/create-story`'s real template already seed the heading? If real stories are
healthy and only the **dogfood fixture** lacks it, prefer seeding the heading in the dogfood story
skeleton (`docs/development/dogfood-test-repo.md` §Step 3) — the smallest correct fix.

### Phase 2: Seed the heading + regex sync

**Seeding seam (early, before the agent writer):**
- Reuse `scaffoldProgressTracking` — it is already `sectionLabel`-parameterized
  (`scaffold-progress-tracking.ts:66`) — with `sectionLabel: 'Dev Agent Record'`, or add a thin
  `scaffoldDevAgentRecord` wrapper. **Timing is the key difference from task.81:** the Progress Tracking
  scaffold runs *after* develop completes (`develop-loop-body-step.ts:517`); the Dev Agent Record heading
  must be seeded *early* (develop-loop entry) so the agent's writer can fill it. Add a
  `workItemKind === 'story'` seam at the early site. Idempotent: only insert when the heading is absent.
- Do **not** populate rows from the loop — leave the body for the agent writer. Seed heading only.

**Regex sync (review Q2):**
- Ensure both `finalise-ac.ts:98` (strict) and legacy `finalise-output.ts:231` (`/## Dev Agent Record/m`)
  recognise the seeded heading; assert both in the spec.

### Phase 3: Spec + live proof

- Unit/harness: assert the seed is idempotent (absent → heading inserted; present → untouched); run the
  develop-story loop over a fixture story and assert the agent writer fills the seeded heading with AC
  coverage rows; feed to `computeAcDimension(doc, 'story')` and assert the ac dimension is assessed (no
  "section absent" FAIL). Assert **both** presence regexes (`finalise-ac.ts:98`, `finalise-output.ts:231`)
  match the seeded heading.
- Live: `npm run dogfood:reset -- --kind story && npm run dogfood:cycle:story`; confirm finalise ac is
  assessed.

## Key Patterns and References

- `scaffoldProgressTracking` (task.81) — the idempotent absent-section scaffold pattern to mirror; find
  it via grep `scaffoldProgressTracking` under `src/mastra`.
- task.80/81 lineage (project memory `develop-task-acceptance-dod-bookkeeping`) — DoD-bookkeeping gaps,
  not model harshness, drove non-acceptance; deterministic scaffolding was the durable fix. Apply the
  same reasoning to the story Dev Agent Record.
- finalise DoD dimensions — locate the ac-dimension coverage reader in the finalise step.
- Story doc skeleton (which sections finalise expects): `docs/development/dogfood-test-repo.md` §Step 3.

## Testing Approach

- Prefer a deterministic scaffold with a spec asserting idempotency (absent → inserted; present →
  untouched), matching the task.81 test shape.
- Assert finalise assesses *content* (which ACs are covered), not mere section presence, so the fix adds
  real signal rather than a hollow passing section.
