# Story Review Report: Story 8.3 — Jira implementation (REST + ADF + transitions)

**Reviewed:** 2026-06-08
**Review Depth:** Standard
**Story Status:** Draft
**Overall Assessment:** GOOD

---

## Executive Summary

Story 8.3 is a high-quality, exhaustively-sourced provider-implementation story. Every `[Source: …]` claim against the existing codebase was verified accurate (11 claim clusters checked — all confirmed), all 8 ACs map to tasks, the template is fully compliant, and the embedded Mermaid sequence diagram is valid. Two **Important** issues surfaced from reading the actual 8.1 interface and the *merged* 8.2 `with-retry.ts` — both are forward-looking implementation gaps (not hallucinations about existing code) and both were resolved by user decision during this review and applied to the document.

**Critical Issues:** 0 🚨
**Important Issues:** 2 ⚠️ (both resolved + applied)
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8.5/10 (post-fix)
**Recommendation:** READY TO IMPLEMENT (after applied fixes)

> **Implementation Status**: ✅ All recommendations implemented — 2026-06-08 (story + co-located plan edited)

---

## User Decisions & Clarifications

### Unified Question Point: Consolidated Clarifications

**Q1: Output format**
- **User Decision:** Comprehensive report
- **Impact:** This report saved to `story.8.3.review.1.jira-tracker-adapter.md`.

**Q2: The merged `with-retry.ts` hard-codes `[tracker:github]`; how should the Jira adapter avoid mislabeled logs?**
- **User Decision:** Parameterize the prefix — derive the provider tag from the `ctx` arg (callers pass `jira:transitionStatus` etc.; module logs `[tracker:${ctx}]`), correct the story's claim.
- **Impact:** Story Task 1, Dev Notes, API/Interface spec, and Rollback Plan updated. A sub-task added to parameterize `with-retry.ts` **and** update the existing github-adapter call sites so GitHub logs stay correctly labelled. `with-retry.ts` is no longer "untouched by 8.3."

**Q3: Jira `postPRComment` receives a `PullRequestRef` with no issue key, yet AC1/IV4 require it to render ADF.**
- **User Decision:** Carry issueRef in input — define how `postPRComment` resolves the Jira issue key, with a coordination note touching 8.1/8.5. **Resolved via Option B** (follow-up): widen `PullRequestRef` additively with an optional `issueRef?` — the same cross-story pattern 8.2 used for `TrackerContext.projectBoardNumber?` — keeping the call site provider-agnostic.
- **Impact:** Task 4 specifies `postPRComment` reads `pr.issueRef` (explicit contract; **no** URL-parsing heuristic) and warn-no-ops when absent; a Task-4 sub-task + File Locations row + Rollback note cover the additive `tracker-adapter.ts:PullRequestRef.issueRef?` widen; Task 8 / plan group 8b add the two spec cases. The 8.5 wiring populates `pr.issueRef`. The broken `TrackerLogger` import guidance corrected to `./tracker-adapter`. **`tracker-adapter.ts` confirmed app source (this repo) — not skills infra — so the additive edit lands in 8.3's `/develop` PR, atomic with `jira-adapter.ts`.**

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Status, Story, Acceptance Criteria, Tasks/Subtasks, Dev Notes, Testing, Manual Testing Steps, Change Log, Dev Agent Record, QA Handoff, QA Report, Bug Reports). File name `story.8.3.jira-tracker-adapter.md` follows the DOTS convention. Story Statement uses As-a/I-want/So-that. ACs are a numbered list; tasks use checkbox + `(AC: …)` mapping. `github_issue: 78` present in frontmatter with a consistent body cross-reference (`[#78]`) and parent epic link (`#44`). `estimated_effort_hours: 8` present.

**Issues:** None.

---

## 2. Epic Alignment

**Status:** ALIGNED

ACs are a faithful, well-annotated transcription of epic 8 §"Story 8.3" — the compound Given/When/Then is split into discrete testable criteria with an explicit no-change-of-meaning note. Scope is correctly bounded: comment/transition/setPriority only; `openPR` and pipeline wiring explicitly deferred to 8.5. Dependencies on 8.1 (interface), 8.2 (shared `with-retry.ts`), and 6.4 (credential resolver) are documented. The R3-3 (priority not auto-set) and FR14/FR16/NFR2 mitigations are correctly carried.

**Issues:** None.

---

## 3. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

A dedicated codebase sweep verified every source-referenced claim:

