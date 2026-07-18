---
id: task.133.review.2
title: "Task Review Report: Public snapshot tagging + publish divergence gate"
type: review
task-ref: task.133.public-snapshot-tagging-and-publish-gate.md
reviewed: 2026-07-18
---

# Task Review Report: Task 133 — Public snapshot tagging + publish divergence gate

**Reviewed:** 2026-07-18
**Review Depth:** Standard
**Task Status:** planned
**Overall Assessment:** GOOD — ready to implement after five localised fixes

> **Implementation Status**: ✅ All 5 recommendations implemented — 2026-07-18

---

## Executive Summary

This is the **second** review of task 133. `review.1` found one critical factual error (the Phase 1 leak
mechanism) and four important gaps; **all five were verified as correctly applied** in this pass — the
cross-branch `.gitignore` differential now appears in §2.4/§3/§Known Issues with a reproduction, the
local tag-collision check is in Phase 2 + §9 + Risk 3, Breaking Change 3 is declared, §8 records the
extract-and-test decision with its single-implementation constraint, and §7 item 7 is marked
verify-only. No regressions were introduced by those edits.

This pass therefore focused on what `review.1` did not cover: **repo-convention alignment and
undecided edge cases**. It found no critical issues and no hallucinations — every line reference and
every already-done claim re-verified as accurate, including live `ls-remote` confirmation that
`snapshot-2026-07-18` is an annotated tag peeling to `79a9133`, identical to public `main`.

The five findings are all small and all real: a spec filename that breaks the repo's 1:1 naming rule,
one design decision the document explicitly defers and never makes, an argument combination that
defeats a stated success criterion, a status-promotion trap that would break CI, and a novel pattern
presented as precedented.

**Critical Issues:** 0 🚨
**Important Issues:** 5 ⚠️
**Optional Improvements:** 5 💡

**User Clarifications:** 1 question asked and answered
**Implementation Readiness:** 8/10
**Recommendation:** READY TO IMPLEMENT (after the five Important fixes, applied in this pass)

---

## User Decisions & Clarifications

### Q1: What should the divergence gate do on an "unexpected subset" (fewer paths than the allowlist)?

- **User Decision**: **Pass with a warning**
- **Rationale**: a subset means a private workflow was already absent from the source branch. Nothing
  private leaked, so the snapshot is safe — but the `PRIVATE_WORKFLOWS` allowlist is stale. Warn
  loudly, naming the missing entries, and continue.
- **Impact**: resolves finding **I2**. §8 and Phase 1 now specify this behaviour instead of deferring
  it; a matching Success Criterion and unit-test case are added. Keeps the gate focused on its actual
  job — catching unexpected **additions** — and avoids the over-strictness that §10 Risk 4 flags as a
  Major risk in its own right.

---

## Verification of `review.1` Fixes

Every fix claimed by the task's `**Review**: ✅ …implemented 2026-07-18` line was independently checked:

| review.1 finding | Applied? | Evidence |
|---|---|---|
| **C1** — wrong Phase 1 leak mechanism + false-pass test | ✅ | §2.4 now carries the cross-branch `.gitignore` differential with a working repro; §3 "What the gate does and does not catch" states both corrections (`git add -A` respects `.gitignore`; untracked non-ignored files already blocked at line 49); §Known Issues Open item 2 matches |
| **I1** — local tag collision unhandled | ✅ | Phase 2 checkbox requires remote **and** local detection as a precondition; §9 Functional has the dedicated local-tag criterion; §10 Risk 3 carries the "Follow-on hazard (review.1 I1)" paragraph |
| **I2** — `--dry-run` network dependency undeclared | ✅ | §5 Breaking Change 3 present with rationale and migration path |
| **I3** — §7/§8 spec-file contradiction | ✅ | §8 "Decision — extract and unit-test" records the choice, the single-implementation constraint, and the Node-dependency tradeoff; §7 items 2–3 list both files |
| **I4** — registry item is a no-op trap | ✅ | §7 item 7 reads "⚠️ already correct on this branch; verify only, do not edit" and warns against bumping to 135 |

`estimated_effort_hours` was also correctly raised `4 → 6` to absorb the Q3 extraction decision.

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present. No placeholders or TBD markers. Filename follows the dot/hyphen
convention. **OKF frontmatter** conformant — `type: task`, `description` substantive, `tags` a YAML
list, `updated` present.

**Tracker linkage**: `github_issue: 471` → verified OPEN, labels `priority:high` / `task`, board
column moved to *In progress* by this pipeline run. Body cross-reference at line 23 matches
frontmatter. No action needed.

---

