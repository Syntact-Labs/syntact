# Task Review Report (Pass 2): Task 44 — Eliminate story/task identity bleed in the develop-task path

**Reviewed:** 2026-06-26
**Review Depth:** Thorough
**Task Status:** planned
**Overall Assessment:** NEEDS REVISION (Review #1 corrections all landed and verify clean against code; one previously-missed bug-artifact naming gap blocks a stated success criterion)

> **Implementation Status**: ✅ All 3 recommendations (1 Critical + 1 Important + 1 Optional) implemented in the task document — 2026-06-26. Post-fix readiness: **9/10 → READY**.

> **Context:** This is the **second** review pass. Review #1 (`task.44.review.1.identity-bleed-fix.md`) raised 8 issues, all implemented in the task doc on 2026-06-26. Review #2 re-verified every technical claim in the *revised* doc against the current codebase and looked specifically for anything Pass 1 missed.

---

## Executive Summary

The revised task document is in strong shape. Every Pass-1 correction was applied and **independently re-verified against the code**: the shared `storyFile` param (`story-status-tool.ts:12`, `story-edit-tool.ts:12`), the lockstep warning in `review-tools.ts:8-11`, the `gateFileName` story-prefix in `qa-gate-output.ts:179-186`, the bypassing call at `qa-loop-body-step.ts:205`, the existing `gateFilePattern` at `task-agent-fragments.ts:48`, the commit-scope instruction in `instruction-templates.ts:501`, the by-design sanitization in `commit.ts:119-122`, and the already-genericized PR titles (`pr-title.ts:55-61`, `create-pr-step.ts:86`, `resolve-task-step.ts:107`) all check out. No hallucinations. No path drift — all eight referenced files exist exactly as stated.

**One genuine gap survived Pass 1.** The doc treats QA-artifact naming as a single fix routed through the descriptor's `gateFilePattern`, with bug naming as a co-located "bug equivalent." In reality:
- There is **no `bugFilePattern`** in `task-agent-fragments.ts` and **no `bugFileName()`** anywhere — the "bug equivalent" the doc references does not exist.
- Bug files are named in a **different file** the doc never lists: `src/mastra/tools/develop-story/bug-report.ts:100` (`story.${epic}.${story}.bug.${num}.${slug}.md`), reached via `upsertBugReports`/`openBugReports` (imported at `qa-loop-body-step.ts:31`), with a **`story.`-anchored numbering regex** at `bug-report.ts:53,58`.

Consequently the `story..N.bug.*` symptom from the task.39 run is **not addressed by the plan as written**, and §9's success criterion ("QA artifacts use `task.{id}` … no `story..`") cannot be met without editing a file (`bug-report.ts`) that §7 omits.

**Critical Issues:** 1 🚨
**Important Issues:** 1 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 2 questions asked and answered (output format; bug-naming approach)
**Implementation Readiness:** 7/10 (→ 9/10 after the bug-naming correction)
**Recommendation:** NEEDS REVISION (single, well-scoped doc correction; fixes offered below)

---

## User Decisions & Clarifications

**Q (Output format):** Comprehensive report vs action plan for Pass 2.
- **Decision:** Comprehensive report (this file).

**Q (Bug-naming approach):** How should the doc handle the missing bug-artifact naming fix?
- **Decision:** **Add `bugFilePattern`, mirror the gate fix** — add a `bugFilePattern` to both descriptors (task + story), make `bug-report.ts`'s namer + numbering regex work-item-kind-aware, thread the kind from the QA loop, add `bug-report.ts` to §7, and add a bug-naming spec + story-regression assertion to §8/§9.
- **Impact:** C1 recommendation below specifies this concretely; the gate and bug fixes become symmetric (both descriptor-driven).

---

## 1. Verification of Pass-1 Corrections (Technical Accuracy)

**Status:** ACCURATE — all claims confirmed against current code. **Hallucinations: 0. Path drift: 0.**

| Doc claim | Verdict | Evidence |
|---|---|---|
| `storyFile` param in both shared review tools | ✅ Confirmed | `story-status-tool.ts:12`, `story-edit-tool.ts:12` |
| Shared `reviewTools` + lockstep-drift warning | ✅ Confirmed | `review-tools.ts:8-11`; consumed by `review-agent.ts:4` & `review-task-agent.ts:4` |
| QA loop bypasses descriptor via `gateFileName(... name:'qa-story')` | ✅ Confirmed | `qa-loop-body-step.ts:205` |
| Correct task pattern already exists | ✅ Confirmed | `task-agent-fragments.ts:48` → `gateFilePattern: 'task.{id}.gate.{num}.{name}.yml'` |
| `gateFileName` hardcodes `story.` prefix | ✅ Confirmed | `qa-gate-output.ts:179-186` |
| Commit scope originates in agent instructions, not `commit.ts` | ✅ Confirmed | `instruction-templates.ts:501,521`; `commit.ts:119-122` sanitization is by-design |
| PR titles already genericized (`bc8ef88`) — verify-only | ✅ Confirmed | `pr-title.ts:55-61`, `create-pr-step.ts:86`, `resolve-task-step.ts:107` |
| Specs to mirror exist + strip-types-safe | ✅ Confirmed | `pr-title.spec.ts`, `task-agent-fragments.spec.ts`, `task-artifact-naming.spec.ts` |

The doc's framing of root causes is correct and precise everywhere it was checked. Pass 1 did its job.

---

## 2. New Finding

### Critical

- **🚨 C1 — Bug-artifact naming is unaddressed and mislocated.** The doc refers to "gate/bug naming" and "(+ the bug equivalent)" (§3, §6 Phase 2, §7) as if a bug namer sits beside `gateFileName` and a bug pattern sits beside `gateFilePattern`. Neither exists:
  - **No `bugFilePattern`** in `task-agent-fragments.ts` (only `gateFilePattern:48`). There is nothing to "route through" for bugs.
  - **No `bugFileName()`** in `qa-gate-output.ts` or anywhere.
  - Bug files are actually named in **`src/mastra/tools/develop-story/bug-report.ts:100`** — `const fileName = \`story.${epic}.${story}.bug.${num}.${slug}.md\`` — a hardcoded `story.` prefix, **not** in `qa-gate-output.ts` and **not** routed through any descriptor. The QA loop reaches it via `upsertBugReports`/`openBugReports` (imported `qa-loop-body-step.ts:31`), so the loop never "names" bug files at all.
  - Bug **numbering** is scan-based against a **`story.`-anchored regex** (`bug-report.ts:53,58`); left unchanged, it will mis-scan/mis-number any `task.*` bug files even after a prefix fix.
  - **§7 Files Summary never lists `bug-report.ts`.** An implementer following the doc verbatim fixes gate naming, ships, and the `story..N.bug.*` symptom (and the §9 success criterion failure) persists.
  - **Recommendation (per decision — "add `bugFilePattern`, mirror gate fix"):**
    1. Add `bugFilePattern: 'task.{id}.bug.{num}.{slug}.md'` to `task-agent-fragments.ts` and the **story** descriptor equivalent (`story.{epic}.{story}.bug.{num}.{slug}.md`) so both kinds are descriptor-driven, symmetric with the gate fix.
    2. Make `bug-report.ts`'s namer **and** its numbering regex (`:53,58`) work-item-kind-aware (parameterize prefix/pattern), and thread the kind/descriptor down from `qa-loop-body-step.ts` into `upsertBugReports`/`openBugReports`.
    3. Add `src/mastra/tools/develop-story/bug-report.ts` to §7 Files Summary (Modify — QA artifacts).
    4. Restate §3/§6 so "the bug equivalent" names the real mechanism (`bug-report.ts` + a new `bugFilePattern`), not a non-existent `gateFileName` sibling.

### Important

- **⚠️ I1 — Bug naming has no test guard or success criterion of its own.** §8/§9 and Phase 3 assert only **gate** naming (`task.{id}.gate.*.qa-task.yml`) and gate-side story regression. Given C1, bug naming needs parallel coverage or it ships unverified:
  - **Recommendation:** Add to §9: "Task runs emit `task.{id}.bug.{num}.*.md`; **develop-story not regressed** — story runs still emit `story.{e}.{s}.bug.{num}.*.md`." Add to §8/Phase 3 a unit assertion on the bug namer + numbering for both kinds (mirror the existing `bug-report.harness.ts` story assertions at `:75-76,119-120`, extending them to the task prefix). Note the existing harness already pins the story shape — extend, don't replace.

### Optional

- **💡 O1 — Name the commit-scope bleed vector precisely.** `instruction-templates.ts:501,521` already substitutes `${f.workItemNoun}`, but the inline **example** is literal `story.9.6` / `story.{epic}.{story}`. That example is the few-shot bleed source (the agent copies `story.` from the example). The doc's "thread `task.{id}` as the scope" is directionally right; tightening it to "make the scope **example** in the instruction template work-item-kind-aware (drive it from the descriptor's id), not just the threaded value" prevents an implementer from threading a value while leaving the misleading example in place.

