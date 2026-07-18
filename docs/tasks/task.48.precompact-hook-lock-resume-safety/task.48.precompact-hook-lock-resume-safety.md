---
id: task.48
title: "PreCompact hook: snapshot resume state before removing the develop-pipeline lock"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-27
updated: 2026-06-27
completed_date: 2026-06-27
estimated_effort_hours: 4
risk_level: low
epic: null
assignee: unassigned
depends_on: null
github_issue: 269
---

# Task 48 — PreCompact hook: snapshot resume state before removing the develop-pipeline lock

**GitHub Issue**: [#269](https://github.com/Gamaroff/syntact/issues/269)

**Review**: ✅ All Important recommendations from `task.48.review.2.precompact-hook-lock-resume-safety.md` implemented 2026-06-27

**Implementation**: ✅ Complete 2026-06-27 — fix authored, tested, and bundled in the `agent-skills` repo ([Gamaroff/agent-skills#161](https://github.com/Gamaroff/agent-skills/pull/161), released **v0.17.1**) and re-vendored into syntact via `setup-consumer.sh`. The snapshot-before-removal change lives in `develop-pipeline-on-precompact.sh` (now writes `develop-pipeline.last-halt.json` with `pause_reason: "precompact"` + `halt_step` before the EXIT trap removes the lock); a shell regression test (`develop-pipeline-on-precompact.test.sh`, agent-skills-only) covers the jq-absent mid-run-kill, success, and idempotence paths. Vendored copies verified byte-identical to the v0.17.1 bundle (success criterion #5).

> **Source:** Forensic investigation during the task.46 `/develop-task` run (lock vanished mid Step-4 with no halt; recovery was a manual reconstruction). See task.46 implementation report Issues Log.

> Detailed implementation guide: [task.48.plan.precompact-hook-lock-resume-safety.md](task.48.plan.precompact-hook-lock-resume-safety.md)

## 1. Overview

The develop-pipeline PreCompact hook (`develop-pipeline-on-precompact.sh`) removes the active pipeline lock via an **unconditional `EXIT` trap**, so a hook run that is killed by the harness (SIGTERM/timeout) before it finishes its graceful-pause flow **deletes the lock without leaving any resume artifact**. The pipeline is then silently unlocked: the `PreCompact`/`Stop` hooks no longer fire, and the next `/develop-task` invocation finds no lock **and** no `develop-pipeline.last-halt.json` snapshot — so Phase 0b cannot offer a clean "Resume from step N".

**Key deliverables:**
1. The PreCompact hook writes a `develop-pipeline.last-halt.json` resume snapshot **before** any `rm` of the lock, so a killed/partial pause always leaves recoverable context.
2. The snapshot is a superset of the lock (adds `paused_at` + `pause_reason: "precompact"`), readable by the existing Phase 0b resume-detector path (which already consumes `last-halt.json`).
3. Regression coverage proving the snapshot survives a mid-run kill.

**Expected outcome:** A compaction that interrupts the hook can never leave the pipeline both unlocked **and** un-resumable.

## 2. Motivation

### Current problems
- **Silent state loss.** `trap 'rm -f "$LOCK"' EXIT` (line ~29 of the hook) fires on *every* exit path — including a harness kill before the report-append/commit/comment/SIGNAL steps run. The lock disappears with **zero** fingerprints (no pause commit, no report entry, no PR/issue comment, no `PIPELINE-PAUSE-SIGNAL`). Observed live in the task.46 run at Step 4.
- **No resume artifact on the hook path.** Only the orchestrator's SKILL.md terminal-HALT path writes `last-halt.json`. The hook never does — so a hook-driven lock removal leaves nothing for Phase 0b to resume from.
- **Manual recovery required.** In task.46 the lock had to be hand-reconstructed from the orphaned snapshot's content to continue — exactly the manual intervention the lock/hook machinery exists to avoid.

### Benefits
- Unattended pipeline runs survive a hook-interrupting compaction with a clean, automatic resume.
- Closes a latent reliability gap in the hands-free `/develop-task` and `/develop-story` flows.
- Makes the `last-halt.json` artifact a **designed** output of the pause path rather than an undocumented anomaly.

## 3. Technical Background

**Affected file (canonical, in the `agent-skills` repo):**
`shared/resources/develop-pipeline-on-precompact.sh` → bundled (via `npm run bundle` *in agent-skills*) to the per-skill `references/develop-pipeline-on-precompact.sh`, then **vendored into syntact** via `setup-consumer.sh` at `.agents/skills/{develop-story,develop-task}/references/develop-pipeline-on-precompact.sh` (with `.claude/skills/*` symlinks). The syntact copies are `AUTO-GENERATED — DO NOT EDIT`.

> **Cross-repo note (per project memory `skills-cross-repo-release-vendor`):** syntact has **no** `shared/resources/` and **no** `npm run bundle`. The fix is authored + bundled in the `agent-skills` repo, released from `main` via `release.sh`, then re-vendored into syntact via `setup-consumer.sh`. Do **not** hand-edit the vendored `.agents/skills/*/references/` copies in syntact.

**Current architecture (the defect):**
```bash
trap 'rm -f "$LOCK"' EXIT          # line ~29 — fires on ANY exit, incl. SIGTERM/timeout
...
# (report append → commit → push → PR comment → issue comment → emit SIGNAL)
rm -f "$LOCK"                       # explicit removal on the success path (redundant with trap)
jq -n ... additionalContext: $SIGNAL
```
If the harness kills the hook anywhere in the middle, only the trap runs → lock gone, no snapshot.

**Target architecture:**
```bash
# Immediately after the lock is confirmed present and parsed, BEFORE any rm:
write_pause_snapshot() {           # lock superset + paused_at + pause_reason + halt_step (see Phase 2)
  jq --arg ts "$NOW" '. + {paused_at: $ts, pause_reason: "precompact", halt_step: .current_step}' \
     "$LOCK" > "$SNAPSHOT" 2>/dev/null || cp -f "$LOCK" "$SNAPSHOT" 2>/dev/null || true
}
write_pause_snapshot
trap 'rm -f "$LOCK"' EXIT          # trap now always has a snapshot already on disk
```
The snapshot is written **once, early**, so every exit path (success or kill) leaves `last-halt.json`. Phase 0b's resume-detector already reads `last-halt.json` when no active lock is present.

## 4. Scope

**In scope.**
- Add an early `last-halt.json` snapshot write to `develop-pipeline-on-precompact.sh` (canonical in agent-skills), before any lock removal.
- Keep the existing pause flow (report append, commit, push, PR/issue comments, `PIPELINE-PAUSE-SIGNAL`) unchanged on the success path.
- Re-bundle + re-vendor into syntact.
- Add a shell-level regression test that proves the snapshot exists after a simulated mid-run kill.

**Out of scope.**
- The orchestrator SKILL.md halt path (already writes its own snapshot with `halt_*` fields).
- `on-stop.sh` (never removes the lock).
- The genuinely-anomalous *verbatim* snapshot seen in task.46 — this task makes a snapshot-on-pause the *designed* behavior, which subsumes that anomaly; no separate root-cause of the old verbatim copy is pursued.
- Changing the harness's hook timeout/kill behavior (not ours to change).

## 5. Breaking Changes

None. Additive snapshot write + a no-behavior-change reorder of the lock-removal sequence. The snapshot schema is a superset of the lock (consumers that read `last-halt.json` already tolerate extra fields). The resume-detector and Phase 0b paths are unchanged.

## 6. Implementation Plan

> Authored + bundled in the **agent-skills** repo; re-vendored into syntact.

### Phase 1 — Snapshot-before-removal in the hook (Risk: Low)
- [ ] In `shared/resources/develop-pipeline-on-precompact.sh` (agent-skills), define `SNAPSHOT="${LOCK%/*}/develop-pipeline.last-halt.json"` and a `write_pause_snapshot()` helper that writes a lock superset (`paused_at`, `pause_reason: "precompact"`) with a `cp` fallback when `jq` is unavailable.
- [ ] Call `write_pause_snapshot` **immediately after** the lock is confirmed present + fields parsed, **before** the `trap`'s `rm` can ever fire and before the explicit success-path `rm`. Guard so it runs once.
- [ ] Leave the existing pause flow + `PIPELINE-PAUSE-SIGNAL` untouched on the success path.

### Phase 2 — Resume consumer alignment (Risk: Low)
- [ ] Update `write_pause_snapshot()` (Phase 1) to also emit `halt_step` set to the lock's `current_step` value — `jq '. + {paused_at: $ts, pause_reason: "precompact", halt_step: .current_step}'`. The resume detector (`pipeline-resume-detector-prompt.md`) maps `last-halt.json` → `halt_step` (not `current_step`) to resolve `LOCK_STEP`; without this alias the detector returns `current_step_in_lock: 0` and Phase 0b cannot locate the resume point.
- [ ] Verify `develop-pipeline-resume-contract.md` requires no further changes (the detector's `halt_step` mapping already covers this once the alias is present).
- [ ] Note in `develop-pipeline-hooks.md` that the PreCompact hook now always leaves a `last-halt.json`, and that operators should inspect `pause_reason` (not `halt_reason`) to identify precompact-sourced snapshots.

### Phase 3 — Regression test + re-vendor (Risk: Low)
- [ ] Parameterise `LOCK` via `PIPELINE_LOCK` env override in `develop-pipeline-on-precompact.sh`: `LOCK="${PIPELINE_LOCK:-.claude/state/develop-pipeline.lock}"` (mirrors `advance-pipeline-lock.sh` pattern). Define `SNAPSHOT` accordingly from the resolved `LOCK` path. This is required to sandbox the hook in the regression test.
- [ ] Add a shell test (agent-skills test suite) that: writes a fake lock, invokes the hook with a simulated mid-run interruption (e.g. `jq` forced absent / `SIGTERM` after snapshot), and asserts `last-halt.json` exists with `current_step` preserved even though the lock was removed.
- [ ] `npm run bundle` (agent-skills) to regenerate the per-skill `references/` copies; release via `release.sh` from `main`.
- [ ] Re-vendor into syntact via `setup-consumer.sh`; verify the three vendored copies (`develop-story`, `develop-task`, and any symlinks) match the bundle.

## 7. Files Summary

**agent-skills repo (canonical — where the change is authored):**
- Modify: `shared/resources/develop-pipeline-on-precompact.sh` (snapshot-before-removal).
- Possibly touch: `shared/resources/develop-pipeline-resume-contract.md`, `shared/resources/develop-pipeline-hooks.md`, `shared/resources/pipeline-resume-detector-prompt.md` (wording only, if the detector needs to name `pause_reason`).
- Add: a shell regression test under the agent-skills test dir.
- Regenerate (via `npm run bundle`): the per-skill `references/develop-pipeline-on-precompact.sh` copies.

**syntact repo (vendored — verify after re-vendor, do NOT hand-edit):**
- `.agents/skills/develop-story/references/develop-pipeline-on-precompact.sh`
- `.agents/skills/develop-task/references/develop-pipeline-on-precompact.sh`
- `.claude/skills/*` symlinks (unchanged structure).

## 8. Testing Strategy

- **Shell unit/regression (agent-skills):** simulate a mid-run kill (snapshot written, then forced early exit / trap-only path) and assert `last-halt.json` exists with `current_step` intact. Also assert the success path is unchanged: report entry appended, lock removed, `PIPELINE-PAUSE-SIGNAL` emitted, **and** snapshot present.
- **Idempotence:** re-firing the hook with no lock is a noop (existing escape valve) and does not clobber an existing snapshot inappropriately.
- **Manual/harness:** a `/develop-task` run whose context compacts mid-step should, on the next invocation, offer "Resume from step N" from the snapshot (no manual lock reconstruction).

## 9. Success Criteria

- [ ] After the PreCompact hook runs (success **or** killed mid-flow), `develop-pipeline.last-halt.json` exists and preserves `current_step`, `branch`, `report_path`, and tracker fields from the lock.
- [ ] The success-path pause flow is unchanged (report entry + commit + push + PR/issue comment + `PIPELINE-PAUSE-SIGNAL` still happen).
- [ ] A simulated mid-run kill leaves the snapshot on disk even though the lock is removed (regression test passes).
- [ ] Phase 0b resume offers "Resume from {current_step}" from a `pause_reason: "precompact"` snapshot with no manual reconstruction.
- [ ] Vendored syntact copies match the agent-skills bundle after `setup-consumer.sh`.

## 10. Risk Assessment

**LOW.** The change is an additive, early snapshot write plus a sequencing guarantee; no control-flow change to the success path. Main risk is **cross-repo drift** — the fix must land in agent-skills and be re-vendored, not hand-edited in syntact (a hand-edit would be overwritten on the next vendor sync). Mitigation: author in agent-skills, bundle, release, re-vendor, and diff the vendored copies. Secondary risk: a `jq`-absent environment — mitigated by the `cp` fallback so the snapshot is still written verbatim.

## 11. Rollback Plan

**Immediate (< 1 hour).** Revert the `develop-pipeline-on-precompact.sh` change in agent-skills, re-bundle/release, re-vendor — restoring the prior (trap-only) behavior. The added snapshot write is self-contained and side-effect-free beyond writing one extra state file, so reverting carries no data-migration risk.

**Trigger.** Any regression where the hook fails to emit `PIPELINE-PAUSE-SIGNAL` or fails to remove the lock on the success path, or where the snapshot write throws and aborts the hook (should be impossible — guarded with `|| true`).

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-27
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.48.qa.1.precompact-hook-lock-resume-safety.md](./task.48.qa.1.precompact-hook-lock-resume-safety.md)
- **Gate File**: [task.48.gate.1.precompact-hook-lock-resume-safety.yml](./task.48.gate.1.precompact-hook-lock-resume-safety.yml)

### Test Coverage Summary
- **Tests Executed**: 3 regression scenarios (agent-skills suite: 183/183 at implementation time)
- **Phases Verified**: 3/3
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
All 5 success criteria met. Reliability-positive change (closes the unlocked-and-unresumable window). Adversarial diff review found no correctness bugs. Vendored copies byte-identical to the released v0.17.1 bundle. No issues identified.

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 5/5 met (snapshot on success+kill, success-path unchanged, regression test, Phase 0b resume, vendored parity)
✅ **Tests:** agent-skills regression test 3/3; full suite 183/183 (canonical fix in agent-skills #161 → v0.17.1)
✅ **PR Review:** syntact #273 (vendored copies + closeout); QA gate PASS 100/100
✅ **Documentation:** hooks/pause/resume-detector docs updated; registry row 48 → ✅ Completed
✅ **Security Review:** PASS — no secrets/auth touched, no new external calls
✅ **NFR:** Performance PASS · Reliability PASS (this is a reliability fix) · Maintainability PASS
⚠️ **Compliance:** N/A — internal developer-tooling shell hook

**Detailed Verification Log:** See [`task.48.dod.1.precompact-hook-lock-resume-safety.md`](./task.48.dod.1.precompact-hook-lock-resume-safety.md).

**Task marked as ACCEPTED on:** 2026-06-27
