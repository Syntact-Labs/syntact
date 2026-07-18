# Story Review Report: Story 8.5 — Wire adapter calls into stages (non-blocking)

**Reviewed:** 2026-06-08
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 8.5 is the terminal story of Epic 8 — it ships the resolution step + non-blocking stage-hook seam that wires the tracker adapter (8.1) and its three provider factories (8.2 GitHub, 8.3 Jira, 8.4 Bitbucket) into the develop-story pipeline. The story is exceptionally well-sourced: nearly every `[Source: …]` citation was verified against the live codebase and found accurate, the foundation (interface, factories, `with-retry.ts`, `resolve-tracker.ts`, schemas) is all merged and present, and the epic's single compound AC is faithfully decomposed into 7 testable criteria. Two **Important** consistency issues remain — a marker-ownership claim that the merged 8.1 interface contradicts, and a type-stripping import constraint that the `resolveTrackerAdapter` helper violates — both of which would mildly confuse implementation but are determinate to fix.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 4 💡

**User Clarifications:** 0 questions asked (all findings are determinate code-verifiable corrections, not ambiguities requiring a decision)
**Implementation Readiness:** 8/10
**Recommendation:** ✅ READY TO IMPLEMENT (with two should-fix refinements)

> **Implementation Status**: ✅ Critical/Important recommendations implemented — 2026-06-08 (I-1, I-2 applied; O-1, O-2 applied; O-3 no-op; O-4 not applied)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

No clarifying questions were required. Every finding below is a determinate correction verifiable against the merged 8.1 interface or the cited source files — there is no genuine ambiguity, no scope/split decision (5 cohesive tasks, ~8h), and no UI/wireframe opportunity (library + workflow-step code only). Recommendations are presented directly.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a/I want/So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkboxes with AC mappings), Dev Notes, Testing, Manual Testing Steps, Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports. No unfilled placeholders in core sections. Filename `story.8.5.wire-tracker-into-stages.md` follows the DOTS-for-structure / hyphens-in-name convention correctly.

**Tracker linkage (GitHub):** `github_issue: 80` in frontmatter; body cross-reference `[#80](https://github.com/Gamaroff/syntact/issues/80)` present. Verified live: issue **#80 is OPEN**, title `[Story 8.5] Wire adapter calls into stages (non-blocking)` — matches. Parent epic `[#44]` linked. No issues.

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

- The epic defines Story 8.5 as **one compound Given/When/Then** (a single Given + When over the five side-effects, with chained `And` clauses for non-blocking / exactly-once / idempotent-resume). The story splits this into 7 discrete, testable ACs and **explicitly flags the split** (AC preamble, line 44) — verified faithful, no meaning changed.
- The **five enumerated side-effect purposes** — start signal, status transition, PR open, PR comment, issue close — match the epic's `When` clause verbatim.
- The **scope boundary with global Epic 10/12** (pipeline-stage assembly lives elsewhere) is correctly identified and well-justified; the story ships the seam + the call-site contract table the assembling epic consumes, consistent with the epic's Story Flow (8.5 depends only on 8.1–8.4).
- FR16/NFR2 (non-blocking), ADR 0001 invariants 2 & 4, and the rollback plan all align with the epic.

### Issues

