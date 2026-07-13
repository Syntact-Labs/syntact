---
id: task.31
title: "Surface review/QA clarifications as PR/issue comments via the gate onSuspend transport"
status: accepted
category: infrastructure
priority: Medium
created: 2026-06-24
updated: 2026-06-24
completed_date: 2026-06-24
pr_number: 239
epic: 13
---

# Task 31 — Clarification Tracker-Comment Surface (PR/Issue)

**Review**: ✅ All review recommendations from `task.31.review.1.clarification-tracker-comments.md` implemented 2026-06-24.

> **Depends on task.30** (`renderClarificationsComment`, `CLARIFICATION_REQUEST_MARKER`). Surface #1 of three. Wires the existing approval transport to the two clarification gates so their questions post to the PR (or issue) the run is working on.

## Overview

The `pre-finalise` and `on-halt` gates already post their context to the tracker via `suspendForApproval`'s `onSuspend` callback at `finalise-step.ts`. The `review-clarifications` and `qa-clarifications` gates do **not** — they suspend silently. This task attaches an `onSuspend` callback to both clarification gates that renders the questions with task.30's `renderClarificationsComment` and posts them via the existing `postPRCommentHook` / `postIssueCommentHook`, with marker-keyed upsert so re-suspends edit one comment in place. A developer watching the PR then sees the questions and can answer (resume mechanics unchanged — answers still flow via the gate resume schemas this task does not alter).

**Key Deliverables:**
- `onSuspend` wired for `review-clarifications` in `review-story-step.ts`.
- `onSuspend` wired for `qa-clarifications` at both suspend points in `qa-loop-body-step.ts` (qa-gate + qa-fix).
- Marker-keyed upsert using task.30's `CLARIFICATION_REQUEST_MARKER` (no duplicate comments across re-suspends).
- Harness coverage proving the comment posts on suspend and the autonomous default still posts nothing.

**Expected Outcome:** When a run is started with `approvalGates` including a clarification gate **and** the agent produced questions, the questions appear as a single, upserted PR/issue comment. With the gate off (default), no comment is posted — byte-identical to today.

---

## Motivation

### Current Problems

1. **Clarification gates surface nowhere.** `review-clarifications` (`review-story-step.ts`) and `qa-clarifications` (`qa-loop-body-step.ts`) suspend and store questions in `pendingApproval.payload`, but with no `onSuspend` transport the questions never reach the tracker — only Studio JSON or a hand-authored resume exposes them.
2. **Asymmetry with finalise.** `pre-finalise` / `on-halt` already post via the finalise-step `onSuspend` closure (`finalise-step.ts:90-111`). The clarification gates should behave consistently.
3. **No durable, async-friendly surface.** A PR comment is the natural place for a reviewing developer to see "the agent needs guidance" without attaching to a live Studio session.

### Benefits of Solution

- **Questions become visible** on the exact PR/issue the run is operating on, using the team's existing tracker.
- **Idempotent** — marker-keyed upsert means repeated suspends (e.g. the QA loop re-entering) update one comment, no spam.
- **Reuse, not reinvention** — the posting hooks, marker-upsert contract, and `onSuspend` seam already exist and are proven at finalise.

---

## Technical Background

### Current state (verified)
- `suspendForApproval(ctx, opts)` accepts an optional `opts.onSuspend(pending)` fired on the first (suspend) pass — `src/mastra/pipeline/gates/approval-gate-step.ts`.
- Production `onSuspend` exists only at `finalise-step.ts:90-111`: it builds a comment with `renderApprovalRequestComment` and posts via `postPRCommentHook` (PR present) or `postIssueCommentHook` (issue), keyed by a marker for upsert.
- `review-story-step.ts` suspends on `review-clarifications` (~line 162) with no `onSuspend`.
- `qa-loop-body-step.ts` suspends on `qa-clarifications` at two points: qa-gate (~line 707) and qa-fix (~line 851), both with no `onSuspend`.
- `pendingApproval.payload` for both gates is `{ gate, questionCount, batches }` plus optional `point` / `gateVerdict` (the qa-gate payload sets `gateVerdict`, which the renderer surfaces in the comment header) — exactly the `ClarificationsPayload` shape task.30's `renderClarificationsComment` consumes.

