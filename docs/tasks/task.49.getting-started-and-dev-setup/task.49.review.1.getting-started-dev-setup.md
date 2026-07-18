---
id: task.49.review.1
title: "Review Report: Getting-started guide + dev-environment setup script"
type: review
task-ref: task.49.getting-started-and-dev-setup.md
reviewed: 2026-06-27
---

# Task Review Report: Task 49 — Getting-Started Guide + Dev-Environment Setup Script

**Reviewed:** 2026-06-27
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD (near-excellent)

> **Implementation Status**: ✅ All 3 recommendations implemented — 2026-06-27
> **Re-verified**: 2026-06-27 — re-review confirms all 3 fixes present in task + plan; every factual claim still holds against the live repo (README 129 lines, anchors, `engines.node >=22.13.0`, `cognee-ingest-docs.sh`, `.env.example` placeholders, issue #270 OPEN, `getting-started.md` + cognee `## Setup` still absent as expected). Status unchanged: ✅ READY TO IMPLEMENT (9/10). No new issues.

---

## Executive Summary

Task 49 is a well-structured, factually grounded documentation + tooling task. Nearly every concrete claim about the repo was verified against the actual codebase and holds. The review found **no critical issues**, **three important issues** (one inconsistency, one inaccuracy, one scoping gap — all now fixed), and a couple of optional notes.

**Critical Issues:** 0 🚨
**Important Issues:** 3 ⚠️
**Optional Improvements:** 2 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 9/10
**Recommendation:** READY TO IMPLEMENT

---

## Verification Performed (anti-hallucination)

Every checkable claim was cross-referenced against the live repo:

| Claim in task/plan | Verified? |
|---|---|
| `README.md` is 129 lines | ✅ exactly 129 |
| README anchors `#prerequisites`, `#verify-the-runtime-repeatable-procedure` | ✅ both present |
| `engines.node` ≥ 22.13.0 | ✅ `">=22.13.0"` |
| `package.json` has `cognee:ingest`, no `setup` yet | ✅ |
| `scripts/cognee-ingest-docs.sh` exists (model script) | ✅ executable |
| AGENTS.md `## Before you start`, `## Verifying your change` | ✅ present |
| `.env.example` provider keys + `CRED_*_GIT_*` | ✅ all present |
| `cognee-memory.md` `## Configuration reference`, `## Updating the plugin`, `## Quick debug` | ✅ present |
| Cognee health endpoint `http://localhost:8011/health` | ✅ matches debug section |
| Plugin install `/plugin install cognee-memory@cognee` | ✅ matches "Updating the plugin" block |
| `docs/runbooks/run-mastra-server.md` exists | ✅ |
| `docs/development/getting-started.md` absent (to be created) | ✅ absent |
| GitHub issue #270 open and linked in frontmatter + body | ✅ open, matches |

One claim was **falsified** — see Important #2.

---

## User Decisions & Clarifications

**Q1 — Output format:** Comprehensive report.

**Q2 — `--check` vs `--dry-run` Cognee probe (Success Criteria line 179 vs plan lines 39/99 contradicted each other):**
- **Decision:** Alias; both probe. `--check === --dry-run`, both run the timeboxed health probe.
- **Impact:** Fix Success Criteria line 179 to drop the `(and none in --dry-run)` clause; the alias model in the plan stays.

**Q3 — Placeholder "still needed" granularity (scan flags every uncommented key, incl. pipeline-only `CRED_*` and unused provider keys):**
- **Decision:** Tier the output — group "required for runtime" (`GOOGLE_API_KEY` for the default weatherAgent) vs "optional / pipeline only" (`CRED_*`, other providers).
- **Impact:** Update Phase 1 `.env` bullet + the plan skeleton/notes to classify keys instead of flat-listing.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview, Motivation, Technical Background w/ current vs target + Mermaid, Scope, Breaking Changes, Implementation Plan, Files Summary, Testing Strategy, Success Criteria, Risk Assessment, Rollback Plan). Filename uses correct dots-not-hyphens convention. Frontmatter complete (`status`, `priority`, `estimated_effort_hours: 8`, `github_issue: 270`). No unfilled placeholders. GitHub linkage present and consistent.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND (1 inaccuracy)
**Hallucinations Detected:** 1

### Important

