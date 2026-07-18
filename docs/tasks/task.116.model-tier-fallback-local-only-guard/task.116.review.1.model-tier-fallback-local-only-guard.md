# Task Review Report: Task 116 - Configurable per-tier model fallback + MODEL_LOCAL_ONLY enforcement guard

**Reviewed:** 2026-07-15
**Review Depth:** Standard
**Task Status:** Planned
**Overall Assessment:** EXCELLENT

---

## Executive Summary

task.116 is a well-scoped, additive/opt-in infrastructure task closing a real gap (silent cloud
fallback in a nominally "local-only" deployment) identified by a direct source audit of
`src/mastra/agents/model-config.ts`. Every code-level claim in the task and its co-located plan
(function names, line ranges, existing env-var conventions) was verified against the live source
during authoring and re-confirmed by the review's pre-pass agents. No critical or important issues
were found; one optional, purely informational note is recorded below.

**Critical Issues:** 0 🚨
**Important Issues:** 0 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 0 questions asked (none met the bar for genuine ambiguity/conflict — see
Pre-Pass Findings below)
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Pre-Pass Findings (Phase 1.5)

Two parallel read-only Explore agents ran before interactive review.

**Agent B — Architecture Alignment:** `alignment: drift` (one low-severity finding)
- `library` / low: `DEEPSEEK_BASE_URL` is not explicitly named in `docs/architecture/concepts/tech-stack.md`
  — only implied generically. **Disposition:** informational only, no action required. This env var
  is pre-existing (introduced by `viaDeepSeek`, predates this task) and is already documented in
  `model-config.ts`'s own JSDoc and `.env.example`'s DeepSeek block — task.116 only *reads* it (for
  the `MODEL_LOCAL_ONLY` self-hosted-DeepSeek exception), it does not introduce or change it.
  `tech-stack.md`'s lack of per-env-var detail is a pre-existing, out-of-scope documentation gap
  unrelated to this task. Recorded as the one Optional item below.

**Agent C — Codebase Already-Implemented Scan:** `implementation_status: not-implemented`
- `resolveTierModel` / `resolveScorerModel` / `rawTierIdChain` — found at
  `src/mastra/agents/model-config.ts` (correctly identified as the pre-existing baseline functions
  this task extends, not new deliverables).
