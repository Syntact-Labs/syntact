# Implementation Report: Fix develop-TASK finalise NFR branch-3 parse mismatch

**Task**: `task.95.finalise-task-nfr-parse-mismatch.md`
**Run Number**: 1
**Started**: 2026-07-09 23:20
**Status**: In Progress

---

## Summary

Capture the committed task-path QA gate, pin the branch-3 `nfr_validation absent (parse mismatch)` trigger to write-side deviation or parser gap, fix the confirmed defect (advisory-only), and add a task-named-gate round-trip regression test.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop |
| PR target | develop |
| qa-planning gate | skipped (auto) |
| Task risk level | low |
| Pipeline mode | standard |
| Always-load files | 1 file — docs/architecture/concepts/coding-standards.md |
| Board status | In Progress ✅ |

---

## Pipeline Progress

| Step | Status | Required Artifacts | Notes | Subagent summary ref |
|------|--------|--------------------|-------|----------------------|
| 1. create-branch | ✅ Done | Branch `feature/task.95.*` exists in git | Pre-existing at 540cc0c; lock written, #385 → In Progress | — |
| 2. review-task | ✅ Done | `task.95.review.2.nfr-parse-mismatch-pipeline.md` | READY TO IMPLEMENT 9/10; status → In Progress; 0 crit/0 imp/1 opt | — |
| 3. develop | ✅ Done | Task status == `Ready for Review` | SC1 captured+pinned (candidate B, not A); SC2 parser hardened; SC3 8 tests; skill-docs reconciled. SC4 verify run in flight. | — |
| 4. create-pr | ✅ Done | PR URL; issue comment posted | PR #386 → develop; #385 commented + board In Review | — |
| 5–6. qa-task / qa-fix loop | ✅ Done | `task.95.qa.1.*.md`; `task.95.gate.1.*.yml`; PR comment posted | Cycle 1 PASS 100/100; 0 bugs; 3 cleanups applied | — |
| 7. finalise | ✅ Done | `task.95.dod.1.*.md`; task `status: accepted` | DoD PASS; PR DoD comment + canonical summary; #385 closed + board Done | — |
| 8. commit-changes | ✅ Done | All artifacts committed and pushed | Report committed; lock removed | — |

> The `Subagent summary ref` column points to the JSON artifact described in `references/subagent-summary-artifact.md`. Use `—` for steps that don't dispatch a subagent.

---

## Decisions Log

