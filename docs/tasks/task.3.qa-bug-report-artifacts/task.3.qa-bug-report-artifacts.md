---
id: task.3
title: "QA bug-report artifact parity for the develop-story QA loop"
type: task
category: infrastructure
priority: High
status: accepted
created: 2026-06-13
updated: 2026-06-13
completed_date: 2026-06-13
assignee: unassigned
estimated_effort_hours: 8
risk_level: medium
epic: null
github_issue: 153
pr_number: 154
source-plan: "docs/development/pipeline-review-remediation-plan.md (task.3, Phase 0)"
---

# Task 3: QA bug-report artifact parity for the develop-story QA loop

**GitHub Issue**: [#153](https://github.com/Gamaroff/syntact/issues/153)

**Review**: ✅ All review recommendations from `task.3.review.1.qa-bug-report-artifacts.md` implemented 2026-06-13 (READY TO IMPLEMENT, 9/10, 0 critical).

> Detailed implementation guide: [task.3.plan.qa-bug-report-artifacts.md](task.3.plan.qa-bug-report-artifacts.md)
>
> Source: [pipeline-review-remediation-plan.md](../../development/pipeline-review-remediation-plan.md) — finding **F2** (High), Phase 0.

## 1. Overview

**One-sentence description:** Restore bug-report (`story.{epic}.{story}.bug.{n}.*.md`) parity in the Mastra develop-story QA loop — create bug-report files for HIGH/MEDIUM gate issues, feed the open ones back into the `qaFixAgent` prompt, and register them in the resume artifact set.

**Scope:** A deterministic step side-effect in `qa-loop-body-step.ts` (ADR 0001 — file I/O is owned by the step, never the agent), backed by a new pure, strip-types-safe `bug-report.ts` helper that mirrors the `gate-file.ts` pattern. Creation is **ID-keyed and idempotent** so the per-cycle re-review and resume re-entry do not duplicate bugs.

**Key deliverables:**
1. A pure `bug-report.ts` helper (numbering scan, ID-keyed upsert, template emission, open-bug enumeration) + co-located spec.
2. Wiring in `qa-loop-body-step.ts`: create/upsert bug files after the gate result; inject open bug contents into the `qaFixAgent` prompt.
3. Bug reports registered in the Resume Artifact Contract (`artifacts.ts` gains a `bug` artifact type) so the resume detector accounts for them.

**Expected outcome:** A QA harness run that produces a CONCERNS/FAIL gate leaves correctly-named, non-duplicated `.bug.N.*.md` files on disk; the next cycle's `qaFixAgent` prompt contains those bug reports; a resume re-verifies them. The skill↔Mastra contract gap (qa-story creates bugs, qa-fix consumes them) is closed.

## 2. Motivation

**Current problems:**
1. **F2 — zero bug-report handling.** The `qaStoryAgent` produces `top_issues[]` and the step persists only the gate YAML (`qa-loop-body-step.ts:128` / `:478` / `:580`). No `.bug.*.md` file is ever written.
2. **Broken skill→Mastra contract.** The qa-story skill *creates* bug files for HIGH/MEDIUM issues (`SKILL.md:119,1424-1425`); the qa-fix skill *loads* them as fix-prompt input #4 (`SKILL.md:71-73`). The Mastra port honours neither half.
3. **Fix prompt is gate-only.** `qaFixAgent` receives only `gate.top_issues` inline (`qa-loop-body-step.ts:506-510`); there is no durable, human-auditable bug record and no mechanism to carry richer reproduction context across cycles.
4. **Resume blind spot.** Bug reports are not part of the artifact set the resume detector reasons over (`artifacts.ts` `ArtifactType = review|qa|gate|dod`), so a resume cannot see or re-verify them.

**Benefits of the solution:**
1. **Contract parity** — the Mastra loop matches the documented qa-story/qa-fix file lifecycle, so the pipeline behaves like the skill it ports.
2. **Durable, auditable QA trail** — HIGH/MEDIUM findings get a co-located, reviewable artifact alongside the gate, not just an ephemeral prompt string.
3. **Idempotent under re-review + resume** — ID-keyed upsert means a re-surfaced issue updates one file instead of spawning a duplicate each cycle (ADR 0001 invariant 4).
4. **Better fixes** — `qaFixAgent` gets the full bug record (summary / expected / actual) rather than a single inline line, improving fix targeting.
5. **Resume correctness** — bug artifacts are first-class in the resume detector's view of completed work.

## 3. Technical Background

### Current architecture

```
qa-loop-body-step.ts (per cycle)
  ├─ Step 3  qaStoryAgent.generate() → gate { top_issues[], nfr_validation, gate }
  ├─ Step 5  isQaGateExit(gate) → writeGateFile() + HALT        ← only artifact written
  ├─ Step 8  qaFixAgent.generate(prompt = sortedIssues inline)  ← no bug files injected
  └─ Step 11 writeGateFile() for the non-exit cycle             ← only artifact written
```

- `top_issues[]` items: `{ id (SEC-/PERF-/REL-/TEST-/MNT-/ARCH-/DOC-/REQ-), severity ('low'|'medium'|'high'), finding, suggested_action, suggested_owner ('dev'|'sm'|'po') }` (`qa-gate-output.ts:18-24`).
- Gate file pattern to mirror: the **pure** `gate-file.ts` `writeGateFile()` (injectable `FileWriter`/`DirReader` over `node:fs`, numbering scan via `qa-cycle.ts:qaCycleCount` + serialize + write). NOTE the step does **not** use this pure helper today — its local `writeGateFile` wrapper (`qa-loop-body-step.ts:128-136`) numbers by `cycleNum` and calls `gateFileName` + `writeFileSync` directly. `bug-report.ts` should mirror the pure `gate-file.ts` injectable-I/O shape (so it is spec-testable), while bug numbering is scan-based + ID-keyed (not cycle-keyed) — a deliberate departure from the gate's per-cycle numbering.
- Numbering helper `qa-cycle.ts` already scans `story.{epic}.{story}.{type}.{num}.{name}.{ext}` for `type ∈ {qa, gate}` — the same regex shape extends to `bug` (ext `md`).
- Resume detection: `artifacts.ts` `verifyArtifacts()` reports `review|qa|gate|dod`; consumed by `artifactVerificationTool` → summary injected into `resumeDetectorAgent` (a pure node, ADR 0001 invariant 2).

### Target architecture

```
qa-loop-body-step.ts (per cycle)
  ├─ Step 3  qaStoryAgent.generate() → gate
  ├─ (NEW)   upsertBugReports(storyDirAbs, epic, story, gate.top_issues)   ← HIGH/MEDIUM, ID-keyed
  ├─ Step 5  isQaGateExit → writeGateFile + HALT
  ├─ (NEW)   inject openBugReports(storyDirAbs, epic, story) into qaFixAgent prompt
  ├─ Step 8  qaFixAgent.generate(prompt += bugBlock)
  └─ Step 11 writeGateFile

bug-report.ts (NEW, pure / strip-types-safe)
  ├─ bugCycleCount()      — scan existing .bug.{n}.*.md → max n
  ├─ upsertBugReports()   — for each HIGH/MEDIUM issue: match by issue id (marker) → update, else next n
  ├─ renderBugReport()    — emit the bug-report markdown (template embedded; severity/priority mapping)
  └─ openBugReports()     — enumerate New/Reopened bug files → contents for the fix prompt

artifacts.ts (MODIFY)
  └─ ArtifactType gains 'bug' (ext md); ArtifactReport gains a bug ArtifactSignal
```

### Current vs Target — bug-report decision flow

```mermaid
flowchart TD
    A[qaStoryAgent gate produced] --> B{top_issues with<br/>severity high or medium?}
    B -- none --> Z[no bug files; continue]
    B -- yes --> C[for each HIGH/MEDIUM issue]
    C --> D{existing .bug file<br/>marker matches issue id?}
    D -- yes --> E[update that file in place<br/>no new number]
    D -- no --> F[allocate next sequential n<br/>write story.E.S.bug.n.slug.md as New]
    E --> G[before qaFix: enumerate<br/>New/Reopened bug files]
    F --> G
    G --> H[inject bug contents into<br/>qaFixAgent prompt]
    H --> I[qaFixAgent applies fixes]
```

**Architectural assumptions:** Bug-report I/O is a deterministic step side-effect owned by `qa-loop-body-step` (ADR 0001 invariant 1–2), not a `qaStoryAgent`/`qaFixAgent` tool. Idempotency is achieved by keying each bug file to its originating `top_issue.id` via an embedded machine-readable marker, satisfying ADR 0001 invariant 4 (every mutating side-effect idempotent on re-entry).

## 4. Scope

**In scope:**
- ✅ New pure helper `bug-report.ts` + co-located `bug-report.spec.ts`.
- ✅ Create/upsert bug files for HIGH/MEDIUM `top_issues[]` after the gate result, ID-keyed (no duplicates across cycles or resume).
- ✅ Inject open (New/Reopened) bug-report contents into the `qaFixAgent` prompt before the fix call.
- ✅ Extend the Resume Artifact Contract: `artifacts.ts` gains a `bug` artifact type; `artifacts.spec.ts` covers it.
- ✅ Bug-report template embedded in the helper (no external template file exists today — see Risk R-3).

**Out of scope:**
- ❌ Bug **status lifecycle** beyond creation: auto-flipping a bug to `Closed`/`Reopened` when a later cycle no longer reports its id. Bugs are written as `🆕 New`; lifecycle closing is a clean follow-up (user-confirmed scope cut).
- ❌ Tracker mirroring of bugs (GitHub/Jira issue per bug). Bug files stay local artifacts; tracker integration is Epic 8's surface, not this task.
- ❌ A standalone `bug-file-tool.ts` createTool wrapper — the step calls the pure helper directly (mirrors how the step calls the local `writeGateFile`); a tool wrapper is unnecessary because no agent needs it (ADR 0001).
- ❌ Changes to `qaStoryAgent`/`qaFixAgent` instructions or tool sets — they stay pure reasoning nodes.

## 5. Breaking Changes

**None — additive only.**

- The new `bug` arm of `ArtifactType`/`ArtifactReport` in `artifacts.ts` is additive; existing `review|qa|gate|dod` consumers are untouched (each reads its own named field).
- `qa-loop-body-step.ts` gains two new call sites; no existing step output, state field, or gate behaviour changes.
- No state-schema change is required (bug files are reconstructed from disk via the artifact scan — ADR 0001 invariant 3 — so no `currentStep`-style counter is added).
- `qaFixAgent` prompt gains an appended bug block only when open bug files exist; with none, the prompt is byte-identical to today (parity with the existing `answersBlock` pattern at `qa-loop-body-step.ts:501-505`).

## 6. Implementation Plan

> Detailed implementation guide: [task.3.plan.qa-bug-report-artifacts.md](task.3.plan.qa-bug-report-artifacts.md)

### Phase 1 — Pure `bug-report.ts` helper (Risk: Low)

**Files:** `src/mastra/tools/develop-story/bug-report.ts` (new), `src/mastra/tools/develop-story/bug-report.spec.ts` (new)

- [x] Add `bugCycleCount()` scanning `story.{epic}.{story}.bug.{num}.*.md` for the max existing number (mirror `qa-cycle.ts:cycleRegex`).
- [x] Add `renderBugReport()` emitting the bug-report markdown with an embedded `<!-- qa-issue-id: {id} -->` dedup marker + the documented fields (Status `🆕 New`, severity/priority mapping below).
- [x] Add `upsertBugReports({ storyDirAbs, epic, story, issues, now?, reader?, writer? })`: filter `severity ∈ {high, medium}`; for each, match an existing file by marker → overwrite in place; else allocate `bugCycleCount + 1` and create. Inject `DirReader`/`FileWriter`/`now` for testability (mirror `gate-file.ts:16-17`).
- [x] Add `openBugReports({ storyDirAbs, epic, story, reader? })` returning the contents of New/Reopened bug files for prompt injection.
- [x] Keep the module `@mastra/core`-free (only `node:*`, `zod`-free locals, and the `QaGate`/`topIssue` type from `qa-gate-output.ts`) so it loads under `node --experimental-strip-types` (project memory: test-runner-strip-types-constraints).
- [x] Spec: numbering from empty + populated dirs; high+medium created, low skipped; second-cycle re-surface updates (not duplicates); slug/marker stable; open-bug enumeration filters by status.

### Phase 2 — Wire creation into the QA loop (Risk: Medium)

**Files:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

- [x] After Step 3 (gate produced) and inside the `!skipToCommit` block, call `upsertBugReports(storyDirAbs, epicId, storyId, gate.top_issues)` so creation runs once per genuine cycle (not on the qa-fix resume re-entry).
- [x] Confirm placement relative to the exit check (Step 5): bugs for HIGH/MEDIUM issues are written even when a WAIVED gate exits with non-empty `top_issues` (document the rationale in a comment). _Placed at the TOP of `!skipToCommit`, before the Step 4 truncated check too, so a truncated-findings halt also leaves the bug trail._
- [x] Ensure no host `node:fs` write bypasses the helper; the helper owns formatting + numbering (ADR 0001 invariant 2).

### Phase 3 — Inject bug reports into the fix prompt (Risk: Low)

**Files:** `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`

- [x] Before the `qaFixAgent.generate(...)` call (Step 8), build `bugBlock` from `openBugReports(...)` and append it to the prompt alongside the existing `answersBlock` (`qa-loop-body-step.ts:506-510`).
- [x] Empty bug set → empty string → prompt byte-identical to today (parity with `answersBlock`).
- [x] Match the qa-fix skill contract: inject only `New`/`Reopened` bugs (`qa-fix SKILL.md:386-387`).

### Phase 4 — Resume Artifact Contract (Risk: Medium)

**Files:** `src/mastra/tools/develop-story/artifacts.ts`, `src/mastra/tools/develop-story/artifact-verification-tool.ts`, `src/mastra/tools/develop-story/artifacts.spec.ts`

- [x] Add `'bug'` to `ArtifactType` and `TYPE_EXT` (`bug → md`); add a `bug: ArtifactSignal` field to `ArtifactReport` and populate it (`bug: signalFor('bug')`) in `verifyArtifacts()`.
- [x] **Required:** add `bug: artifactSignalSchema` to `artifact-verification-tool.ts` `outputSchema.artifacts` (and update the `review/qa/gate/dod` description string). The output schema enumerates the arms explicitly, so without this the `bug` field `verifyArtifacts` returns is stripped by zod at the tool boundary and never reaches the `resumeDetectorAgent` summary (Risk R-3).
- [x] Spec: `verifyArtifacts` reports bug count/latest/files; absence ⇒ `exists:false` (pre-work default). _Also fixed `resume-gate-decision.spec.ts` fixture to include the new required `bug` arm (caught by `tsc --noEmit`)._

**Dependencies:** Phase 2 depends on Phase 1; Phase 3 depends on Phase 1; Phase 4 is independent of 2–3 (can land in parallel). All four land in one PR.

## 7. Files Summary

**Core Implementation:**
1. ✅ `src/mastra/tools/develop-story/bug-report.ts` — NEW pure helper (numbering, upsert, render, enumerate).
2. ✅ `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts` — MODIFY: create-after-gate + inject-before-fix.
3. ✅ `src/mastra/tools/develop-story/artifacts.ts` — MODIFY: add `bug` artifact type (resume contract).
4. ✅ `src/mastra/tools/develop-story/artifact-verification-tool.ts` — MODIFY: add `bug: artifactSignalSchema` to the tool's `outputSchema.artifacts` (and update the `review/qa/gate/dod` description string). **Required, not optional:** the `outputSchema` enumerates the four arms explicitly, so zod strips any unlisted `bug` field returned by `verifyArtifacts` at the tool boundary — without this edit the bug signal never reaches `resumeDetectorAgent` and Risk R-3 (half-wired contract) manifests.

**Tests:**
5. ✅ `src/mastra/tools/develop-story/bug-report.spec.ts` — NEW co-located spec.
6. ✅ `src/mastra/tools/develop-story/artifacts.spec.ts` — MODIFY: cover the `bug` artifact arm.
7. ✅ `src/mastra/workspace/develop-story/*.harness.ts` — VERIFY/ADD: a QA harness exercises bug creation + injection end-to-end. No QA-cycle harness exists today (`file-edit-tools.harness.ts`, `resume-gate.harness.ts`, `resume-run.harness.ts` only), so a focused QA-cycle harness will need to be added (or `resume-run.harness.ts` extended).

**Reference (read-only, not modified):**
8. `src/mastra/tools/develop-story/gate-file.ts` — the pure injectable-I/O pattern template (note: unused by the step itself — see §3).
9. `src/mastra/tools/develop-story/qa-cycle.ts` — numbering-scan template (`cycleRegex` / `qaCycleCount`).
10. `src/mastra/agents/develop-story/qa-gate-output.ts` — `QaGate` / `topIssue` types + `gateFileName`.

**No deletions.**

## 8. Testing Strategy

**Unit tests (`bug-report.spec.ts`, `node --experimental-strip-types`):**
- Numbering: empty dir → first bug is `.bug.1`; populated dir → `max(existing) + 1`; numbers never reused.
- Severity filter: `high` and `medium` create; `low` is skipped; empty `top_issues` writes nothing.
- **Idempotency (the core risk):** the same `top_issue.id` across two cycles updates the existing file (matched by marker) and does **not** allocate a new number; a *different* id allocates the next number.
- Render: marker present + parseable; required fields present; severity→priority/severity mapping correct.
- Enumeration: `openBugReports` returns New/Reopened contents and excludes Closed.
- Command: `npm test` (the repo's `node --experimental-strip-types` runner).

**Integration / harness tests:**
- A QA-cycle harness run with a seeded CONCERNS/FAIL gate (≥1 HIGH/MEDIUM issue) leaves `.bug.N.*.md` files matching the naming canon; a second cycle re-surfacing the same id leaves the count unchanged.
- The `qaFixAgent` prompt for cycle 2 contains the bug-report contents (assert on the captured prompt).
- A resume over the seeded story surfaces the bug artifacts in the resume-detector summary.

**Resume / idempotency tests:**
- Re-running the create step against a story dir that already has the matching bug file is a no-op-equivalent (overwrite-in-place; count stable) — mirrors ADR 0001 invariant 4.

## 9. Success Criteria

**FUNCTIONAL:**
- [x] HIGH/MEDIUM `top_issues[]` produce `story.{epic}.{story}.bug.{n}.{slug}.md` files matching the naming canon; LOW issues do not. _(bug-report.spec + harness IV1)_
- [x] Re-surfacing the same issue id across cycles/resume updates one file — no duplicate bug numbers (ID-keyed upsert). _(spec idempotency + harness IV2/IV3)_
- [x] `qaFixAgent`'s prompt contains the open bug-report contents before the fix runs; with no open bugs the prompt is unchanged. _(harness IV4 — byte-identical empty-bug path)_
- [x] Bug reports appear in the Resume Artifact Contract (`verifyArtifacts` reports a `bug` signal). _(artifacts.spec + harness IV5)_
- [x] No regressions: all existing develop-story specs and harnesses pass unchanged. _(full suite 661/661 pass)_

**PERFORMANCE:**
- [x] No measurable per-cycle latency regression — bug I/O is local fs only; no network/agent call added.
- [x] At most one fs scan + N writes per cycle for N HIGH/MEDIUM issues (no per-cycle re-scan blow-up). _(single `readDir` scan + per-issue writes in `upsertBugReports`)_

**CODE QUALITY:**
- [x] `bug-report.ts` is `@mastra/core`-free and loads under `node --experimental-strip-types` (test-runner constraint).
- [x] `bug-report.spec.ts` co-located, ≥80% of the helper's branches covered. _(15 cases across all four exports)_
- [x] `tsc --noEmit` (or `mastra build`) clean; no new `eslint-disable`. _(tsc exit 0, 0 errors)_
- [x] ADR 0001 honoured: bug I/O is a deterministic step side-effect; no new agent-callable tool.

**MIGRATION:**
- [x] No data migration (additive artifact type; bugs reconstructed from disk).
- [ ] Plan's Status Tracker row for task.3 updated to ✅ Done on merge; Change Log appended. _(done at merge/finalise)_
- [x] Implementation report records the ID-keyed-upsert decision and the lifecycle-scope cut.

## 10. Risk Assessment

**HIGH RISK:**
1. **Duplicate bug files across cycles / resume**
   - Risk: per-cycle re-review and resume re-entry re-emit bugs for the same issue, polluting the story dir.
   - Probability: High (without mitigation — the loop re-runs the gate every cycle).
   - Impact: High (breaks the artifact contract, confuses qa-fix injection).
   - Mitigation: ID-keyed upsert via an embedded `<!-- qa-issue-id: {id} -->` marker; the create call is inside the `!skipToCommit` block so a qa-fix resume does not re-create. Covered by the idempotency spec + the second-cycle harness assertion.
   - Rollback: revert the two step call sites; gate-only behaviour returns (Phase 1 helper is inert if unused).

**MEDIUM RISK:**
2. **Wrong placement in the QA loop re-entry**
   - Risk: creating bugs on the qa-fix *resume* path (`skipToCommit`) double-writes; creating after the exit `return` (Step 5) misses WAIVED-with-issues.
   - Probability: Medium.
   - Impact: Medium (duplicate or missing artifacts).
   - Mitigation: place the create call after Step 3, inside `!skipToCommit`, before the Step 5 exit; assert in the spec/harness; document placement in a comment citing `qa-loop-body-step.ts` step numbers.
   - Rollback: move/remove the single call site.
3. **Resume-contract extension misses a consumer**
   - Risk: adding `bug` to `ArtifactType` without surfacing it in the resume-detector summary leaves the contract half-wired.
   - Probability: Medium.
   - Impact: Medium (resume blind to bugs — the F2 symptom persists for resume).
   - Mitigation: trace `verifyArtifacts → artifactVerificationTool → resumeDetectorAgent summary`; add a spec assertion that the summary includes the bug signal.
   - Rollback: the `bug` arm is additive; reverting `artifacts.ts` restores the prior 4-type report.

**LOW RISK:**
4. **No bug-report template file exists** (`docs/templates/bug-report-template.md` is absent; only the inline SKILL spec).
   - Risk: drift between the helper's embedded template and the documented format.
   - Probability: Low.
   - Impact: Low (cosmetic).
   - Mitigation: embed the SKILL's documented field set in `renderBugReport()`, omitting fields with no gate-issue source (`**Impact**`, `## Reproduction Steps` — a gate `top_issue` carries no reproduction trace); cite the SKILL line in a comment; a future task may externalise the template.
   - Rollback: edit the template string.

## 11. Rollback Plan

**IMMEDIATE ROLLBACK (< 1 hour):**
- Triggers: duplicate/garbled bug files in a real run; qa-fix prompt malformed; any existing develop-story spec/harness regression.
- Steps: (1) revert the two `qa-loop-body-step.ts` call sites (create + inject) → gate-only behaviour restored; (2) leave `bug-report.ts` in place (inert when uncalled). Re-run `npm test`.
- Validation: existing QA-loop specs/harnesses green; no `.bug.*.md` produced.

**PARTIAL ROLLBACK (1–2 hours):**
- When: only the resume-contract extension is faulty.
- Steps: revert `artifacts.ts`/`artifacts.spec.ts` (Phase 4) only; keep create+inject (Phases 1–3). Bug files still produced/consumed; resume reverts to the prior 4-type view.

**FORWARD FIX:**
- When: minor formatting/slug/mapping issues (non-blocking).
- Approach: patch `renderBugReport()` / slug logic forward; no revert needed.

**ROLLBACK TRIGGERS:**
- Critical: duplicate bug numbering in a live run; qa-fix injection breaks the fix pass; spec/harness regression.
- Non-critical: template wording, slug aesthetics, severity-label mapping — fix forward.

---

## Progress Tracking

- [x] Phase 1 — `bug-report.ts` helper + spec
- [x] Phase 2 — create-after-gate wiring
- [x] Phase 3 — inject-before-fix wiring
- [x] Phase 4 — resume artifact contract
- [x] All success criteria met (except merge-time Status Tracker row)
- [ ] QA review (`/qa-task`) — gate PASS
- [ ] DoD accepted (`/finalise`)

## Implementation Record

**Completed:** 2026-06-13 — develop-task pipeline run 1 (branch `feature/task.3.qa-bug-report-artifacts`).

**Implementation summary:** All four phases landed in one change set, additive only.

1. **Phase 1** — `src/mastra/tools/develop-story/bug-report.ts` (NEW): pure, `@mastra/core`-free helper mirroring `gate-file.ts` (injectable `DirReader`/`FileWriter`/`FileReader`/`Now`; imports the `QaGate` *type* with a `.ts` extension for the strip-types runner). Exports `bugCycleCount`, `renderBugReport`, `upsertBugReports`, `openBugReports`. ID-keyed idempotency via an embedded `<!-- qa-issue-id: {id} -->` marker; HIGH/MEDIUM only; scan-based numbering (never reused).
2. **Phase 2** — `qa-loop-body-step.ts`: `upsertBugReports({ storyDirAbs, epic: epicId, story: storyId, issues: gate.top_issues })` called at the **top of the `!skipToCommit` block**, before the Step 4 truncated and Step 5 exit returns, so a WAIVED-with-issues exit *or* a truncated halt still leaves the bug trail; a qa-fix resume (jumps to commit) never re-creates.
3. **Phase 3** — `qa-loop-body-step.ts`: `bugBlock` from `openBugReports(...)` appended to the `qaFixAgent` prompt after `answersBlock`; empty open-bug set ⇒ `''` ⇒ prompt byte-identical to HEAD.
4. **Phase 4** — `artifacts.ts` + `artifact-verification-tool.ts`: `bug` added to `ArtifactType`/`TYPE_EXT`/`ArtifactReport`/`verifyArtifacts`, and to the tool `outputSchema.artifacts` + description (so zod does not strip it at the tool boundary).

**Key decisions:**
- **ID-keyed upsert** (not cycle-keyed) chosen to satisfy ADR 0001 invariant 4 — re-review/resume re-entry updates one file per issue id rather than duplicating.
- **Bug status lifecycle (close/reopen) deliberately out of scope** — bugs are written `🆕 New`; closing is a clean follow-up (user-confirmed scope cut). `openBugReports` already filters on `New`/`Reopened` so the consumer side is forward-compatible.
- **Required `bug` arm of the tool output schema** — without it the `bug` signal would be stripped by zod and never reach `resumeDetectorAgent` (Risk R-3); now wired.
- **Type-only regression** — adding `bug` as a required `ArtifactReport` field surfaced a fixture in `resume-gate-decision.spec.ts` (caught by `tsc --noEmit`, invisible to the strip-types runtime runner); fixed with `bug: sig(null)`.

**Testing results:**
- `bug-report.spec.ts` (NEW): 11 cases — numbering, severity filter, render/marker/mapping, idempotent re-surface, open-bug enumeration.
- `artifacts.spec.ts` (MODIFIED): +2 cases — `bug` count/latest/files and absent-default.
- `bug-report.harness.ts` (NEW, `src/mastra/workspace/develop-story/`): IV1–IV5 against real fs, offline — create / idempotent re-cycle / new-number / prompt injection (+ Closed exclusion + HEAD-identical empty path) / resume `verifyArtifacts`.
- Full suite: **661/661 pass**, **`tsc --noEmit` exit 0 / 0 errors**.

**Files changed:**
- NEW: `src/mastra/tools/develop-story/bug-report.ts`, `src/mastra/tools/develop-story/bug-report.spec.ts`, `src/mastra/workspace/develop-story/bug-report.harness.ts`
- MODIFIED: `src/mastra/workflows/develop-story/steps/qa-loop-body-step.ts`, `src/mastra/tools/develop-story/artifacts.ts`, `src/mastra/tools/develop-story/artifact-verification-tool.ts`, `src/mastra/tools/develop-story/artifacts.spec.ts`, `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts`

## Change Log

| Date | Change |
|------|--------|
| 2026-06-13 | Implemented Phases 1–4 + QA-cycle harness; 661/661 specs pass, tsc clean. Status → ready-for-review. |

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary
**QA Report**: `task.3.qa.1.qa-bug-report-artifacts.md` · **Gate File**: `task.3.gate.1.qa-bug-report-artifacts.yml`
**Gate Status**: ✅ PASS · **Quality Score**: 95/100

All Definition of Done criteria have been verified:

✅ **Success Criteria:** 13/13 covered (traceability matrix; 0 gaps)
✅ **Unit Tests:** `bug-report.spec.ts` (11 cases) + `artifacts.spec.ts` (+2 cases); full suite 661/661 pass
✅ **Integration:** `bug-report.harness.ts` IV1–IV5 pass (real fs, offline)
✅ **Type Check:** `tsc --noEmit` clean (exit 0, 0 errors)
✅ **PR Review:** PR #154 → develop (commit 372ad07)
✅ **Security:** ✅ PASS — local fs only; escaped regex; no secrets/crypto/auth surface
✅ **Performance:** ✅ PASS — one fs scan + N writes per cycle; empty-bug path byte-identical to HEAD
✅ **Reliability:** ✅ PASS — ID-keyed idempotent upsert; documented rollback
✅ **Maintainability:** ✅ PASS — mirrors gate-file.ts; co-located spec + harness; ADR 0001 honoured
⚠️ **Compliance:** N/A — internal pipeline tooling (no GDPR/PCI/WCAG surface)

**Detailed Verification Log:** See `task.3.dod.1.qa-bug-report-artifacts.md` for complete evidence.

**Task marked as ACCEPTED on:** 2026-06-13

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-13
**Quality Score**: 95/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.3.qa.1.qa-bug-report-artifacts.md](./task.3.qa.1.qa-bug-report-artifacts.md)
- **Gate File**: [task.3.gate.1.qa-bug-report-artifacts.yml](./task.3.gate.1.qa-bug-report-artifacts.yml)

### Test Coverage Summary
- **Tests Executed**: 661 (661/661 pass); `tsc --noEmit` clean; harness IV1–IV5 pass
- **Phases Verified**: 4/4
- **Critical Issues**: 0 (HIGH 0, MEDIUM 0, LOW 3 — observations only)
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Additive, fully traced (13/13 success criteria), regression-free. Deployment APPROVED.

## QA Artifacts (created by QA)

- QA report: `task.3.qa.1.qa-bug-report-artifacts.md`
- Bug reports: none (no HIGH/MEDIUM issues found)
- Quality gate: `task.3.gate.1.qa-bug-report-artifacts.yml`

## Next Steps

This skill produced documentation only. To implement, invoke **`/develop-task docs/tasks/task.3.qa-bug-report-artifacts/task.3.qa-bug-report-artifacts.md`** as a separate step (the plan recommends running task.2 first so end-to-end runs exercise this — task.2 is ✅ Done).
