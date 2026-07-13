---
id: task.48.review.1
title: "Review: PreCompact hook — snapshot resume state before removing the develop-pipeline lock"
type: review
task-ref: task.48.precompact-hook-lock-resume-safety.md
reviewed: 2026-06-27
review-depth: standard
---

# Task Review Report: Task 48 — PreCompact hook lock/resume safety

**Reviewed:** 2026-06-27
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** NEEDS REVISION

---

## Executive Summary

Task 48 is technically accurate and clearly motivated — the defect (unconditional `EXIT` trap removing the lock before any snapshot is written) is confirmed against the live hook file, and the fix design is sound. Two important gaps were identified: Phase 2 does not specify that `halt_step` must be written as an alias in the snapshot (the resume detector reads `halt_step` from `last-halt.json`, not `current_step`), and Phase 3 omits the `PIPELINE_LOCK` env-override step that is required for the regression test to sandbox the hook. Both gaps are small and straightforward to resolve.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 2 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** NEEDS REVISION

---

## User Decisions & Clarifications

### Q1 — Phase 2 gap: `current_step` vs `halt_step` in snapshot

**Q:** The resume-detector-prompt (line 80) maps lock→`current_step` and snapshot→`halt_step`. A precompact snapshot written as a lock superset (`current_step`, not `halt_step`) may not be recognised as the resume step. Should Phase 2 explicitly require adding `halt_step` as an alias in the snapshot, OR changing the detector?

**User Decision:** Add `halt_step` alias in snapshot — `write_pause_snapshot()` writes both `current_step` (from lock) AND `halt_step: <value>` so the existing detector path works unchanged.

**Impact:** Phase 2 implementation checklist must be updated to require `halt_step` in the snapshot output. No change to the detector is needed, which keeps the blast radius minimal.

### Q2 — Phase 3 gap: `PIPELINE_LOCK` env override missing from checklist

**Q:** Phase 3 regression test requires a `PIPELINE_LOCK` env override to sandbox the hook, but the Phase 3 checklist only lists "add shell test + bundle + re-vendor". Should the env-parameterization step be added explicitly?

**User Decision:** Yes — add an explicit checklist item to Phase 3: "Parameterise `LOCK` via `PIPELINE_LOCK` env override (mirror `advance-pipeline-lock.sh` pattern) to enable test sandboxing."

**Impact:** Phase 3 checklist updated with the missing sub-step so implementors do not have to infer it from the plan file.

---

## 1. Template Structure Compliance

**Status:** PASS (with one optional improvement)

All required sections are present and complete:
- ✅ Overview (§1)
- ✅ Motivation — current problems + benefits (§2)
- ✅ Technical Background (§3)
- ✅ Scope — in/out (§4)
- ✅ Breaking Changes (§5)
- ✅ Implementation Plan with phased checkboxes (§6)
- ✅ Files Summary (§7)
- ✅ Testing Strategy (§8)
- ✅ Success Criteria (§9)
- ✅ Risk Assessment (§10)
- ✅ Rollback Plan (§11)
- ✅ Frontmatter complete (`id`, `title`, `status`, `category`, `priority`, `estimated_effort_hours`, `github_issue`, etc.)
- ✅ GitHub issue linkage present (`github_issue: 269`, body cross-reference `[#269](...)`)
- ✅ File naming convention followed (`task.48.precompact-hook-lock-resume-safety.md`)
- ✅ Co-located plan file referenced and present

### Optional

- **No explicit Progress Tracking section**: The template typically includes a `## Progress Tracking` section with per-phase completion checkboxes separate from Success Criteria. The implementation plan checkboxes serve this purpose here. Low impact — can be added for consistency.

---

## 2. Technical Accuracy

**Status:** ACCURATE — zero hallucinations detected

All technical details verified against the live codebase:

