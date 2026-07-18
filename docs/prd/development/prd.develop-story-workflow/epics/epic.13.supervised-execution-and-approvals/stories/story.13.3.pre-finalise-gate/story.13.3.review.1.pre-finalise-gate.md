# Story Review Report: Story 13.3 — `pre-finalise` gate (FR25)

**Reviewed:** 2026-06-11
**Review Depth:** Thorough
**Story Status:** Draft
**Overall Assessment:** EXCELLENT

---

## Executive Summary

Story 13.3 wires the first concrete approval gate into the real finalise stage. The review verified
every load-bearing technical claim directly against HEAD — the central premise (suspending at the top of
`finaliseStep` is genuinely "before accept"), the State fields, the side-effect map, the 13.2 primitive
contract, and the cleanup classification all check out, with unusually precise source citations. The
story is technically accurate and implementation-ready. The single substantive issue is **not in the
story itself** but in its linked plan file: an implementation note that wrongly calls a plain
`return { ok: false }` "equivalent" to `bail()` on the deny path — which would silently break AC3/IV2.

**Critical Issues:** 0 🚨
**Important Issues:** 1 ⚠️ (in the plan file, not the story)
**Optional Improvements:** 3 💡

**User Clarifications:** 0 questions required — findings are clear-cut corrections, not ambiguities.
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-11 (plan deny-path note
> corrected; story optional polish applied: `return r as never` comment, citation drift, bail rationale).

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were necessary. The story has no ambiguous requirements, no internal conflicts,
and no missing information. The one substantive finding is an unambiguous correctness correction to the
sibling plan file (the story is already correct), so it was surfaced directly rather than as a choice.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a/I want/So that), Acceptance Criteria (numbered +
Given/When/Then + IV1–IV4), Tasks/Subtasks (checkbox + AC refs), Dev Notes (with Testing, Manual Testing
Steps), Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports. Filename
`story.13.3.pre-finalise-gate.md` follows the DOTS-then-hyphens convention. Frontmatter complete:
`epic`, `epic_number`, `story_number`, `status`, `priority`, `risk_level`, `estimated_effort_hours: 4`,
`dependencies: ["13.1","13.2"]`, `github_issue: 138`. Body cross-reference link `[#138]` is consistent
with frontmatter.

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

The story implements epic.13 §Story 13.3 / FR25 faithfully. The three ACs map 1:1 to the epic's
Given/When/Then (epic lines 208–212).

The one place the story makes an interpretive call — reading epic AC3's "a deny **MUST HALT**" as
"end the run via `bail()` + FR23 teardown" rather than a `terminalReason='halt'` preserve — was verified
against the epic and is **correct**. The epic's own Risk Mitigation (lines 267, 424) and the Story 13.2 AC
(line 192) explicitly state `deny/abort → bail() + FR23 clean teardown`. The story's "Design decision —
deny disposition" section (story lines 233–251) reconciles this cleanly and pre-empts the ambiguity. This
is exemplary.

### Issues
None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Every technical claim was traced to source and confirmed:

