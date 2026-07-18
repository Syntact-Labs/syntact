---
id: task.132
title: "Secrets-store decision (Vault vs native Kubernetes Secrets)"
type: task
description: "Resolve roadmap decision D1 — Vault vs native Kubernetes Secrets — and record the concrete injection wiring the store-agnostic CRED_* / provider-key contract binds to for the staging deployment."
tags: [secrets, vault, kubernetes, security, deployment, staging-readiness, decision, p1]
category: documentation
status: planned
priority: Medium
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 4
github_issue: 463
---

# Technical Task: Secrets-store decision (Vault vs native Kubernetes Secrets)

**Status:** Planned

**GitHub Issue**: [#463](https://github.com/Gamaroff/syntact/issues/463)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P1-11**); roadmap decision **D1**, item **A7**, risk **R3**.

---

## 1. Overview

syntact's secret surface is **store-agnostic**: the `CRED_<REF>_*` credential triples and the provider keys are
documented (`deployment-contract.md` §4/§6) with a **1:1 env-var ↔ mounted-file** mapping, so the framework
works with either injection shape. What is **undecided** is the deployer's **secrets store**: **Vault** vs
**native Kubernetes Secrets** (roadmap D1). This choice affects the infra tasks (T1/T3/T6/T9) and, if native, may
fold the secrets-onboarding task into the Helm chart. The `A7` secret *contract* is already written
store-agnostically to survive either outcome — this task resolves the *decision* and records the concrete
injection wiring for staging.

**Key deliverables:**
1. A recorded decision: Vault vs native Kubernetes Secrets for the staging deployment.
2. The concrete injection wiring the `CRED_*`/provider-key contract binds to under the chosen store.
3. Documentation of the decision + wiring in the deployment contract.

**Expected outcome:** an unambiguous secrets-store choice + injection mapping the infra tasks can consume.

## 2. Motivation

**Current problems:**
- The secrets store is undecided (D1); it gates T1/T3/T6/T9 and turns them red unresolved (R3).
- Without the concrete injection wiring, the deployment can't be finalised even though the secret *list* is fixed.

**Benefits:**
- Unblocks the secrets-onboarding + Helm + security-review infra tasks.
- Converts the store-agnostic contract into a concrete, deployable wiring for staging.
- Low effort (decision + doc) with high downstream unblock value.

## 3. Technical Background

**Current:** the secret **names** are produced by `src/mastra/pipeline/tracker/auth/secret-backend.ts`
(`envVarFor` → `CRED_<UPPER_SNAKE(ref)>_<KEY>`) + the provider keys; the runtime reads them from its process
env. `deployment-contract.md` §6 states the env-var ↔ mounted-file mapping is 1:1. The A7 contract is
store-agnostic.

**Target:** a stakeholder/platform-owner decision (Vault or native k8s Secrets), plus the concrete mapping for
staging: how each secret name is provisioned in the chosen store and injected into the container env (directly,
or mounted-file → entrypoint export). No framework code change — the seam already supports both.

## 4. Scope

**In scope:**
- ✅ A recorded Vault-vs-native-Secrets decision + rationale + owner.
- ✅ The concrete injection wiring for the chosen store (name → provision → inject into env).
- ✅ Documentation in the deployment contract (+ roadmap D1/A7/R3 status).

**Out of scope:**
- ❌ Framework code changes (the seam is already store-agnostic).
- ❌ Provisioning the store / creating the actual secrets (deployer/infra Track B).

## 5. Breaking Changes

None — decision + documentation. The runtime already reads env-injected secrets regardless of store.

## 6. Implementation Plan

> Detailed implementation guide: [task.132.plan.secrets-store-decision.md](task.132.plan.secrets-store-decision.md)

**Phase 1 — Options + recommendation (Risk: Low)**
- [ ] Compare Vault vs native k8s Secrets against the approved toolchain + the store-agnostic contract; note the "if native, T3 folds into T6" implication.

**Phase 2 — Decision (Risk: Low — platform owner)**
- [ ] Record the chosen store + rationale + owner sign-off.

**Phase 3 — Wiring + docs (Risk: Low)**
- [ ] Document the concrete name → provision → inject-into-env mapping for staging in the deployment contract; update roadmap D1/A7/R3.

## 7. Files Summary

**Docs:** a decision record (ADR-note or `docs/production/`), `docs/deployment/deployment-contract.md` (§6 concrete wiring), roadmap D1/A7 status.
**Reference (no change):** `src/mastra/pipeline/tracker/auth/secret-backend.ts` (`envVarFor` — the name source).

## 8. Testing Strategy

- **Contract validation:** confirm every secret name in the contract is reproducible by `envVarFor` and mapped in the chosen store's wiring.
- **Dry run (deployer):** the injection wiring produces the exact env names the runtime reads (a boot smoke against the container).

## 9. Success Criteria

**Functional:**
- [ ] A recorded, owner-signed-off secrets-store decision exists.
- [ ] The concrete injection wiring for staging is documented and name-complete (every `CRED_*`/provider key mapped).

**Quality:**
- [ ] The wiring reproduces the exact `envVarFor` names; no invented names.

**Migration/Docs:**
- [ ] Deployment contract §6 carries the concrete wiring; roadmap D1/A7/R3 marked resolved.

## 10. Risk Assessment

**MEDIUM — the store premise flips late (Vault ↔ native), re-scoping infra tasks.** Mitigation: the A7 contract is store-agnostic (produces the *list*, not the mechanism), so a flip changes only the wiring doc, not the framework.

**LOW — a secret name is missed in the wiring.** Mitigation: enumerate against `envVarFor` + `.env.example` exhaustively.

## 11. Rollback Plan

Decision + docs — rollback = re-open the decision and revise the wiring doc. No runtime impact (the seam supports
either store). **Trigger:** the chosen store proves infeasible in the target cluster. **Forward fix:** switch the
documented wiring to the other store; framework unchanged.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:20 | Initial GitHub issue created (#463) |
<!-- github-sync-changelog-end -->