| Claim | Verified |
|---|---|
| `trap 'rm -f "$LOCK"' EXIT` at line ~29 | ✅ Line 29 of the vendored hook |
| `LOCK=".claude/state/develop-pipeline.lock"` hardcoded | ✅ Line 22 of hook |
| `NOW=$(date -u +"%Y-%m-%dT%H:%M:%SZ")` computed after the trap | ✅ Line 57, after trap at line 29 |
| `jq` absent = degrade path hits EXIT trap | ✅ Lines 44–47 call `emit_empty` which exits |
| Success path: `rm -f "$LOCK"` then `jq -n ...` SIGNAL | ✅ Lines 111–147 |
| Resume detector reads `last-halt.json` when no active lock | ✅ Confirmed in `pipeline-resume-detector-prompt.md` §Step 1 |
| Cross-repo vendoring via `setup-consumer.sh` | ✅ Files have `AUTO-GENERATED — DO NOT EDIT` header |

The `$NOW` hoisting concern (plan §Phase 1 gotcha) is accurate: `$NOW` must be moved above the trap or computed inline in `write_pause_snapshot` before the helper is called. The plan correctly flags this.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND — 2 Important issues

### Issues

#### Important ⚠️ — Phase 2: snapshot must write `halt_step` alias

**Location:** §6 Phase 2 checklist, first bullet

**Problem:** Phase 2 says "Confirm the Phase 0b resume-detector … correctly surface a `pause_reason: "precompact"` snapshot as 'Resume from {current_step}'". However, the resume detector (`pipeline-resume-detector-prompt.md` line 80) maps `last-halt.json` → `halt_step`, NOT `current_step`. A precompact snapshot that is a verbatim lock superset will contain `current_step` (from the lock) but NOT `halt_step`, so `LOCK_STEP` in the detector will resolve to `0` (or undefined) — and the detector output `current_step_in_lock` will be `0`. Phase 0b will then offer "Resume from Step 0" or fail to locate the resume point.

**Fix (per user decision):** Update `write_pause_snapshot()` to also write `halt_step` with the same value as `current_step`:

```bash
write_pause_snapshot() {
  if command -v jq >/dev/null 2>&1; then
    jq --arg ts "$NOW" '. + {paused_at: $ts, pause_reason: "precompact", halt_step: .current_step}' \
      "$LOCK" > "$SNAPSHOT" 2>/dev/null || cp -f "$LOCK" "$SNAPSHOT" 2>/dev/null || true
  else
    cp -f "$LOCK" "$SNAPSHOT" 2>/dev/null || true
  fi
}
```

The Phase 2 checklist bullet should read:
> "Update `write_pause_snapshot()` to include `halt_step` (set to the lock's `current_step` value) so the existing resume detector can resolve the step without modification."

#### Important ⚠️ — Phase 3: `PIPELINE_LOCK` env override missing from checklist

**Location:** §6 Phase 3 checklist

**Problem:** The shell regression test must invoke the hook against a sandboxed lock at a temp path. The hook currently hardcodes `LOCK=".claude/state/develop-pipeline.lock"` (line 22) with no env override. The plan file mentions mirroring `advance-pipeline-lock.sh`'s `PIPELINE_LOCK` override pattern, but the task Phase 3 checklist only says "Add a shell test … writes a fake lock, invokes the hook …" — without listing "add `PIPELINE_LOCK` env override to the hook" as a separate checklist item. An implementor following only the task file (not the plan) would write the test and hit this problem mid-implementation.

**Fix (per user decision):** Add an explicit checklist item to Phase 3 of §6:

```
- [ ] Parameterise `LOCK` via `PIPELINE_LOCK` env override in `develop-pipeline-on-precompact.sh`:
      `LOCK="${PIPELINE_LOCK:-.claude/state/develop-pipeline.lock}"` (mirrors `advance-pipeline-lock.sh`).
      Define `SNAPSHOT="$(dirname "$LOCK")/develop-pipeline.last-halt.json"` accordingly.
```

This item logically belongs **before** the test item (the env override makes the test possible).

---

## 4. Consistency & Completeness

**Status:** CONSISTENT — no contradictions found

- Overview, technical background, and implementation phases are internally consistent.
- Files Summary (§7) matches the files listed in Phase 1–3.
- Success Criteria (§9) maps to each phase deliverable.
- Testing Strategy (§8) covers all three path types (kill path, success path, idempotent noop).
- The plan file and the task are consistent — the plan adds implementation detail without contradicting the task.

### Optional — `halt_reason` vs `pause_reason` in detector output