## 2. Technical Accuracy

**Status:** ACCURATE
**Hallucinations Detected:** 0

Re-verified against `scripts/publish-public.sh` (unchanged since Jul 14; byte-identical on this
branch) and live remote state. All line references from `review.1` still resolve. Additional
verification this pass:

| Claim | Verified |
|---|---|
| Advisory-only divergence print at lines 97–98; no exit-code check | ✅ |
| No `git tag` anywhere in the script (`grep -c 'git tag'` = 0) | ✅ |
| Arg parser rejects unknown args with `exit 2` — `--tag=` would hard-fail today | ✅ |
| `trap restore EXIT` deletes `TMP_BRANCH` (lines 61–65) | ✅ |
| `PRIVATE_WORKFLOWS` is a single array used by both `git rm --cached` and `rm -f` | ✅ |
| Node `engines: >=22.13.0` — `--experimental-strip-types` is available | ✅ |
| `coverage/` at `.gitignore:43`; registry row 139; Next Available = 134 | ✅ |
| Public `main` = `79a9133`; annotated `snapshot-2026-07-18` (`e37fd21`) peels to `79a9133` | ✅ (live `ls-remote`) |
| ADR 0005 `status: Proposed`, `decision-pending` tag, `## Recommendation (pending owner decision)` at :69, `v1.0.0` item 2 at :75 | ✅ |
| `AGENTS.md:66` command table row; `## Publishing to the public mirror` at :78 | ✅ |
| No bats / bash test harness in the project | ✅ |

### Important

#### I5 — The bash → TypeScript shell-out is a **new** pattern for this repo, presented as precedented

**Location:** §8 Testing Strategy, "invoked from bash via `node --experimental-strip-types` (the same
runner `npm test` uses)".

The runner claim is true, but the framing implies the repo already does this. It does not. The only
`node` invocation in **any** repo bash script is `node --version` in `scripts/setup-dev.sh:66`.
Neither `run.sh`, `.githooks/*`, nor `.claude/hooks/*.sh` shells out to TypeScript.

This matters beyond pedantry: it makes `publish-public.sh` **non-self-contained**. A script that is
otherwise pure git now needs a working Node toolchain and an intact `scripts/publish-public-helpers.ts`
at publish time, and `set -euo pipefail` means either being absent aborts the publish.

§8's "Tradeoffs accepted" paragraph already names the Node dependency, which is the right instinct —
it should say the pattern is **novel** rather than conventional, and note the self-containment loss.

**Recommendation:** reword §8 to label the pattern new-to-this-repo and add the self-containment
tradeoff. Verify during implementation that the invocation works **non-interactively from inside the
script** — this repo has a known gotcha where bare `node` invocations can hit an nvm shim.

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (three, all small)

Phases carry risk levels, explicit files, concrete target code, and correct dependency ordering.
Phase 1 and Phase 2 are genuinely independently landable as claimed.

### Important

#### I1 — Spec filename breaks the repo's 1:1 spec↔source naming rule

**Location:** §7 items 2–3; §8 "Suggested shape".

§7 names the new files `scripts/publish-public-helpers.ts` (source) and `scripts/publish-public.spec.ts`
(spec). Every existing spec in this repo matches its source basename **exactly**:

| Source | Spec |
|---|---|
| `scripts/clarification-prompt.ts` | `scripts/clarification-prompt.spec.ts` |
| `scripts/lite-mode.ts` | `scripts/lite-mode.spec.ts` |
| `scripts/registry-sync.ts` | `scripts/registry-sync.spec.ts` |

`publish-public.spec.ts` implies a source `publish-public.ts` that will never exist — the only
`publish-public*` file is the `.sh`. The repo also ships an enforcement skill,
`test-co-location-enforcer`, whose stated purpose is "1:1 test-to-source file mapping".

**Recommendation:** rename the deliverable to **`scripts/publish-public-helpers.spec.ts`** in §7 and
§8. Cheap now; otherwise the implementer lands a convention violation that surfaces at QA.

#### I2 — The "unexpected subset" behaviour is explicitly deferred and never decided

**Location:** §8 Unit Tests — *"an unexpected subset (e.g. only 2 workflows) → **decide and test the
intended behaviour**"*.

The document instructs the implementer to make a design decision it declined to make. `/develop` will
hit this the moment it writes `unexpectedDivergence()` and will have to guess — and the two plausible
guesses (hard-fail vs. warn) produce materially different publish behaviour.

**Resolved by user decision Q1: pass with a warning.** A subset means a private workflow was already
absent from the source branch; nothing private leaked, so blocking the publish would be
over-strictness of exactly the kind §10 Risk 4 rates Major. But the allowlist is stale and that must
not rot silently.