---

## 3. Items Confirmed Correct (no change needed)

- Review-param fix (`storyFile → documentFile`) — approach is sound, story-safe, single neutral schema. ✅
- Gate-artifact reframing (route through `gateFilePattern`, emit `qa-task`) — accurate and feasible; the descriptor is already threaded into the QA loop via the factory (`qa-loop-body-step.ts:21,138`). ✅
- PR-title verify-only narrowing — correct; code already emits `Task {id}:`. ✅
- develop-story regression guard (§8/§9/§10) — present and correctly framed as the rollback trigger for the **gate** path; I1 extends it to bugs. ✅
- Risk level `medium`, effort `8h` — consistent with the (now slightly broader) scope including the bug-report.ts edit. ✅

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. **Address bug-artifact naming (C1):** add `bugFilePattern` to both descriptors; make `bug-report.ts` namer + numbering regex kind-aware; thread the kind from the QA loop; add `bug-report.ts` to §7; restate §3/§6 to name the real mechanism.

### Should Fix (Important) — 1
2. **Add bug-naming coverage (I1):** §9 success criterion for `task.{id}.bug.*` + story `story.{e}.{s}.bug.*` regression; §8/Phase 3 assertion extending `bug-report.harness.ts`.

### Consider (Optional) — 1
3. **Tighten commit-scope wording (O1):** call out the literal `story.9.6` example in `instruction-templates.ts` as the bleed vector; make the example kind-aware.