When the detector reads a precompact `last-halt.json`, it sets `source: "halt_snapshot"` and reads `halt_reason`. The snapshot has `pause_reason: "precompact"` (not `halt_reason`). As a result, `halt_reason` in the detector JSON will be `null`, so operators looking at the detector output won't see "precompact" as the cause. This is cosmetic — Phase 0b still works — but a note in `develop-pipeline-hooks.md` that `pause_reason` is the precompact-specific field (not `halt_reason`) would help future forensics.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk is correctly rated **Low**. The additive snapshot write plus a sequencing guarantee is self-contained:
- `|| true` chain ensures snapshot failures never abort the hook.
- Revert path is clear: revert the hook in agent-skills, re-bundle, re-vendor (< 1 hour).
- The cross-repo drift mitigation is explicit and accurate.

No additional risks to flag beyond those documented in §10.

---

## Summary of Recommendations

### Must Fix — 0 Critical issues

None.

### Should Fix (Important) — 2 issues

1. **Phase 2: Add `halt_step` alias to `write_pause_snapshot()`** _(per user decision Q1)_
   - Update the Phase 2 checklist bullet from "Confirm the detector …" to "Update `write_pause_snapshot()` to also emit `halt_step: .current_step` so the resume detector's `halt_step`-based mapping works without modification."
   - This is a one-field addition to the `jq` expression in Phase 1 that ensures end-to-end correctness.

2. **Phase 3: Add `PIPELINE_LOCK` env-override checklist item** _(per user decision Q2)_
   - Insert before the "Add shell test" bullet: "Parameterise `LOCK` via `PIPELINE_LOCK="${PIPELINE_LOCK:-.claude/state/develop-pipeline.lock}"` in the hook (mirrors `advance-pipeline-lock.sh`) to enable test sandboxing."

### Consider (Optional) — 2 items

1. **Progress Tracking section**: Add a `## 12. Progress Tracking` section with per-phase completion checkboxes for template consistency.
2. **`pause_reason` / `halt_reason` note**: In the `develop-pipeline-hooks.md` update (Phase 2), note that the detector `halt_reason` field will be `null` for precompact snapshots (which carry `pause_reason: "precompact"` instead) — operators should check `pause_reason` for this source.

---

## Implementation Readiness Assessment

**Score:** 8/10

| Dimension | Score |
|---|---|
| Template Compliance | 9/10 |
| Technical Accuracy | 10/10 |
| Implementation Clarity | 7/10 |
| Consistency | 9/10 |
| Risk Management | 9/10 |

**Confidence Level for Successful Implementation:** High (once Important issues addressed)

**Recommendation:** ⚠️ **NEEDS REVISION** — Address the 2 Important issues (both are small, targeted edits to §6 Phase 2 and Phase 3 checklists) before implementing.

**Justification:** The design is correct and the technical background is verified against the live code. The two gaps are implementation-detail omissions in the task checklist, not design flaws — an implementor following the detailed plan file would not be blocked, but the task document alone is incomplete. Fixing the checklist makes the task self-contained for handoff.

---

## Next Steps

Address the following before implementation:

1. Update Phase 2 first bullet in §6: replace "Confirm the Phase 0b resume-detector … correctly surface …" with an explicit action — "Update `write_pause_snapshot()` to emit `halt_step: .current_step` (alias) so the existing detector maps it to `LOCK_STEP` without modification."
2. Add `PIPELINE_LOCK` env-override step to Phase 3 checklist in §6 (before the "Add shell test" bullet).
3. _(Optional)_ Add `## 12. Progress Tracking` section.
4. After edits, update task `status` to `Ready for Development` and run `develop-task` to implement.

---

## Review Metadata

- **Reviewer:** Claude Code (automated)
- **Review Date:** 2026-06-27
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.48.precompact-hook-lock-resume-safety/task.48.precompact-hook-lock-resume-safety.md`
- **Sources Consulted:**
  - `.agents/skills/develop-task/references/develop-pipeline-on-precompact.sh` (live hook — verified defect)
  - `.agents/skills/develop-task/references/pipeline-resume-detector-prompt.md` (field mapping)
  - `.agents/skills/develop-task/references/develop-pipeline-resume-contract.md`
  - `task.48.plan.precompact-hook-lock-resume-safety.md` (co-located plan)