**Recommendation:** record the decision in §8 and Phase 1, add a Success Criterion ("a missing
allowlist entry warns and continues; it does not abort"), and make the unit test assert the warning
rather than an exit code.

#### I3 — `--tag=` with an empty value defeats a stated Success Criterion

**Location:** §9 Functional — *"Publishing untagged is impossible via any argument combination"*;
Phase 2 arg-parsing checkbox.

`--tag=` is a valid argument combination. Parsed as `TAG_NAME="${arg#*=}"` it yields the empty string.
Whether that then falls back to the derived default or produces an empty tag depends entirely on how
`deriveTagName(explicit, today)` treats `""` — and the signature (`explicit: string | undefined`)
suggests the author was thinking about `undefined`, not `""`. If an empty string reaches
`git tag -a ""`, the publish either dies obscurely or, worse, the criterion is quietly false.

**Recommendation:** specify that an empty or whitespace-only `--tag=` value is **rejected at
parse time** with a clear message (not silently defaulted — silently defaulting hides an operator
typo). Add it as a `deriveTagName` unit-test case.

---

## 4. Consistency & Completeness

**Status:** CONSISTENT

Overview, Scope, phases, Files Summary, and Progress Tracking align 1:1. The rollback plan covers all
four phases and correctly exploits their independence. Scope is appropriately sized — 4 phases, ~45
net lines of bash plus a small TS helper and docs; no split warranted. `estimated_effort_hours: 6` is
consistent with the extraction decision.

### Important

#### I4 — Status-promotion trap: `Ready for Development` breaks `sync-registry --check`

**Location:** §9 Code Quality (`npm run sync-registry -- --check` passes); §Notes.

§9 makes `sync-registry --check` an acceptance criterion, but the task does not warn that the generic
develop-pipeline status value **`Ready for Development` is invalid in this repo**.
`normaliseTaskStatus` (`scripts/registry-sync.ts:87–97`) **throws** on any unmapped value:

```ts
if (v === 'planned' || v === 'proposed' || v === 'draft') return '📋 Planned';
if (v === 'accepted' || v === 'done' || v === 'completed' || v === 'complete') return '✅ Completed';
if (v === 'in progress' || v === 'in-progress' || v === 'developing' || v === 'ready for review')
  return '🔄 In Progress';
if (v === 'cancelled' || v === 'canceled') return '❌ Cancelled';
if (v === 'deferred') return '⏸️ Deferred';
throw new Error(`Unmapped task status: ${JSON.stringify(raw)}`);
```

`review.1` noted this as an aside to the pipeline; it belongs **in the task document**, because §9
asserts the check must pass and any human or agent promoting the status would break it.

**Recommendation:** add a §Notes bullet listing the accepted lifecycle words and naming
`Ready for Development` as the specific trap. *(Applied in this pass; this review's own Step 9 sets
`in progress`, not `Ready for Development`.)*

### Optional

- **O4 — Rebirth consumer confirmation is still framed as an acceptance signal.** §8 Consumer Tests
  keeps *"Confirm with the Rebirth side that T4/T5 re-pin to the tag … (this is the acceptance signal
  that closes the original audit)"*. This cannot be satisfied inside this repo and cannot gate this
  PR. Carried forward unapplied from `review.1` O2 — recommend re-labelling it a handoff item.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE — strong

The two Critical risks remain the right two, and `review.1`'s I1 follow-on hazard is now folded into
Risk 3. Risk 1 (tag after the trap fires) is still correctly identified as the single ordering
constraint that decides whether the deliverable works at all, paired with the one integration test
that proves it. Risk 4 (gate too strict) is what makes the Q1 "warn, don't fail" decision the
consistent choice.

### Optional

- **O1 — §8 misquotes the test command.** It gives
  `node --experimental-strip-types --test "scripts/**/*.spec.ts"`; the actual `npm test`
  (`package.json:24`) is `… --test "src/**/*.spec.ts" "scripts/**/*.spec.ts"`. Harmless, but it is
  presented as the literal command to run.
- **O2 — "repo-wide 95% line-coverage floor" is what the cited caveat refutes.** §8 says repo-wide
  and then points at the denominator caveat; `tech-stack.md:134–151` states the number is coverage of
  the *strip-types-loadable subset*, not the repo. Reword to match. (The gate does genuinely apply
  here — a new pure helper with a spec joins the denominator.)
