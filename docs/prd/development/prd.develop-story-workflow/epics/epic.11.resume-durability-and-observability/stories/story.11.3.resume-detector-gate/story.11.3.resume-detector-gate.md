---
epic: epic.11.resume-durability-and-observability
epic_number: 11
story_number: 3
title: "Resume-detector + artifact re-verification gate"
status: "accepted"
priority: "High"
completed_date: 2026-06-10
pr_number: 120
prd_source: "docs/prd/development/prd.develop-story-workflow/prd.develop-story-workflow.md (relative Story 6.3)"
story_type: "backend / Mastra workflow"
risk_level: "high"
estimated_effort_hours: 16
created: 2026-06-10
updated: 2026-06-10
dependencies:
  - "story.11.1.snapshot-persistence — the persisted snapshot (WorkflowRunState + state) the gate restores completed-stage outputs from via getStepResult (R3-26)"
  - "story.11.2.suspend-resume-round-trip — the working round-trip this gate runs on top of; the resume-detector gate runs after re-entry, before any stage re-executes"
  - "epic.6.workspace-provisioning-multi-repo-isolation — the re-materialize gate (rematerialize-gate-step.ts, Story 6.5/FR12a) that MUST run before the resume-detector so re-verification reads a present clone"
  - "epic.9.functional-agents — the existing resumeDetectorAgent (resume-detector-agent.ts, Story 9.7), a pure reasoning node whose HALT contract is enforced by the calling step this story builds"
  - "epic.7.deterministic-tool-layer — the read-only artifactVerificationTool / verifyArtifacts + readStoryStatus reconstruction tools used to re-verify the Resume Artifact Contract; the commit/push tool (Story 7.2) whose throw-on-empty drives the commit-stage re-entry idempotency"
  - "epic.8.tracker-integration-adapter — the idempotent, single-owned tracker side-effects (marker-keyed upsert / target-state no-op) that converge on re-entry rather than re-firing (ADR 0001 §4)"
  - "epic.10.control-flow-and-loops — the registered developStoryWorkflow spine (develop-story-workflow.ts) the gate is inserted into; the loop bodies whose artifact-driven idempotency realises the per-stage skip"
  - "epic.12.workflow-foundation-and-state-model — developStoryStateSchema (state.ts), extended additively with the resume-gate fields"
github_issue: 116
---

# Story 11.3: Resume-detector + artifact re-verification gate