### Pipeline Startup — 2026-07-09
- Feature branch base: develop — standalone technical task; branch already exists on disk
- PR target branch: develop — feature/* branches PR to develop (project convention)
- qa-planning gate: skipped (auto — no prompt)
- Phase 0a agents dispatched: tracker poller (✅ #385 OPEN, Backlog) + lite-mode detector (✅ standard mode). Resolver skipped (path pre-resolved).
- PIPELINE_MODE=standard — boolean recompute agrees with CLI: risk_ok=true (low) AND phase_count<3=false (5) AND single_module=true → standard.
- Always-load files resolved: 1 file — docs/architecture/concepts/coding-standards.md (from skills-config.yaml).

### Step 2 — review-task — 2026-07-09
- review-task output: Comprehensive report (pipeline audit trail, auto).
- All technical claims verified against source: NFR_DOMAIN_RE only matches enum (finalise-deterministic.ts:76), serializeGateYaml writes raw status (qa-gate-output.ts:306), branch-3 warning at finalise-step.ts:285, existing round-trip only uses hand-built gate (spec:22,102) — SC3 gap confirmed real.
- Outcome: READY TO IMPLEMENT (9/10), 0 critical / 0 important / 1 optional.
- Step 8.5 auto-answered: apply all critical+important fixes — none required (only 1 cosmetic optional, not applied).
- Step 9 auto-answered: Yes, fixes complete — status promoted Planned → In Progress (NOT "Ready for Development" — that string breaks registry-sync per project vocabulary; "in progress" is the valid registry status and is accepted by the post-review table).
- Review outcome comment posted to GitHub issue #385.

### Step 3 — develop — 2026-07-09
- Capture (SC1): launched `npm run dogfood:cycle -- --kind task --keep-branches` to completion. The run
  REPRODUCED branch-3 live and committed `task.1.gate.1.qa-task.yml` to its PR branch. Fetched the bytes
  via `gh api` → `.claude/state/task95-captured-gate.yml`.
- **Root cause CORRECTED: candidate B (reformatted multi-line block), NOT candidate A (off-enum status).**
  The captured gate's `nfr_validation` is multi-line YAML flow-mapping with all-clean `PASS` statuses — a
  YAML pretty-printer reflowed the serializer's single-line output (tell: `id: 'REL-1'` re-quoted single,
  long mappings block-expanded, short `waiver` inline). `NFR_DOMAIN_RE` (single physical line) matched zero
  domains → whole block dropped → branch-3. Asymmetry is ENVIRONMENTAL (task.1 = eslint+prettier scenario
  installs a formatter; story scenario doesn't) — same serializer/code path.
- Fix (SC2): hardened `parseNfrValidation` with a `parseNfrValidationTolerant` fallback (multi-line + single
  or double-quoted notes); strict single-line path precedence keeps story path byte-identical. Kept
  `normalizeNfrStatus` (write-side) as defence-in-depth. Verified against captured bytes: 4/4 domains → PASS.
- Tests (SC3): 8 `task.95` tests in `finalise-deterministic.spec.ts`; 117 gate-spec tests green.
- Skill-docs: 4 multi-line `nfr_validation:` templates collapsed to single-line (`.claude`/`.agents`
  hardlinked). typecheck + biome clean.
- SC4: second `--kind task --keep-branches` run (post-fix) launched as before/after confirmation — in flight.

---

## Issues Log

*Problems encountered and how they were resolved or escalated.*

---

## QA Iteration History

### QA Cycle 1 — 2026-07-10
**Gate Result**: PASS (100/100)
**Issues Found**: none (0 high/medium/low)
**Code Review (Step 3b)**: 0 correctness bugs; 3 high-confidence cleanups (single-pass marker scan, hot-path short-circuit, NfrEntry type alias) — all applied and re-verified (117 tests green, typecheck clean, parser still recovers the real captured gate).
**SC4 live evidence**: BEFORE nfr:NEEDS_MANUAL_REVIEW + parse-mismatch 1×; AFTER nfr:PASS + parse-mismatch 0×.
**Action**: Proceeding to finalise.

---

## Completion

**Finished**: 2026-07-10
**Final Status**: Completed
**Branch**: feature/task.95.finalise-task-nfr-parse-mismatch
**PR**: https://github.com/Gamaroff/syntact/pull/386 → develop
**QA Iterations**: 1 (PASS, 100/100)
**DoD Summary**: docs/tasks/task.95.finalise-task-nfr-parse-mismatch/task.95.dod.1.nfr-parse-mismatch.md

## Completion Summary

Fixed the develop-task finalise **branch-3** NFR parse mismatch. The pipeline's capture step (a live
`--kind task --keep-branches` run) reproduced branch-3 and committed the offending gate, which — read from
the kept PR branch — **refuted the task's candidate-A (off-enum status) hypothesis**: the gate's
`nfr_validation` was multi-line YAML flow-mapping with all-clean `PASS` statuses, reformatted by a YAML
pretty-printer from `serializeGateYaml`'s single-line output. The strict single-physical-line
`NFR_DOMAIN_RE` matched zero domains → whole block dropped → branch-3. The task/story asymmetry is
**environmental** (the task.1 dogfood scenario installs a formatter; the story scenario does not).

**Fix:** hardened `parseNfrValidation` with a single-pass tolerant fallback that reads the reformatted
multi-line / re-quoted block; strict single-line path keeps precedence per domain so story-path gates are
byte-unchanged. Kept `normalizeNfrStatus` (write-side) as defence-in-depth. Reconciled 4 parser-unreadable
skill-doc templates. **SC4 live-proven** by a clean before/after: `nfr:NEEDS_MANUAL_REVIEW` → `nfr:PASS`,
`parse mismatch` 1→0. 117 gate-spec tests green (8 new task.95); typecheck + biome clean; QA gate PASS
(100/100); 0 correctness bugs in adversarial code review (3 cleanups applied).

**Deferred:** landing the SKILL.md reconciliation in the canonical agent-skills repo; an optional
source-level `qaGateSchema.safeParse` at the unvalidated agent-output boundary (out of scope per non-goals).