- `TIER_FALLBACK_ENV_VAR`, `MODEL_LOCAL_ONLY_ENV_VAR`, `isLocallyRoutable` — not found anywhere
  (correct: none of task.116's new symbols exist yet).
- `scripts/smoke-local-only.ts` — not found, no `package.json` entry (correct: Phase 3 deliverable,
  not yet created).

No drift between the task's claims and actual repository state — the scan confirms a clean starting
point with nothing already implemented and nothing hallucinated.

---

## 1. Template Structure Compliance

**Status:** PASS

### Validation performed

- All 11 mandatory sections present (Overview, Motivation, Technical Background, Scope, Breaking
  Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment,
  Rollback Plan), plus Progress Tracking, References, Notes.
- File naming: `task.116.model-tier-fallback-local-only-guard.md` — dots as structural separators,
  hyphens within the descriptive name, lowercase, `.md` extension. ✅ Compliant.
- Directory: `docs/tasks/task.116.model-tier-fallback-local-only-guard/`. ✅ Compliant.
- Plan file: `task.116.plan.model-tier-fallback-local-only-guard.md`, co-located. ✅ Compliant.
- Metadata: `status: planned` (valid per this repo's accepted vocabulary — `planned` / `in progress`
  / `accepted` / `cancelled` / `deferred`), `priority: Critical`, `estimated_effort_hours: 8`
  (rubric-confirmed, see §4 below), `category: infrastructure`.
- OKF frontmatter conformance: `type: task` present ✅, `description` present ✅, `tags` is a YAML
  list ✅.
- Placeholder scan: `grep -nE '\[TBD\]|\[TODO\]|\[PLACEHOLDER\]|\?\?\?|\[Description\]'` across both
  task and plan files — zero matches. The only `TBD` in the document is `assignee: TBD`, which is
  the template's own standard default (not a content placeholder) — not a gap.
- Tracker issue linkage: `github_issue: 444` present, verified live via `gh issue view` at creation
  time (issue exists, added to project board, priority `P0` + estimate `8h` set on both linked
  boards). Body cross-reference link `**GitHub Issue**: [#444](...)` present immediately after the
  Status line.

### Issues

None.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

### Validation performed

Every code-level claim in the task and plan was sourced directly from a live read of
`src/mastra/agents/model-config.ts`, `model-config.spec.ts`, `scripts/show-models.ts`,
`.env.example`, `docs/deployment/model-provider-contract.md`, `CHANGELOG.md`, and `package.json`
during authoring (not inferred). Specifically verified:

- `TIER_DEFAULTS` / `TIER_ENV_VAR` shape and line ranges (49-68).
- `resolveTierModel` (275-293) and `rawTierIdChain` (355-368) override logic — confirmed the
  primary-only override behavior the task extends.
- `resolveScorerModel` (318-326) and `SCORER_DEFAULT_MODEL` (`google/gemini-2.5-flash`).
- The four `via*` mapper prefixes (`OPENAI_COMPATIBLE_PROVIDER_PREFIX`, `DEEPSEEK_PROVIDER_PREFIX`,
  `OPENMODEL_PROVIDER_PREFIX`, `OPENROUTER_PROVIDER_PREFIX`) and their keyless/keyed semantics.
- The off-by-default `'1'`-string boolean-flag convention (`PIPELINE_WRITE_DEV_RECORD_TOKENS ===
  '1'` at `commit-step.ts:266`) vs. the on-by-default `!== '0'` kill-switch convention
  (`PIPELINE_TOOLCALL_REPAIR`, `tool-call-repair.ts:81`) — confirmed via a dedicated Explore agent
  before drafting; the task correctly picks the off-by-default pattern and explains why.
- `scripts/show-models.ts`'s existing banner-line structure and `scripts/smoke-openai-compatible.ts`'s
  header-comment style, both mirrored by the new Phase 3 deliverables.
- The existing `model-config.spec.ts` test shapes (e.g. the `'replaces the primary model only and
  retains the committed fallback'` test) that the plan's new fallback-override tests explicitly
  mirror.
- No invented libraries, frameworks, or APIs. No file paths that don't exist or don't match project
  structure.

### Issues

None Critical or Important.

#### Optional
- **DEEPSEEK_BASE_URL not named in tech-stack.md** (pre-pass Agent B, low severity): pre-existing,
  out-of-scope documentation gap; task.116 reads this existing env var, does not introduce it.
  No action required within this task.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

### Validation performed

- All 3 phases have: clear purpose, explicit risk level, specific files, checkbox-level changes,
  and explicit phase dependencies.
- Every "Changes" bullet names a specific function, env var, or file — none are vague
  ("update the resolver" style). E.g. "Add `TIER_FALLBACK_ENV_VAR` map and apply it in
  `resolveTierModel` (replace `chain[1]`, retain `defaults[1].maxRetries`)" — specific enough for a
  developer to implement without guesswork.
- The co-located plan file (`task.116.plan.model-tier-fallback-local-only-guard.md`) supplies
  concrete code snippets for every changed function and every new test case, going beyond the task
  doc's "what" into "how" — appropriate division per this skill's plan-file convention.
- Effort estimate: frontmatter `estimated_effort_hours: 8`. Rubric recompute (per
  `references/effort-estimation-rubric.md`): 13 Success Criteria items, 12 top-level Implementation
  Plan checkboxes, 8 distinct files in Files Summary, `category: infrastructure` (no risk_level
  field set on tasks in this repo — treated as absent per rubric rule), no exact
  integration/migration/webhook keyword hits.
  `2 (base) + min(13-3,4)=4 + min((12-4)*0.5,4)=4 + 0 (risk absent) + 1 (files>5) + 0 (no
  integration keyword) = 11 raw hours → snaps to 8h`. **Matches frontmatter exactly — no
  divergence flag.** (This was also confirmed with the user via `AskUserQuestion` during
  `/create-task` Step 4.4, who accepted the 8h recommendation.)

### Issues

None.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

### Validation performed

- **Internal consistency**: Overview's stated scope (fallback override + `MODEL_LOCAL_ONLY` guard)
  matches the Implementation Plan's 3 phases exactly; Files Summary's 8 files match the files named
  across all 3 phases with no orphans in either direction.
- **Testing completeness**: Unit tests cover every new branch (fallback override, guard throw ×4
  shapes, guard pass, deepseek self-host exception ×2, openmodel/openrouter rejection, regression
  no-op ×2, scorer guard, attribution lockstep). Integration tests cover the two CLI scripts
  end-to-end. Contract tests confirm no existing exported signature changes. Consumer tests confirm
  the zero-token/mocked suite is unaffected when the flag is unset.
- **Rollback completeness**: Immediate/Partial/Forward-fix tiers all present with concrete triggers;
  Partial Rollback correctly identifies the two seams (fallback override vs. guard) as independent
  and separately revertible.
- **Success criteria measurability**: all 4 categories (Functional/Performance/Code
  Quality/Migration) have concrete, verifiable checkboxes; Performance is correctly marked "not
  applicable" (pure config resolution, no hot path) rather than padded with fake metrics.
- **Scope/complexity**: 3 phases, single cohesive concern (model resolution + its deploy-time
  documentation + its smoke tooling) — well within single-task scope, no split warranted. The task
  explicitly scopes Task B (the smoke script) as folded-in per the originating audit's own
  discretion clause, correctly reasoned as small enough not to warrant a separate task doc.

### Issues

None.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

### Validation performed

- Correctly identifies **zero High-risk areas** — the change is additive to a seam with existing
  exhaustive test coverage, not a rewrite. This is an honest assessment, not risk-washing: Phase 1
  is explicitly flagged Medium risk in the Implementation Plan itself (core resolver, high
  blast-radius if a resolver bug slips through) even though the Risk Assessment section's own
  categorization lands both identified risks at Medium.
  reasoning is stated (additive design + existing spec coverage as the mitigating factor), not
  asserted without support.
- Medium risk #1 (eager module-load throw under `MODEL_LOCAL_ONLY=1`) correctly identifies this as
  an **intentional design property** (the originating audit's explicit requirement 2: "boot/resolve-time
  safety guard"), not an accidental side effect — and points to the Phase 3 smoke script as the
  mitigation for a deployer to validate before setting the flag in a real boot environment.
  Well-reasoned.
- Medium risk #2 (attribution lockstep drift between `resolveTierModel` and `rawTierIdChain`) is a
  genuine, specific risk this task introduces (two functions must apply the same override logic
  identically) — correctly flagged with a directly-corresponding test
  (`modelTierIds()` reflects a fallback override) rather than a vague "be careful" mitigation.
- Rollback triggers are specific and actionable (e.g. "any existing deployment sees a behavior
  change in its resolved model chain" as Critical, vs. "error message wording is unclear" as
  Non-Critical) — not generic boilerplate.

### Issues

None.

---

## Summary of Recommendations

### Must Fix (Critical) - 0 issues

None.

### Should Fix (Important) - 0 issues

None.

### Consider (Optional) - 1 item

1. No action item within task.116's scope — the `DEEPSEEK_BASE_URL` / tech-stack.md documentation
   gap (pre-pass Agent B) predates this task and belongs to a future documentation task, if the
   deployer ever finds the gap material. Noted here for traceability only.

---

## Implementation Readiness Assessment

**Score:** 9/10

**Scoring Breakdown:**

- Template Compliance: 10/10
- Technical Accuracy: 10/10
- Implementation Clarity: 9/10 (plan file is unusually detailed with runnable code snippets)
- Consistency: 9/10
- Risk Management: 9/10

**Confidence Level for Successful Implementation:** High

**Recommendation:**

✅ **READY TO IMPLEMENT** — no critical or important issues found; the one optional note is
informational and out of this task's scope. The task and its co-located plan give a developer (or
`/develop-task`) enough detail — exact function bodies, exact test cases, exact doc/CHANGELOG
diffs — to implement without further clarification.

**Justification:** The task was authored directly against live source reads (not from memory or
inference), verified again independently by two pre-pass agents with no access to the authoring
session's context, and both came back clean (one low-severity informational note, zero
hallucinations, zero already-implemented drift).