| Field | Value |
|-------|-------|
| GitHub Issue | [#116](https://github.com/Gamaroff/syntact/issues/116) |
| Parent Epic | [#47](https://github.com/Gamaroff/syntact/issues/47) |

## Status

Accepted

**Review**: ✅ Critical/Important recommendations implemented 2026-06-10 — see `story.11.3.review.1.resume-detector-gate.md` (no critical/important issues found; 1 optional fallback note applied).

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

### QA Report Summary

- **QA Report**: [story.11.3.qa.1.resume-detector-gate.md](./story.11.3.qa.1.resume-detector-gate.md)
- **Gate File**: [story.11.3.gate.1.resume-detector-gate.yml](./story.11.3.gate.1.resume-detector-gate.yml)
- **Gate Status**: ✅ PASS — Quality Score 100/100

All Definition of Done criteria verified:

✅ **Acceptance Criteria**: 7/7 implemented (AC1–2, AC5–7 full unit coverage; AC3/AC4 logic present + `tsc`-verified, harness IV deferred to live driver)
✅ **Tests**: 504/504 `node:test` (9 new decision specs + 5 new commit re-entry specs); `tsc --noEmit` exit 0; `mastra build` successful
✅ **PR**: #120 open against the epic branch, QA-passed
✅ **Documentation**: Dev Agent Record, File List, Change Log complete; thorough JSDoc on new code
✅ **Security**: NFR8 honoured — read-only artifact access, credentials scrubbed from push errors, no secrets in state/logs
✅ **Compliance**: N/A — internal workflow library (no PII/auth/payments/GDPR/accessibility surface)

**Story marked as ACCEPTED on:** 2026-06-10

**Detailed Verification Log:** See [story.11.3.dod.1.resume-detector-gate.md](./story.11.3.dod.1.resume-detector-gate.md) for complete verification evidence.

## Story

**As a** workflow author,
**I want** a resumed run to recommend its resume stage, re-verify completed-stage artifacts, and HALT on
unresolved blockers before any stage re-runs,
**so that** resume is idempotent and never silently re-executes or skips work it should not.

## Acceptance Criteria

1. **Given** a re-materialized clone (Story 6.5, global Epic 6) and a persisted snapshot (Story 11.1),
   **when** the resume-detector runs **after** the re-materialize gate (FR12a), **then** it recommends a
   stage and emits `blockingIssues[]` — **a non-empty list HALTs the resume for manual resolution (FR13)
   before any stage runs**.
2. **And** otherwise (empty `blockingIssues[]`) a **deterministic gate** re-verifies completed-stage
   artifacts **in the re-materialized clone** against the **Resume Artifact Contract** before skipping;
   stage-2's proof is the `Ready for Development` status promotion, confirmed by the co-located
   `story.{epic}.{story}.review.{n}.{name}.md` report (R2-1/FR5). A **missing** artifact re-runs that
   **idempotent** stage.
3. **And** a **preserved halt snapshot** (D2/FR26, `on-halt` gate unset) is recognized as a halted run and
   offered as **resume-from-halt-step vs start-fresh** (a port of the skill's `last-halt.json`).
4. **And** it emits `deltasSincePause[]` — artifacts edited since their owning stage completed — surfaced
   to the operator/report **before** any completed stage is skipped (R3-15). A non-empty
   `deltasSincePause[]` with empty `blockingIssues[]` is a **warning only**, not a HALT.
5. **And** a **failed proof for a stage earlier than the recommended resume stage** is a **blocking HALT**,
   not a silent re-run (R3-16).
6. **And** completed-stage analysis-agent outputs are **restored from the persisted snapshot
   (`getStepResult`), never re-dispatched** (R3-26).
7. **And** the **commit/push stage is idempotent on re-entry** (ADR 0001): because the deterministic
   commit tool (global Story 7.2) intentionally **throws** `No staged changes to commit` on empty staging,
   the **stage** — not the tool — owns re-entry, so a stage re-entered after its commit already landed
   **detects committed-but-unpushed → pushes** (closing the crash-between-commit-and-push window) and
   **committed-and-pushed → no-ops**, rather than surfacing the empty-staging throw as a failure; likewise
   every tracker side-effect on re-entry converges via the Epic 8 adapter's idempotency rather than
   re-firing.

**Integration Verification (from epic):**

- IV1: **deleting a stage artifact forces its re-run** on resume.
- IV2: a **HALTed-then-reinvoked run offers resume-from-halt-step**.
- IV3: an **externally-edited completed-stage artifact is surfaced as a delta before skip**.
- IV4: a run **killed between commit and push resumes to push the existing commit (not throw)**, and a run
  **killed after a completed commit+push resumes to a no-op** (ADR 0001).
- IV5: existing workflows unaffected (`weatherAgent` + `weather-tool` + scorers + composition load/run).
- IV6: `tsc --noEmit` clean.

## Tasks / Subtasks

> Detailed implementation guide: [story.11.3.plan.resume-detector-gate.md](story.11.3.plan.resume-detector-gate.md)

- [x] **Task 1: Settle the resume-gate placement + HALT mechanics against `@mastra/core 1.38.0` (AC: 1, 5)**
  - [x] Confirm **where the resume-detector gate sits in the spine.** It must run **after** the
        re-materialize gate (FR12a — re-verify against a present clone) and **after** Phase 0 resolve
        (`resolveStoryStep` / `detectLiteModeStep`) because re-verification needs `resolvedStoryFile` +
        `epicId`/`storyId` to locate co-located artifacts, but **before** Stage 1 (`createBranchStep`)
        so it gates the stages [Source: develop-story-workflow.ts:82-90 — gate is step 1, Phase 0 ends at `detectLiteModeStep`; artifact-verification-tool.ts:18-21 — needs `epic`/`story`/`storyDir`]
  - [x] Establish **how a non-empty `blockingIssues[]` HALTs** before any stage runs. The existing
        `rematerializeGateStep` already returns a blocking variant `{ ok: false, blockingIssues }` "for
        the assembled workflow to convert into a HALT (R3-14)" but the **current linear spine `.then()`s
        it without converting** — so this story owns wiring the terminal-HALT path for the resume-gate's
        (and, by composition, the re-materialize gate's) blocking output. Decide the mechanism against the
        verified engine: **(A)** set `state.terminalReason = 'halt'` and route a blocking variant through a
        `.branch` to a terminal halt step that surfaces `blockingIssues[]` (no stage runs); or **(B)** a
        native `suspend(payload)` that pauses for manual resolution (the same preserved-snapshot the Epic
        13 `on-halt` gate later suspends on). Either way `terminalReason = 'halt'` ⇒ cleanup **preserves**
        the snapshot (D2), keeping it resumable [Source: rematerialize-gate-step.ts:34-37 (R3-14 blocking variant); cleanup.ts:27-37 (`halt`/absent → preserve); develop-story-workflow.ts:82,100-103 (`.branch` precedent); state.ts:32-39 (`terminalReason`)]
  - [x] Confirm the **snapshot step-result read API** (`getStepResult` / equivalent) on the installed
        version so Task 5 can restore completed analysis outputs rather than re-dispatch (R3-26) — verify
        against the lockfile typings, do not assume [Source: prd FR13/R3-26 — "restored from the persisted snapshot (`getStepResult`)"; tech-stack.md:26-27]
    - [x] **Fallback if `getStepResult` is not a usable per-step read on `run.resume()`:** read completed-stage
          step results directly off the deserialized `WorkflowRunState` snapshot instead, so AC6 (Task 5)
          is not blocked by an API-shape surprise on `@mastra/core 1.38.0`. Record whichever path the engine
          supports in the Dev Agent Record.
  - [x] Record the settled placement + HALT mechanism in the Dev Agent Record — this is the
        **load-bearing decision** the rest of the story builds on (mirrors Story 11.2's Task-1 contract)

- [x] **Task 2: Build the resume-detector calling gate around the existing agent (AC: 1, 4)**
  - [x] Create `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` — a deterministic
        `createStep` that **assembles the completed-stage artifact summary + a frontmatter snapshot**
        (from `verifyArtifacts` + `readStoryStatus`, rooted at the re-materialized clone via the FR21
        `repoRoot(requestContext)` seam) and injects it as the agent's message content, then calls
        `resumeDetectorAgent.generate(messages, { requestContext, structuredOutput: { schema: resumeDetectorOutputSchema, jsonPromptInjection: true } })` and reads `result.object` [Source: resume-detector-agent.ts:23-36,43-47 — the agent reads NO files and runs NO tools, the calling step injects the summary; qa-loop-body-step.ts:227-234 — the `.generate(...) + structuredOutput` calling precedent]
  - [x] **Build the gate around the agent, NOT the agent itself** — `resumeDetectorAgent` is a finished
        pure reasoning node (Story 9.7); this story adds the calling step that enforces its HALT contract
        [Source: epic.11 §Existing System Context — "Story 11.3 builds the calling gate/step around this existing agent, not the agent itself"; resume-detector-agent.ts:18-21]
  - [x] **Short-circuit on a fresh run.** The gate is a linear step, so it also executes on a brand-new run
        where there is nothing to resume — it MUST detect "this is a fresh run, not a resume" (e.g. no
        completed-stage artifacts present / no prior snapshot for this `runId`) and **no-op to "continue at
        stage 0"** without calling the agent, avoiding a wasted model call and any spurious skip/HALT on a
        run that has done no work yet [Source: prd FR13 — the detector applies "On resume"; develop-story-workflow.ts:82-90 — linear spine runs every step every run]
  - [x] **Enforce the HALT contract in the step (FR13):** non-empty `blockingIssues[]` ⇒ HALT via the
        Task-1 mechanism; empty ⇒ proceed. Write the agent's `recommendedStage` + `deltasSincePause[]` to
        state (additive fields) for the downstream skip decision and the audit report [Source: resume-detector-agent.ts:18-21,57-68; analysis-outputs.ts:124-135 — `resumeDetectorOutputSchema`]
  - [x] **Surface `deltasSincePause[]` before any skip (R3-15):** append the changed-artifact paths to the
        report (`reportPath`) / operator output. A non-empty delta with empty blockers is a **warning**,
        not a HALT [Source: resume-detector-agent.ts:60-61; prd FR13 (R3-15)]

- [x] **Task 3: Deterministic Resume Artifact Contract re-verification in the clone (AC: 2, 5)**
  - [x] Implement the per-stage proof-of-completion check **against the re-materialized clone** using the
        existing read-only tools: `verifyArtifacts({ storyDirAbs, epic, story })` for the
        `review`/`qa`/`gate`/`dod` artifacts and `readStoryStatus({ storyFileAbs }).canonicalStatus` for the
        status-promotion proofs (stage 2 = `ready-for-development`, stage 3 = `ready-for-review`, stage 7 =
        `accepted`) [Source: artifacts.ts:55-84 (`verifyArtifacts`); story-status.ts:61-91 (`readStoryStatus`/`canonicalStatus`); prd §Resume Artifact Contract table]
  - [x] Extract a **pure decision helper** (e.g. `resume-gate-decision.ts`) mapping the artifact/status
        signals → per-stage `{ verified: boolean }` against the Resume Artifact Contract, plus the two
        gate verdicts: (a) **missing artifact for a stage ≥ recommendedStage ⇒ re-run** that idempotent
        stage; (b) **failed proof for a stage EARLIER than `recommendedStage` ⇒ blocking HALT (R3-16)**,
        not a silent re-run. Co-locate `resume-gate-decision.spec.ts` (pure, strip-types-safe) [Source: prd FR13 (R3-16); §Resume Artifact Contract; project memory — test-runner-strip-types-constraints]
  - [x] **Reconstruct the QA-cycle count from artifact `{num}`, never from a stored counter** — the
        highest `{num}` in `.qa.{num}`/`.gate.{num}` names (already returned as `latestNum` by
        `verifyArtifacts`) is the resumed cycle, per CR6 / ADR 0001 §3 [Source: artifacts.ts:71-76 (`latestNum`); prd §Resume Artifact Contract — "QA-cycle count is not stored separately"; ADR 0001 §3]
  - [x] The per-stage skip itself is realised by each stage's **existing artifact-driven idempotency**
        (review-skip-check reads status, the develop/QA loop bodies read checkbox/gate state) — the gate
        sets the signals; it does not re-implement each stage's skip [Source: develop-story-workflow.ts:91,101-102,116,125; review-skip-check-step / loop bodies]

- [x] **Task 4: Recognize the preserved-halt snapshot → resume-from-halt-step vs start-fresh (AC: 3)**
  - [x] Detect a **preserved halt snapshot** — `state.terminalReason === 'halt'` (the disposition that
        `classifyCleanup` preserved, D2) with the `on-halt` approval gate **unset** — and treat it as a
        halted run, offering **resume-from-halt-step** (re-enter at the halted stage) **vs start-fresh** (a
        port of the skill's `last-halt.json`) [Source: cleanup.ts:23-37 (`halt`/absent → preserve); state.ts:32-39 (`terminalReason`); epic.11 §Story Flow — the same snapshot Epic 13's `on-halt` gate later suspends on; prd FR26/D2]
  - [x] Keep the **operator-facing choice surface minimal and verification-scoped** — the full supervised
        `on-halt` approval UX belongs to Epic 13; this story recognizes the preserved-halt snapshot and
        exposes the two options (e.g. via the resume entrypoint / a `resumeData` discriminator), not a new
        approval framework [Source: epic.11 §Story Flow — Epic 13 owns the `on-halt` gate]

- [x] **Task 5: Restore completed-stage analysis outputs from the snapshot — never re-dispatch (AC: 6)**
  - [x] On resume, read completed-stage analysis-agent outputs from the persisted snapshot via the
        Task-1-verified `getStepResult` API rather than re-invoking the agents — the snapshot is the
        replacement for the legacy skill's `.summaries` replay (R3-26) [Source: prd FR13/R3-26; analysis-outputs.ts — the seven analysis schemas whose outputs ride the snapshot]
  - [x] Confirm no completed analysis agent (surface-map, loop-audit, test-triage, traceability-mapper,
        tracker-poll, resume-detector, pr-body-summariser) is re-dispatched for a stage the gate verified
        complete [Source: resume-detector-agent.ts (pure node); ADR 0001 §3 — reconstruct from ground truth]

- [x] **Task 6: Make the commit stage idempotent on re-entry (AC: 7, IV4)**
  - [x] In `commit-step.ts` (Stage 8), wrap the deterministic commit/push so a **re-entered** stage
        converges instead of throwing: **committed-but-unpushed → push the existing `HEAD`** (close the
        crash-between-commit-and-push window); **committed-and-pushed → no-op** (return the existing hash);
        only **uncommitted changes → the normal `stageChanges` → `commitAndPush`** path. Do **not** let the
        tool's `No staged changes to commit` throw surface as a stage failure on re-entry [Source: commit-step.ts:49-65; commit.ts:100-122 (`commitAndPush` throws on empty staging — AC6); ADR 0001 §4 (commit/push)]
  - [x] Add the supporting git reads as **injectable, relative-import-free helpers** in `commit.ts`
        (mirroring `commitAndPush`'s injected `GitRunner`): an "ahead-of-remote / unpushed-commit" check
        (`git rev-list @{u}..HEAD` or `git status -sb`) and a "has-uncommitted-changes" check — co-locate
        `*.spec.ts` for the pure branch logic [Source: commit.ts:19-26 (`GitRunner` injection pattern); commit.spec.ts; project memory — test-runner-strip-types-constraints]
  - [x] Confirm **tracker side-effects converge on re-entry** via the Epic 8 adapter's idempotency
        (`closeIssueHook` is already non-blocking; the adapter's status-transition/board-move are no-ops
        when already in the target state) — assert, do not re-implement [Source: commit-step.ts:61-62 (`closeIssueHook`); ADR 0001 §4 — tracker comments/transitions/board-moves idempotent]

- [x] **Task 7: Wire the gate into the spine + extend state additively (AC: all)**
  - [x] Extend `developStoryStateSchema` **additively** with the resume-gate fields (e.g.
        `recommendedStage?: number`, `deltasSincePause?: string[]`, `resumeChoice?: 'from-halt' | 'fresh'`)
        — `.describe()`'d, optional, never removing/altering existing fields [Source: state.ts:6-169 — additive-only convention; coding-standards.md §Schemas]
  - [x] Insert `resumeDetectorGateStep` after `detectLiteModeStep` and before `createBranchStep`, wiring
        the Task-1 HALT path; use `asLinkedStep` if the step is state-driven (reads `state`, ignores
        `inputData`) to satisfy the `.then`/`.branch` input-link constraint [Source: develop-story-workflow.ts:55-73 (`asLinkedStep`), 88-90, 100-103]
  - [x] **Merge, never replace** any `options` field — the workflow takes a single `{ onFinish, onError }`
        bag from `createCleanupHooks()` [Source: develop-story-workflow.ts:47,80]

- [x] **Task 8: Regression + type-check gates (AC: all, IV5, IV6)**
  - [x] `npx tsc --noEmit` → exit 0 (IV6)
  - [x] `npm run build` (`mastra build`) → "Build successful…" (composition still loads)
  - [x] `npm test` — run the new pure `*.spec.ts` (resume-gate decision + commit-stage branch logic);
        `@mastra/core`-importing step/workflow files are `tsc`-verified, not `node:test`-verified [Source: project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8]
  - [x] Confirm existing `weatherAgent` invocation still works (Studio or the README headless `curl`) — IV5

## Dev Notes

### Previous Story Insights

From **Story 11.1 (Snapshot persistence)** and **Story 11.2 (suspend/resume round-trip)** — directly
load-bearing for this gate:

- Snapshots persist via the registered `MastraCompositeStore` LibSQL `default` (the serialised
  `WorkflowRunState` carries step results + the workflow `state` = `developStoryStateSchema`). This story
  **reads** completed-stage step results from that snapshot (`getStepResult`, R3-26) — it does not change
  persistence [Source: story.11.1 Dev Notes §Architecture & Mechanism; src/mastra/index.ts:57-68].
- On `run.resume()` the engine re-enters at the suspended step; the **`rematerializeGateStep` (step 1)
  reconstructs `workingDir`/`sandbox` first (FR12a)** — Story 11.2 settled the warm/cold composition. The
  resume-detector gate therefore **always reads a present clone** and uses the FR21
  `repoRoot(requestContext)` seam, never `process.cwd()` [Source: story.11.2 Dev Notes §Architecture; rematerialize-gate-step.ts:55-89; artifact-verification-tool.ts:32-36].
- **Secrets are never snapshotted (NFR8):** only `credentialsRef` is in `state`; resolved tokens live on
  `requestContext`, re-resolved on resume. This gate reads artifacts (read-only) and must not write any
  secret to state/logs [Source: story.11.1/11.2 Dev Notes; rematerialize-gate-step.ts:88].
- The workflow passes a **single `options` bag** `{ onFinish, onError }`. Any new `options` field must be
  **merged**, never replace the cleanup hooks [Source: develop-story-workflow.ts:47,80].
- Story 11.2 left the **real suspend sites** (resume-detector HALT, Epic 13 `on-halt` gate) to **this
  story and Epic 13** — 11.2 used a verification-scoped trigger. **This story owns the resume-detector
  HALT.** [Source: story.11.2 Tasks 3 + §Technical Constraints].

### Architecture & Mechanism (how the resume-detector gate works)

**The agent already exists — this story builds its calling gate.** `resumeDetectorAgent` is a finished
**pure reasoning node** (Story 9.7): no tools, no file access — it reasons over a completed-stage artifact
summary + a frontmatter snapshot **injected by the calling step**, and returns a
`resumeDetectorOutputSchema` object (`recommendedStage`, `blockingIssues[]`, `deltasSincePause[]`) read via
`result.object`. Its **HALT contract is explicitly "enforced by the calling step, not the agent"** — that
calling step is this story's deliverable [Source: resume-detector-agent.ts:8-37,43-74; analysis-outputs.ts:124-137].

**The gate's deterministic responsibilities (ADR 0001 — consequential decisions live in step code):**

1. **Assemble the summary** the agent needs: run `verifyArtifacts` (review/qa/gate/dod existence + counts +
   `latestNum`) and `readStoryStatus` (canonical status) against the re-materialized clone, plus a
   frontmatter snapshot; inject as the agent's message content [Source: artifacts.ts:55-84; story-status.ts:61-91; resume-detector-agent.ts:43-47].
2. **Enforce FR13:** non-empty `blockingIssues[]` ⇒ HALT before any stage runs (Task-1 mechanism); set
   `state.terminalReason = 'halt'` so cleanup **preserves** the snapshot (D2) [Source: cleanup.ts:27-37; resume-detector-agent.ts:18-21].
3. **Re-verify the Resume Artifact Contract in the clone (FR12a):** a stage marked complete is skipped
   **only** if its proof-of-completion artifact exists in the re-materialized clone; a **missing** proof
   for a stage ≥ `recommendedStage` re-runs that idempotent stage; a **failed proof for a stage EARLIER
   than `recommendedStage` is a blocking HALT (R3-16)**, not a silent re-run [Source: prd §Resume Artifact Contract table + FR13].
4. **Surface `deltasSincePause[]` before any skip (R3-15)** — warning only, not a HALT.
5. **Restore completed analysis outputs from the snapshot (`getStepResult`), never re-dispatch (R3-26).**
6. **Recognize the preserved-halt snapshot (D2/FR26)** and offer resume-from-halt-step vs start-fresh.

**Resume Artifact Contract (the per-stage proof-of-completion re-verified before skip)** — verbatim from
the PRD; the gate checks each ✅ stage against the row below **in the re-materialized clone**
[Source: prd §Integration Approach → Resume Artifact Contract]:

| Stage | Proof-of-completion artifact (re-verified before skip) |
| --- | --- |
| 1. create-branch | The story branch exists in git (`feature/story.{epic}.{story}.{name}`); the parent epic branch exists |
| 2. review-story | The story `Status:` reads **`Ready for Development`** (orchestrated validate-and-apply promotes on a GO), confirmed by the co-located `story.{epic}.{story}.review.{num}.{name}.md` report (or a logged skip) |
| 3. develop | The story `Status:` reads `Ready for Review` (all tasks/checkboxes complete) |
| 4. create-pr | The PR is open (or merged) and targets the epic branch |
| 5–6. qa loop | **Both** `story.{epic}.{story}.qa.{num}.…md` **and** `story.{epic}.{story}.gate.{num}.…yml` exist **and** a QA comment was posted to the PR |
| 7. finalise | **All three**: `story.{epic}.{story}.dod.{num}.…md` exists **and** story `status:` reads `accepted` **and** an acceptance comment was posted to the PR (plus tracker `CLOSED`/`Done`, board `Done`, R3-4) |
| 8. commit | The final commit (including the finalised report) exists and is pushed to `origin` |

> The **QA-cycle count is reconstructed** from the highest `{num}` in `.qa.{num}`/`.gate.{num}` names
> (`verifyArtifacts().latestNum`), not stored separately — an `origin`-recovered run resumes the QA loop at
> the correct cycle [Source: prd §Resume Artifact Contract; artifacts.ts:71-76; ADR 0001 §3].

**Commit-stage re-entry idempotency (ADR 0001 §4) — the crash-between-commit-and-push window:** the
deterministic `commitAndPush` **throws `No staged changes to commit`** when staging is empty (its AC6), so
the **stage** owns re-entry: detect *committed-but-unpushed → push the existing HEAD*; *committed-and-pushed
→ no-op*; only *uncommitted changes → stage + commit + push*. The same pattern applies to `create-pr-step`'s
push if re-entered, though the QA loop's commit already runs inside a bounded `.dountil` [Source: commit.ts:100-122; commit-step.ts:49-65; create-pr-step.ts:68-73; ADR 0001 §4].

### Flow — resume-detector gate decision (FR13 / R3-15 / R3-16 / D2)

```yaml
title: Story 11.3 — Resume-detector + artifact re-verification gate
type: flowchart
assumptions: >
  On resume the re-materialize gate (Epic 6, FR12a) has already rebuilt workingDir from origin, so the
  resume-detector gate always re-verifies against a present clone. The gate assembles the artifact
  summary, runs the pure-reasoning resumeDetectorAgent, and ENFORCES its HALT contract deterministically:
  a non-empty blockingIssues[] HALTs before any stage runs (FR13); a failed proof for a stage earlier than
  the recommended resume stage is also a HALT (R3-16); deltasSincePause[] is surfaced as a warning before
  any skip (R3-15); completed analysis outputs are restored from the snapshot, never re-dispatched (R3-26);
  a terminalReason='halt' snapshot is preserved (D2) and offered as resume-from-halt-step vs start-fresh.
```

```mermaid
flowchart TD
    Start(["resume → re-materialize gate ran (FR12a)"]) --> Halt{"preserved halt snapshot?<br/>(terminalReason='halt', on-halt unset)"}
    Halt -- yes --> Offer["offer resume-from-halt-step<br/>vs start-fresh (D2/FR26)"]
    Halt -- no --> Assemble
    Offer --> Assemble["assemble summary:<br/>verifyArtifacts + readStoryStatus (in clone)"]
    Assemble --> Agent["resumeDetectorAgent.generate()<br/>→ recommendedStage, blockingIssues[], deltasSincePause[]"]
    Agent --> Block{"blockingIssues[]<br/>non-empty?"}
    Block -- yes --> HALT["set terminalReason='halt'<br/>→ HALT (snapshot preserved), no stage runs (FR13)"]
    Block -- no --> Reverify["re-verify Resume Artifact Contract<br/>per completed stage, in clone"]
    Reverify --> Earlier{"failed proof for a stage<br/>EARLIER than recommendedStage?"}
    Earlier -- yes --> HALT
    Earlier -- no --> Deltas["surface deltasSincePause[]<br/>to report (warning, R3-15)"]
    Deltas --> Restore["restore completed analysis outputs<br/>from snapshot (getStepResult, R3-26)"]
    Restore --> Skip["skip verified stages /<br/>re-run missing-artifact stages"]
    Skip --> Continue(["continue from recommendedStage<br/>(commit stage idempotent on re-entry, ADR 0001)"])
```

**Architectural assumptions:** the diagram reflects HALT mechanism (A) (deterministic `terminalReason='halt'`
+ a terminal-halt branch) as the expected resolution of Task 1; if the verified engine favours a native
`suspend()` (mechanism B), the "HALT" node becomes a `suspend(payload)` on the same preserved snapshot —
the operator-visible contract (no stage runs past an unresolved blocker; the snapshot stays resumable) is
identical either way.

### Data Models

- **No new workflow-state entity — additive fields only.** Extend `developStoryStateSchema` with optional,
  `.describe()`'d resume-gate fields: `recommendedStage?: number` (0-based ordinal the agent recommends),
  `deltasSincePause?: string[]` (changed-artifact paths surfaced to the report), and a
  `resumeChoice?: 'from-halt' | 'fresh'` discriminator for the preserved-halt offer. Never remove/alter
  existing fields [Source: state.ts:6-169 — additive-only convention; coding-standards.md §Schemas].
- The agent's output is the existing `resumeDetectorOutputSchema` (`recommendedStage: int`,
  `blockingIssues: string[]`, `deltasSincePause: string[]`) — unchanged by this story [Source: analysis-outputs.ts:124-137].
- The artifact signals come from the existing `ArtifactReport` (`{ review, qa, gate, dod }`, each
  `{ exists, count, latestNum, files }`) and `StatusResult` (`{ status, source, canonicalStatus }`) —
  reused, not redefined [Source: artifacts.ts:41-53; story-status.ts:17-27].

### File Locations

- **New gate step:** `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` (the calling
  gate around `resumeDetectorAgent`) [Source: source-tree.md §Where things go; develop-story-workflow.ts step-file convention].
- **New pure decision helper (+ spec):** `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts`
  + `resume-gate-decision.spec.ts` (Resume Artifact Contract → per-stage verdict; R3-16 earlier-stage HALT
  predicate) — pure, `@mastra/core`-free, strip-types-safe [Source: coding-standards.md; project memory — test-runner-strip-types-constraints].
- **Commit-stage idempotency:** `src/mastra/workflows/develop-story/steps/commit-step.ts` (re-entry branch)
  + injectable git-read helpers in `src/mastra/tools/develop-story/commit.ts` (+ `commit.spec.ts` additions)
  [Source: commit-step.ts:34-66; commit.ts:19-26,100-122].
- **Spine wiring + state:** `src/mastra/workflows/develop-story/develop-story-workflow.ts` (insert the gate
  after `detectLiteModeStep`, wire the HALT branch) and `src/mastra/workflows/develop-story/state.ts`
  (additive fields) [Source: develop-story-workflow.ts:82-128; state.ts].
- **Reused read-only tools (no change):** `artifact-verification-tool.ts` / `artifacts.ts`,
  `story-status.ts` [Source: artifact-verification-tool.ts; artifacts.ts; story-status.ts].
- **The existing agent (no change):** `src/mastra/agents/develop-story/resume-detector-agent.ts` [Source: resume-detector-agent.ts].
- Generated DB (read-only — never hand-edit): `src/mastra/public/mastra.db`; under `mastra dev` the cwd is
  `src/mastra/public/`, so `file:./mastra.db` resolves there [Source: project memory — mastra-dev-storage-paths].

### Technical Constraints

- **Additive only** — no rewrite of the existing spine, agents, tools, store, or composition; the
  `resumeDetectorAgent` is unchanged; merge any new `options` field, never replace `onFinish`/`onError`
  [Source: develop-story-workflow.ts:47,80; epic.11 §Compatibility].
- **No schema migration (CR2/NFR6)** — rides the existing LibSQL snapshot store (Story 11.1); adds no table
  [Source: epic.11 §Compatibility].
- **ADR 0001 invariants are the spec for this story:** (1) the engine owns lifecycle/position — the gate
  sets signals, the graph owns sequencing; (2) agents stay pure — `resumeDetectorAgent` gets **no** tools;
  consequential decisions (HALT, skip, commit-push) live in **step code**; (3) state is reconstructed from
  **artifact ground truth** (verifyArtifacts/readStoryStatus + snapshot getStepResult), **never** a mutable
  `current_step` counter; (4) every re-entered side-effect is idempotent (commit-stage detect-and-converge;
  tracker upsert/no-op) [Source: adr.0001.pipeline-lifecycle-and-side-effect-ownership.md:52-83].
- **Do NOT port the legacy lock / `advance-pipeline-lock.sh` / `.summaries` replay / PreCompact machinery**
  — the snapshot (`getStepResult`) replaces `.summaries`; the re-materialize gate + read-only tools replace
  the lock [Source: ADR 0001 §Consequences; prd R3-26].
- **NFR8:** the gate reads artifacts read-only and writes no secret to state/logs; resolved credentials stay
  on `requestContext` [Source: rematerialize-gate-step.ts:88; story.11.1/11.2 Dev Notes].
- **`@mastra/core ^1.38.0` / `@mastra/libsql ^1.11.1`** are the API contract — verify the snapshot
  step-result read API (`getStepResult` or equivalent) and `structuredOutput` shape against the lockfile
  typings, not memory [Source: tech-stack.md:26-27; coding-standards.md §Patterns to avoid].
- **ESM, no file extensions on relative imports, named exports, zod with `.describe()`, TS strict / ES2022 /
  bundler (`tsc` is type-check only)** [Source: coding-standards.md; tech-stack.md:14-20].

### Rollback Plan

- **What to revert:** the new `resume-detector-gate-step.ts` + `resume-gate-decision.ts(.spec)`; the spine
  insertion + HALT branch in `develop-story-workflow.ts`; the additive state fields; the commit-stage
  re-entry branch in `commit-step.ts` + the git-read helpers in `commit.ts`.
- **Revert steps:** revert the PR. **No down-migration** — this story adds no table and mutates no existing
  data; the snapshot store (Story 11.1) is shared infrastructure left in place.
- **Impact of rollback:** reverting removes the resume-detector HALT + re-verification gate and the
  commit-stage re-entry guard — a resumed run would no longer HALT on blockers / re-verify artifacts, and a
  commit-stage re-entry would surface the `No staged changes to commit` throw — but the existing spine,
  `weatherAgent`, and composition are unaffected (the gate is additive).
- **Rollback complexity:** **Simple** (revert PR). No migration, no data mutation.

### Testing

- **No test runner beyond `node --experimental-strip-types --test "src/**/*.spec.ts"`** (`npm test`).
  `@mastra/core`-importing files (the gate step, the workflow, `commit-step.ts`) **do not load** under
  strip-types — they are verified by `tsc --noEmit`, not `node:test`. Only **pure** helpers get a
  co-located `*.spec.ts` [Source: project memory — test-runner-strip-types-constraints; develop-story-workflow.spec.ts:1-8].
- **New pure specs (`node:test`):**
  - `resume-gate-decision.spec.ts` — Resume Artifact Contract → per-stage verdict: a present proof skips, a
    missing proof for a stage ≥ recommendedStage re-runs, a **failed proof for a stage earlier than
    recommendedStage HALTs (R3-16)**; QA-cycle reconstruction from `latestNum`.
  - `commit.spec.ts` additions — the re-entry branch: committed-but-unpushed → push, committed-and-pushed →
    no-op, uncommitted → stage+commit+push (inject the `GitRunner`, mirror existing `commit.spec.ts`).
- **Reuse precedents:** `artifacts.spec.ts` (`verifyArtifacts` signal table) and `story-status.spec.ts`
  (status canonicalization) are the closest existing pure-helper tests; `cleanup.spec.ts` covers the
  `['halt'/'suspended' → 'preserve']` disposition this gate relies on [Source: artifacts.spec.ts; story-status.spec.ts; cleanup.spec.ts].
- **Harness-level verification (primary for the non-pure paths):** (a) deleting a stage artifact forces its
  re-run on resume (IV1); (b) a HALTed-then-reinvoked run offers resume-from-halt-step (IV2); (c) an
  externally-edited completed-stage artifact is surfaced as a delta before skip (IV3); (d) kill-between-
  commit-and-push resumes to push, kill-after-commit+push resumes to no-op (IV4); (e) `tsc --noEmit` clean
  (IV6); (f) `mastra build` loads + `weatherAgent` still answers (IV5).

### Manual Testing Steps

**Prerequisites**:
- Repo deps installed; Node ≥22.13.
- `.env` populated for the model/credential the workflow needs (the resume-detector calls a Gemini model).
- Stories 11.1 + 11.2 landed (snapshots persist on `suspend()`; the round-trip + re-materialize gate work).
- A run driven far enough to produce completed-stage artifacts (review report, gate file) in the clone.

**Navigation Path** (headless — this is a registered workflow, not a UI screen):
1. `npm run dev` → Mastra Studio on `http://localhost:4111` → **Workflows → develop-story-workflow** (or
   drive via `mastra api` / a small driver script using `await workflow.createRun(...)` + `run.resume(...)`).

**Verification Steps**:
- **AC1 / FR13 (blockingIssues → HALT)**: Resume a run whose snapshot makes the detector emit a non-empty
  `blockingIssues[]` (e.g. a stage marked complete with its required artifact deleted) → expect the run to
  **HALT before any stage runs**, with the blockers surfaced and the snapshot **preserved**
  (`terminalReason='halt'`).
- **AC2 / IV1 (re-verify in clone; missing artifact re-runs)**: Delete a completed stage's proof artifact
  (e.g. the `story.{e}.{s}.review.{n}.{name}.md` report) in the re-materialized clone, then resume → expect
  that idempotent stage to **re-run** rather than be skipped.
- **AC3 / IV2 (preserved-halt offer)**: Take a run that HALTed (`terminalReason='halt'`, `on-halt` unset)
  and reinvoke it → expect it recognized as a halted run and **offered resume-from-halt-step vs start-fresh**.
- **AC4 / IV3 (deltasSincePause before skip)**: Externally edit a completed-stage artifact (touch the
  review report) after its stage completed, then resume → expect the path **surfaced as a delta in the
  report before any skip** (warning, run still proceeds).
- **AC5 / R3-16 (earlier-stage failed proof = HALT)**: Make a stage **earlier** than the recommended resume
  stage fail its proof (delete an earlier stage's artifact) → expect a **blocking HALT**, not a silent
  re-run.
- **AC6 / R3-26 (restore, not re-dispatch)**: Resume a run with completed analysis stages → confirm (via
  traces) the analysis agents for verified-complete stages are **not re-invoked**; their outputs come from
  the snapshot.
- **AC7 / IV4 (commit-stage idempotency)**: (i) Kill the process **between commit and push** then resume →
  expect the existing commit **pushed** (no `No staged changes to commit` throw). (ii) Kill **after a
  completed commit+push** then resume → expect a **no-op** returning the existing hash.
- **IV5 (existing workflows unaffected)**: Studio → **Agents → Weather Agent** → "What's the weather in
  London?" → expect a normal answer + trace.
- **IV6 (`tsc` clean)**: `npx tsc --noEmit` → exit 0.

**Edge Cases / Key Risks**:
- **Gate placed before Phase-0 resolve** → `resolvedStoryFile`/`epicId`/`storyId` unset, artifact lookup
  fails. The gate MUST sit **after** `detectLiteModeStep`, **before** `createBranchStep` (Task 1).
- **Re-verifying against a stale local tree** instead of the re-materialized clone → a half-finished local
  edit masquerades as complete. Always read via `repoRoot(requestContext)` (FR21), after the re-materialize
  gate ran (FR12a).
- **Treating a delta as a HALT** (or a blocker as a mere delta) → the agent + gate must keep
  `deltasSincePause[]` (warning) and `blockingIssues[]` (HALT) distinct, exactly as the agent instructions
  specify [Source: resume-detector-agent.ts:70-73].
- **Re-dispatching a completed analysis agent** → duplicates work + cost and risks divergent output; restore
  from the snapshot (`getStepResult`, R3-26).
- **Commit-stage re-entry surfacing the empty-staging throw as a failure** → the stage must detect
  committed-but-unpushed / committed-and-pushed and converge, not propagate `No staged changes to commit`.
- **HALT not preserving the snapshot** → if the HALT path forgets `terminalReason='halt'`, cleanup may
  treat it as a non-preserve disposition. Confirm `classifyCleanup` preserves it [Source: cleanup.ts:27-37].

## Change Log

| Date       | Version | Description                           | Author   |
| ---------- | ------- | ------------------------------------- | -------- |
| 2026-06-10 | 1.0     | Initial draft created by Scrum Master | SM Agent |
| 2026-06-10 | 1.1     | Review passed (9.4/10, READY) — added `getStepResult` fallback note; status → Ready for Development | Review-Story |
| 2026-06-10 | 1.2     | Implemented resume-detector gate + re-verification + commit-stage re-entry idempotency; all gates pass; status → Ready for Review | Dev Agent |

## Dev Agent Record

### Agent Model Used

Claude Opus 4.8 (develop-story pipeline, Step 3 `/develop`).

### Debug Log References

- `tsc --noEmit` → exit 0 (IV6).
- `node --experimental-strip-types --test` full suite → 504/504 pass (incl. 9 new `resume-gate-decision.spec.ts` + 5 new `commit.spec.ts` re-entry cases).
- `mastra build` → "Build successful" (IV5 — composition + `weatherAgent` load).
- Shell note: the dev profile wraps `node` to call `nvm` (prints help); gate commands were run via the binary shebang / `command node` to bypass it.

### Completion Notes List

**Task 1 — settled placement + HALT mechanics (load-bearing).**
- **Placement:** `resumeDetectorGateStep` is inserted in the spine AFTER `detectLiteModeStep` (Phase 0 end — `resolvedStoryFile`/`epicId`/`storyId` set) and BEFORE `createBranchStep` (Stage 1), so it always re-verifies against the re-materialized clone (FR12a) and gates the stages.
- **HALT mechanism = (A) deterministic `terminalReason='halt'`, realised via the engine's native `bail()`** rather than a literal `.branch` terminal step. Rationale: `.branch` rejoins the spine (as the review-skip branch does) and is NOT terminal; `bail({ ok:false, blockingIssues })` finishes the run before any stage with the workflow's own discriminated-union output. Setting `terminalReason='halt'` FIRST makes `classifyCleanup` return `preserve` (status `bailed` + `halt` → not deny/abort → preserve), keeping the snapshot resumable (D2). Verified `classifyCleanup` in `workspace/develop-story/cleanup.ts:27-37`.
- **Snapshot step-result read API:** `getStepResult<T>(step: string): T` is exposed on the step `execute` context (`ExecuteFunctionParams` in `@mastra/core@1.38.0` `dist/workflows/step.d.ts:32`). The fallback (deserialized `WorkflowRunState` read) was therefore NOT needed — recorded per the story's Task-1 fallback note.

**Task 2 — resume-detector calling gate.** `resume-detector-gate-step.ts` assembles the `verifyArtifacts` + `readStoryStatus` summary (rooted at `repoRoot(requestContext)`), injects it as message content, calls `resumeDetectorAgent.generate(..., { structuredOutput: { schema: resumeDetectorOutputSchema, jsonPromptInjection: true } })`, reads `result.object`. The agent is unchanged (tool-less). **Fresh-run short-circuit:** `isFreshRun()` detects a brand-new run (no qa/gate/dod artifacts, status ≤ ready-for-development, no PR) and continues at stage 0 WITHOUT the model call. The pre-existing review report is deliberately excluded from the fresh test.

**Task 3 — deterministic Resume Artifact Contract re-verification.** Pure `resume-gate-decision.ts` (`@mastra/core`-free, strip-types-safe): `verifyStages` maps artifact/status/git signals → per-stage `{ verified }`; `earlierStageBlockers` implements the R3-16 earlier-stage HALT predicate; `resumedQaCycle` reconstructs the QA cycle from `verifyArtifacts().latestNum` (CR6 / ADR 0001 §3, never a stored counter). Co-located `resume-gate-decision.spec.ts` (9 cases).

**Task 4 — preserved-halt recognition.** The gate detects `state.terminalReason === 'halt'` and sets `resumeChoice` (default `from-halt`), exposing resume-from-halt-step vs start-fresh via the additive state field. Minimal/verification-scoped — the full supervised `on-halt` UX is Epic 13.

**Task 5 — restore completed analysis outputs from the snapshot (R3-26).** `restoreStepResult(getStepResult, stepId)` reads `develop-loop-body` / `qa-loop-body` / `create-pr` results from the persisted snapshot to enrich the agent summary; the gate re-dispatches NO completed analysis agent. The per-stage skip is realised by each stage's own artifact-driven idempotency, so verified-complete stages (and their analysis agents) never re-run.

**Task 6 — commit-stage re-entry idempotency (ADR 0001 §4).** Added injectable, relative-import-free helpers to `commit.ts`: `hasUncommittedChanges`, `hasUnpushedCommits` (`rev-list --count {remote}/{branch}..HEAD`), `pushExisting` (push existing HEAD, no new commit), `resolveHead`. `commit-step.ts` now branches: uncommitted → stage+commit+push; committed-but-unpushed → `pushExisting` (closes the crash-between-commit-and-push window); committed-and-pushed → `resolveHead` no-op — so the tool's `No staged changes to commit` throw never surfaces as a stage failure on re-entry. Tracker side-effects already converge via the existing non-blocking `closeIssueHook` (Epic 8 idempotency — asserted, not re-implemented). 5 new `commit.spec.ts` cases (fake `GitRunner` + a real-repo `pushExisting`).

**Task 7 — wiring + additive state.** `state.ts` gains `recommendedStage?`, `deltasSincePause?`, `resumeChoice?` (all optional, `.describe()`'d, additive). Spine insertion is a plain `.then(resumeDetectorGateStep)` (passthrough inputSchema chains like `resolveStoryStep`/`detectLiteModeStep` — no `asLinkedStep` needed). The `options` bag (`{ onFinish, onError }`) is untouched.

**Task 8 — gates:** all green (see Debug Log). `weatherAgent` runtime curl not run in the headless pipeline; its load is confirmed by `mastra build` success.

**Deferred / out of scope:** harness-level IV1–IV4 (artifact-delete re-run, HALT-reinvoke offer, external-edit delta, kill-and-resume commit/push) require a live driver run and are QA-verified per the story's Testing §Harness-level. The native-`suspend()` HALT variant (mechanism B) is intentionally NOT taken — Epic 13 owns the supervised `on-halt` suspend.

### File List

**Created:**
- `src/mastra/workflows/develop-story/steps/resume-detector-gate-step.ts` — the calling gate around `resumeDetectorAgent` (Tasks 2/4/5; HALT via `bail` + `terminalReason='halt'`).
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.ts` — pure decision helper (`verifyStages` / `earlierStageBlockers` / `resumedQaCycle` / `isFreshRun` / `statusAtLeast`).
- `src/mastra/workflows/develop-story/steps/resume-gate-decision.spec.ts` — pure spec (9 cases).

**Follow-up (post-acceptance — harness-level IV verification):**
- `src/mastra/workspace/develop-story/resume-gate.harness.ts` (NEW) — deterministic, offline `tsx` harness exercising IV1–IV4 against real git/artifact fixtures using the production decision + commit-re-entry functions (mirrors Story 11.2's `resume-run.harness.ts`). IV1 (deleted proof → stage re-run), IV2 (preserved-halt offer + not-fresh), IV3 (external edit = delta, never a HALT), IV4 (committed-but-unpushed → push-existing; committed-and-pushed → no-op). The live `resumeDetectorAgent.generate()` Gemini call remains a manual model-env smoke check.
- `resume-gate-decision.ts` — extracted the Task-4 preserved-halt offer into a pure `resolveResumeChoice()` (+2 specs) so IV2 is testable against production code; gate step now calls it.

**Modified:**
- `src/mastra/workflows/develop-story/state.ts` — additive `recommendedStage?` / `deltasSincePause?` / `resumeChoice?`.
- `src/mastra/workflows/develop-story/develop-story-workflow.ts` — inserted `.then(resumeDetectorGateStep)` after `detectLiteModeStep`, before `createBranchStep`.
- `src/mastra/tools/develop-story/commit.ts` — added `hasUncommittedChanges` / `hasUnpushedCommits` / `pushExisting` / `resolveHead` (injectable, relative-import-free).
- `src/mastra/workflows/develop-story/steps/commit-step.ts` — three-way re-entry branch (commit / push-existing / no-op).
- `src/mastra/tools/develop-story/commit.spec.ts` — 5 re-entry cases (fake `GitRunner` + real-repo `pushExisting`).

## QA Handoff

**Completed**: [Date]
**Developer**: [Name]
**Branch**: [branch-name]
**PR**: [PR link]

### Summary of Changes

[Developer: describe what was built and any implementation decisions that affect testing]

### Testing Instructions for QA

[Developer: step-by-step instructions to verify the acceptance criteria manually]

### Areas Requiring Special Attention

[Developer: edge cases, integration points, or regressions most likely to surface]

### Known Limitations

[Developer: constraints, workarounds, or descoped items the QA tester should know]

### QA Prerequisites Checklist

- [ ] All acceptance criteria implemented
- [ ] Unit tests written and passing
- [ ] Integration tests passing (if applicable)
- [ ] Code review completed and approved
- [ ] PR merged to develop branch
- [ ] No console.log statements or debugging code left in
- [ ] CI/CD pipeline passing

## QA Testing Results

**QA Status**: ✅ PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report

- **Full Report**: [story.11.3.qa.1.resume-detector-gate.md](./story.11.3.qa.1.resume-detector-gate.md)
- **Gate File**: [story.11.3.gate.1.resume-detector-gate.yml](./story.11.3.gate.1.resume-detector-gate.yml)

### Test Coverage Summary

- **Acceptance Criteria**: 7/7 implemented (5 full unit coverage; AC3/AC4 unit+tsc-verified, harness IV deferred to live driver)
- **Tests**: 23 reviewed (9 resume-gate-decision + 5 commit re-entry + pre-existing); full suite 504/504; tsc 0; build OK
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings

No critical issues identified. Additive, fully type-checked implementation honouring ADR 0001 §§2–4, NFR8, CR2/CR6. Future (non-blocking): run harness-level IV1–IV4 in a live driver before the epic branch merges to develop.

## QA Report

- **Full Report**: [story.11.3.qa.1.resume-detector-gate.md](./story.11.3.qa.1.resume-detector-gate.md)

## Bug Reports

### Open Bugs

[No open bugs]

### In QA Verification

[No bugs in verification]

### Closed Bugs

[No closed bugs]
