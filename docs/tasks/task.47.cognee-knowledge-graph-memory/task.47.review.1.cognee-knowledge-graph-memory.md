# Task Review Report: Task 47 — Cognee Knowledge-Graph Memory for the Pipeline

**Reviewed:** 2026-06-27
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD

> **Implementation Status**: ✅ All 5 recommendations implemented (3 critical/important applied to task + plan; 2 optional applied to task) — 2026-06-27

---

## Executive Summary

Task 47 is an unusually well-grounded task document: a read-only pre-pass verified all 13 of its architectural claims against the actual codebase, and every "mirror this existing seam" reference (tracker adapter/factory, `always-load-context` line-parser, `provision.ts` `GitRunner`, `sweepOrphans` scope guard, instruction baselines, `repoRoot`/FR21) is accurate. None of the deliverables exist yet — it is a clean greenfield, correctly distinguished from the pre-existing Cognee Claude Code *plugin*. The review surfaced one design flaw that undermines the task's central cost premise (the cache key uses file mtimes, which a fresh per-run clone never preserves) plus two design under-specifications (Cognee's hard-wired Anthropic LLM vs. the pipeline's tiered routing; the cross-run cache lock/eviction). All three were resolved with the user and are corrected in the document.

**Critical Issues:** 1 🚨 (cache-key correctness)
**Important Issues:** 2 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (after applied fixes)

---

## User Decisions & Clarifications

### Q1 — Cache key derivation (Critical)
**Question:** The docs-hash cache key uses path + size + **mtime**, but Phase -1 re-clones the repo fresh each run and git does not preserve mtimes, so the key changes every run and the cross-run cache never hits — defeating the "cognify once per distinct docs-state" affordability premise.
**User Decision:** **Hash file content (drop mtime).** Key on `path + sha256(content)` of each globbed doc.
**Impact:** `hashDocsTree` signature and the Phase 3 hashing step are corrected; the cache now actually hits across runs, restoring the cost model.

### Q2 — Cognee ingest LLM source (Important)
**Question:** Cognee's ingest LLM is hard-wired to Anthropic Haiku (`LLM_API_KEY=$ANTHROPIC_API_KEY`), but the pipeline routes agents through tiered model config (OpenModel gateway / DeepSeek / GLM / Qwen / Gemini) where `ANTHROPIC_API_KEY` may be absent → silent `enabled:false`.
**User Decision:** **Route through existing model-tier config.** Resolve Cognee's LLM from the same `MODEL_TIER_*` / gateway env the pipeline already uses.
**Impact:** The factory env-mapping (`assembleCogneeEnv`) is re-scoped to source provider/model/key from the pipeline's existing tier config rather than hard-coding Anthropic.

### Q3 — Cross-run cache lifecycle (Important)
**Question:** The cache build is described as "lockfile-guarded" but the lock acquisition, stale-lock recovery, and concurrent-same-repo-miss behavior are unspecified; eviction is deferred with no size bound.
**User Decision:** **Specify the lock now, defer eviction.** Pin down lockfile acquisition + stale-lock recovery for concurrent misses; leave eviction/size-cap as a documented follow-up.
**Impact:** Phase 3 gains an explicit lock protocol; unbounded cache growth is recorded as a known v1 limitation in Risk Assessment.

---

## 1. Template Structure Compliance

**Status:** ISSUES FOUND (minor)

### Optional
- Missing a dedicated **Progress Tracking** section and a **References** section (both in the template). The phase checkboxes and the inline cross-links partly cover these, so this is non-blocking.
- `status:` lives in frontmatter (`status: planned`) rather than a `**Status:**` body line; acceptable for this repo's task format. GitHub issue linkage (`github_issue: 267`) and the body cross-reference link are both present and consistent.

File naming (`task.47.cognee-knowledge-graph-memory.md`, dot separators) is correct.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

