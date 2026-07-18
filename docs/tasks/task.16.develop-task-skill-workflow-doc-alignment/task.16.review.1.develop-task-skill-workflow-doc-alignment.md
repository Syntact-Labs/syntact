---
id: task.16.review.1
title: "Review Report: Align /develop-task skill ↔ workflow docs, status-vocabulary, lite-mode detection"
type: review
task-ref: task.16.develop-task-skill-workflow-doc-alignment.md
reviewed: 2026-06-19
review-depth: thorough
---

# Task Review Report: Task 16 — Align /develop-task skill ↔ workflow/code

**Reviewed:** 2026-06-19
**Review Depth:** Thorough
**Task Status:** Planned
**Overall Assessment:** GOOD (ready with minor Phase-4 doc-precision revisions)

---

## Executive Summary

Task 16 is a well-scoped, accurately-researched documentation + test + small-CLI task. Verification against the live codebase confirmed almost every technical claim — file paths, line numbers, function names, return shapes, and the strip-types safety argument all hold. The findings are confined to three precision gaps in Phase 4 (the doc-rewire of the Phase-0 lite-mode detector) plus a cross-repo edit-location reconciliation, none of which block implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 3 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8.5/10
**Recommendation:** READY TO IMPLEMENT (apply the 3 Important refinements first)

---

## User Decisions & Clarifications

### Q1 — Output format
- **Decision:** Comprehensive report.
- **Impact:** This file is the artifact.

### Q2 — Canonical edit location for skill docs
- **Decision:** Edit upstream in the **agent-skills repo**, then re-vendor into syntact (`setup-consumer.sh`, both `.agents/` and `.claude/`).
- **Impact:** Phase 1 and Phase 4 wording must be reconciled to state the cross-repo round-trip explicitly. The current in-repo-only phrasing ("edit `.agents/`, re-vendor `.claude/`") would be clobbered on the next upstream vendor. This aligns Phase 1/4 with the task's own Layering Note (line 176) and the `skills-cross-repo-release-vendor` memory.

---

## Verification Ledger (what was checked against the live tree)