- `tracker/` dir, `tracker-adapter.ts`, `resolve-tracker.ts`, `creds.ts(+spec)` — all exist as described; the injected-collaborator + relative-import-free pattern is real (`creds.ts`, `branch.ts:17`, `git-auth.ts:4-7`).
- 8.1 `TrackerAdapter` interface, `TrackerContext`, `TrackerAdapterFactory`, `factories?` injection point, `noTrackerAdapter` fallback — all present.
- `input-schema.ts:22-26` `jiraBaseUrl` — confirmed verbatim.
- `jira-transition-protocol.md` — exists; Algorithm steps 1–5 + "Hard rules — MUST NOT" + post-condition verify all match the port.
- ADR 0001 invariants 2 and 4 — confirmed.
- `coding-standards.md` #tools and #modules--imports — confirmed.
- 8.2 GitHub adapter merged (PR #82); `github-adapter.ts`/`github-factory.ts`/`with-retry.ts` present.

No invented libraries (`jira.js` is correctly flagged as a *new* dependency to add, not claimed present). The `Version3Client` API names in the plan are correctly caveated as "verify against the installed version."

### Important

- **⚠️ `with-retry.ts` log prefix is hard-coded, not `ctx`-derived.** The merged module (`with-retry.ts:47`) logs `` `[tracker:github] ${ctx} failed …` `` — the provider tag is a literal, and `ctx` is the *method name* (e.g. `'postComment'`). The story's Task 1, Dev Notes ("with-retry.ts is shared — coordinate"), and API/Interface "Non-blocking + bounded retry" note all assert the `[tracker:jira]` prefix "is passed via the `ctx` arg, not hard-coded — so the shared module needs no per-provider edit." **That is false against the merged reality.** Reusing it as-is would emit `[tracker:github]` on every Jira non-blocking log line.
  - **Resolution (Q2 — parameterize):** Story updated. The developer must change `nonBlocking` to log `[tracker:${ctx}]` and have callers pass provider-qualified ctx (`jira:transitionStatus`), and update the existing github-adapter call sites to pass `github:`-qualified ctx so GitHub logs stay correct. `with-retry.ts` is now an in-scope (small, backward-compatible) edit for 8.3 — reflected in the Rollback Plan.

- **⚠️ `postPRComment` cannot resolve a Jira issue key from `PullRequestRef`.** The fixed 8.1 signature is `postPRComment(input: { pr: PullRequestRef } & MarkerComment)` where `PullRequestRef = { url: string; number?: number }` — no issue key. Jira's `openPR` returns `{ url: '' }`, so the ref is empty for Jira. The plan's "`pr` … resolves to the Jira issue key via `issueKey(...)`" is not achievable as written, yet AC1/IV4 explicitly name `postPRComment` as ADF-rendering.
  - **Resolution (Q3 — carry issueRef):** Story updated. `postPRComment` resolves the key via a best-effort `issueKeyFromPr(pr)` (parse from `pr.url` / `pr.number`) and degrades to a logged warn no-op when unresolvable (non-blocking). A coordination note flags that 8.5 wiring must supply a resolvable key (extend `PullRequestRef`, or route Jira PR comments through `postIssueComment`) — an 8.1/8.5 interface concern, not silently assumed.

- **⚠️ (folded in) Broken `TrackerLogger` import guidance.** The plan's `import type { TrackerLogger } from './with-retry'` would not type-check: `with-retry.ts` imports that type from `./tracker-adapter` and does **not** re-export it. Canonical source is `./tracker-adapter` (8.1, `tracker-adapter.ts:35`). Corrected in the story's API/Interface spec.

---

## 4. Completeness & Gaps

**Status:** COMPLETE (post-fix)

Dev Notes are implementation-grade: data models, exact file locations, the full transition-protocol port, ADF shapes, marker-upsert mechanics, non-blocking guards, testing approach, rollback, and technical constraints. Every AC maps to ≥1 task; every IV has a corresponding test in Task 8 / the plan's test groups. The only completeness hole was the `postPRComment` issue-key mechanism (§3, Important #2), now closed by Q3.

### Optional

- 💡 Manual Testing Steps correctly scoped as "build/test gate, not app walkthrough" for a library-only story — good.

---

## 5. Consistency & Conflicts

**Status:** CONSISTENT (post-fix)

### Important (resolved)

- The Task 1 "no per-provider edit / prefix via ctx" claim was internally inconsistent with the merged `with-retry.ts` (see §3). Resolved via Q2.

### Optional

- 💡 **Marker token form.** 8.1's `MarkerComment` JSDoc example uses HTML-comment markers (`<!-- tracker:pr-opened -->`); this story uses bare tokens (`tracker:pr-opened`) with the rationale "HTML comments are not hidden in Jira ADF." For *caller-supplied* markers the adapter must embed/search `input.marker` **verbatim** regardless of form (the bare-token examples are illustrative — do not hard-code them). For the *self-originated* `signalStart` marker (`tracker:work-started`), the adapter chooses the form; a one-line note reconciling this with the project's `<!-- … -->` convention would remove the apparent mismatch. Non-blocking.

---

## 6. Quality & Clarity

**Clarity Scores:**

- Story Statement: 9/10
- Acceptance Criteria: 9/10 (discrete, measurable, each source-anchored)
- Tasks/Subtasks: 9/10 (granular, AC-mapped, with a co-located plan)
- Dev Notes: 9/10 (exceptional — near-implementation fidelity)
- Testing Guidance: 9/10 (one test per IV/key-AC, fake-client pattern specified)

**Overall Clarity:** 9/10

The story is unusually clear and self-contained. ACs are testable; the IVs encode the highest-risk behaviour (IV2 — no-fallback transition) as an explicit regression assertion. Scope/complexity is appropriate for one story (8 tasks, single coherent provider) — **no split recommended**.

### Optional

- 💡 Task 1 still phrased conditionally ("whichever provider story lands first creates it"). 8.2 has merged — see §7. Tightened during fix application.

---

## 7. Previous Story Context

**Status:** CONSISTENT (minor staleness, corrected)

Strong continuity with 8.1 (interface contract) and 8.2 (GitHub sibling). The structural-seam + injected-fake + relative-import-free patterns are correctly mirrored from 8.2. Two staleness points, both now corrected:

- 8.2 **has merged** (PR #82, commit `61d8ff2`) → `with-retry.ts` exists today. Task 1's "create only if 8.2 hasn't merged" tightened to "reuse (and parameterize per Q2)."
- Dev Notes "contrast 8.2, which **may** add `projectBoardNumber`" is stale — 8.2 **did** add it (`tracker-adapter.ts:120`). Corrected to past tense; 8.3 still needs no `TrackerContext` widening.

---

## 8. Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 2 (resolved + applied)
1. Correct the `with-retry.ts` prefix claim and add the parameterize sub-task (Q2).
2. Define `postPRComment`'s Jira issue-key resolution + fix the `TrackerLogger` import source (Q3).

### Consider (Optional) — 2
1. Reconcile the bare-token vs `<!-- … -->` marker form with one note.
2. (Applied) Tighten Task 1 conditional + correct `projectBoardNumber` staleness.

---

## Implementation Readiness Assessment

**Score:** 8.5/10 (post-fix)

**Scoring Breakdown:**

| Dimension | Score | Notes |
|-----------|-------|-------|
| Template Compliance | 10/10 | All sections present; correct naming + linkage |
| Epic Alignment | 9/10 | Faithful, well-annotated transcription |
| Technical Accuracy | 8/10 | All existing-code claims verified; 2 forward-assumption gaps (fixed) |
| Completeness | 8/10 | postPRComment mechanism was the one hole (fixed) |
| Consistency | 8/10 | Task 1 prefix claim vs merged reality (fixed) |
| Quality & Clarity | 9/10 | Exceptionally clear and self-contained |
| Previous Story Continuity | 9/10 | Strong; minor staleness (fixed) |

**Overall:** 8.5/10 — no floor-gate trigger (Technical Accuracy 8 ≥ 6, Completeness 8 ≥ 6).

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** (after the applied fixes). Zero Critical issues; the two Important issues are resolved by user decision and applied to the document.

---

## Next Steps

1. Read Dev Notes + the co-located plan before starting.
2. Reuse and **parameterize** `with-retry.ts` (provider tag from `ctx`; update github call sites).
3. Implement `postPRComment` with `issueKeyFromPr(pr)` + warn-no-op fallback; coordinate the key-supply contract with 8.5.
4. Run `npm test` + `./node_modules/.bin/tsc --noEmit` + confirm `src/mastra/index.ts` untouched (IV5).
5. Proceed via `/develop` once status is `Ready for Development`.

---

## Review Metadata

- **Reviewer:** review-story (interactive)
- **Review Date:** 2026-06-08
- **Review Depth:** Standard
- **Story File:** docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/stories/story.8.3.jira-tracker-adapter/story.8.3.jira-tracker-adapter.md
- **Parent Epic:** epic.8.tracker-integration-adapter.md
- **Architecture Docs Consulted:** tracker-adapter.ts, with-retry.ts, creds.ts, branch.ts, git-auth.ts, input-schema.ts, jira-transition-protocol.md, adr.0001, coding-standards.md
</content>
</invoke>
