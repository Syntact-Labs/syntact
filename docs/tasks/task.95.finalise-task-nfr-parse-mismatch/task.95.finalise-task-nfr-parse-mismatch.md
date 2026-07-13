---
id: task.95
title: "Fix develop-TASK finalise NFR branch-3 parse mismatch — gate loads but parseNfrValidation returns undefined"
type: task
description: "Successor to task.94. task.94 shipped finalise gate-load observability to make the recurring task-path nfr:NEEDS_MANUAL_REVIEW divergence legible. The 2026-07-09 run-2 diagnostic re-run (SHA 540cc0c) fired the NEW branch-3 warning: '[pipeline:stage-7] NFR unassessed — gate loaded but nfr_validation absent (parse mismatch)'. This REFUTES task.94's branch-1 hypothesis: loadFinaliseGate returns a NON-null gate (gate: PASS parses) but loadedGate.nfr_validation is falsy — parseNfrValidation matched zero nfr_validation domain lines on the TASK gate while the SAME-cycle STORY gate parsed nfr_validation fine (nfr:PASS). The serialize↔parse round-trip is byte-robust for any serializer-written gate, so the task gate on disk deviates from the serializer's format OR NFR_DOMAIN_RE has a gap the task judge's notes trip. Capture the committed task gate, pin the cause, fix, and add a task-named-gate round-trip regression test."
tags: [pipeline, finalise, nfr, gate, dogfood-regression, develop-task, parse-mismatch]
category: infrastructure
status: accepted
priority: Medium
created: 2026-07-09
updated: 2026-07-10
completed_date: 2026-07-10
estimated_effort_hours: 5
risk_level: low
epic: null
assignee: unassigned
github_issue: 385
pr_number: 386
---

# Task 95 — Fix develop-TASK finalise NFR branch-3 parse mismatch

**Status:** Accepted
**Review:** ✅ All review recommendations from `task.95.review.1.nfr-parse-mismatch.md` implemented 2026-07-09; pipeline re-review `task.95.review.2.nfr-parse-mismatch-pipeline.md` — READY TO IMPLEMENT (9/10)

## Definition of Done - PASSED ✅

**Status:** ACCEPTED

**QA Gate:** ✅ PASS (100/100) — `task.95.gate.1.nfr-parse-mismatch.yml`

All Definition of Done criteria verified:

- ✅ **Success Criteria:** SC1–SC4 all met (SC4 live-proven: `nfr:NEEDS_MANUAL_REVIEW` → `nfr:PASS`, parse-mismatch 1→0) + skill-doc reconciliation
- ✅ **Unit Tests:** 117/117 gate-spec tests pass, incl. 8 new task.95 cases; `npm run typecheck` clean; `biome check` clean
- ✅ **PR:** #386 → develop
- ✅ **Documentation:** task doc + qa-gate/qa-task/qa-story SKILL.md reconciled
- ✅ **Security:** PASS (no surface — local YAML string parse/serialize)
- ✅ **Compliance:** N/A

**Detailed Verification Log:** See [task.95.dod.1.nfr-parse-mismatch.md](./task.95.dod.1.nfr-parse-mismatch.md).