---

## Next Steps

Task is ready for implementation. Developer (or `/develop-task`) should:

1. Follow the Implementation Plan phase by phase (Phase 1 → 2 → 3), using the co-located plan file's
   exact code snippets as the starting point for each change.
2. Check off Progress Tracking checkboxes as each phase completes.
3. Run `npm test` after Phase 1 before proceeding to Phase 2/3 (docs and scripts depend on Phase 1's
   shipped export names being final).
4. Refer to the Rollback Plan if any regression in existing (non-opted-in) deployments is observed.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill, standard depth)
- **Review Date:** 2026-07-15
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.116.model-tier-fallback-local-only-guard/task.116.model-tier-fallback-local-only-guard.md`
- **Plan File:** `docs/tasks/task.116.model-tier-fallback-local-only-guard/task.116.plan.model-tier-fallback-local-only-guard.md`
- **Architecture Docs Consulted:** `docs/architecture/concepts/tech-stack.md` (via pre-pass Agent B)
- **Pre-Pass Agents:** Agent B (architecture alignment, `drift`/low), Agent C (codebase scan,
  `not-implemented`, clean)
- **Branch:** `feature/task.116.model-tier-fallback-local-only-guard` (base: `develop`)

---

## Decisions Log

```
Branch setup:
  - Started on: develop
  - Now on:     feature/task.116.model-tier-fallback-local-only-guard
  - Base:       develop
  - Epic branch: N/A
  - Auto-skip:  false
```

- Step 0 (output format): user selected "Comprehensive report".
- Step 0a (branch): user selected `develop` as base for `feature/task.116.*`.
- No Question Points (1-3) triggered — pre-pass findings did not meet the bar for critical/important
  ambiguity or conflict; zero interactive clarifying questions were needed.
- Step 9 (status update): user confirmed the task should be promoted to ready-for-implementation.
  **Deviation from the generic skill instruction**: `registry-sync.ts` in this repo only recognizes
  `planned` / `in progress` / `accepted` / `cancelled` / `deferred` as status values — the generic
  `review-task` skill's literal "Ready for Development" string is not in that vocabulary and would
  fail `sync-registry --check` in CI (a known repo constraint). Frontmatter `status:` and the body
  `**Status:**` line were promoted to `in progress` instead — the closest registry-valid value that
  also satisfies `/develop-task` Step 2's post-review gate (`Ready for Development` / `In Progress`
  both proceed; `Planned` unchanged would re-trigger a redundant second `/review-task` run). This
  review report is the authoritative record of the task's readiness verdict (READY TO IMPLEMENT, 9/10).