- **O3 — §2 public-remote framing is slightly stale.** The remote also carries a live
  `dependabot/npm_and_yarn/tsx-4.23.1` branch and six `refs/pull/*` refs, so "no tags at all"
  (true, and about tags specifically) sits next to an implied single-`main` picture that is not quite
  right. Does not affect any deliverable.
- **O5 — Phase 4 should explicitly revisit `AGENTS.md:90`.** That line documents
  `--dry-run   # preview the snapshot; pushes nothing`. It stays literally true (`ls-remote` is a
  read), but Breaking Change 3 makes dry-run network-dependent and the docs say nothing about it.

---

## Summary of Recommendations

### Must Fix (Critical) — 0

None. `review.1`'s C1 was applied correctly.

### Should Fix (Important) — 5

1. **I1** — Rename the spec deliverable to `scripts/publish-public-helpers.spec.ts` (§7, §8) to honour
   the repo's 1:1 spec↔source rule.
2. **I2** — Record the "unexpected subset → warn and continue" decision in §8 + Phase 1; add a
   Success Criterion and a unit-test case. *Per user decision on Q1.*
3. **I3** — Reject an empty/whitespace-only `--tag=` value at parse time; add the test case.
4. **I4** — Add a §Notes bullet on the valid `sync-registry` lifecycle words and the
   `Ready for Development` trap.
5. **I5** — Reword §8 to label the bash→TS shell-out as novel for this repo and note the loss of
   self-containment.

### Consider (Optional) — 5

1. **O1** — Correct the `npm test` command quote.
2. **O2** — Reword "repo-wide" coverage floor to match the caveat.
3. **O3** — Soften the public-remote "single main" framing.
4. **O4** — Move the Rebirth confirmation from acceptance criteria to a handoff note.
5. **O5** — Add `AGENTS.md:90` dry-run wording to the Phase 4 checklist.

---

## Implementation Readiness Assessment

**Score:** 8/10

| Dimension | Score | Note |
|---|---|---|
| Template Compliance | 9/10 | All sections; OKF-conformant; tracker verified live |
| Technical Accuracy | 9/10 | 0 hallucinations; every line ref and already-done claim re-verified |
| Implementation Clarity | 8/10 | Target code directly implementable; one deferred decision (I2) |
| Consistency | 8/10 | Spec filename breaks convention (I1); status trap unrecorded (I4) |
| Risk Management | 9/10 | Strong; review.1's gap closed |

**Confidence Level for Successful Implementation:** High

**Recommendation:** ✅ **READY TO IMPLEMENT**

**Justification:** No critical issues and no hallucinations remain. The five Important findings are
each a single-location edit — a filename, a deferred decision, an argument edge case, a documentation
note, and a reworded paragraph — and none touch the design of the gate or the tagging flow, which are
sound. With those applied, `/develop` has an unambiguous specification.

---

## Next Steps

Task is ready for implementation. The implementer should:

1. Follow the implementation plan phase by phase — Phase 1 (gate) and Phase 2 (tagging) are
   independently landable and Phase 2 depends on Phase 1 only for edit-region sequencing
2. Tag **immediately after `git commit`**, before any exit path can fire `trap restore EXIT` — this is
   the single make-or-break ordering constraint
3. Keep `PRIVATE_WORKFLOWS` the sole source of truth for both the deletion and the gate
4. Verify the `node --experimental-strip-types` call works non-interactively from inside the script
5. Set the task status to `in progress` — **never** `Ready for Development` (see I4)
6. Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run test:coverage`, and
   `bash -n scripts/publish-public.sh` before opening the PR

---

## Review Metadata

- **Reviewer:** Claude (review-task), develop-task pipeline Step 2/8
- **Review Date:** 2026-07-18
- **Review Depth:** Standard
- **Task File:** `docs/tasks/task.133.public-snapshot-tagging-and-publish-gate/task.133.public-snapshot-tagging-and-publish-gate.md`
- **Prior review:** `task.133.review.1.public-snapshot-tagging-and-publish-gate.md` — all 5 fixes verified applied
- **Verification performed:** live `git ls-remote` against `Syntact-Labs/syntact` (tag object + peel);
  full re-read of `scripts/publish-public.sh`; `package.json` scripts/engines; `registry-sync.ts`
  status map; `scripts/` spec-naming census; two parallel read-only pre-pass subagents (architecture
  alignment, already-implemented scan)
- **Docs consulted:** `adr.0005.public-distribution-model.md`, `AGENTS.md`, `CHANGELOG.md`,
  `.gitignore`, `docs/architecture/concepts/tech-stack.md`, `docs/architecture/concepts/coding-standards.md`,
  `docs/tasks/task-registry.md`, `package.json`, `scripts/registry-sync.ts`