#### Optional
- The adapter exposes **8 methods** (`signalStart`, `transitionStatus`, `setPriority`, `openPR`, `postPRComment`, `postIssueComment`, `closeIssue`, `moveBoard`); the story wires hooks for **5**. This is intentional (matches the epic's five enumerated purposes), but `moveBoard` is named in the epic's IV ("no duplicate … board move") and `postIssueComment` is the likely vehicle for the start-signal comment. Worth a one-line Dev Note clarifying that board moves / issue comments are reached *inside* `transitionStatus` / `signalStart` rather than via dedicated hooks, so the omission reads as deliberate.

---

## 3. Technical Accuracy

**Status:** ACCURATE (minor source drift)
**Hallucinations Detected:** 0

Cross-referenced every major claim against the codebase. All foundational artifacts the story depends on exist and behave as described:
- `resolve-credentials-step.ts` publishes `trackerToken`/`gitCredential` to `requestContext`, imports `resolveSecret` from `../../../tools/develop-story/auth/secret-backend`, uses `createStep({ id, description, inputSchema, outputSchema, stateSchema, execute })` ✓
- `with-retry.ts` exports `withRetry` **and** `nonBlocking` with signature `nonBlocking(fn, log, ctx, fallback)` ✓ (matches the hook examples)
- `tracker-adapter.ts` exports `TrackerAdapter`, `TrackerContext`, `TrackerAdapterFactory`, `MarkerComment`, `PullRequestRef`, `TrackerLogger`, `TrackerProvider` ✓
- `resolve-tracker.ts` exports `resolveTracker` (arg shape matches) and `noTrackerAdapter` ✓
- All three factories present: `githubTrackerFactory`, `jiraTrackerFactory`, `bitbucketTrackerFactory` ✓
- `resolveTrackerToken` returns `string | null` ✓; state/input schema fields all present ✓; `package.json` test script is `node --experimental-strip-types --test "src/**/*.spec.ts"` ✓
- No assembled workflow exists (`index.ts` = weatherAgent only); target files `resolve-tracker-step.ts` / `tracker-hooks.ts` correctly do **not** yet exist ✓
- ADR 0001 invariant 2 ("consequential side-effects only by deterministic step code; never agent-callable") and invariant 4 ("the adapter/stage owns any verify-then-retry loop; callers invoke once") are **accurately** characterized, and the (2, 4) numbering is correct ✓

### Issues

#### Important
- **(I-1) Marker-ownership claim contradicts the merged 8.1 interface.** Dev Notes ("Marker tokens are owned at the call site (the hook), not the adapter") and Task 2 ("Each hook owns the per-purpose marker … e.g. `signalStart`/`openPR`/`closeIssue` … comment markers") overstate. In the merged `tracker-adapter.ts`, **only** `postPRComment` and `postIssueComment` accept a marker (via `MarkerComment = { marker; body }`). `signalStart({ issueRef })`, `openPR(...)`, and `closeIssue({ issueRef })` take **no marker parameter** — any "work-started"/"finalised" marker is owned *inside* the adapter (8.2–8.4), not the hook. Consequently the `MARKERS` map (`workStarted`, `prOpened`, `finalised`) has only `prOpened` actually wireable (to `postPRComment`); `workStarted`/`finalised` would be dead constants.
  - **Location:** Dev Notes "Previous Story Insights" bullet 3; Tasks/Subtasks Task 2 bullet 2; `MARKERS` const in the API/Interface code block.
  - **Recommendation:** Reword to "markers are supplied by the caller **only on the comment methods** (`postPRComment`/`postIssueComment`); `signalStart`/`closeIssue` own their markers internally in the provider adapter." Either drop `workStarted`/`finalised` from the hook-side `MARKERS` map or document them as the markers passed to a `postIssueComment` start/finalise comment (if that is the intended path).

#### Optional
- **(O-1) Line-number drift in `[Source:]` citations.** `bind-sandbox-step.ts:60` is cited 3× (AC1, Task 1, Dev Notes "Previous Story Insights" / Technical Constraints) for `requestContext.set('sandbox', …)`, but the call is at **line 47**. Similarly `resolve-credentials-step.ts:56-57` is cited for the `trackerToken` publish, which is at **line 58**. File + symbol are correct; only the line anchors are stale (file evolved after citation). Refresh or drop the line numbers.
- **(O-2) Stale `content.raw` reference.** Dev Notes cites "story.8.4 AC3 (marker token appended to `content.raw`)", but the merged `MarkerComment` field is `body`, not `content.raw`. The hook example itself correctly uses `body` — only the prose reference is stale.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (one constraint contradiction)

- Every AC (1–7) is mapped to at least one task **and** to an Integration Verification item (IV1–IV4); ACs and IVs cross-reference cleanly.
- File locations are concrete and correct (co-located in the existing `tracker/` and `steps/` dirs).
- Testing is fully specified: framework (`node:test`), injected fakes (recording `TrackerAdapter`, stub `requestContext`/`resolveSecret`/factory), per-IV coverage targets, no external IO. No "just write tests" vagueness.
- Manual Testing Steps correctly scoped as a build/test gate (no app surface) — appropriate for library + workflow-step code; includes Prerequisites, Verification Steps, and Edge Cases.
- Rollback Plan present and accurate (purely additive; revert = delete new files).

### Issues

#### Important
- **(I-2) Type-stripping import constraint contradicts the `resolveTrackerAdapter` helper.** Task 2 and Technical Constraints assert `tracker-hooks.ts` stays "relative-import-free at runtime apart from the sibling `./with-retry` (`nonBlocking`) and `import type` of the 8.1 interface." But the shipped `resolveTrackerAdapter` helper falls back to `noTrackerAdapter` (`… ?? noTrackerAdapter`), which is a **runtime value** exported from `./resolve-tracker` — requiring a third runtime relative import the stated constraint does not permit. The good news: `resolve-tracker.ts` only imports `./creds.ts` (import-free value module) + type-only `./tracker-adapter`, so it **does** type-strip cleanly — the import is *safe*, but the story's own constraint wording is self-contradictory and would confuse a dev who follows it literally (e.g. they might inline a duplicate log-only adapter to avoid the "forbidden" import).
  - **Location:** Tasks/Subtasks Task 2 (final bullet); Technical Constraints "Type-stripping discipline (hooks module)"; the `resolveTrackerAdapter` line in the API/Interface code block.
  - **Recommendation:** Amend the constraint to: "relative-import-free at runtime apart from `./with-retry` (`nonBlocking`), a value import of `noTrackerAdapter` from `./resolve-tracker` (itself type-strip-safe), and `import type` of the 8.1 interface." Confirm the spec still runs under `--experimental-strip-types` (it will — the transitive chain is clean).

#### Optional
- **(O-3) `estimated_effort_hours: 8`** is consistent with the rubric (7 ACs, 5 tasks, medium risk, 2 source + 2 spec files, no new deps). No action needed — noted for completeness.

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (minor, internal)

The two Important findings above (I-1 marker ownership, I-2 import constraint) are fundamentally internal-consistency issues — the story's narrative/constraints diverge from its own code examples and the merged interface. Beyond those:

- Internal AC↔Task↔IV alignment is strong and self-consistent.
- The `requestContext.set('trackerAdapter', …)` publish pattern is consistent with the cited `sandbox`/`trackerToken` precedents (NFR8 — ephemeral, never snapshotted).
- The hook signatures are explicitly hedged as "indicative — match the exact `TrackerAdapter` method args from the merged 8.1," which correctly inoculates against the minor arg-shape drift; verified the merged interface matches the examples closely (`nonBlocking(fn, log, ctx, fallback)`, `postPRComment({ pr, marker, body })`).

### Issues
Covered under §3 (I-1) and §4 (I-2).

---

## 6. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10
- Tasks/Subtasks: 9/10
- Dev Notes: 8/10 (marker-ownership + import-constraint wording)
- Testing Guidance: 10/10

**Overall Clarity:** 9/10

The story is unusually rigorous and well-organized: bolded AC headlines, explicit IV-to-AC mapping, a per-stage call-site contract table for the Epic 10 hand-off, a clean Project-Structure-Note resolving the scope boundary, and a syntactically valid `sequenceDiagram` (participants declared, `alt/else` balanced, conveys the non-blocking + idempotent-resume flow accurately). No ambiguous/unmeasurable ACs. Scope is cohesive — 5 tasks, ~8h, no split indicated.

**Mermaid diagram:** PASS — the sequence diagram correctly models resolve-credentials → resolve-tracker → publish, and the per-stage hook → adapter call with the `alt` (reject/noTracker → log+return) vs `else` (success → idempotent) branches. Carries a `yaml` assumptions block; consider the canonical `<!-- mermaid-architect: … -->` metadata header for tooling consistency (optional).

### Issues

#### Optional
- **(O-4)** Diagram metadata uses a free `yaml` block rather than the canonical mermaid-architect HTML-comment header. Cosmetic.

---

## 7. Previous Story Context

**Status:** CONSISTENT

The story explicitly carries forward facts from 8.1–8.4 in a "Previous Story Insights" block (single entry point `resolveTracker`, factories as the only new imports, shared `with-retry.ts`/`nonBlocking`, `requestContext` publish channel). **All carried-forward facts were verified present and accurate** in the merged codebase — the three factories exist, `with-retry.ts` exports `nonBlocking`, and `requestContext` precedents (`sandbox`, `trackerToken`, `gitCredential`) are real. The only deviation is the marker-ownership characterization (I-1), where the carried-forward narrative outran the merged interface.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0 issues
None.

### Should Fix (Important) — 2 issues

✅ **Applied 2026-06-08.**

1. **(I-1) Correct the marker-ownership narrative.** State that markers are caller-supplied **only** on `postPRComment`/`postIssueComment` (via `MarkerComment = { marker; body }`); `signalStart`/`openPR`/`closeIssue` carry no marker param — those markers live inside the provider adapter. Reconcile/trim the `MARKERS` map (only `prOpened` is hook-wireable as written).
2. **(I-2) Fix the type-stripping import constraint.** Amend Task 2 / Technical Constraints to permit the `noTrackerAdapter` value import from `./resolve-tracker` (which is itself type-strip-safe), since `resolveTrackerAdapter`'s fallback requires it. The current "apart from `./with-retry` only" wording is self-contradictory.

### Consider (Optional) — 4 items

1. ✅ **(O-1)** Refresh stale line anchors: `bind-sandbox-step.ts:60` → `:47` (3 places); `resolve-credentials-step.ts:56-57` → `:54-58`. *(applied)*
2. ✅ **(O-2)** Fix the stale `content.raw` reference (merged field is `body`). *(applied)*
3. **(O-3)** `estimated_effort_hours: 8` confirmed reasonable — no change (no-op).
4. ⏭️ **(O-4)** Optionally adopt the canonical mermaid-architect metadata header; add a one-line note that `moveBoard`/`postIssueComment` are reached inside `transitionStatus`/`signalStart` (deliberate 5-of-8 hook coverage). *(skipped — cosmetic)*

---

## Implementation Readiness Assessment

**Score:** 8/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 9/10
- Technical Accuracy: 8/10
- Completeness: 9/10
- Consistency: 7/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**
- ✅ **READY TO IMPLEMENT**: Score ≥ 8, zero Critical issues, no floor-gate trigger (Technical Accuracy and Completeness both ≥ 6).

**Justification:** The foundation is fully merged and verified, the ACs are faithful and testable, and the testing strategy is concrete. The two Important findings are internal-consistency corrections to Dev-Notes guidance — a competent developer who follows the story's own instruction to "match the merged 8.1 interface" would reconcile them naturally, but fixing them now removes avoidable friction.

---

## Next Steps

Story is ready for implementation once the two Important refinements are applied. Recommended sequence:
1. Apply I-1 and I-2 (and O-1/O-2 while editing) — see Step 9.5 offer below.
2. Implement Task 1 (`resolve-tracker-step.ts`) mirroring `resolve-credentials-step.ts`.
3. Implement Task 2 (`tracker-hooks.ts`) — reconcile hook arg shapes against the merged `tracker-adapter.ts` (`nonBlocking(fn, log, ctx, fallback)`, `postPRComment({ pr, marker, body })`).
4. Tasks 3–5 (call-site contract doc, co-located specs, verification: `npm test` + `tsc --noEmit` + `git status src/mastra/index.ts` clean).

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-08
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/stories/story.8.5.wire-tracker-into-stages/story.8.5.wire-tracker-into-stages.md
- **Parent Epic:** epic.8.tracker-integration-adapter.md (#44)
- **Architecture Docs Consulted:** adr.0001.pipeline-lifecycle-and-side-effect-ownership.md; concepts/coding-standards.md; concepts/source-tree.md
- **Code Verified:** tracker-adapter.ts, resolve-tracker.ts, with-retry.ts, creds.ts, the three provider factories, resolve-credentials-step.ts, bind-sandbox-step.ts, state.ts, input-schema.ts, index.ts, package.json
