---
id: task.36.review.1
title: "Review Report — Task 36: Changed-file lint scoping"
reviews: task.36
review_number: 1
review_depth: standard
created: 2026-06-25
reviewer: review-task (Claude)
github_issue: 245
---

# Task Review Report: Task 36 — Changed-file Lint Scoping

**Reviewed:** 2026-06-25
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** GOOD (READY TO IMPLEMENT after minor fixes)

> **Implementation Status**: ✅ All 3 important recommendations implemented — 2026-06-25 (the 3 optional items were not applied per user scope choice).

---

## Executive Summary

Task 36 is a tightly-scoped, well-reasoned follow-up to task.34 (the Lint Gate). Its technical claims are accurate: a dedicated verification pass confirmed **all 8 existing-surface anchor points** (files, exports, line references) exist exactly as described, the codebase scan confirmed the deliverables are **not yet implemented** (the task is genuinely needed), and the architecture pre-pass returned **aligned** with no drift or conflict against ADR 0003/0004 and the `pipeline/` genericity guard. The remaining issues are internal-consistency refinements, not correctness defects.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (apply the 3 important fixes first)

---

## User Decisions & Clarifications

### Question Point 2: Technical & Implementation

**Q1: Risk #2 names a file-count-cap mitigation that no Implementation Plan phase or Success Criterion implements. How should v1 handle very large changesets?**
- **User Decision:** Implement the cap in v1.
- **Impact:** Phase 2 gains a file-count threshold that routes to the existing safe-degrade (→ unscoped/advisory); a Success Criterion and a unit test are added. Closes the Risk-#2 ↔ Plan gap.

**Q2: `baseBranch` is `z.string().default('develop')`, so it is never unset at runtime — yet the plan cites "missing/unset baseBranch → degrade". How should the safe-degrade guard be specified?**
- **User Decision:** Key the guard on diff failure.
- **Impact:** Phase 2 and the Success Criteria are reworded so safe-degrade fires on "diff command non-zero / base ref unresolvable"; the "baseBranch unset" wording is dropped (a null-check is at most optional defensive code). Prevents a developer from implementing an unreachable branch.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

All required sections are present and filled — Overview, Motivation, Technical Background, Scope (In/Out), Alternatives considered, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan, Progress Tracking, References. Frontmatter is complete (id, title, status, category, priority, created, `estimated_effort_hours: 5`, epic, `github_issue: 245`, `depends_on: task.34`, `implements_adr`). No `[TBD]`/`[TODO]`/`???` placeholders. Filename follows `task.36.<name>.md` (dots as separators, hyphens within the name). ✅

### Issues

#### Important
- **Missing GitHub issue body cross-reference link.** Frontmatter declares `github_issue: 245` (verified OPEN at `https://github.com/Gamaroff/syntact/issues/245`), but the document body / References section contains no `[#245](…)` link. Per the GitHub tracker-linkage check, a body cross-reference should exist.

#### Optional
- The GitHub Project board **Priority field** for issue #245 could not be self-healed — the issue carries no `priority:*` label, so `set-github-project-priority.sh` skipped. Housekeeping only; the task frontmatter `priority: Medium` is the source of truth.

### Recommendation
1. Add a References bullet: `- GitHub issue: [#245](https://github.com/Gamaroff/syntact/issues/245)`.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

A dedicated verification agent checked every existing surface the task claims to extend. All verified:

| Claim | Result | Evidence |
|---|---|---|
| `run-lint.ts` exports `extractLintCommand`, `classifyLintRun` | ✅ VERIFIED | `gates/run-lint.ts:26-39, 51-55` |
| `lint-gate.ts` exports `runLintGate`, `LintGateVerdict`, `buildGateFromLintVerdict` | ✅ VERIFIED | `gates/lint-gate.ts:5-10, 32-67, 79-114` |
| Step 2e exists and does NOT read `state.baseBranch` | ✅ VERIFIED | `loops/qa-loop-body-step.ts:620-656` |
| `resolveLintPolicy` + `lintCommandOverride?` + `failOnLint?` | ✅ VERIFIED | `state/work-item-dod.ts:21-26, 122-126, 138-147` |
| `baseBranch` in input schema ~line 26 | ✅ VERIFIED | `state/input-schema.ts:26` (`z.string().default('develop')`) |
| `qa-loop-diff.ts` `buildDiffPathspecs`, HEAD-based | ✅ VERIFIED | `loops/qa-loop-diff.ts:31-43` |
| `provision.ts` single-branch clone of base ref | ✅ VERIFIED | `workspace/provision.ts:74` |
| Lint gate uses an injected runner (no `child_process`) | ✅ VERIFIED | `LintRunner` type `lint-gate.ts:17-20`; injection at `qa-loop-body-step.ts:635-637` |

### Issues

#### Optional
- **Clone flag order is cosmetically transposed.** The task writes `--single-branch --branch <baseBranch>`; the actual clone is `git clone --branch <baseBranch> --single-branch …` (`provision.ts:74`). Functionally identical — no action required, but could be aligned for precision.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (addressed by user decisions)

The plan is detailed and actionable: 3 phases, each with concrete files, function signatures (`changedLintFiles(diffNameOnlyStdout): string[]`, `substituteChangedToken(cmd, files): string[]`), risk levels, and checkboxes. Phase dependencies are implicit-but-clear (detection → wiring → tests). Effort estimate (5h) is reasonable for two pure helpers + one wiring change + tests.