---

## Implementation Readiness Assessment

**Score:** 7/10 (→ 9/10 after C1+I1 applied)

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 8/10 (everything stated is correct; the gap is an *omission*, not an error)
- Implementation Clarity: 6/10 (bug-naming fix mislocated/under-specified)
- Consistency: 7/10 (gate path guarded, bug path not)
- Risk Management: 8/10

**Confidence:** High after the single Critical correction.

**Recommendation:** ⚠️ **NEEDS REVISION** — the doc is accurate and nearly ready, but an implementer following §7 verbatim would fix gate naming and leave bug naming (`story..N.bug.*`) broken, failing the task's own §9 criterion. The correction is a well-scoped doc edit (offered below).

---

## Next Steps

1. Apply the C1 + I1 (+ optional O1) doc fixes (offered next).
2. Implement against the corrected plan via `/develop-task` (issue #261).
3. Re-run the task.39 controlled item; confirm clean `task.{id}` naming for **both** gate and bug artifacts.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, Pass 2)
- **Review Date:** 2026-06-26
- **Review Depth:** Thorough
- **Task File:** `docs/tasks/task.44.develop-task-identity-bleed-fix/task.44.develop-task-identity-bleed-fix.md`
- **Prior Review:** `task.44.review.1.identity-bleed-fix.md` (8 issues, all implemented)
- **Code Consulted:** `story-status-tool.ts`, `story-edit-tool.ts`, `review-tools.ts`, `review-agent.ts`, `review-task-agent.ts`, `qa-loop-body-step.ts`, `qa-gate-output.ts`, `bug-report.ts`, `bug-report.harness.ts`, `task-agent-fragments.ts`, `task-artifact-naming.ts`, `instruction-templates.ts`, `commit.ts`, `pr-title.ts`, `create-pr-step.ts`, `resolve-task-step.ts`, plus the three `.spec.ts` files.
- **Branch:** `feature/task.44.develop-task-identity-bleed-fix`
