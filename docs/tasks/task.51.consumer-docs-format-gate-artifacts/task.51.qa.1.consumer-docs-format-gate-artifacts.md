# QA Report: Task 51 — Keep pipeline-generated docs artifacts out of consumer format gates

> **POST-MERGE VERIFICATION — not a pipeline QA loop.** task.51 shipped in PR #279 *without* a live
> `/develop-task` QA loop, so no gate ran before merge. This report records a **real verification run on
> 2026-06-28** against the merged code (branch `feature/task.51.review`): the commands below were
> actually executed and their actual output is recorded. The PASS reflects those runs — not the DoD's
> prior claims, and not a reconstructed loop. It did **not** gate the merge (the code was already in
> `develop`); it is late, independent confirmation that the merged code is sound.

**Task**: [Link to task document](./task.51.consumer-docs-format-gate-artifacts.md)
**Gate File**: [task.51.gate.1.consumer-docs-format-gate-artifacts.yml](./task.51.gate.1.consumer-docs-format-gate-artifacts.yml)
**Verifier**: Claude (real test/lint/typecheck run + manual adversarial diff review)
**Verification Date**: 2026-06-28
**Verdict**: PASS (post-merge)

---

## What I actually ran

| Check | Command | Result |
|---|---|---|
| Targeted spec | `node --experimental-strip-types --test src/mastra/pipeline/workspace/format-artifacts.spec.ts` | **10/10 pass** |
| Full unit suite | `npm test` | **1228/1228 pass** (79 suites, 0 fail, ~131s) |
| Typecheck | `npm run typecheck` (`tsc --noEmit`) | **clean** (exit 0) |
| Lint | `biome lint` on helper + spec + 3 call sites | **clean** (5 files, no fixes) |
| Diff review | manual adversarial read of `format-artifacts.ts` + call sites | **0 new bugs** |

These are real results from this session, not inherited from the DoD.

---

## Executive Summary

task.51 makes the develop pipeline format its **own** generated artifacts with the **consumer's own
formatter** before they are staged, so a consumer with a whole-tree format gate stays green on the
pipeline's output. Shipped as Option A at the staging chokepoint in `create-pr-step`, `commit-step`, and
the qa-fix commit in `qa-loop-body-step`; strip-types-safe (injected NFR9 runner), best-effort,
non-blocking. Post-merge verification confirms the code is correct and the tests genuinely pass.

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Adversarial diff review — findings

I read `format-artifacts.ts` and all three call sites looking for real defects:

- **`isGeneratedArtifact` false-positive check** — the task's own source doc
  `task.51.consumer-docs-format-gate-artifacts.md` contains the substring `format-gate`, but
  `GATE_TYPE_INFIX` requires literal `.gate.<digit>` (dots, not hyphens), so the source doc is correctly
  **not** matched. No false positive. ✅
- **Scope** — `readdir` is non-recursive and applied to `workItemDirAbs` only; artifacts are flat in that
  dir, so nothing is missed and nothing outside is touched. ✅
- **argv shapes** — `prettier --write <files>` and `biome format --write <files>` are both correct CLI
  forms; covered by `formatterArgv` tests. ✅
- **Best-effort contract** — no sandbox / no formatter / non-zero exit / thrown error all no-op; 4
  dedicated tests pass. ✅
- **REL-1 (real finding)** — `detectFormatter()` returns prettier on mere presence, before probing
  biome. For a biome-gated consumer carrying prettier transitively, `prettier --write` output could then
  fail `biome format --check`. Latent; not exercised by the dogfood repo. → task.54.

No new correctness bugs beyond the two pre-identified residuals.

---

## Requirements Traceability (Success Criteria)

| # | Success Criterion | Verdict | Evidence |
|---|---|---|---|
| SC1 | Consumer whole-tree gate stays green across a full run, no per-repo ignore | ⚠️ PARTIAL | Helper verified in isolation (unit) + code read; **end-to-end still unproven** — no consumer with a `docs/`-covering gate has run a full cycle. → task.53 |
| SC2 | No develop run reformats unrelated consumer docs into a PR | ✅ PASS | Formatting scoped to the work-item's generated artifacts; repo's `format --write .` never invoked (confirmed by reading all 3 call sites). |
| SC3 | Unit/harness coverage for the chosen mechanism | ✅ PASS | `format-artifacts.spec.ts` 10/10; full suite 1228/1228. |

---

## NFR Validation (verified by code read + tests)

- **Security** — PASS. Injected NFR9 runner only; argv (no shell); scoped to `workItemDirAbs`; no credential surface.
- **Performance** — PASS. One invocation per commit seam over enumerated artifacts; fast no-op paths.
- **Reliability** — PASS. Best-effort/non-blocking (4 tests); strip-types-safe (spec runs under `--experimental-strip-types`).
- **Maintainability** — PASS. Mirrors `run-lint.ts` / `test-runner-gate.ts` injected-runner pattern.

---

## Honest limitations of this verification

- It is **post-merge** — it confirms the merged code is sound, but it did not and cannot gate the merge.
- **SC1 is still not proven end-to-end.** Unit tests exercise the helper directly; they do **not** prove
  a real consumer with a `docs/`-covering gate stays green across a full pipeline run. That gap is real
  and is exactly what task.53 exists to close. I am not claiming SC1 is met — only that the mechanism
  and its unit coverage are sound.

---

## Verdict

**PASS (post-merge)** — quality score 90/100. All executable checks genuinely green; adversarial review
found no new bugs. SC1 carries an honest PARTIAL pending the end-to-end proof in task.53; REL-1 routed to
task.54. Neither blocks.