### Target (this task)
- A small shared closure factory, `makeClarificationOnSuspend(state, hooks)`, returns an `onSuspend(pending)` that:
  1. renders `renderClarificationsComment(pending.payload, { footer: 'comment', resumeLabel })`,
  2. posts to `state.prUrl` via `postPRCommentHook` when a PR exists, else `postIssueCommentHook` against the **linked tracker issue ref** (`state.trackerIssueRef ?? ''`) — **never** `workItemId`/`storyId`, which fabricate a bogus issue number (same guard as `finalise-step.ts` and `qa-loop-body-step.ts:354-355`),
  3. passes `CLARIFICATION_REQUEST_MARKER` so the adapter upserts.
- Pass that closure as `opts.onSuspend` at the three suspend sites. No change to payloads, resume schemas, or answer consumption.
- **Imports:** `qa-loop-body-step.ts` already resolves the adapter (`trackerAdapter`, ~line 354) and computes `trackerIssueRef`/`prUrl` locally — pass them straight in. `review-story-step.ts` does **not** yet import the posting hooks; it must add `postPRCommentHook` / `postIssueCommentHook` (and use the already-imported `resolveTrackerAdapter(requestContext)` — `requestContext` is in scope at the execute boundary) plus read `state.trackerIssueRef` / `state.prUrl`.

### Mermaid — wiring
```mermaid
flowchart LR
  rstep[review-story-step\nreview-clarifications] --> sus[suspendForApproval]
  qgate[qa-loop-body\nqa-gate] --> sus
  qfix[qa-loop-body\nqa-fix] --> sus
  sus -->|onSuspend| f[makeClarificationOnSuspend]
  f -->|renderClarificationsComment| post[postPRCommentHook / postIssueCommentHook]
  post -->|marker upsert| tracker[(PR / issue)]
```

---

## Scope

### In Scope
- ✅ `onSuspend` wiring for `review-clarifications` (1 site) and `qa-clarifications` (2 sites).
- ✅ Shared `makeClarificationOnSuspend` closure factory (reused by all three sites) — co-located with the gate transport.
- ✅ Marker-keyed upsert via task.30's marker.
- ✅ Harness: suspend → comment posted (stub tracker); gate-off → no comment.

### Out of Scope
- ❌ task.30's renderer/mapping helpers (prerequisite).
- ❌ The CLI runner (task.32) and skill bridge (task.33).
- ❌ Ingesting answers *from* a comment reply (answers still arrive via the resume schemas / the other surfaces). This task is one-way surfacing.
- ❌ Any change to gate activation, payloads, resume schemas, or answer-consumption.

---

## Breaking Changes

**None — additive + opt-in.** `onSuspend` only fires when a gate is active (in `state.approvalGates`) and the agent produced ≥1 clarification. Empty `approvalGates` runs never reach the suspend branch, so no comment is posted and behaviour is byte-identical to today.

---

## Implementation Plan

> Detailed implementation guide: [task.31.plan.clarification-tracker-comments.md](task.31.plan.clarification-tracker-comments.md)

### Phase 1 — Shared onSuspend factory (Risk: Low)
- Files: `src/mastra/pipeline/gates/clarification-transport.ts` (new)
- [x] `makeClarificationOnSuspend({ prUrl, issueRef }, { adapter, postPRComment, postIssueComment, resumeLabel })` → `async (pending) => …` rendering via `renderClarificationsComment` and posting with `CLARIFICATION_REQUEST_MARKER`. (Signature uses `issueRef` = `state.trackerIssueRef`, not `workItemId`, to avoid fabricating a bogus issue number — matches the finalise-step guard.)
- [x] Mirror the finalise-step PR-vs-issue branch exactly. Module is strip-types-safe (only value import is the pure `clarification-surface.ts`).

### Phase 2 — Wire review-clarifications (Risk: Low)
- Files: `src/mastra/pipeline/steps/review-story-step.ts`
- [x] Pass `onSuspend: makeClarificationOnSuspend(...)` into the existing `suspendForApproval` call for `review-clarifications`. Added `resolveTrackerAdapter` / `postPRCommentHook` / `postIssueCommentHook` imports (the file imported none of them — plan was wrong on that point).

