---
id: task.131
title: "Autonomy / approval policy decision for unattended runs"
type: task
description: "Decide and wire whether HITL approval gates are auto-approved or a human is required before accept/merge/issue-transition when the pipeline runs unattended in staging, resolving roadmap decision D3/A4."
tags: [policy, autonomy, approval, hitl, security, staging-readiness, decision, p1]
category: documentation
status: planned
priority: High
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 8
github_issue: 462
---

# Technical Task: Autonomy / approval policy decision for unattended runs

**Status:** Planned

**GitHub Issue**: [#462](https://github.com/Gamaroff/syntact/issues/462)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P1-11**); roadmap decision **D3**, item **A4**, risk **R5**.

---

## 1. Overview

The HITL approval capability already exists (task.82): opt-in gates, default empty = **fully autonomous**; a
`pre-finalise` gate can suspend after the PR opens and QA is green, before the run accepts/closes. What is
**unresolved is policy, not capability**: when the pipeline runs **unattended in staging**, are the human gates
**auto-approved**, or is a human still required before a PR is accepted and a tracker issue transitioned? This is
a stakeholder decision (roadmap D3) that gates the security/least-privilege review (T9); left unresolved it turns
downstream deployment waves red (R5).

This task drives the decision to closure and **wires the chosen gate set** into the deployment configuration.

**Key deliverables:**
1. A recorded decision: which approval gates are enforced vs auto-approved for unattended staging runs.
2. The chosen gate set wired into the deployment config (using the existing task.82 gate mechanism).
3. Documentation of the policy in the HITL runbook + deployment contract.

**Expected outcome:** an unambiguous, wired autonomy policy the security review can assess.

## 2. Motivation

**Current problems:**
- The unattended-staging approval policy is undecided; the default is fully autonomous (accepts/merges/transitions with no human).
- The security review (T9) can't proceed without the policy.
- Fully autonomous accept/merge on a live tracker may be unacceptable to stakeholders — but requiring a human on every run defeats unattended operation.

**Benefits:**
- Unblocks the security review + deployment waves that depend on D3.
- Makes the autonomy posture explicit and auditable rather than an implicit default.
- Reuses existing capability (task.82) — decision + wiring, minimal new code.

## 3. Technical Background

**Current:** approval gates live in `src/mastra/pipeline/gates/` (`resolve-approval-gates.ts`,
`approval-gates.ts`); default empty gate set = autonomous. `docs/runbooks/hitl-pr-approval-gates.md` documents
the mechanism. Suspend/resume is first-class and idempotent (engine `ctx.suspend`).

**Target:** a stakeholder-confirmed policy (e.g. "auto-approve everything in staging" vs "require human before
`pre-finalise` accept" vs "require human before tracker transition"), expressed as a concrete gate-set
configuration for the staging deployment, plus documentation.

## 4. Scope

**In scope:**
- ✅ A decision record capturing the chosen policy + rationale + owner sign-off.
- ✅ Wiring the chosen gate set into the staging deployment config (env/config, via task.82's mechanism).
- ✅ Policy documentation in the runbook + deployment contract.

**Out of scope:**
- ❌ New gate *capability* (task.82 already provides it).
- ❌ The security review itself (T9 consumes this decision).

## 5. Breaking Changes

None to code — a configuration + documentation task. The policy may change the default autonomous behaviour for
the staging deployment (by enabling gates), which is the intended effect.

## 6. Implementation Plan

> Detailed implementation guide: [task.131.plan.autonomy-approval-policy-decision.md](task.131.plan.autonomy-approval-policy-decision.md)

**Phase 1 — Options + recommendation (Risk: Low)**
- [ ] Enumerate the gate points (pre-finalise accept, PR merge, tracker transition) and present options (full-auto / human-before-accept / human-before-transition) with trade-offs.

**Phase 2 — Decision (Risk: Low — stakeholder)**
- [ ] Record the stakeholder-confirmed policy + rationale + owner in a decision doc/ADR-note.

**Phase 3 — Wire + document (Risk: Low)**
- [ ] Express the chosen gate set as staging deployment config (task.82 mechanism); document in the HITL runbook + deployment contract.

## 7. Files Summary

**Config:** the staging deployment's approval-gate configuration (env/config consumed by `resolve-approval-gates.ts`).
**Docs:** a decision record (ADR-note or `docs/production/`), `docs/runbooks/hitl-pr-approval-gates.md`, `docs/deployment/deployment-contract.md`, roadmap D3/A4 status.

## 8. Testing Strategy

- **Config validation:** the chosen gate set resolves correctly (unit-level, via existing gate specs).
- **Behavioural:** a run with the staging gate set suspends where the policy says a human is required, and auto-proceeds where it says autonomous (exercise via the existing gate tests / a file:// e2e scenario).

## 9. Success Criteria

**Functional:**
- [ ] A recorded, owner-signed-off autonomy policy exists.
- [ ] The chosen gate set is wired into the staging deployment config and behaves per policy.

**Quality:**
- [ ] The wiring uses the existing task.82 mechanism (no bespoke gate code); gate specs green.

**Migration/Docs:**
- [ ] HITL runbook + deployment contract document the policy; roadmap D3/A4 marked resolved.

## 10. Risk Assessment

**MEDIUM — stakeholders don't converge, blocking T9.** Mitigation: present a clear default recommendation (e.g. human-before-accept for staging) to force a timely decision (D3 is Phase-0 in the roadmap).

**LOW — misconfigured gate set (too open or too blocking).** Mitigation: validate with the existing gate specs + a file:// e2e scenario before staging.

## 11. Rollback Plan

Config/docs — instant rollback by changing the gate-set config. **Trigger:** the policy proves impractical
(e.g. blocks all unattended runs). **Forward fix:** adjust the gate set; the capability (task.82) is unchanged.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:20 | Initial GitHub issue created (#462) |
<!-- github-sync-changelog-end -->
