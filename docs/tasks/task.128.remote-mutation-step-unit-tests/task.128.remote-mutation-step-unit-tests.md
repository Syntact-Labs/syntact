---
id: task.128
title: "Isolated unit tests for remote-mutation + credential steps"
type: task
description: "Add co-located unit tests for commit-step, create-branch-step, create-pr-step, and resolve-credentials-step (+ workspace/steps) — the surfaces that mutate real remotes and resolve real credentials in staging — which today have only harness/e2e coverage."
tags: [testing, git, credentials, steps, staging-readiness, p2]
category: testing
status: planned
priority: Medium
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 8
github_issue: 459
---

# Technical Task: Isolated unit tests for remote-mutation + credential steps

**Status:** Planned

**GitHub Issue**: [#459](https://github.com/Gamaroff/syntact/issues/459)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P2-15**).

---

## 1. Overview

The pipeline's *decision/gate* logic is well unit-tested, but the **git side-effect step wrappers** —
`commit-step.ts`, `create-branch-step.ts`, `create-pr-step.ts` — and `resolve-credentials-step.ts` (plus
`pipeline/workspace/steps/`) have **no co-located unit tests**. Their logic is exercised only indirectly via
tool-level specs (`commit.spec.ts`, `branch.spec.ts`, `pr-title.spec.ts`) and the full-spine harness/e2e
baselines. These are exactly the surfaces that **mutate real remotes and resolve real credentials** in staging —
the highest-consequence, least-directly-tested steps. A defect here pushes bad code or leaks/ misapplies a
credential against a live tracker.

This task adds isolated, co-located unit tests for those step wrappers, closing the unit gap on the
remote-mutation + credential surface.

**Key deliverables:**
1. Co-located specs for `commit-step`, `create-branch-step`, `create-pr-step`.
2. A co-located spec for `resolve-credentials-step` + the `workspace/steps/` wrappers.
3. Coverage of the error/edge paths (missing creds, empty diff, push failure) at the step level, not just via e2e.

**Expected outcome:** the remote-mutation + credential steps have direct unit coverage of their happy and error
paths, independent of the full spine.

## 2. Motivation

**Current problems:**
- The steps that mutate real remotes have no isolated unit tests — regressions surface only in slow harness/e2e.
- Credential resolution (`resolve-credentials-step`) has only harness coverage — a security-relevant gap for staging.
- Step-level error paths (missing token, empty diff, push rejection) aren't directly asserted.

**Benefits:**
- Fast, direct regression coverage on the highest-consequence steps.
- Confidence in credential resolution + scrubbing before pointing at a live tracker.
- Complements the coverage measurement (task.126) by filling a known measured gap.

## 3. Technical Background

**Current:** `src/mastra/pipeline/steps/{commit-step,create-branch-step,create-pr-step}.ts` are thin Mastra step
wrappers over tools in `pipeline/tools/` (which have their own specs). `resolve-credentials-step.ts` +
`pipeline/workspace/steps/` are covered only by harness. The project convention splits pure logic (unit-tested)
from thin wrappers (harness/e2e) — but these wrappers carry enough branching (scoping, error handling, cred
mapping) to warrant direct tests.

**Target:** co-located `*.spec.ts` for each step wrapper, mocking the underlying tool/git/tracker client (reuse
the tool-spec fakes) and asserting the wrapper's own logic: scoping, error propagation, credential resolution +
scrubbing, and terminal/return shape.

## 4. Scope

**In scope:**
- ✅ `commit-step.spec.ts`, `create-branch-step.spec.ts`, `create-pr-step.spec.ts`.
- ✅ `resolve-credentials-step.spec.ts` + specs for the `workspace/steps/` wrappers.
- ✅ Error/edge-path assertions (missing creds, empty diff, push failure, scrubbing).

**Out of scope:**
- ❌ Rewriting the steps (test-only task, unless a bug is found → scoped fix).
- ❌ Live remote mutation (that's the tracker seam, task.121).

## 5. Breaking Changes

None — test-only additions. Any defect surfaced becomes a scoped bug task.

## 6. Implementation Plan

> Detailed implementation guide: [task.128.plan.remote-mutation-step-unit-tests.md](task.128.plan.remote-mutation-step-unit-tests.md)

**Phase 1 — Git side-effect steps (Risk: Low)**
- [ ] `commit-step.spec.ts`: scoping/staging behaviour, empty-diff safeguard, error propagation (reuse `commit.spec.ts` fakes).
- [ ] `create-branch-step.spec.ts` + `create-pr-step.spec.ts`: branch/base handling, PR title/body assembly, failure paths.

**Phase 2 — Credential + workspace steps (Risk: Low)**
- [ ] `resolve-credentials-step.spec.ts`: `CRED_<REF>_*` resolution, missing-cred handling, scrubbing (no token echo).
- [ ] Specs for the `pipeline/workspace/steps/` wrappers.

**Phase 3 — Edge coverage (Risk: Low)**
- [ ] Assert the error/edge paths at the step level; confirm the coverage number (task.126) rises for these files.

## 7. Files Summary

**Tests (new):** `src/mastra/pipeline/steps/{commit-step,create-branch-step,create-pr-step}.spec.ts`, `src/mastra/pipeline/workspace/steps/resolve-credentials-step.spec.ts` (+ sibling workspace-step specs).
**Docs:** `CHANGELOG.md` (test coverage note).

## 8. Testing Strategy

- **Unit:** each step wrapper with mocked tool/git/tracker clients (reuse tool-spec fakes); assert happy + error paths.
- **Security:** the credential spec asserts no token appears in returns/logs (scrub coverage).
- **Regression:** these specs run in the fast `npm test` tier (strip-types-safe; extract helpers if a wrapper won't load under strip-types).

## 9. Success Criteria

**Functional:**
- [ ] Co-located specs exist and pass for the three git steps + `resolve-credentials-step` + workspace steps.
- [ ] Error/edge paths (missing creds, empty diff, push failure) are asserted at the step level.

**Quality:**
- [ ] Measured coverage (task.126) increases for these files; `npm test` green.
- [ ] Credential spec proves scrubbing (no token echo).

**Migration/Docs:**
- [ ] CHANGELOG notes the added coverage.

## 10. Risk Assessment

**MEDIUM — a step won't load under `--experimental-strip-types` (@mastra/core import).** Mitigation: extract the wrapper's testable logic into a strip-types-safe helper (the documented project pattern) and unit-test that.

**LOW — tests duplicate tool-spec coverage.** Mitigation: target the *wrapper's own* logic (scoping, cred mapping, error propagation), not the tool internals already covered.

## 11. Rollback Plan

Test-only — nothing to roll back. **Trigger:** if a spec reveals a real defect, file a scoped bug task; the spec
stays (now red → guards the fix). **Forward fix:** address the defect, not the test.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:20 | Initial GitHub issue created (#459) |
<!-- github-sync-changelog-end -->