All architectural references were verified against the codebase (PREPASS_B, `alignment: aligned`):
- `github-adapter.ts` type-only `GitHubClient` ✅; `github-factory.ts` sole-SDK-importer + `resolveTrackerAdapter` in `tracker-hooks.ts` ✅
- `always-load-context.ts` `parseDevLoadAlwaysFiles`/`resolveAlwaysLoad`, line-based, injected `FileReader`, never-throws, three-file default ✅ (+ strip-safe spec)
- `provision.ts` injectable `GitRunner`/`defaultGitRunner` via `execFileAsync`, `assertDocsTree` ✅
- `with-retry.ts` `nonBlocking` ✅
- `create-develop-pipeline.ts` `provisionStep → bindSandboxStep → resolveCredentialsStep` `.then(asLinkedStep(...))` chain ✅
- `cleanup.ts` `cleanupRun` rm's `workingDir`; `sweepOrphans` guard rejects `.`/`..`/separators/absolute ✅
- `repo-root.ts` `repoRoot`/`workingDirFor`/`workspaceRoot` ✅
- `instruction-templates.ts`/`instruction-baselines.ts`/byte-equivalence spec + the three builders ✅
- Agent constructors + develop-task twins, `createTool`, `qa-loop-body-step.ts` `maxSteps:50` ✅

Minor note: `alwaysLoadContextTool` is the wrapper at `src/mastra/tools/develop-story/always-load-context-tool.ts` (distinct from the core `always-load-context.ts` module). The task's "alongside `alwaysLoadContextTool`" phrasing is correct.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE (with the Q1/Q2/Q3 corrections)

The five phases are independently shippable, each with risk level, explicit file lists, and checkboxes; the companion plan file gives exact code shapes. Two specifics needed correction:

#### Critical
- **`hashDocsTree` keyed on mtime** (plan L138, task Phase 3 step 3) — corrected per Q1 to content-hash.

#### Important
- **Cognee LLM hard-wired to Anthropic** (plan L104) — corrected per Q2 to tier-config routing.
- **Lockfile mechanism unspecified** (plan L161, task Phase 3 step 6) — specified per Q3.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

- Files Summary matches the per-phase file lists; Testing Strategy (unit strip-safe + harness + perf/cost + regression) covers the changed surface; Success Criteria are measurable and map to the benefits.
- The "byte-equivalent when disabled" invariant is stated, tested (regression harness assertion), and architecturally plausible (no-op gated step + `enabled:false` tool).
- The mermaid target-architecture diagram is accurate and complements (does not restate) the plan.
- Scope coupling note: Phase 5 (dogfood enablement) executes in the `syntact-dogfood` repo via a separate PR, so this task's full "done" depends on cross-repo work. Acceptable and explicitly flagged, but the framework PR can land and be considered complete independently (Phases 1–4).

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

The HIGH risk (per-run isolation breach via Cognee's global-env + `lru_cache`) is well-mitigated by the "every call is a fresh `execFile` with a per-run env map" design — the load-bearing decision. Rollback is genuinely incremental (disable the `cognee:` block → inert; revert phases independently).

Added per Q3: unbounded cross-run cache growth in `os.tmpdir()` is now recorded as a known v1 limitation (eviction deferred).

---

## Summary of Recommendations

### Must Fix (Critical) — 1
1. Change the docs-hash from mtime-based to **content-based** so the cross-run cache actually hits (Q1). *Applied.*

### Should Fix (Important) — 2
1. Source Cognee's ingest LLM from the **existing model-tier config**, not hard-coded Anthropic (Q2). *Applied.*
2. **Specify the cache lockfile protocol** (acquisition, stale-lock recovery, concurrent-miss behavior) (Q3). *Applied.*

### Consider (Optional) — 2
1. Add **Progress Tracking** + **References** sections for template completeness.
2. Add a cache **eviction/size-cap** follow-up (deferred for v1 per Q3; now noted in Risk Assessment).

---

## Implementation Readiness Assessment

**Score:** 8/10

- Template Compliance: 8/10
- Technical Accuracy: 10/10
- Implementation Clarity: 8/10
- Consistency: 9/10
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — the one correctness flaw (cache key) and two under-specifications are resolved and patched into the document. The task is exceptionally well-anchored to verified seams.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-27
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.47.cognee-knowledge-graph-memory/task.47.cognee-knowledge-graph-memory.md`
- **Pre-pass:** PREPASS_B `alignment: aligned`; PREPASS_C `implementation_status: not-implemented`
