# Story Review Report: Story 8.4 — Bitbucket implementation (REST v2 PRs)

**Reviewed:** 2026-06-08
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 8.4 is a tightly-scoped, well-sourced provider-library story that builds correctly on the merged Story 8.1 interface and mirrors the merged 8.2 (GitHub) / 8.3 (Jira) sibling patterns. Every method signature, file location, and architectural claim was verified against the live codebase and matches. Two minor consistency issues — a muddled `BitbucketClient.createPullRequest` seam contract and a now-stale "no `withRetry` symbol exists" claim — are easily corrected and do not block implementation.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT (after applying the two Important fixes)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-08

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: How should the `BitbucketClient.createPullRequest` seam contract be resolved (flat `{title, body, head, base}` vs Bitbucket `source`/`destination` shape)?**

- **User Decision:** Seam = `head`/`base`; the factory translates (`head`→`source.branch.name`, `base`→`destination.branch.name`, `body`→`description`).
- **Impact:** The `BitbucketClient` interface stays provider-agnostic and symmetric with the 8.2/8.3 structural seams; the thin `bitbucket-factory.ts` is the only REST-aware module. Task 3's snippet and the endpoint table note must be reconciled to this single contract.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present: Status, Story (As a/I want/So that), Acceptance Criteria (numbered), Tasks/Subtasks (checkboxed, AC-mapped), Dev Notes (with Testing, Manual Testing Steps, Data Models, API/Interface Spec, File Locations, Technical Constraints, Sequence diagram), Change Log (table), Dev Agent Record, QA Handoff, QA Report, Bug Reports.

- File naming `story.8.4.bitbucket-tracker-adapter.md` follows the `story.[epic].[story].[kebab-name].md` convention. ✅
- No unfilled placeholders in agent-authored sections. The `_To be populated by the development agent._` / `[Date]` / `[Name]` placeholders are in the Dev Agent Record and QA Handoff sections, which are correctly left for downstream agents. ✅
- Manual Testing Steps present and correctly framed: library-only story → build/test gate is the verification surface, not an app walkthrough. ✅

### Issues
None.

---

## 2. Epic Alignment

**Status:** ALIGNED

Verified against `epic.8.tracker-integration-adapter.md` §"Story 8.4".

- Epic scopes 8.4 to **`openPR` + `postPRComment` only** via `fetch` against Bitbucket REST v2 — story AC1/AC4 match exactly. ✅
- Epic mandates **"Bitbucket rides `fetch` with no new dependency"** — story AC1 + File Locations commit to no `package.json` edit. ✅
- Epic Integration Verification ("a forced failure is non-blocking… `tsc --noEmit` clean") maps to story IV1/IV4. ✅

### Issues
#### Optional
- Story ACs 2 (openPR idempotency) and 3 (marker upsert) are **more specific** than the epic's compound Given/When/Then. This is a faithful materialization of ADR 0001 invariant 4 (epic-wide), not scope creep — the transcription note at line 42 acknowledges the split. No change required.

---

## 3. Technical Accuracy

**Status:** ACCURATE (2 minor issues)
**Hallucinations Detected:** 0

Every technical claim was traced to source and verified against the live codebase:

- `TrackerAdapter` interface (`src/mastra/tools/develop-story/tracker/tracker-adapter.ts`): `openPR({head,base,title,body}): Promise<PullRequestRef>`, `postPRComment({pr} & MarkerComment): Promise<void>`, plus `signalStart`, `transitionStatus`, `setPriority`, `postIssueComment`, `closeIssue`, `moveBoard` — story's "eight async methods" + degraded no-op set (AC4) is **exactly correct**. ✅
- `PullRequestRef { url; number?; issueRef? }`, `TrackerContext`, `TrackerAdapterFactory = (ctx) => TrackerAdapter` — all match. ✅
- `with-retry.ts`: `withRetry<T>(fn, {attempts?, backoffMs?})` (default 2, rejects on exhaustion) + `nonBlocking<T>(fn, log, ctx, fallback)` (logs `[tracker:${ctx}]` at warn, returns fallback, never logs token) — story's contract description matches the merged module. ✅
- State/detection: `repoOwner`/`repoName` on state; `bitbucket.org` → `'bitbucket'` in `repo-url.ts` — confirmed. ✅
- Factory pattern (thin factory is the only real-`fetch` module; injected structural client seam) — confirmed present in `github-factory.ts` / `jira-factory.ts`. ✅

