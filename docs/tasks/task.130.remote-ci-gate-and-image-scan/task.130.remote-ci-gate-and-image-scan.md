---
id: task.130
title: "Remote CI gate + container image build/scan"
type: task
description: "Stand up a non-bypassable remote CI gate (Bitbucket Pipelines) running the four-gate chain plus a Docker image build and vulnerability scan, replacing the local-only, bypassable pre-push hook."
tags: [ci, governance, docker, security, deployment, staging-readiness, p1]
category: infrastructure
status: planned
priority: High
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 16
github_issue: 461
---

# Technical Task: Remote CI gate + container image build/scan

**Status:** Planned

**GitHub Issue**: [#461](https://github.com/Gamaroff/syntact/issues/461)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P1-9**); roadmap Track A **A1** (remote-gate half).

---

## 1. Overview

CI governance is **off in the cloud**: all GitHub Actions workflows are `disabled_manually` (private repo, no
Actions credits), so the only enforced gate is the **bypassable** local `.githooks/pre-push` hook (`--no-verify`
escapes it). No image build or vulnerability scan runs anywhere — the `Dockerfile` is **never built in CI**. For
a staging deployment the roadmap's exit criteria require a **non-bypassable remote gate**; the intended one is
**Bitbucket Pipelines** (the production tracker's CI), running the four-gate chain plus a container build + scan.

This task stands up that remote gate.

**Key deliverables:**
1. A Bitbucket Pipelines config running typecheck → lint → sync-registry → test (mirroring `ci.yml`/pre-push).
2. A Docker image build + vulnerability scan step in the same pipeline.
3. Branch protection so nothing merges to the integration branch without a green remote run.

**Expected outcome:** a hard, non-bypassable remote gate (including image build/scan) guards merges.

## 2. Motivation

**Current problems:**
- The only enforced gate is a bypassable local hook; merges can skip it.
- The container image is never built or scanned in CI — build breakage + CVEs are invisible until deploy.
- Roadmap exit criterion #1 requires enforced CI governance on the integration branch.

**Benefits:**
- A non-bypassable gate restores merge governance (roadmap R8).
- Image build/scan catches Dockerfile breakage + vulnerable deps before deploy.
- Aligns CI with the production tracker (Bitbucket), unblocking RAPP-541/T5.

## 3. Technical Background

**Current:** `.github/workflows/ci.yml` defines the four-gate `verify` job but is `disabled_manually`.
`.githooks/pre-push` mirrors it locally (bypassable). `Dockerfile` (multi-stage, `node:22.13-slim`) is only ever
built manually. Production CI is Bitbucket Pipelines (Track B).

**Target:** a `bitbucket-pipelines.yml` (or a credited GitHub Actions re-enable) running the four gates on
Node 22.x, plus a `docker build` + an image scanner (e.g. Trivy/Grype) step. Branch protection requires the
pipeline to pass before merge.

## 4. Scope

**In scope:**
- ✅ A remote pipeline config running the four-gate chain.
- ✅ A Docker build + image vulnerability scan step.
- ✅ Branch-protection requiring the remote gate (documented; may need repo-admin action).

**Out of scope:**
- ❌ The registry push / Argo deploy path (Track B / deployer).
- ❌ Re-enabling the nightly e2e-live/harness workflows (separate, credential-gated).

## 5. Breaking Changes

None to code. Once branch protection requires the gate, merges that skip it are blocked (the intended
enforcement). The local pre-push hook stays as a fast pre-flight.

## 6. Implementation Plan

> Detailed implementation guide: [task.130.plan.remote-ci-gate-and-image-scan.md](task.130.plan.remote-ci-gate-and-image-scan.md)

**Phase 1 — Four-gate remote pipeline (Risk: Low)**
- [ ] Author `bitbucket-pipelines.yml` (or re-enable `ci.yml`) running `npm ci` → typecheck → lint → sync-registry --check → test on Node 22.x.

**Phase 2 — Image build + scan (Risk: Medium)**
- [ ] Add `docker build` (multi-stage) + an image scanner step; fail on high/critical CVEs (threshold configurable).

**Phase 3 — Branch protection (Risk: Low)**
- [ ] Require the pipeline to pass before merge to the integration branch; document the setting (repo-admin step).

## 7. Files Summary

**CI:** `bitbucket-pipelines.yml` (new) or `.github/workflows/ci.yml` (re-enable) + a scan step.
**Docs:** `docs/deployment/` CI note; `CHANGELOG.md`; the production-roadmap A1 status.

## 8. Testing Strategy

- **Pipeline dry run:** a PR triggers the four gates + build/scan; a deliberately red change fails it.
- **Image build:** the Dockerfile builds cleanly in CI (catches build-context/dep drift).
- **Scan:** the scanner flags a known-vulnerable dep (validates the threshold).

## 9. Success Criteria

**Functional:**
- [ ] The remote pipeline runs the four gates on every PR/push and blocks red merges.
- [ ] The Docker image builds and is scanned; high/critical CVEs fail the gate.
- [ ] Branch protection requires the gate before merge.

**Quality:**
- [ ] The pipeline mirrors the local four-gate chain exactly (no drift).

**Migration/Docs:**
- [ ] CI documented; roadmap A1 remote-gate half marked delivered.

## 10. Risk Assessment

**MEDIUM — Bitbucket Pipelines minutes/credits or runner setup.** Mitigation: keep the gate fast (no network/creds, like `ci.yml`); the four gates already run in ~2 min.

**MEDIUM — image scan noise (unfixable transitive CVEs).** Mitigation: threshold on high/critical + an allowlist with justification; don't block on low/medium.

**LOW — config drift from the local hook.** Mitigation: single source of gate commands (npm scripts) referenced by both.

## 11. Rollback Plan

**Immediate (<1h):** relax branch protection / disable the scan step if it blocks legitimately. **Trigger:**
false-positive CVE block, runner outage.
**Partial:** keep the four-gate pipeline, disable image scan temporarily.
**Forward fix:** tune thresholds/allowlist rather than removing the gate; the local pre-push hook remains as backstop.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:20 | Initial GitHub issue created (#461) |
<!-- github-sync-changelog-end -->