| Claim | Source check | Result |
|-------|--------------|--------|
| Finalise performs the accept (`status: accepted`) | `finalise-agent.ts:108–124` (Step 5a writes via `storyEditTool`) | ✅ Confirmed — suspending at top of `finaliseStep` is genuinely "before accept" |
| `finaliseStep.execute` ctx is `{ state, setState, requestContext }`; add `suspend/resumeData/bail` | `finalise-step.ts:27` | ✅ Confirmed |
| `suspendForApproval(ctx, opts)` two-phase, returns `ApprovalOutcome \| sentinel` | `approval-gate-step.ts:50–85` | ✅ Confirmed |
| `approvalResumeSchema = { decision: enum(approve/continue/override/deny/abort), note? }` | `approval-decision.ts:18–25` | ✅ Confirmed |
| `decisionToTerminalReason`: deny→'deny', abort→'abort', never 'halt' | `approval-decision.ts:41–43` | ✅ Confirmed |
| `gatesForStage('finalise', …)`; `GATE_REGISTRY['pre-finalise'].stage === 'finalise'` | `approval-gates.ts:45–49, 72–82` | ✅ Confirmed |
| State fields `prUrl`, `lastQaGate`, `epicId`, `storyId`, approval fields | `state.ts:149, 142–147, 57–58, 239–265` | ✅ Confirmed (all optional — payload builder's undefined-tolerance is justified) |
| tracker-close = `closeIssueHook` in `commitStep` | `commit-step.ts:119–121` | ✅ Confirmed (exact line match) |
| DoD PR-comment "not yet wired into the spine" | `finalise-agent.ts:22–24, 144–146` (agent holds no postPRComment tools) | ✅ Confirmed |
| `prUrl` set by create-pr-step | `create-pr-step.ts` `setState({…prUrl: prRef.url})` | ✅ Confirmed |
| `classifyCleanup` deny/abort→cleanup; bail early-finishes as `status:'success'` (assert pure) | `cleanup.ts:27–42`; 13.2 harness `:96, 205–221` | ✅ Confirmed |
| Deny path must `return bail({ ok:false, … })` | 13.2 harness `approval-gate-step.harness.ts:96` | ✅ Confirmed |

### Issues

#### Optional
- **Minor line-reference drift** (non-blocking): `approval-gate-step.ts:50-67` (suspend) / `:70-84`
  (resume) are off by a few lines from HEAD (actual 56–68 / 70–85); `approval-gates.ts:45-49` is cited as
  "GATE_REGISTRY" but those lines are the `pre-finalise` entry specifically (the registry opens at line
  34). All citations still land the reader on the right code. No action required.

---

## 4. Completeness & Gaps

**Status:** COMPLETE

Dev Notes are self-contained: exact payload shape (in the plan), exact gate-branch placement, file
locations, the side-effect map with rationale for the suspend site, the deny-disposition design decision,
rollback plan, technical constraints, and a Mermaid sequence diagram. Every AC and IV maps to a task; the
spec (Task 2) and harness (Task 4) enumerate concrete assertions. Testing strategy correctly applies the
strip-types boundary (pure module → `.spec.ts`; `@mastra/core`-importing step → `tsc --noEmit` +
`*.harness.ts`). Manual Testing Steps present and AC-mapped (headless workflow — verification = spec +
harness + typecheck).

### Issues
None blocking. (See Optional #3 below for a rationale-strengthening suggestion.)

---

## 5. Consistency & Conflicts

**Status:** CONFLICT FOUND (story ↔ plan)

Internal story consistency is perfect. The conflict is between the **story** (authoritative, correct) and
its **linked plan** (`story.13.3.plan.pre-finalise-gate.md`, the "Detailed implementation guide" referenced
at story line 70).

#### Important
- **Plan Task 3 note wrongly equates a plain `return { ok:false }` with `bail()` on the deny path.**
  - **Location:** `story.13.3.plan.pre-finalise-gate.md` Task 3 "Notes", lines 124–130 — *"whether we use
    `bail(...)` or a plain `return { ok:false, ... }` for the deny … a plain `return` of the same shape is
    equivalent for the discriminated-union output."*
  - **Why this is wrong / unsafe:** the spine is `…​.then(finaliseStep).then(commitStep)` — an
    **unconditional** chain (`develop-story-workflow.ts:150–151`). `commitStep.execute` destructures only
    `{ state, setState, requestContext }` and **ignores `inputData`** (`commit-step.ts:50`), so it runs
    `closeIssueHook` (tracker close) + commit/push **regardless** of finalise's `{ ok:false }` output. A
    plain `return` from the deny branch would therefore let Stage 8 fire on deny — **closing the tracker
    issue and pushing the commit**, the exact outward-facing side-effects AC3/IV2 say must NOT happen.
    Only `bail()` early-finishes the run and prevents `commitStep` from executing (confirmed:
    `approval-gate-step.harness.ts:96` uses `bail({ ok:false, … })` for teardown).
  - **Mitigating factor (why Important, not Critical):** the **story** is already correct — its API spec
    (lines 219–221), Task 3 (lines 113–116), and AC3/IV2 all mandate `return bail(...)`. The harness Task 4
    deny scenario also asserts the stub tracker-close step is never reached, which would *fail* if a plain
    return were used. So a developer following the story (and running the harness) lands on the right
    answer; the risk is purely that the plan's note invites a wrong shortcut.
  - **Fix:** correct the plan note to mandate `bail()` unconditionally, and state why (commitStep ignores
    its input → a plain return does not stop Stage 8). Drop the "plain return is equivalent" sentence.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 10/10
- Acceptance Criteria: 10/10 (measurable; IV1–IV4 are concrete and testable)
- Tasks/Subtasks: 10/10 (exact filenames, AC refs, assertion lists)
- Dev Notes: 10/10
- Testing Guidance: 10/10

**Overall Clarity:** 10/10

Scope is correctly sized for one story (one pure module + spec, one ~15-line gate branch, one harness).
No split indicated; `estimated_effort_hours: 4` is reasonable (the harness is the bulk of the work).

### Issues

#### Optional
- The API-spec comment (story line 218) shows `if (resumeData === undefined) return r;` while the plan
  shows the type-correct `return r as never;`. Harmless; the `as never` cast (used in the 13.2 harness
  line 92) is the form that satisfies the discriminated-union output type. Consider aligning the story
  comment for consistency.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The "Previous Story Insights" carry-forward facts from 13.1/13.2 were spot-checked against HEAD and hold:
the primitive owns all suspend/resume/audit mechanics; the caller owns `gatesForStage`, payload, and bail
shape; the decision vocabulary and `isProceed`/`decisionToTerminalReason` semantics; the strip-types test
boundary; and the `bail()` early-finish `status:'success'` quirk (correctly described — the 13.2 harness
header comment is itself slightly stale on this point, but 13.3 gets it right).

### Issues

#### Optional (#3)
- The story explains *that* deny uses `bail()` but could add one line on *why a plain return won't do* —
  namely that `commitStep` ignores its input and runs unconditionally, so only `bail()` stops Stage 8.
  This pre-empts a developer asking "why not a plain `return { ok:false }` like the existing finalise
  DoD-halt at `finalise-step.ts:41`?" (Note: that existing halt path also flows into `commitStep` — a
  pre-existing spine characteristic, out of scope here, but it is precisely why `bail()` is mandatory for
  the deny path.)

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 1
1. **Correct the plan's deny-path note** (`story.13.3.plan.pre-finalise-gate.md` lines 124–130): mandate
   `return bail({ ok:false, … })` and remove the claim that a plain return is equivalent — `commitStep`
   ignores `inputData`, so a plain return would run `closeIssueHook` on deny (breaks AC3/IV2).

### Consider (Optional) — 3
1. Fix minor source line-reference drift in the story Dev Notes (cosmetic).
2. Align the story API-spec comment to `return r as never;` (matches the plan + 13.2 harness).
3. Add a one-line rationale in Dev Notes for *why* deny needs `bail()` (commitStep runs unconditionally).

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 9/10 (precise, verified; minor citation drift)
- Completeness: 10/10
- Consistency: 8/10 (story↔plan deny-path note conflict)
- Quality & Clarity: 10/10
- Previous Story Continuity: 9/10

**Floor gate:** not triggered (Technical Accuracy and Completeness both ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** Score ≥ 8 with zero critical issues. The story is technically accurate and complete;
the single Important finding lives in the sibling plan file (the story's own instructions are correct) and
is caught by the prescribed harness assertion regardless.

---

## Next Steps

Story is ready for implementation. Before/at `/develop`:

1. Apply the plan-note correction (Important #1) so the implementation guide can't mislead.
2. Implement per Tasks 1–5; the deny branch MUST `return bail({ ok:false, blockingIssues:[…] })`.
3. Run the harness — its deny scenario asserts the stub tracker-close is never reached, which is the
   guardrail that catches a wrong (plain-return) deny path.

---

## Review Metadata

- **Reviewer:** Claude (review-story, interactive)
- **Review Date:** 2026-06-11
- **Review Depth:** Thorough
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/stories/story.13.3.pre-finalise-gate/story.13.3.pre-finalise-gate.md
- **Parent Epic:** epic.13.supervised-execution-and-approvals.md
- **Architecture/Source Consulted:** finalise-step.ts, finalise-agent.ts, commit-step.ts, create-pr-step.ts, approval-gate-step.ts, approval-decision.ts, approval-gates.ts, state.ts, cleanup.ts, develop-story-workflow.ts, approval-gate-step.harness.ts
