---
id: task.61.review.1
type: review
task-ref: task.61.qa-loop-finalise-acceptance-fixes.md
reviewed: 2026-07-01
review_depth: thorough
---

# Task Review Report: Task 61 — Autonomous acceptance fixes (QA-loop escape + finalise gate discovery + agent doc-completion)

> **Implementation Status**: ✅ All 4 recommendations implemented — 2026-07-01

**Reviewed:** 2026-07-01
**Review Depth:** Thorough (full codebase verification of every cited file + line)
**Task Status:** Planned → Ready for Development
**Overall Assessment:** GOOD (strong task; three diagnosis/scoping refinements applied)

---

## Executive Summary

Task 61 is a well-researched, correctly-scoped four-fix task. Every source file and line number it cites
is real and accurate, and F1 (the empty-diff→`concerns-unfixable` routing) is a verified one-line change.
Codebase verification surfaced no hallucinations. It did surface three **diagnosis/scoping** issues: F3's
fix surface is broader than the Files Summary listed (and the plan pointed at an already-correct
function), F2's premise is likely misdiagnosed (the doc-completion instruction already exists; the real
suspect is an `ac`-checker section-name mismatch), and two citations attributed logic to the wrong file.
All three were corrected in the task + plan.

**Critical Issues:** 0 🚨
**Important Issues:** 4 ⚠️ (all fixed)
**Optional Improvements:** 2 💡

**User Clarifications:** 4 questions asked and answered
**Implementation Readiness:** 8/10 (after fixes)
**Recommendation:** ✅ READY TO IMPLEMENT

---

## User Decisions & Clarifications