- **#2 — `.env.example` placeholder format is misstated.** Plan lines 98 and 156 assert the example's RHS values "are all `...`". They are not — every uncommented key uses a descriptive placeholder (`ANTHROPIC_API_KEY=your-anthropic-api-key-here`, … `CRED_MYUSERNAME_GIT_USERNAME=MyUsername`).
  - **Why it (mostly) doesn't break:** the skeleton's scan compares the live `.env` value to whatever the example holds (`[ "$cur" = "$exval" ]`), so it is value-blind and works regardless of placeholder text.
  - **Risk if left:** an implementer reading the rationale could hard-code a literal `...` check and silently break placeholder detection.
  - **Fix applied:** corrected the rationale in plan lines 98 and 156 to the real placeholder format.

---

## 3. Implementation Plan Completeness

**Status:** COMPLETE

Three independently shippable phases, each with explicit file paths, concrete bash skeleton, and an anti-duplication rule. The skeleton models `cognee-ingest-docs.sh` (verified to exist). Node-wrapper caveat correctly cites memory `shell-wraps-node-cli-invocations`. Testing approach is concrete and runnable.

### Optional

- **💡 Node `ver_ge` comparison** uses a `sort -t. -k1,1n` trick — fine for clean `MAJOR.MINOR.PATCH`, but won't handle pre-release/`-nightly` suffixes. Acceptable for v1; worth a one-line comment.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND (1 inconsistency, 1 scoping gap)

### Important

- **#1 — `--check`/`--dry-run` probe behavior contradicts itself.** Success Criteria (task line 179) implied `--check` probes Cognee but `--dry-run` does not (`"...(and none in --dry-run)"`), while the plan (lines 39, 99) makes `--check` a strict alias of `--dry-run` that *does* run the probe. **Per user decision (Q2): alias, both probe.** Fix applied to task line 179.

- **#3 — Placeholder scan over-reports.** The scan flags every uncommented `.env.example` key as "still needed", including `CRED_*_GIT_*` (pipeline-only — README/`.env.example` mark these as required only for the develop-* pipelines) and all five provider keys (the default weatherAgent resolves to `google/gemini-2.5-flash`, needing only `GOOGLE_API_KEY`). A fresh dev wanting just the runtime would see misleading "still needed" noise. **Per user decision (Q3): tier the output.** Fix applied to task Phase 1 bullet + plan skeleton/notes.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Five risks identified with probability/impact/mitigation/rollback, correctly centered on the two real hazards (`.env` clobber — mitigated by "create only if absent"; skills re-vendor — mitigated by opt-in `--vendor-skills`). Rollback plan has immediate/partial/forward tiers and trigger lists. The cross-repo `setup-consumer.sh` assumption is honestly flagged as "verify at implementation time" and gated behind a flag — good.

---

## Summary of Recommendations

### Must Fix (Critical) — 0
None.

### Should Fix (Important) — 3 (all applied)
1. **#1** Resolve `--check`/`--dry-run` probe contradiction → drop `(and none in --dry-run)` from Success Criteria line 179. _(Q2)_
2. **#2** Correct the `.env.example` "all `...`" claim to the real `your-*-here`/`MyUsername` placeholders (plan lines 98, 156).
3. **#3** Tier the "still needed" output: required-for-runtime (`GOOGLE_API_KEY`) vs optional/pipeline (`CRED_*`, other providers) — Phase 1 bullet + skeleton. _(Q3)_

### Consider (Optional) — 2
1. Add a comment noting `ver_ge` handles only clean semver.
2. In the guide's `.env` step, explicitly say pipeline credentials (`CRED_*`) are only needed for `/develop-task`/`/develop-story`, reinforcing the tiered scan.

---

## Implementation Readiness Assessment

**Score:** 9/10

- Template Compliance: 10/10
- Technical Accuracy: 8/10 (one falsified placeholder claim)
- Implementation Clarity: 9/10
- Consistency: 8/10 (dry-run contradiction)
- Risk Management: 10/10

**Confidence Level:** High

**Recommendation:** ✅ **READY TO IMPLEMENT** — no critical issues; the three important fixes are minor and have been applied.

---

## Review Metadata

- **Reviewer:** Claude (review-task)
- **Review Date:** 2026-06-27
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.49.getting-started-and-dev-setup/task.49.getting-started-and-dev-setup.md
- **Architecture Docs Consulted:** README.md, AGENTS.md, docs/development/cognee-memory.md, .env.example, package.json, scripts/cognee-ingest-docs.sh