### Phase 3 — Wire qa-clarifications (both points) (Risk: Medium)
- Files: `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- [x] Pass the closure into the qa-gate suspend and the qa-fix suspend. Single shared marker by design ⇒ one rolling comment; the loop's repeated suspends and qa-fix-over-qa-gate edit one comment, not many. `trackerAdapter`/`trackerIssueRef`/`state.prUrl` already existed locally; added `postPRCommentHook`/`postIssueCommentHook` to the existing tracker-hooks import.

### Phase 4 — Tests (Risk: Low)
- Files: extended `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts`, `qa-clarifications-gate.harness.ts`; added `clarification-transport.spec.ts` (strip-safe, 3 cases).
- [x] Harness: gate active + questions ⇒ stub tracker receives one upserted comment containing the questions; gate off ⇒ zero tracker calls (autonomous parity). Review harness exercises the issue-comment fallback (no PR at review time); QA harness exercises the PR-comment branch and asserts both points share the upsert marker.

---

## Files Summary

### New Files
1. ✅ `src/mastra/pipeline/gates/clarification-transport.ts` — `makeClarificationOnSuspend` factory
2. ✅ `src/mastra/pipeline/gates/clarification-transport.spec.ts` — factory spec (strip-safe, 3 cases: PR branch, issue fallback, null-ref coercion)

### Modified Files
3. ✅ `src/mastra/pipeline/steps/review-story-step.ts` — pass `onSuspend` on the review-clarifications suspend (+ tracker-hook imports)
4. ✅ `src/mastra/pipeline/loops/qa-loop-body-step.ts` — pass `onSuspend` on both qa-clarifications suspends (+ post-hook imports)
5. ✅ `src/mastra/pipelines/develop-story/review-clarifications-gate.harness.ts` — assert comment posted + gate-off parity
6. ✅ `src/mastra/pipelines/develop-story/qa-clarifications-gate.harness.ts` — assert comment posted at both points + shared upsert marker

---

## Testing Strategy

### Runtime Harness
- Extend the two existing gate harnesses: with a stub tracker adapter, assert (a) gate active + clarifications ⇒ exactly one upserted comment whose body contains the questions; (b) re-suspend ⇒ same comment updated (marker upsert), not a second comment; (c) `approvalGates: []` ⇒ no tracker call.

### Unit (if strip-safe)
- `clarification-transport.spec.ts`: factory chooses PR vs issue hook by presence of `prUrl`; passes the marker; renders via task.30 helper.

### Full Suite Regression
- `npm run typecheck && npm run lint && npm test && npm run harness`.

---

## Success Criteria

### Functional
- [x] Active `review-clarifications` + questions ⇒ a PR (or issue) comment with the rendered questions. (Review harness: issue-comment fallback asserted.)
- [x] Active `qa-clarifications` at qa-gate and qa-fix ⇒ comment(s) posted; repeated suspends upsert one comment per gate via the marker. (QA harness: both points assert the shared `CLARIFICATION_REQUEST_MARKER`.)
- [x] Comment falls back to issue comment when no PR URL is in state. (Asserted in the review harness + the transport spec.)

### Performance
- [x] One tracker call per suspend; no extra calls on the autonomous path. (Harnesses assert exactly 1 call on a gated suspend, 0 with `approvalGates: []`.)

### Code Quality
- [x] The three suspend sites change by one argument each; shared factory carries the logic.
- [x] `npm run typecheck`, `npm run lint`, `npm test`, `npm run harness` pass. (One harness, Story 11.2 resume round-trip, flaked on a wall-clock NFR3 budget under full-suite load; passes in isolation — unrelated to this task, which does not touch the resume path.)

### Migration
- [ ] Execution-Surfaces note updated to record that clarification gates now post comments. **Deferred to task.33's doc edits** (single owner — avoids a duplicate/conflicting note here).

---

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

All Definition of Done criteria have been verified:

✅ **Success Criteria:** Functional, Performance, and Code Quality all met (Migration note deferred to task.33 by design)
✅ **Tests:** unit 1034/1034 (incl. `clarification-transport.spec.ts` 3/3); both clarification gate harnesses pass
✅ **PR:** #239 targets `develop` (pending merge)
✅ **Documentation:** task doc + plan updated; CHANGELOG N/A (none in repo)
✅ **Security Review:** gate-context-only payload (no secrets), issue-ref guard (no fabricated number), non-blocking transport
✅ **QA Gate:** PASS (100/100) — `task.31.gate.1.clarification-tracker-comments.yml`

**Detailed Verification Log:** See [task.31.dod.1.clarification-tracker-comments.md](./task.31.dod.1.clarification-tracker-comments.md).

**Task marked as ACCEPTED on:** 2026-06-24

---

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer
**Testing Date**: 2026-06-24
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.31.qa.1.clarification-tracker-comments.md](./task.31.qa.1.clarification-tracker-comments.md)
- **Gate File**: [task.31.gate.1.clarification-tracker-comments.yml](./task.31.gate.1.clarification-tracker-comments.yml)

### Test Coverage Summary
- **Tests Executed**: 1034 unit (all pass) + 2 clarification harnesses + 3 transport spec cases
- **Phases Verified**: 4/4
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
No critical issues identified. Additive + opt-in transport; autonomous parity asserted; one rolling upserted comment across both QA suspend points via the shared marker.

---

## Risk Assessment

### MEDIUM RISK
1. **Comment spam from the QA loop** — *Risk*: the QA loop re-suspends each cycle, posting many comments. *Mitigation*: marker-keyed upsert (same contract finalise uses); harness asserts a single comment per gate across re-suspends. *Probability*: Medium *Impact*: Medium.

### LOW RISK
2. **Autonomous-default regression** — *Risk*: an always-on `onSuspend` posts on non-gated runs. *Mitigation*: `onSuspend` is only reached inside the gate-active suspend branch; harness asserts zero tracker calls with `approvalGates: []`. *Probability*: Low *Impact*: High.
3. **No PR yet at review time** — *Risk*: review-clarifications fires before a PR exists. *Mitigation*: issue-comment fallback on absent `prUrl` (same branch as finalise-step). *Probability*: Medium *Impact*: Low.

---

## Rollback Plan

### Immediate Rollback (< 10 minutes)
- **Triggers**: comment spam or a posting error on suspend.
- **Steps**: remove the `onSuspend` argument from the three suspend sites (gates revert to silent-suspend); the factory file becomes inert.
- **Validation**: `npm run harness` green; a gated run suspends without posting; an autonomous run is unaffected.

### Partial Rollback
- Gate the `onSuspend` behind an env flag (e.g. `SYNTACT_CLARIFICATION_COMMENTS=0`) while keeping the wiring.

### Forward Fix
- Upsert/format issues fixed forward in `clarification-transport.ts` + task.30's renderer.

---

## Progress Tracking

### Phase 1: onSuspend factory
- [x] `makeClarificationOnSuspend` + PR/issue branch
### Phase 2: review-clarifications wired
- [x] `onSuspend` passed in review-story-step
### Phase 3: qa-clarifications wired
- [x] `onSuspend` passed at qa-gate + qa-fix
### Phase 4: tests
- [x] harness: post + upsert + gate-off parity

### Quality Gates
- [x] typecheck / lint / test / harness pass (resume-round-trip harness flaked on wall-clock budget under load; green standalone — unrelated to this task)

---

## References
- Plan: [task.31.plan.clarification-tracker-comments.md](task.31.plan.clarification-tracker-comments.md)
- Depends on: task.30 (`clarification-surface.ts`)
- Pattern source: `src/mastra/pipeline/steps/finalise-step.ts:90-111` (`onSuspend` posting closure)
- Seam: `src/mastra/pipeline/gates/approval-gate-step.ts` (`suspendForApproval` `onSuspend`)
- Suspend sites: `src/mastra/pipeline/steps/review-story-step.ts`, `src/mastra/pipeline/loops/qa-loop-body-step.ts`
- Harnesses: `src/mastra/pipelines/develop-story/{review,qa}-clarifications-gate.harness.ts`
- Epic 13 — Supervised Execution & Approvals
