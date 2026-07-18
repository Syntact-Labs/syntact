---
id: task.121
title: "Bitbucket + Jira tracker-seam validation"
type: task
description: "Prove the Bitbucket + Jira tracker path end-to-end with recorded-cassette contract fixtures plus an opt-in live smoke, closing roadmap A3 and the mock-drift risk from adapters tested only against hand-rolled fakes."
tags: [tracker, bitbucket, jira, testing, staging-readiness, a3, p0]
category: testing
status: planned
priority: Critical
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 452
---

# Technical Task: Bitbucket + Jira tracker-seam validation

**Status:** Planned

**GitHub Issue**: [#452](https://github.com/Gamaroff/syntact/issues/452)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P0-3**); roadmap Track A **A3**.

---

## 1. Overview

Every live pipeline run to date targets **GitHub**. Production targets **Bitbucket** (code) + **Jira**
(issues). The adapters exist (`src/mastra/pipeline/tracker/bitbucket-adapter.ts`, `jira-adapter.ts`) and have
solid `.spec.ts` coverage — but that coverage runs against **hand-rolled `fakeClient` fakes** that encode the
*assumed* shape of the Bitbucket REST / `jira.js` responses. There is **no live smoke, no harness, and no
contract/cassette test** against a real Bitbucket workspace or Jira project. This is textbook **mock-drift
risk**: the adapter specs stay green even if the real APIs differ, so the develop-task/story end-to-end path
(open PR → comment DoD → transition issue) is **unproven** on the production trackers.

This task closes A3: capture recorded-cassette fixtures from real Bitbucket + Jira responses to make the
adapter contract tests reflect reality, and add an opt-in live smoke that creates/comments/transitions a
throwaway PR + issue.

**Key deliverables:**
1. Recorded-cassette contract fixtures for the Bitbucket + Jira adapter calls the pipeline actually makes.
2. An opt-in live smoke (gated like `e2e-live.yml`) exercising the full open-PR → DoD-comment → issue-transition path.
3. A documented Bitbucket+Jira dogfood run (a `syntact-dogfood` equivalent on the real trackers).

**Expected outcome:** the tracker path is proven on Bitbucket + Jira, or a concrete defect list is produced —
not assumed from adapter existence.

## 2. Motivation

**Current problems:**
- Bitbucket/Jira adapters are validated only against fakes that could silently diverge from the real APIs.
- The end-to-end tracker lifecycle (PR open, DoD comment, status transition) is unexercised on the production trackers.
- GitHub is the only proven tracker; the production tracker of record is different.

**Benefits:**
- Removes the second-highest staging risk (R2) before the validation gate.
- Turns the fake-based specs into contract tests grounded in real payloads (kills mock drift).
- Produces the Bitbucket+Jira fixture repo RAPP-537/T1 + RAPP-546/T10 defer to the syntact team.

## 3. Technical Background

**Current:** `resolve-tracker.ts` selects an adapter per run (`trackerOverride` → `jiraBaseUrl` presence → repo
host). Adapters: Bitbucket via direct `fetch`, Jira via `jira.js` `Version3Client`, GitHub via `octokit`.
Specs use `fakeClient` stand-ins ("no network, no real jira.js, no token"). Credentials via `CRED_<REF>_*`.

**Target:** record real Bitbucket-REST + Jira response payloads (nock/polly-style cassettes) for the specific
calls the pipeline makes (create PR, add comment, list/transition issue, resolve project/repo). Replace or
augment the hand-rolled fakes so the contract is grounded in real shapes. Add an opt-in live smoke that runs the
whole lifecycle against a throwaway workspace/project and cleans up.

## 4. Scope

**In scope:**
- ✅ Recorded-cassette fixtures for the Bitbucket + Jira calls in the develop-task/story tracker path.
- ✅ Contract tests driving the adapters off the cassettes (grounded shapes, not invented ones).
- ✅ An opt-in live smoke (create → comment → transition → cleanup), env-gated like `e2e-live.yml`.
- ✅ A documented Bitbucket+Jira dogfood run report.

**Out of scope:**
- ❌ Provisioning the production Bitbucket workspace / Jira project (deployer).
- ❌ Rewriting the adapters (unless a defect is found → scoped bug task).
- ❌ The autonomy/approval policy for transitions (task.131).

## 5. Breaking Changes

None — additive test infrastructure + fixtures. Any adapter defect found becomes a scoped bug task.

## 6. Implementation Plan

> Detailed implementation guide: [task.121.plan.bitbucket-jira-tracker-seam-validation.md](task.121.plan.bitbucket-jira-tracker-seam-validation.md)

**Phase 1 — Capture cassettes (Risk: Medium)**
- [ ] Enumerate the exact Bitbucket + Jira calls the tracker path makes (create PR, comment, list/transition issue, resolve repo/project).
- [ ] Capture real response payloads from a throwaway Bitbucket workspace + Jira project into fixture files.

**Phase 2 — Contract tests off cassettes (Risk: Medium)**
- [ ] Drive `bitbucket-adapter.ts` / `jira-adapter.ts` against the cassettes; assert request shape + response parsing.
- [ ] Reconcile any divergence between the hand-rolled fakes and the real payloads (fix the fakes or the adapter).

**Phase 3 — Opt-in live smoke (Risk: High — external)**
- [ ] Add a live smoke (gated on `RUN_TRACKER_LIVE` + `CRED_*` for the throwaway namespace) that opens a PR, comments a DoD line, transitions an issue, then cleans up.

**Phase 4 — Bitbucket+Jira dogfood run (Risk: High — external)**
- [ ] Stand up a Bitbucket+Jira equivalent of `syntact-dogfood`; run `dogfood:cycle --kind all`; record the report under `docs/testing/`.

## 7. Files Summary

**Tests/Fixtures:** cassette fixture dir (new) under `src/mastra/pipeline/tracker/`; `bitbucket-adapter.spec.ts` / `jira-adapter.spec.ts` (augment with cassette-driven cases); a live-smoke script under `scripts/e2e/` or `scripts/`.
**Docs:** `docs/testing/bitbucket-jira-seam-validation-<date>.md` (new).
**Config:** `.env.example` (document the `RUN_TRACKER_LIVE` gate + throwaway `CRED_*` namespace).

## 8. Testing Strategy

- **Contract (CI-safe):** adapters driven off recorded cassettes — grounded request/response shapes, no network.
- **Live smoke (opt-in):** full create/comment/transition/cleanup against a throwaway workspace+project.
- **Live e2e:** a Bitbucket+Jira dogfood cycle mirroring the GitHub dogfood loop.
- **Regression:** keep the existing fake-based specs as fast unit checks; cassettes are the drift guard.

## 9. Success Criteria

**Functional:**
- [ ] Cassette-driven contract tests pass for every Bitbucket + Jira call in the tracker path.
- [ ] The opt-in live smoke completes create → comment → transition → cleanup with no manual steps.
- [ ] A Bitbucket+Jira dogfood cycle reaches an accepted terminal (or defects documented).

**Quality:**
- [ ] Any fake↔real divergence found is reconciled; `npm test` green.
- [ ] Cassettes are captured from a real workspace/project (documented provenance), not synthesised.

**Migration/Docs:**
- [ ] `docs/testing/bitbucket-jira-seam-validation-<date>.md` written; `.env.example` documents the gate.

## 10. Risk Assessment

**HIGH — latent adapter defects on the real APIs.** Probability Med, Impact High. Mitigation: cassettes ground the shapes; live smoke proves the lifecycle before the T10 gate.

**MEDIUM — cassette staleness as Bitbucket/Jira evolve.** Mitigation: document capture provenance + a refresh procedure; the live smoke stays authoritative.

**LOW — throwaway-namespace hygiene (leftover PRs/issues).** Mitigation: the smoke cleans up; use a dedicated sandbox workspace/project.

## 11. Rollback Plan

Validation + additive test infra — "rollback" = not certifying the tracker seam. **Trigger:** the live
lifecycle fails → file scoped adapter bug tasks and block the staging tracker until fixed. **Forward fix:**
cassettes + smoke remain as regression assets regardless of outcome.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:18 | Initial GitHub issue created (#452) |
<!-- github-sync-changelog-end -->