| Claim in task/plan | Verified | Notes |
|---|---|---|
| `approval-gates.ts:8` — 4 gate names | ✅ | `review-clarifications, qa-clarifications, pre-finalise, on-halt` exact at `APPROVAL_GATE_NAMES`. |
| `normalizeStatus` at `story-status.ts:61`, synonym map ~39-44 | ✅ | `Completed→Accepted`, `Ready for QA→Ready for Review`, `ready-for-dev→ready-for-development`; canonicalize lowercases+hyphenates AFTER synonym map (net effect matches task's claims). |
| `parseLiteModeInputs → {riskLevel, taskCount, moduleCount}` | ✅ | Exact (`lite-mode-inputs.ts:164-176`). |
| `parseSuccessCriteria → {hasSuccessCriteriaTable, acCount}` | ✅ | Exact (`lite-mode-inputs.ts:123-135`). |
| `decideLiteMode(inputs): 'lite'\|'standard'` FR3 rule | ✅ | `riskOk (low/undefined) && taskCount<3 && moduleCount===1` (`detect-lite-mode.ts:33-36`). |
| Parsers are strip-types-safe (import-free) | ✅ | Only a `import type` in lite-mode-inputs; detect-lite-mode has no runtime imports. |
| CLI import path `../src/...ts` convention | ✅ | Mirrors `scripts/show-models.ts` (`from '../src/mastra/agents/model-config.ts'`). |
| `statusLifecycle` omits `ready-for-development` | ✅ | `task-descriptor.ts:37-40` = `{in-progress, ready-for-review, accepted}`; JSDoc:23 already notes normalizeStatus maps the vocab. |
| Agent 3 re-derives FR3 in prose (M3 premise) | ✅ | `develop-pipeline-step-0-resolve-and-prepare.md:152` "Evaluate the three lite-mode conditions…". |
| SKILL.md anchor "Autonomous Decision Defaults" | ✅ | Present at line 216 — valid insertion point. |
| `npm test` picks up `scripts/**/*.spec.ts` | ✅ | Test glob already includes it; optional smoke spec auto-runs. |
| `.claude/skills/develop-task` is a symlink? | ⚠️ No | It is a **byte-identical copy** (diff clean), not a symlink — re-vendor genuinely required. Task's conditional handles this. |

**No hallucinations detected.** Both `src/mastra/pipeline/` (singular: factory/gates/steps) and `src/mastra/pipelines/develop-task/` (plural: the workflow) genuinely exist — see Optional #1.

---

## 1. Template Structure Compliance

**Status:** PASS

- All required sections present (Overview → Change Log). Frontmatter complete (`status`, `priority`, `estimated_effort_hours: 7`, `risk_level: low`, `category: tooling`).
- Filename follows `task.16.<kebab>.md` convention. No placeholders/TBDs.
- **Tracker linkage:** no `github_issue:`/`jira_key:` in frontmatter. Per standalone-task convention this is an **Optional** gap only — not flagged for sync here (the develop-task pipeline / `/sync-*-task` owns that). Noted, not blocking.

---

## 2. Technical Accuracy

**Status:** ACCURATE — Hallucinations Detected: 0

See the Verification Ledger above. The one nuance worth a developer's eye (Optional #3): the Phase-4 recompute formula `risk_level ∈ {low, absent}` must be implemented as **set membership**, because production `decideLiteMode` treats *only* `low`/undefined as OK — any other value (`medium`/`high`/anything) ⇒ `standard`. The CLI maps `undefined → 'absent'`, so the aggregation's recompute must accept exactly `{low, absent}` and reject everything else (don't write a truthy/substring check).

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (Phase 4 doc-rewire precision)

### ⚠️ Important #1 — Agent 3 "return its JSON verbatim" drops required fields
**Location:** Phase 4, task line 174 / plan lines 138-142.
The CLI (`scripts/lite-mode.ts`) outputs `{risk_level, phase_count, single_module, pipeline_mode, has_success_criteria_table, ac_count}`. But the current Agent 3 JSON contract (step-0 doc lines 167-176) **also** returns `skills_config_exists` and `always_load_files`, and the Aggregation block consumes them:
- `ALWAYS_LOAD_FILES = LITEMODE_RESULT.always_load_files` (line 191)
- downstream `LITEMODE_RESULT.skills_config_exists` (line 509)

Instructing Agent 3 to "return its [CLI] JSON verbatim" would **drop those two fields and break always-load resolution**. The task already says "Keep the existing skills-config.yaml / always-load-files discovery in the same agent" — so the *intent* is a merge, but "verbatim" contradicts it and the merge contract is unspecified.
**Fix:** Reword Phase 4 to: "Agent 3 runs the CLI, then **merges** the CLI's JSON fields with its own `skills_config_exists` + `always_load_files` discovery into the existing return shape." Specify that `ac_count` is added and the two discovery fields are preserved.

### ⚠️ Important #2 — Recompute contradicts existing "do not re-evaluate inline" guidance
**Location:** Phase 4 aggregation hardening vs step-0 doc lines 190 & 308.
Phase 4 adds a boolean recompute of `PIPELINE_MODE` in the Aggregation block. But the doc currently states:
- line 190: `PIPELINE_MODE = LITEMODE_RESULT.pipeline_mode (default "standard" on failure)`
- line 308: "Use `LITEMODE_RESULT.pipeline_mode` directly — **do not re-evaluate conditions inline**."

After Phase 4 these become self-contradictory. Phase 4 currently only mentions "the §Aggregation block."
**Fix:** Phase 4 must also (a) update line 190 to the recompute, and (b) revise line 308 so it permits the mechanical boolean AND of the CLI's already-computed booleans (distinct from re-deriving FR3 from the doc in prose). Add both edits to the Phase 4 file list.

### ⚠️ Important #3 — Cross-repo edit location not reflected in Phase 1/4 steps
**Location:** Phase 1 (line 154) and Phase 4 file list (line 170); reconcile with Layering Note (line 176).
Per Q2, edits land **upstream in agent-skills** then re-vendor. Phase 1/Phase 4 currently describe an in-repo `.agents/` edit + `.claude/` re-vendor only. `.agents/` is byte-identical to `.claude/` and is itself a vendored artifact, so an in-repo-only edit is clobbered on next vendor.
**Fix:** Reword Phase 1 and the Phase 4 doc-edit step to: "Edit the canonical source in the **agent-skills repo**, `release.sh` from main, then `setup-consumer.sh` to re-vendor into syntact (`.agents/` **and** `.claude/`)." This simply promotes the existing Layering Note into the phase steps.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT (internal goals ↔ plan ↔ files-summary all align)

- Files Summary (§7) matches the phase file lists. Deliverables (§1) map cleanly to Success Criteria (§9).
- Testing Strategy is proportionate: one `normalizeStatus` spec + a thin CLI smoke + a doc re-read. The task.14-doc regression assertion (`pipeline_mode: standard`) is a concrete, verifiable anchor.
- Scope is appropriately bounded — explicit Out-of-Scope fencing against tasks 14/15/17/18 and the production `decideLiteMode` logic. No scope creep; no over-large task (4 low-risk phases).

### 💡 Optional #2 — Phase 3 comment partly redundant
`task-descriptor.ts:23` JSDoc already says normalizeStatus maps the task vocabulary into `statusLifecycle`. Phase 3's new "omits `ready-for-development` by design" comment should **augment** that line (explain *why* — it's the review target, not a develop-loop audit state) rather than restate it.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

- Risk section correctly rates everything Low and names the two real risks (vendor drift; over-claiming parity). Both Important #1/#2 are sub-risks of "over-claiming parity / doc drift" — the mitigation ("explicitly state the known differences") covers them once the Phase-4 wording is fixed.
- Rollback is realistic: doc/test reverts, no runtime impact. The "a failing `normalizeStatus` assertion = real reconciliation gap, escalate, don't delete" trigger is a good guardrail.

### 💡 Optional #1 — Flag the `pipeline` vs `pipelines` naming collision
The task body references `src/mastra/pipeline/` (factory, gates, steps) and the plan references `src/mastra/pipelines/develop-task/` (the workflow). **Both are real and correct**, but the near-identical names are a genuine confusion risk for the implementer. Add a one-line orientation note (e.g., in §3 or the Phase 2 step): "Note: `pipeline/` (singular) = shared infra; `pipelines/develop-task/` (plural) = the workflow." The plan's Execution-Surfaces snippet points the skill at `src/mastra/pipelines/develop-task/` — keep that.

---

## Summary of Recommendations

### Should Fix (Important) — 3
1. **Reword Phase 4 Agent-3 step** from "return its JSON verbatim" to "run the CLI, then merge CLI fields with the agent's own `always_load_files` + `skills_config_exists` into the existing return shape."
2. **Expand Phase 4 doc edits** to also update step-0 doc line 190 (Aggregation `PIPELINE_MODE` = recompute) and line 308 ("do not re-evaluate inline" → permit the boolean AND of pre-computed CLI booleans). Add both to the Phase 4 file list.
3. **Reconcile Phase 1 + Phase 4 edit location** to the agent-skills-upstream-then-revendor flow (per Q2), matching the existing Layering Note.

### Consider (Optional) — 3
1. Add a one-line `pipeline/` vs `pipelines/` orientation note.
2. Make the Phase 3 `statusLifecycle` comment augment (explain *why*) rather than duplicate the existing JSDoc.
3. Specify the recompute as set-membership `risk_level ∈ {low, absent}` (reject all other values), matching `decideLiteMode`'s `low`/undefined-only semantics.

---

## Implementation Readiness Assessment

**Score:** 8.5/10

- Template Compliance: 10/10
- Technical Accuracy: 9/10 (verified; only the recompute set-membership nuance)
- Implementation Clarity: 8/10 (Phase 4 Agent-3 merge contract under-specified)
- Consistency: 8/10 (Phase 4 vs step-0 doc lines 190/308)
- Risk Management: 9/10

**Confidence:** High.
**Recommendation:** ✅ **READY TO IMPLEMENT** — apply the 3 Important refinements (all wording/precision in this same task doc) first; they prevent the Phase-4 rewire from silently breaking always-load resolution or leaving the step-0 doc self-contradictory.

---

## Next Steps

1. Apply Important #1–#3 (and ideally the 3 Optionals) to the task + plan docs.
2. Run `/develop-task docs/tasks/task.16.develop-task-skill-workflow-doc-alignment/task.16.develop-task-skill-workflow-doc-alignment.md`.
3. During develop: make the SKILL.md / step-0-doc edits **in the agent-skills repo**, release, re-vendor into syntact.

---

## Review Metadata

- **Reviewer:** review-task skill (thorough)
- **Review Date:** 2026-06-19
- **Task File:** docs/tasks/task.16.develop-task-skill-workflow-doc-alignment/task.16.develop-task-skill-workflow-doc-alignment.md
- **Sources consulted:** approval-gates.ts, story-status.ts, detect-lite-mode.ts, lite-mode-inputs.ts, task-descriptor.ts, create-develop-pipeline.ts (path), show-models.ts, package.json, develop-pipeline-step-0-resolve-and-prepare.md, SKILL.md
