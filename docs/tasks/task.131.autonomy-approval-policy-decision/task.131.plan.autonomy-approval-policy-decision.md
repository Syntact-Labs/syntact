---
id: task.131.plan
title: "Implementation Plan: Autonomy / approval policy decision"
task-ref: task.131.autonomy-approval-policy-decision.md
type: plan
---

# Implementation Plan: Autonomy / approval policy decision

> Requirements and success criteria: [task.131.autonomy-approval-policy-decision.md](task.131.autonomy-approval-policy-decision.md)

## Overview

Drive roadmap D3 to a recorded decision and wire the chosen approval-gate set into the staging config using the
existing task.82 mechanism. This is decision + config + docs, not new capability.

## Phase-by-Phase Implementation Guide

### Phase 1: Options + recommendation

- Map the gate points from `src/mastra/pipeline/gates/resolve-approval-gates.ts` / `approval-gates.ts`:
  pre-finalise accept, PR merge, tracker issue transition.
- Present three options with trade-offs: (a) full-auto, (b) human-before-accept, (c) human-before-transition.
  Recommend a default for staging (typically (b)).

### Phase 2: Decision

- Record the stakeholder-confirmed choice + rationale + owner as an ADR-note (or a `docs/production/` decision
  record). Update roadmap D3/A4/R5.

### Phase 3: Wire + document

- Express the chosen gate set as the staging deployment's approval-gate config (the env/config
  `resolve-approval-gates.ts` reads). Document in `docs/runbooks/hitl-pr-approval-gates.md` +
  `docs/deployment/deployment-contract.md`.

## Key Patterns and References

- `src/mastra/pipeline/gates/{resolve-approval-gates,approval-gates}.ts` — the gate mechanism (task.82).
- `docs/runbooks/hitl-pr-approval-gates.md` — existing HITL documentation to extend.
- roadmap §9 D3, §4 A4, §8 R5 — the decision this closes.

## Testing Approach

- Existing gate specs validate the resolved set; a file:// e2e scenario confirms suspend/auto-proceed matches the policy.
