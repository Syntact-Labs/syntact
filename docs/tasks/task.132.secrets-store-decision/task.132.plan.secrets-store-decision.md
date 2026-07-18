---
id: task.132.plan
title: "Implementation Plan: Secrets-store decision"
task-ref: task.132.secrets-store-decision.md
type: plan
---

# Implementation Plan: Secrets-store decision

> Requirements and success criteria: [task.132.secrets-store-decision.md](task.132.secrets-store-decision.md)

## Overview

Resolve roadmap D1 (Vault vs native k8s Secrets) and record the concrete injection wiring the store-agnostic
`CRED_*`/provider-key contract binds to for staging. Decision + docs; no framework change.

## Phase-by-Phase Implementation Guide

### Phase 1: Options + recommendation

- Compare Vault vs native Kubernetes Secrets against the approved toolchain (the roadmap notes native `create
  secrets` was granted; Vault never confirmed) and the store-agnostic A7 contract. Flag the "if native, T3 folds
  into T6" implication.

### Phase 2: Decision

- Record the chosen store + rationale + owner sign-off (ADR-note or `docs/production/`). Update roadmap D1/A7/R3.

### Phase 3: Wiring + docs

- For the chosen store, document the concrete mapping for every secret name: how it's provisioned and injected
  into the container env (direct env, or mounted-file → entrypoint export). Enumerate against `envVarFor` +
  `.env.example` so nothing is missed. Land it in `deployment-contract.md` §6.

## Key Patterns and References

- `src/mastra/pipeline/tracker/auth/secret-backend.ts` — `envVarFor` (`CRED_<UPPER_SNAKE>_<KEY>`), the name source.
- `docs/deployment/deployment-contract.md` §4/§6 — the store-agnostic secret list + injection-shape mapping.
- `.env.example` — the full provider-key + `CRED_*` surface to enumerate against.
- roadmap §9 D1, §4 A7, §8 R3 — the decision this closes.

## Testing Approach

- Verify every contract secret name is reproducible by `envVarFor`; a deployer boot-smoke confirms the wiring
  yields the exact env names the runtime reads.