### Issues

#### Important
- **Risk-#2 mitigation is not wired into the plan.** Risk #2's mitigation ("cap the file count → fall back to whole-repo past a threshold") appears in the Risk Assessment but has no corresponding Phase 2 task, Success Criterion, or test. _Per user decision on Q1_, this will be implemented in v1: add a file-count threshold in Step 2e that reuses the safe-degrade path, plus a Success Criterion and a unit test.

#### Optional
- The "(or a new `gates/lint-scope.ts`)" flexibility on file placement is appropriate and need not be resolved at review time.

### Recommendation
1. Add to Phase 2: "If the changed set exceeds a configured threshold (default e.g. 200 files), safe-degrade to unscoped + log (reuses the diff-failure degrade path)." _Per Q1._
2. Add a Success Criterion + a unit/harness case for the threshold. _Per Q1._

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (addressed by user decisions)

Internal mapping is strong: the 4 Overview deliverables map cleanly onto the 3 Implementation phases; Files Summary matches the files named in phases; Testing Strategy covers all four behavioural scenarios (block / no-block / SKIP / degrade); Success Criteria trace back to the deliverables. Scope (3 phases, 5h) is correctly sized — no split warranted.

### Issues

#### Important
- **`baseBranch` degrade wording describes an unreachable branch.** Because `baseBranch` defaults to `'develop'` (`input-schema.ts:26`), the repeatedly-cited "missing/unset `baseBranch` → degrade" path never fires at runtime. The real degrade trigger is a **diff-command failure / unresolvable base ref** (the Risk-#1 scenario). _Per user decision on Q2_, Phase 2, the Success Criteria, and the harness case will be reworded to key the guard on diff failure, dropping the "unset baseBranch" framing.

### Recommendation
1. Phase 2: "Diff command non-zero / base ref unresolvable → unscoped (today's behaviour) + log." _Per Q2._
2. Success Criteria (Functional): "diff error / base ref unresolvable → unscoped, advisory (task.34 byte-equivalent)." _Per Q2._
3. Phase 3 harness case: "diff fails / base ref unresolvable → unscoped + advisory." _Per Q2._

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk Assessment is thoughtful: MEDIUM (base ref not diffable → safe-degrade; large changesets → cap+fallback) and LOW (mixed file types → optional repo-declared `lintFileGlobs?`). Each risk has an actionable mitigation. The Rollback Plan is realistic and immediate (<1h): remove the `{{changed}}` token or set `failOnLint:false` → reverts to task.34 whole-repo/advisory behaviour. Breaking Changes correctly states "None — additive."

### Issues

#### Important (cross-listed with §3)
- Risk #2's mitigation now becomes a real implementation task per Q1 — keep the risk entry but note it is wired into Phase 2 rather than aspirational.

---

## Summary of Recommendations

### Must Fix (Critical) — 0 issues
_None._

### Should Fix (Important) — 3 issues
1. **Add the GitHub issue body cross-reference link** (`[#245](https://github.com/Gamaroff/syntact/issues/245)`) to References.
2. **Wire the file-count cap into Phase 2** (+ Success Criterion + test). _Per Q1._
3. **Reword the degrade guard** to key on diff failure / unresolvable base ref across Phase 2, Success Criteria, and the harness case; drop the "unset baseBranch" framing. _Per Q2._

### Consider (Optional) — 3 items
1. Align the clone-flag order in Technical Background with the actual `--branch … --single-branch`.
2. The Mermaid target-architecture diagram embeds `{{changed}}` literally inside quoted node labels; it renders in standard Mermaid, but a couple of nodes use `{{` which some strict parsers treat specially — consider phrasing as "the changed token" inside the label to be safe.
3. Set a `priority:*` label / board Priority field on issue #245 for PM tooling consistency.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 9/10 (only the missing body link)
- Technical Accuracy: 10/10 (all surfaces verified; zero hallucinations)
- Implementation Clarity: 8/10 (cap gap + degrade wording, both now resolved)
- Consistency: 8/10 (Risk-#2 ↔ Plan; baseBranch wording, both now resolved)
- Risk Management: 9/10 (strong; one mitigation needed wiring)

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8 and no critical issues. The three important fixes are mechanical refinements to an already-accurate plan.

**Justification:** The task's technical foundation is verified end-to-end and architecturally aligned; the open items are consistency edits that the user has already decided on.

---

## Next Steps

Task is ready for implementation once the three important fixes are applied. The developer should then:
1. Follow the implementation plan phase by phase (detection → wiring → tests).
2. Honour the genericity guard — no product/tool strings in `src/mastra/pipeline/`.
3. Verify byte-equivalence to task.34 when no scoped override is configured.
4. Run the QA-loop harness for all four behavioural scenarios (block / no-block / SKIP / degrade).

---

## Review Metadata

- **Reviewer:** review-task (Claude)
- **Review Date:** 2026-06-25
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.36.changed-file-lint-scoping/task.36.changed-file-lint-scoping.md`
- **Pre-pass:** Architecture alignment = aligned (no findings); Codebase scan = not-implemented; Existing-surface verification = 8/8 verified
- **Architecture Docs Consulted:** `docs/architecture/decisions/adr.0003.*`, `adr.0004.*`, tech-stack
