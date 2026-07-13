# Task Review Report: Task 44 — Eliminate story/task identity bleed in the develop-task path

**Reviewed:** 2026-06-26
**Review Depth:** Thorough
**Task Status:** planned
**Overall Assessment:** NEEDS IMPROVEMENT (well-motivated, real bug, but scope/root-cause inaccuracies would misdirect implementation)

> **Implementation Status**: ✅ All 8 recommendations (2 Critical + 4 Important + 2 Optional) implemented in the task document — 2026-06-26. Post-fix readiness: **8/10 → READY**.

---

## Executive Summary

Task 44 targets a real, codebase-verified defect class: the develop-task Mastra pipeline emits story-flavored identifiers (`storyFile` review param, `story..1.gate.*.qa-story.yml` artifacts, broken `?.`/`story--` interpolation). The symptoms are genuine and traceable to specific files. However, the task **mislocates the fix** (Files Summary points at `src/mastra/pipelines/develop-task/**`, but the buggy builders live in *shared* `src/mastra/pipeline/**` + `agents/shared/**` code), **misdiagnoses the QA-artifact root cause** (the correct task-flavored `gateFilePattern` already exists in `task-agent-fragments.ts` and simply isn't wired into the QA loop), and lists **already-completed work** (PR titles were genericized in commit `bc8ef88`). The verification plan also has a hole: neither referenced harness currently exercises tool params.

**Critical Issues:** 2 🚨
**Important Issues:** 4 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 6/10
**Recommendation:** NEEDS REVISION (fixable in place — all corrections applied below on request)

---

## User Decisions & Clarifications

### Question Point 1: Output & Tracker

**Q (Output format):** Comprehensive report vs action plan.
- **User Decision:** Comprehensive report (this file).
- **Impact:** Findings + decisions documented; fixes offered after.

**Q (Tracker linkage):** Create GitHub issue now?
- **User Decision:** Create GitHub issue.
- **Impact:** Issue [#261](https://github.com/Gamaroff/syntact/issues/261) created, added to project board (P1), `github_issue: 261` written to frontmatter, body cross-reference added. Important gap resolved.

### Question Point 2: Technical & Implementation

**Q (Review-tool param fix):** How to fix the `storyFile` JSON-convert error without regressing develop-story, given the tools are shared in lockstep?
- **User Decision:** Doc-neutral rename — `storyFile` → `documentFile` in the shared tools + both instruction templates.
- **Impact:** One schema, no fork. Recommendations below reflect a single neutral param threaded through `reviewTools` and consumed identically by `reviewAgent` and `reviewTaskAgent`.

**Q (PR-title scope):** PR titles are already genericized (`bc8ef88`). Treatment?
- **User Decision:** Narrow to verify-only.
- **Impact:** PR-title work removed from the fix scope; retained as a single Phase-3 assertion.

---

## 1. Template Structure Compliance

**Status:** PASS (minor)

All required sections present (Overview → Rollback Plan). Filename follows `task.{N}.{descriptive-name}.md`. Frontmatter complete; `estimated_effort_hours: 8` present and reasonable for the corrected (broader-than-stated) scope.

### Issues
- **Important (now resolved):** No tracker linkage in frontmatter. → Fixed: `github_issue: 261` added; body cross-reference added.
- **Optional:** `status: planned` is lowercase; consistent with sibling task frontmatter in this repo, so no change.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 0 (claims are grounded — the problem is staleness/imprecision, not invention)

Every technical claim was verified against the codebase. The pipeline, agents, and builders the task references all exist. The accuracy problems are **partial staleness** and **fix-location imprecision**:

### Critical

- **🚨 C1 — Files Summary mislocates the fix.** §7 says *"Modify: … `src/mastra/pipelines/develop-task/**`, shared review tool."* The actual buggy builders are almost entirely **outside** `develop-task/**`, in code shared with develop-story:
  - `src/mastra/pipeline/loops/qa-loop-body-step.ts:205` — calls `gateFileName({ epic, story, num, name: 'qa-story' })` (hardcoded `qa-story`).
  - `src/mastra/agents/shared/qa-gate-output.ts:178-186` — `gateFileName()` hardcodes the `story.` prefix and `epic`/`story` params.
  - `src/mastra/pipeline/agents/review-tools.ts` + `src/mastra/tools/develop-story/{story-status-tool,story-edit-tool}.ts` — the `storyFile`-param tools (shared, lockstep).
  - `src/mastra/pipeline/agents/instruction-templates.ts` — story-flavored agent instructions that drive the commit *scope* the agent emits.
  - **Recommendation:** Rewrite §7 to list the actual shared files (above) and explicitly note that `src/mastra/pipelines/develop-task/**` mostly already has the right pieces (`task-artifact-naming.ts`, `task-agent-fragments.ts`) — the work is *wiring shared code to honour the work-item kind*, not adding builders under `develop-task/**`.

- **🚨 C2 — QA-artifact root cause misdiagnosed.** §3/§6 frame this as "locate the QA-artifact namer and thread the id." In fact the **correct task-flavored pattern already exists**: `src/mastra/pipelines/develop-task/task-agent-fragments.ts:48` defines `gateFilePattern: 'task.{id}.gate.{num}.{name}.yml'`. The bug is that the QA loop **bypasses the descriptor fragment** and calls the story-hardcoded helper `gateFileName(...)` with a literal `name: 'qa-story'`.
  - **Recommendation:** Reframe the fix as *"route `qa-loop-body-step.ts` gate/bug naming through the descriptor's `AgentArtifactNaming.gateFilePattern` (and the equivalent bug pattern), and pass `qa-task` for task runs"* — rather than introducing a new namer. Generalize `gateFileName()` to take a pattern/prefix (or drop it in favour of the fragment) so the story path keeps `story.{e}.{s}.gate.*.qa-story.yml` and tasks get `task.{id}.gate.*.qa-task.yml`.

### Important

- **⚠️ I1 — PR titles are already fixed (partial staleness).** Commit `bc8ef88` ("add workItemKind state field; fix task PR title via buildPrTitle") genericized this: `src/mastra/pipeline/tools/pr-title.ts` keys off `workItemKind` and emits `Task {id}: …`; `create-pr-step.ts:86` threads `state.workItemKind`; `resolve-task-step.ts:107` sets `workItemKind: 'task'`. The `Story ?.?` symptom in task.39 was an **earlier-run** artifact. *(Decision: narrow to verify-only.)*

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND

The three-phase plan (Inventory → Fix → Verify) is structurally sound, but Phase 2/3 are too coarse given the corrected root causes.

### Important

- **⚠️ I2 — Review-param fix needs a concrete, story-safe approach.** The tools are shared in lockstep (`review-tools.ts` header: *"a tool added to one but not the other silently breaks that pipeline"*). A naive `storyFile→taskFile` rename for tasks would diverge the two agents and regress story.
  - **Recommendation (per decision):** Doc-neutral rename `storyFile → documentFile` in `story-status-tool.ts` and `story-edit-tool.ts`, update both pipelines' instruction templates (`instruction-templates.ts`) to reference `documentFile`, and confirm `reviewAgent` (story) still resolves correctly. One schema, consumed identically.

- **⚠️ I3 — Verification plan has a hole.** Phase 3 claims *"Agent-contract smoke (task.38) + full-spine harness (task.37) assert correct param + artifact names."* Verified: the **task.37 harness stubs all agents** (`develop-task-fullspine.harness.ts`) so it never exercises real tool params, and the **task.38 smoke explicitly does not call tools** (`scripts/agent-contract-smoke.ts`). Neither can catch the `storyFile`/`documentFile` mismatch.
  - **Recommendation:** Add direct unit specs (strip-types-safe, mirroring the existing `pr-title.spec.ts`, `task-artifact-naming.spec.ts`, `task-agent-fragments.spec.ts`): (a) a schema/param assertion on the review tools (`documentFile` present, no `storyFile`); (b) a gate/bug-naming assertion that task runs yield `task.{id}.gate.*.qa-task.yml`. Keep task.37/task.38 updates as *secondary* coverage, not the primary guard.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important

- **⚠️ I4 — Out-of-scope/shared-code tension.** §4 puts the develop-story path "out of scope," but every fix touches code shared with develop-story. "Out of scope" therefore means **"must not regress story behaviour,"** which the task never states or guards.
  - **Recommendation:** Add a Success Criterion + Testing-Strategy line: *"develop-story regression guard — story runs still emit `story.{e}.{s}.gate.*.qa-story.yml`, `Story {e}.{s}:` PR titles, and `story.*` commit scopes (assert via the existing story specs/harness)."*

### Optional

- **💡 O1 — Name the commit-subject source precisely.** The `feat(story-1)`/`fix(story--1)` bleed originates in the **agent instructions** (`instruction-templates.ts` tells the agent to use a story scope), not in `commit.ts` — whose scope sanitization (`story.1.1` → `story-1-1`) is *by design*. Calling out the instruction-template fix (thread `task.{id}` scope for task runs) avoids an implementer "fixing" `commit.ts` and breaking valid scopes.

---

## 5. Risk & Rollback Assessment

**Status:** GAPS FOUND

### Optional

- **💡 O2 — Risk/Rollback understate the shared-code blast radius.** §10/§11 are correct that there's "no schema impact," but the genuine risk here is **silently regressing the develop-story path** via shared-builder edits. Mitigation already half-stated ("update harnesses; grep for residual story-isms") — extend it: make the develop-story regression guard (I4) the explicit rollback trigger.

---

## Summary of Recommendations

### Must Fix (Critical) — 2
1. **Rewrite §7 Files Summary** to the real shared files (`pipeline/loops/qa-loop-body-step.ts`, `agents/shared/qa-gate-output.ts`, `pipeline/agents/review-tools.ts`, `tools/develop-story/{story-status,story-edit}-tool.ts`, `pipeline/agents/instruction-templates.ts`) and note `develop-task/**` already holds the correct descriptor pieces. *(C1)*
2. **Reframe the QA-artifact fix** as wiring `qa-loop-body-step.ts` to the existing `task-agent-fragments.ts` `gateFilePattern` + emitting `qa-task` (generalize/retire the story-hardcoded `gateFileName`), not building a new namer. *(C2)*

### Should Fix (Important) — 4
3. **Specify the doc-neutral review-param fix** (`storyFile → documentFile` across shared tools + both instruction templates). *(I2, per decision)*
4. **Narrow PR titles to verify-only** — remove from fix scope; keep one Phase-3 assertion that task PR titles stay `Task {id}:`. *(I1, per decision)*
5. **Close the verification hole** — add direct unit specs for review-tool param + gate/bug naming; demote task.37/task.38 to secondary coverage. *(I3)*
6. **Add an explicit develop-story regression guard** to Success Criteria + Testing Strategy. *(I4)*

### Consider (Optional) — 2
7. Name `instruction-templates.ts` as the commit-subject source; leave `commit.ts` sanitization alone. *(O1)*
8. Make the story-regression guard the explicit rollback trigger in §10/§11. *(O2)*

---

## Implementation Readiness Assessment

**Score:** 6/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 5/10 (grounded but stale + mislocated)
- Implementation Clarity: 5/10 (right symptoms, imprecise fix targets)
- Consistency: 6/10 (shared-code/out-of-scope tension unaddressed)
- Risk Management: 7/10

**Confidence Level for Successful Implementation:** Medium → High after the Critical/Important fixes are applied.

**Recommendation:** ⚠️ **NEEDS REVISION** — the defect is real and worth fixing, but an implementer following §7/§3 verbatim would edit the wrong files, duplicate an existing namer, and ship without a guard against story-path regression.

**Justification:** Two Critical fixes (correct file targets + correct QA-artifact root cause) and the verification-hole fix convert this into a clean, low-risk change; all are mechanical doc edits applied below on request.

---

## Next Steps

1. Apply the Critical + Important doc fixes (offered next).
2. Implement against the corrected plan via `/develop-task` (issue #261).
3. Re-run the task.39 controlled item as the integration check.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-26
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.44.develop-task-identity-bleed-fix/task.44.develop-task-identity-bleed-fix.md`
- **Code Consulted:** `pr-title.ts`, `review-tools.ts`, `qa-gate-output.ts`, `qa-loop-body-step.ts`, `task-artifact-naming.ts`, `task-agent-fragments.ts`, `create-pr-step.ts`, `resolve-task-step.ts`, `commit.ts`; sibling tasks 37/38/39 + task.39 implementation report.
- **Branch:** `feature/task.44.develop-task-identity-bleed-fix`