| # | Question | Decision | Impact |
|---|----------|----------|--------|
| Q1 | Output format | Comprehensive report | This file |
| Q2 | F2 diagnosis | **Investigate ac-check mismatch first** | Phase 3 reframed as diagnostic-first; prime suspect is the `ac`-checker's hardcoded section names, not a missing prompt directive |
| Q3 | F3 scope | **Expand file list + fix mispointer** | Files Summary + Phase 1 now include `qa-cycle-tool.ts` and the two instruction files; `loadFinaliseGate` explicitly excluded |
| Q4 | Tracker | **Create & link GitHub issue** | Issue [#307](https://github.com/Gamaroff/syntact/issues/307) created, added to board, `github_issue: 307` written to frontmatter |

---

## Verification Matrix (anti-hallucination)

| Claim | Verified against | Verdict |
|-------|------------------|---------|
| `qa-cycle.ts:26-30` `cycleRegex` hardcoded to `^story\.` | file read | ✅ Exact |
| `onHaltAt` accepts a 4th `terminalReason` arg (default `'halt'`) | `qa-loop-body-step.ts:459-466` | ✅ Exact |
| Step-8b empty-diff halt passes no `terminalReason` (→ `'halt'`) | `qa-loop-body-step.ts:1411-1417` | ✅ Exact |
| task.58 escape at `:1291` uses `'concerns-unfixable'` | `qa-loop-body-step.ts:1291-1304` | ✅ Exact |
| `run-outcome.ts` preserves `concerns-unfixable` | `NON_ACCEPT_TERMINAL_REASONS` | ✅ Present (but see I3 — it does not *flatten*) |
| Task gate filename `task.{id}.gate.{num}.qa-task.yml` | `qa-gate-output.ts:180-198` `gateFileName` | ✅ Exact |
| finalise `nfr` discovers gate via `qaCycleTool` | `instruction-baselines.ts:285`, `instruction-templates.ts:418` | ✅ Confirmed |
| `loadFinaliseGate` is story-anchored / broken for tasks | `finalise-deterministic.ts:40` `GATE_FILE_RE` | ❌ **Already agnostic** — see I2 |
| Develop agent lacks doc-completion instruction | `instruction-templates.ts:54,56,222,244-245` | ❌ **Already present & kind-aware** — see I1 |
| `scripts/dogfood-task1-run.sh` prints raw status, no reconciliation | file read | ✅ Exact |

---

## 1. Template Structure Compliance — PASS

- OKF frontmatter conformant: `type: task` ✅, `description` ✅, `tags` (list) ✅, `status`/`priority`/
  `estimated_effort_hours: 8` ✅.
- All required sections present (Overview, Motivation, Technical Background, Scope, Breaking Changes,
  Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan,
  Follow-ups). Companion plan present and well-structured.
- **Gap (fixed):** no `github_issue` in frontmatter. → Created issue **#307**, added to board, wrote
  `github_issue: 307` + body cross-reference link (Q4).

---

## 2. Technical Accuracy — ACCURATE (0 hallucinations)

Every cited file exists and every line reference resolves to the described code. No invented libraries,
paths, or APIs. Two citation *precision* errors (I2, I3) were corrected; neither was a hallucination —
the code exists, it just lives in a different file than the task stated.

---

## 3. Important Issues (all fixed)

### I1 — F2 is likely misdiagnosed: the doc-completion instruction already exists
**Location:** task §1/§2/§3/§6 (Phase 3); code `instruction-templates.ts:54,56,222,244-245`.
The develop-agent instruction to *tick completed checkboxes* and *write the dev record* already exists and
is already kind-aware (`sectionLabels.tasks` → `'Progress Tracking'`, dev-record → `'Implementation
Record'`). F2 as written ("add an explicit instruction") would largely duplicate it. Meanwhile the
`ac`-dimension checker hardcodes the **story** section names `Tasks/Subtasks` / `Dev Agent Record`
(`instruction-baselines.ts:297` / `instruction-templates.ts:430`), only parametrising `${f.criteriaLabel}`
— so it can FAIL a *correctly completed* task doc (whose sections are `Progress Tracking` /
`Implementation Record`). The review.5 symptom ("2 unchecked checkbox(es)" + "Progress Tracking section
absent") is consistent with a checker/template/agent naming mismatch.
**Resolution (per Q2 — investigate first):** Phase 3 rewritten as a **diagnostic-first** step — confirm
the section-name mismatch and that the `/create-task` template emits the expected sections *before* any
prompt change; the targeted fix makes the `ac`-checker section names kind-aware.

### I2 — F3 fix surface understated + plan mis-pointed the caller
**Location:** task §6 Phase 1, §7 Files Summary; plan Phase 1.
F3's root cause (story-anchored `cycleRegex`) is **correct**, but the fix must touch more than
`qa-cycle.ts`: the nfr discovery runs through `qaCycleTool` (needs `kind` in its `inputSchema`) and the
finalise-agent instruction that invokes it (`instruction-baselines.ts:285` / `instruction-templates.ts:418`).
The plan additionally pointed at `loadFinaliseGate` in `finalise-deterministic.ts` as the nfr caller — but
that function is **already work-item-agnostic** (`GATE_FILE_RE = /\.gate\.(\d+)\..+\.ya?ml$/`) and is the
*acceptance* path, not the nfr path. Fixing it would be wasted effort / acceptance-path risk.
**Resolution (per Q3):** Files Summary + Phase 1 expanded to include `qa-cycle-tool.ts`, both instruction
files (+ `qa-cycle-tool.spec.ts`), and a review-only note on `gate-file.ts`; `loadFinaliseGate` explicitly
marked out of scope in both the task (§3 scope note) and the plan.

### I3 — Citation: the `halt`→`non-acceptance` flatten is in `finalise-step.ts`, not `run-outcome.ts`
**Location:** task §3, §5.
`run-outcome.ts` treats `halt` / `non-acceptance` / `concerns-unfixable` identically (all non-accept,
exit 1) — it does not flatten. The flatten-vs-preserve branch is `finalise-step.ts:264-270` (the plan
already cited this correctly).
**Resolution:** §3 and §5 corrected to cite `finalise-step.ts:264-270` and clarify `run-outcome.ts`'s role.

### I4 — Missing tracker linkage (fixed)
Created GitHub issue #307, added to project board 2, wrote frontmatter + body link. (Q4)

---

## 4. Consistency & Completeness — GOOD

- F1 / F3 / F6 are internally consistent and the Testing Strategy maps to each (unit for `qa-cycle`,
  harness for `concerns-unfixable`, agent-contract smoke). The out-of-scope split (F4/F5 deferred as
  follow-ups) is sound.
- Task is appropriately sized (4 small, mostly-independent fixes; partial-rollout plan F3+F6 first).
- No Mermaid diagrams present; none required — the branching logic is adequately conveyed in prose.

---

## 5. Risk & Rollback — ADEQUATE

Per-phase independence + `git revert` rollback is realistic. F1's risk (mis-routing a non-CONCERNS
empty-diff) is correctly mitigated by gating strictly on `gate.gate === 'CONCERNS'`. Risk Assessment
updated to add the F2 mis-targeting risk (fixing the prompt when the checker is the defect).

---

## Optional Improvements 💡 — RESOLVED

1. **F6 (mode) — RESOLVED.** Decision: **`poll` mode owns the exit-code contract** (convert its printed
   command into a real poll-until-terminal loop → read `terminalReason` → reconcile per
   `run-outcome.ts`). `stream` mode reconciles best-effort after the stream closes (a Ctrl-C detach
   forfeits the exit code — acceptable, detach = manual). Baked into task Phase 4 + plan Phase 4.
2. **F3 (writer path) — RESOLVED: no fix needed.** Verified the task loop persists gates via the
   loop-local `writeGateFile` (`qa-loop-body-step.ts:212`), numbered from `state.qaCycleCount` and
   kind-aware — **no under-count**. The story-anchored `gate-file.ts` `writeGateFile` is only reachable
   via `gateFileTool`, which is **not registered to any agent** (dead code). Downgraded to optional
   hygiene in task Phase 1 / Files Summary.

---

## Implementation Readiness — 8/10

| Dimension | Score |
|-----------|-------|
| Template Compliance | 9/10 |
| Technical Accuracy | 8/10 (0 hallucinations; 2 citation fixes) |
| Implementation Clarity | 8/10 (F3 surface + F2 direction now explicit) |
| Consistency | 8/10 |
| Risk Management | 8/10 |

**Confidence for successful implementation:** High.

**Recommendation:** ✅ **READY TO IMPLEMENT.** No critical issues; the four important issues are fixed in
the task + plan. F2 carries an explicit investigate-first step (intentional — it is a diagnostic the
developer performs, not a blocker).

---

## Next Steps

1. Implement in order F3 → F6 → F1 → F2 (low-risk first, per the task's own rollout).
2. F2: run the Phase 3 diagnostic before touching any prompt.
3. Post-merge: re-run `scripts/dogfood-task1-run.sh` against `syntact-dogfood task.1`; record as
   `task.39.review.6`.

---

## Review Metadata

- **Reviewer:** Claude (review-task, thorough)
- **Review Date:** 2026-07-01
- **Task File:** `docs/tasks/task.61.qa-loop-finalise-acceptance-fixes/task.61.qa-loop-finalise-acceptance-fixes.md`
- **Sources consulted:** `qa-cycle.ts`, `qa-cycle-tool.ts`, `run-outcome.ts`, `finalise-deterministic.ts`,
  `finalise-step.ts`, `qa-loop-body-step.ts`, `qa-gate-output.ts`, `instruction-baselines.ts`,
  `instruction-templates.ts`, `scripts/dogfood-task1-run.sh`
- **GitHub issue:** [#307](https://github.com/Gamaroff/syntact/issues/307)