**Task marked as ACCEPTED on:** 2026-07-10
**GitHub Issue:** [#385](https://github.com/Gamaroff/syntact/issues/385)
**Predecessor:** task.94 (accepted, PR #384) — shipped the observability this task acts on.
**Source:** dogfood run report `docs/testing/dogfood-run-2026-07-09-run2.md`, Issue 1.

## Overview

task.94 could not reproduce the live task-path `nfr:NEEDS_MANUAL_REVIEW` divergence (the branch was
torn down), so it shipped **observability** — a three-state `[finalise:loadFinaliseGate]` /
`[pipeline:stage-7] NFR unassessed …` set of warnings — precisely so the *next* occurrence would be
diagnosable from committed logs alone, without a re-run.

The 2026-07-09 **run 2** dogfood cycle (`--kind all`, framework `540cc0c`, the tip after task.94
merged) was that occurrence. The task path emitted:

```
[pipeline:stage-7] NFR unassessed — gate loaded but nfr_validation absent (parse mismatch)
  from …/docs/tasks/task.1.eslint-prettier-config
```

while the **story** finalise in the **same cycle** reported `nfr:PASS`.

## What the observability proved (and refuted)

`finalise-step.ts` (task.94) distinguishes three states. The live run hit **branch 3**, NOT branch 1:

| Branch | Meaning | Fired? |
|---|---|---|
| 1 | `loadFinaliseGate` returned `null` (no `.gate.*.yml`, or readFile race) → verdict-only fallback | **No** |
| 2 | gate file read fault | **No** |
| 3 | gate parsed **non-null** (`gate: PASS`) but `loadedGate.nfr_validation` is **falsy** | **YES** |

Branch 3 means `parseGateYaml` matched the `gate:` line but `parseNfrValidation`
(`src/mastra/pipeline/steps/finalise-deterministic.ts`) matched **zero** `nfr_validation:` domain
lines via `NFR_DOMAIN_RE`. This **refutes** task.94's frontmatter root cause ("`loadFinaliseGate`
returned null … verdict-only fallback") and task.94's own code comment, which asserts branch 3
"should not occur for a serializer-written gate."

## Why this is a real, still-open bug

The task gate is written by the SAME `serializeGateYaml` and the SAME `qaStoryAgent`-shaped
`qaGateSchema` (4 fixed NFR domains, enum `status ∈ {PASS,CONCERNS,FAIL}`, string `notes`) used on the
story path — the QA loop factory `createQaLoopBodyStep` invokes `qaStoryAgent` for **both** kinds
(`qa-loop-body-step.ts:365`, gate write at `:237`). Static analysis confirms the `esc()` ↔
`parseNfrValidation` round-trip is byte-robust for **any** serializer-written `notes` (control chars,
quotes, backslashes are all escaped on write and matched on read). Yet branch 3 fired on the **task**
gate and not the **story** gate in the **same cycle**. So exactly one of these holds — and only the
retained gate bytes will say which:

1. **Write-side deviation** — the persisted task gate's `nfr_validation` block is NOT what
   `serializeGateYaml` would emit (e.g. a DeepSeek structured-output fallback path — see the
   `deepseek-structured-output-fence` memo — emits a status token, casing, or indentation the parser
   rejects; or a synthetic/legacy gate wins the `GATE_FILE_RE` highest-cycle selection).
2. **Parser gap** — `NFR_DOMAIN_RE` has an edge the task judge's notes content trips and the story's
   does not (the regex requires exactly 2-space indent + `{ status: …, notes: "…" }` on one physical
   line).

### Candidate mechanisms (ranked; confirm against the captured bytes, don't assume)

- **(A) Non-enum status leaked by the DeepSeek warn-fallback (most plausible).** `serializeGateYaml`
  writes `status: ${n.status}` **raw** (no enum re-check), and `NFR_DOMAIN_RE` matches only
  `(PASS|CONCERNS|FAIL)`. If the task judge (DeepSeek v4-pro) emitted a status the strict schema would
  reject but the fence/`extractJsonObject` fallback (`errorStrategy:'warn'`, see the
  `deepseek-structured-output-fence` memo) let through — a lowercase `pass`, `NEEDS_MANUAL_REVIEW`,
  `PASS (see notes)`, trailing space — the serialized line fails the enum alternation and the whole
  `nfr_validation` block parses to `undefined`. The story judge in the same cycle happening to emit
  clean enum values would explain the asymmetry with no structural task/story code difference. **Check
  first:** does the captured gate's `nfr_validation:` have a status token outside `{PASS,CONCERNS,FAIL}`?
- **(B) Competing gate file / format.** If anything other than the loop's `serializeGateYaml`
  single-line writer produced the highest-cycle `task.*.gate.*.yml` that `GATE_FILE_RE` selects, its
  block may not be single-line flow. Note a **latent documentation inconsistency** (not proven as the
  autonomous-path cause): both `qa-gate/SKILL.md:175` and `qa-story/SKILL.md:1187` **and**
  `qa-task/SKILL.md:475` document a **multi-line nested** `nfr_validation:` template that
  `parseNfrValidation` **cannot** read — only `qa-gate/SKILL.md:505` shows the single-line flow the
  parser needs. In the autonomous pipeline the loop writes via `serializeGateYaml` (single-line), so
  the skills are likely not the direct dogfood cause — but any hand-authored or interactive-path gate
  using the multi-line template silently loses its NFR. Worth reconciling the skill docs regardless.
- **(C) True parser gap** in `NFR_DOMAIN_RE` — least likely given the static round-trip analysis, but
  keep it open until the bytes are seen.

## Capture recipe (Phase 1 — do this FIRST; dead-ends already ruled out)

Run **to completion** with branch retention so stage 8 commits the gate and the remote branch keeps it:

```
npm run dogfood:cycle -- --kind task --keep-branches
```

Then read the committed `task.1.gate.1.*.yml` from the kept PR branch
(`gh api "repos/Gamaroff/syntact-dogfood/contents/docs/tasks/task.1.eslint-prettier-config?ref=<branch>"`)
and diff its `nfr_validation:` block character-by-character against `NFR_DOMAIN_RE`.

**Do NOT** use `--gates pre-finalise` for capture — the pre-finalise suspend **resets `docs/` fixtures
to committed state**, wiping the *uncommitted* gate, and the gate is not committed until stage 8. Also
ruled out this run: the LibSQL `mastra_workflow_snapshot` blob is opaque binary (no gate object);
`npm run pipeline` resume is fresh-run-only (no resume-by-runId). See run-2 report Issue 1 for detail.

## Success criteria

- **SC1** — The committed task gate YAML is captured and the branch-3 trigger is pinned to cause (1)
  write-side deviation or (2) parser gap, with the exact offending `nfr_validation:` line quoted.
- **SC2** — The confirmed defect is fixed: either the write path is corrected to emit the
  serializer format, or `parseNfrValidation` / `NFR_DOMAIN_RE` is hardened to accept the real shape
  (without weakening story-path correctness).
- **SC3** — A **task-named-gate** round-trip regression test (`serializeGateYaml` → `parseNfrValidation`
  on a task-shaped gate produced through the real qaStoryAgent output schema) asserts
  `nfr_validation` survives — the coverage task.94's SC2 lacked because it only round-tripped a
  hand-built story gate.
- **SC4** — A live `--kind task` dogfood run reports task finalise `nfr:PASS` (parity with the story
  path), with the branch-3 warning **absent** from the log.

## Non-goals / constraints

- **Advisory-only.** Acceptance stays gate-authoritative (`acceptByGate`); this only restores the NFR
  row + advisory log, never the accept/reject verdict.
- No change to the story path's NFR behaviour (it is correct — `nfr:PASS`).
- Do NOT hand-edit syntact-dogfood source to force a gate shape (dogfood invariant).

## Implementation Plan

The fix is **capture-gated** — Phase 2 is contingent on what the retained bytes reveal, so it is scoped
but not pre-decided (see "Candidate mechanisms" for the ranked branches).

### Phase 1 — Capture (do FIRST) · risk: low

- **Files:** none (diagnostic run only).
- Run `npm run dogfood:cycle -- --kind task --keep-branches` to completion so stage 8 commits the gate
  and the remote branch retains it. Do **not** use `--gates pre-finalise` (resets `docs/` fixtures, wipes
  the uncommitted gate — see Capture recipe).
- Read the committed `task.1.gate.1.*.yml` from the kept branch and diff its `nfr_validation:` block
  character-by-character against `NFR_DOMAIN_RE`. Quote the offending line. **→ SC1.**

### Phase 2 — Fix (contingent on Phase 1) · risk: low

- **If write-side deviation (candidate A/B):** correct the write path so the persisted `nfr_validation`
  block matches what `serializeGateYaml` emits (single-line flow, enum status). Likely file:
  `src/mastra/agents/shared/qa-gate-output.ts` (or the warn-fallback that produced the off-enum status).
- **If parser gap (candidate C):** harden `NFR_DOMAIN_RE` / `parseNfrValidation` in
  `src/mastra/pipeline/steps/finalise-deterministic.ts` to accept the real shape **without** weakening
  story-path correctness. **→ SC2** (kept narrow to the NFR parse/serialize path — a source-level
  `qaGateSchema` re-validation of `out.gate` is deferred to a separate task if candidate A confirms).
- Reconcile the multi-line `nfr_validation:` skill-doc templates (`qa-gate/SKILL.md:175`,
  `qa-story/SKILL.md:1187`, `qa-task/SKILL.md:475`) with the single-line flow the parser needs
  (`qa-gate/SKILL.md:505`) — verified latent inconsistency, low-cost hygiene regardless of root cause.

## Testing Strategy

- **Regression (SC3):** a task-named-gate round-trip unit test in
  `src/mastra/pipeline/steps/finalise-deterministic.spec.ts` — build a task-shaped gate through the real
  `qaAgentOutputSchema`, `serializeGateYaml` → `parseNfrValidation`, assert `nfr_validation` survives all
  four domains. Extends task.94's story-only round-trip coverage.
- **Live (SC4):** the `--kind task --keep-branches` run reports task finalise `nfr:PASS` with the branch-3
  warning **absent** from the log — parity with the story path.

## Risk Assessment

- **Low.** The change is advisory-only (SC/non-goals): acceptance stays gate-authoritative
  (`acceptByGate`); this only restores the NFR row + advisory log, never the accept/reject verdict.
- Primary risk is a parser change over-broadening and silently accepting a malformed gate — mitigated by
  keeping SC2 narrow and asserting story-path correctness is unchanged.

## Rollback Plan

- Trivial: the change is confined to `finalise-deterministic.ts` (parser) and/or `qa-gate-output.ts`
  (serializer) plus a co-located spec. Revert the commit; no data migration, no schema change, no
  persisted-state impact. The pre-existing NEEDS_MANUAL_REVIEW fallback is the safe default the code
  degrades to today.

## Progress Tracking

- [x] **SC1** — committed task gate **captured** (`.claude/state/task95-captured-gate.yml`, from the kept
  PR branch `feature/task.1.eslint-prettier-config`) and branch-3 trigger **pinned to cause (1) write-side
  deviation — candidate B (reformatted block), REFUTING candidate A**. The offending `nfr_validation:` shape
  is quoted below.
- [x] **SC2** — parser hardened: `parseNfrValidation` now falls back to `parseNfrValidationTolerant`, which
  reads the multi-line / re-quoted reformatted block the strict single-line `NFR_DOMAIN_RE` cannot. Strict
  path takes precedence per domain, so a serializer-written single-line gate is byte-unchanged (story path
  untouched); status still matched strictly to the enum. Plus defence-in-depth write-side normalization
  (`normalizeNfrStatus` in `serializeGateYaml`) for the latent off-enum-leak risk.
- [x] **SC3** — task-named-gate round-trip regression tests added and passing
  (`finalise-deterministic.spec.ts`, 8 new `task.95` tests). Headline test parses a faithful reduction of
  the **actual captured multi-line gate** (single-quoted notes with embedded commas + em-dash) and asserts
  all four domains + finalise `nfr` assessed (not NEEDS_MANUAL_REVIEW).
- [x] **SC4** — live `--kind task --keep-branches` dogfood runs give a clean before/after:
  **BEFORE** (pre-parser-fix): `finalise verdict — nfr:NEEDS_MANUAL_REVIEW`, `parse mismatch` warning fired (1×).
  **AFTER** (post-parser-fix): `finalise verdict — accepted=true; gate=PASS; … nfr:PASS`, `parse mismatch`
  occurrences = **0** — branch-3 warning absent, NFR assessed at parity with the story path.
- [x] Skill-doc `nfr_validation:` template inconsistency reconciled (single-line flow) —
  `qa-gate/SKILL.md` (×1), `qa-task/SKILL.md` (×1), `qa-story/SKILL.md` (×2) collapsed from the
  parser-unreadable multi-line nested form to the single-line flow.

## Dev Agent Record

**Root cause (SC1) — write-side deviation, candidate B (reformatted block). Candidate A REFUTED.**

The task's leading hypothesis was candidate A (a non-enum `status` token leaked by an unvalidated agent path
— `require-agent-object.ts:201` returns Mastra's native `result.object` without a local `safeParse`, and
`serializeGateYaml` wrote `status` raw). A static trace supported it as *plausible*, so an initial fix
normalized status on write. **The captured bytes refuted it**: a `--kind task --keep-branches` run to
completion committed `task.1.gate.1.qa-task.yml` to its PR branch; its `nfr_validation` block is **multi-line
YAML flow-mapping with every status a clean `PASS`** — no off-enum token anywhere:

```
nfr_validation:
  security:
    {
      status: PASS,
      notes: 'Dev-only tooling — no runtime code, no secrets, no auth surface. …',
    }
  performance:
    { status: PASS, notes: '…' }
  …
```

`NFR_DOMAIN_RE` is anchored to ONE physical line (`^\s{2}(domain): { status: …, notes: "…" }`), so it matched
**zero** domains and the whole block dropped ⇒ finalise's branch-3 "gate loaded but nfr_validation absent
(parse mismatch)". The gate was written by `serializeGateYaml` single-line (proven by unit tests) and then
**reformatted by a YAML pretty-printer** — the tell-tales: `id: 'REL-1'` re-quoted single (serializer emits
double), long flow-mappings expanded to block form while the short `waiver` stayed inline (a print-width
reflow). It landed in a single commit (`fix(task-1): qa-fix cycle 1`).

The task/story asymmetry is therefore **environmental, not model output**: the `--kind task` dogfood scenario
is *task.1 = "add ESLint + Prettier config"*, which installs a formatter; the story scenario does not. Same
serializer, same code path — only the target repo differs. This supersedes the run-2 "off-enum" guess.

**Fix (SC2) — parser hardening (the durable fix).** Any consumer repo with a YAML formatter can reshape a
committed gate, and the dogfood invariant forbids editing the sandbox, so the parser — not the writer — is
the right place. `parseNfrValidation` now runs the strict single-line matcher first (unchanged, story-path
byte-identical) and then fills any *missing* domains from `parseNfrValidationTolerant`, which scans the
`nfr_validation:` block per domain tolerating newlines and single- or double-quoted notes. Status is still
matched strictly to the enum (off-enum ⇒ that domain degrades to NEEDS_MANUAL_REVIEW, unchanged). Verified
against the exact captured bytes: all four domains recover, `gate: PASS`, NFR assessed. Kept the write-side
`normalizeNfrStatus` as defence-in-depth for the (real but not-the-cause) off-enum leak. Advisory-only:
acceptance stays gate-authoritative via `acceptByGate`.

**Capture artifact.** `.claude/state/task95-captured-gate.yml` (fetched via
`gh api repos/Gamaroff/syntact-dogfood/contents/…?ref=feature/task.1.eslint-prettier-config`).

**Follow-up (durable skill-doc source).** The `qa-*/SKILL.md` reconciliation was applied to the vendored
copies in this repo (`.claude`/`.agents` are hardlinked — one edit updates both). The canonical source lives
in the `agent-skills` repo; the same single-line collapse should be landed there on next release so a
re-vendor does not regress it.

**Validation.** `npm run typecheck` clean; `biome check` clean; 117 unit tests pass across the gate specs
(`finalise-deterministic` + `qa-gate-output` + `gate-file` + `finalise-output`), including 8 new `task.95`
cases. Parser verified directly against the captured gate bytes (all four domains → PASS).

## QA Testing Results

**QA Status**: PASS
**QA Engineer**: QA Engineer (develop-task pipeline, Step 5)
**Testing Date**: 2026-07-10
**Quality Score**: 100/100
**Gate Decision**: PASS

### QA Report
- **Full Report**: [task.95.qa.1.nfr-parse-mismatch.md](./task.95.qa.1.nfr-parse-mismatch.md)
- **Gate File**: [task.95.gate.1.nfr-parse-mismatch.yml](./task.95.gate.1.nfr-parse-mismatch.yml)

### Test Coverage Summary
- **Tests Executed**: 117 (gate specs) — all pass; 8 new task.95 cases
- **Phases Verified**: 2/2 (Capture + Fix)
- **Critical Issues**: 0
- **NFR Status**: Security: PASS, Performance: PASS, Reliability: PASS, Maintainability: PASS

### Key Findings
All four success criteria met and independently verified. SC4 confirmed by a clean before/after live
dogfood run (`nfr:NEEDS_MANUAL_REVIEW` → `nfr:PASS`, `parse mismatch` 1→0). Adversarial diff code review
found no correctness bugs; three high-confidence cleanups (single-pass marker scan, hot-path short-circuit,
type alias) were applied. typecheck + biome clean.

## Related

- Predecessor: task.94 (`docs/tasks/task.94.finalise-task-path-nfr-gate-load-parity/`).
- Lineage: task.80 → 81 → 83 → 84 (finalise/QA-loop parity) and task.92 (NFR gate-load plumbing).
- Run reports: `docs/testing/dogfood-run-2026-07-09.md` (Issue 1 → task.94),
  `docs/testing/dogfood-run-2026-07-09-run2.md` (Issue 1 → this task).