### Issues
#### Important
- **⚠️ Stale codebase claim.** Lines 66 and 100 state *"grep confirms no `withRetry` symbol exists today"*. This is **no longer true** — `with-retry.ts` already exists, created by Story 8.2 (merged PR #82) and reused by 8.3. The story's logic is still correct (Task 1 is conditional: "reuse if present"), but the parenthetical is misleading and collapses two task branches:
  - **Task 1** is now a **reuse/verify-existing** step, not a create.
  - **Task 7's** sub-bullet *"If `with-retry.ts` is created by this story… add `with-retry.spec.ts`"* is **moot** (the spec already ships with 8.2). 
  - **Recommendation:** Update lines 66/100 to "`with-retry.ts` already exists (created by Story 8.2, PR #82) — reuse it; do not re-create" and mark Task 7's conditional spec bullet as N/A.

#### Optional
- **💡 Marker form wording.** AC3 (line 46) and line 148 assert the marker is a *"plain token"* (e.g. `tracker:pr-opened`), explicitly contrasting the interface's `MarkerComment` JSDoc example `'<!-- tracker:pr-opened -->'` (HTML comment). Because the `marker` value is **caller-supplied** (8.5 wiring) and the adapter does a substring match on `content.raw`, both forms work. The wording implies the *adapter* chooses the form, which it does not. Reword to "the marker (caller-supplied) is matched as a substring of `content.raw`, so its render form is irrelevant" to avoid contradicting the 8.1 interface example.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (1 clarification)

- Every AC maps to at least one task (AC1→T3, AC2→T3, AC3→T4, AC4→T5, AC5→T3/T4/T5, AC6→T2/T6, AC7→T6). ✅
- File locations are concrete and align with the existing `tracker/` tree. ✅
- Testing section names framework (`node:test`), run command, fake-client strategy, and a coverage target per IV/AC. ✅
- `estimated_effort_hours: 4` present and consistent with a small additive library story (7 tasks, low risk, no new dep). ✅

### Issues
#### Optional
- **💡 Idempotency-match location unstated.** `BitbucketPr` is typed `{ id; links }` — it carries **no branch fields**. AC2/Task 3 require matching an open PR by the `head`→`base` pair. Since `BitbucketPr` has no `source`/`destination`, the head→base filtering must happen **inside `listOpenPullRequests({head, base})`** (the seam returns only matching PRs; the adapter then checks for a non-empty result). The endpoint table note (line 138) implies this, but it is not explicit in Task 3. Add one line: "`listOpenPullRequests` returns only PRs matching the `head`→`base` pair; the adapter returns `values[0]`'s ref if non-empty — it does not filter on `BitbucketPr` (which has no branch fields)."

---

## 5. Consistency & Conflicts

**Status:** CONFLICTS FOUND (1 internal)

### Issues
#### Important
- **⚠️ `createPullRequest` seam contract contradiction.** The same client method is described three ways:
  - API/Interface Spec (line 123–125): `createPullRequest({ title, body, head, base }): Promise<BitbucketPr>` (flat)
  - Task 3 (line 73): `createPullRequest({ title, body, source: { branch: { name: head } }, destination: { branch: { name: base } } })` (REST shape)
  - Endpoint table (line 139): REST body uses `description`, not `body`
  
  **Resolved by Q1:** seam = flat `{title, body, head, base}`; the factory translates `head`→`source.branch.name`, `base`→`destination.branch.name`, `body`→`description` when it performs the real `fetch`. 
  - **Recommendation:** Fix Task 3's snippet to call `createPullRequest({ title, body, head, base })` and move the `source`/`destination` + `description` mapping into the factory description (Task 6 / endpoint table), so the seam stays provider-agnostic and symmetric with 8.2/8.3.

#### Optional
- The `listOpenPullRequests({head, base})` seam similarly hides head→base filtering — see §4. Keep the same seam-vs-factory boundary crisp across both methods.

---

## 6. Mermaid Diagram Validation

**Status:** PASS

The `sequenceDiagram` (lines 225–248) is syntactically valid and architecturally faithful: three participants (Stage / Adapter / REST), correct `alt` branches for openPR (existing-ref vs create) and postPRComment (edit-in-place vs create), and the closing note that every branch terminates in a plain `return` (non-blocking, FR16). The YAML metadata header documents assumptions. No architectural violations encoded. No changes needed.

---

## 6.6 Wireframe Verification

**Status:** N/A — backend provider library, no UI surface. No wireframe applicable.

---

## 7. Quality & Clarity

**Clarity Scores:**
- Story Statement: 10/10
- Acceptance Criteria: 9/10 (testable, IV-paired; AC3 marker-form wording is the only nit)
- Tasks/Subtasks: 8/10 (AC-mapped and concrete; the `createPullRequest` snippet and stale grep note cost a point)
- Dev Notes: 9/10 (exceptionally well-sourced; the seam-shape inconsistency is the one rough edge)
- Testing Guidance: 10/10 (one coverage target per IV/AC, fake-client strategy explicit)

**Overall Clarity:** 9/10

- Scope/size: 7 tasks, ~4h, single concern (provider library) — **not oversized**; no split needed.
- ACs are measurable and each has a matching Integration Verification. ✅

### Issues
None beyond those already captured in §3/§5.

---

## 8. Previous Story Context

**Status:** CONSISTENT (1 continuity nit)

Story correctly positions itself as a parallel sibling of 8.2/8.3 on the 8.1 interface, reuses the shared `with-retry.ts`, and mirrors the factory/adapter split. The only continuity issue is the stale "no `withRetry` symbol exists today" claim (§3 Important) — 8.2 has since merged and created it. Updating that note brings the story into line with the now-merged sibling reality.

---

## Tracker Linkage

- `github_issue: 79` present in frontmatter; body cross-reference `[#79]` and parent epic `[#44]` consistent. ✅ (Platform: GitHub.)

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2
1. ✅ **Reconcile the `createPullRequest` seam contract** — Task 3 snippet now calls flat `createPullRequest({title, body, head, base})`; the factory-translates note (head→source, base→destination, body→description) added. The interface block (line 123–125) was already flat, so it and the endpoint table (the wire shape) are now consistent.
2. ✅ **Update the stale `with-retry.ts` claim** — Task 1 reworded to "reuse (already exists, Story 8.2 PR #82)"; the Dev Notes coordination note updated; Task 7's conditional `with-retry.spec.ts` bullet marked N/A.

### Consider (Optional) — 2
1. ✅ **Marker-form wording** — the API/Interface Spec marker note now states the marker is caller-supplied (8.1 `MarkerComment`) and substring-matched in `content.raw`, so render form is irrelevant; removed the "plain token rather than HTML comment" assertion.
2. ✅ **State the idempotency-match location** — Task 3 now notes `listOpenPullRequests({head, base})` returns only head→base matches (seam/factory filters via `source`/`destination`; `BitbucketPr` has no branch fields), so the adapter just returns `values[0]` if non-empty.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**
- Template Compliance: 10/10
- Epic Alignment: 10/10
- Technical Accuracy: 8/10
- Completeness: 9/10
- Consistency: 7/10
- Quality & Clarity: 9/10
- Previous Story Continuity: 9/10

**Floor Gate:** Not triggered (Technical Accuracy ≥ 6 and Completeness ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — score ≥ 8, zero Critical issues. The two Important issues are documentation-consistency fixes that a developer cross-referencing the merged 8.2/8.3 adapters would resolve correctly anyway; applying them up front removes the ambiguity entirely.

**Justification:** All structural, technical, and alignment dimensions verified against the live codebase with no hallucinations and exact interface matches. The remaining issues are internal-consistency polish, not gaps or inaccuracies in the design.

---

## Next Steps

Apply the two Important fixes (and optionally the two clarifications), then run `/develop` to begin implementation. The story is otherwise ready for a clean, additive, no-new-dependency build.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-08
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/stories/story.8.4.bitbucket-tracker-adapter/story.8.4.bitbucket-tracker-adapter.md
- **Parent Epic:** epic.8.tracker-integration-adapter.md
- **Architecture Docs Consulted:** tracker-adapter.ts, with-retry.ts, github-factory.ts/jira-factory.ts (sibling patterns), creds.ts, state.ts, repo-url.ts, coding-standards.md
