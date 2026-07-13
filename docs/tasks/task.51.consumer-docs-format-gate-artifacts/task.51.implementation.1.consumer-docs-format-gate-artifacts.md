# Implementation Report: Keep pipeline-generated docs artifacts out of consumer format gates

> **⚠️ RETROSPECTIVE RECONSTRUCTION (post-merge, 2026-06-28).** task.51 was implemented and merged via
> PR #279 using ad-hoc docs branches rather than a live `/develop-task` run, so no implementation report
> was produced at the time. This report reconstructs the record from the **real** PR #279 diff/commit
> and the DoD verification. It documents what shipped — it is not a log of a live pipeline execution.

**Task**: `task.51.consumer-docs-format-gate-artifacts.md`
**Run Number**: 1 (retrospective)
**Merged**: 2026-06-28 (PR #279 → develop, commit `fdd5bb5`)
**Status**: Accepted

---

## Summary

The develop pipeline writes its own work-tracking artifacts into the consumer repo's `docs/` tree. They
were not formatted with the consumer's formatter, so any consumer whose format gate covers the whole
tree (`prettier --check .` / `biome format .`) would fail on the pipeline's own output, and a
`format --write .` step would reformat unrelated docs into the PR. Surfaced by the 2026-06-28 dogfood run
(Finding F1): a 3-cycle QA stall + 16 reformatted docs leaked into the PR.

**Option A** was implemented: format the generated artifacts with the **consumer's own** formatter at
the staging chokepoint, so they match the gate before they ever enter the format-gated tree.

---

## Pipeline Configuration

| Setting | Value |
|---------|-------|
| Feature branch base | develop (ad-hoc docs branch — not a pipeline `create-branch`) |
| PR target | develop |
| PR | #279 (merged 2026-06-28) |
| Pipeline mode | n/a — manual implementation (no live develop-task run) |
| Tracker | GitHub (issue created retrospectively — see lifecycle) |

---

## Pipeline Progress (reconstructed)

| Step | Status | Required Artifacts | Notes |
|------|--------|--------------------|-------|
| 1. create-branch | ⚠️ Ad-hoc | feature branch | Done via docs branches, not the pipeline step. |
| 2. review-task | ⚠️ Post-merge | `task.51.review.1.*.md` | Performed retrospectively as a post-merge audit (2026-06-28). |
| 3. develop | ✅ Done | working code + tests | Helper + 3 call sites + 10 specs; tsc + Biome clean; full unit 1228/1228. |
| 4. create-pr | ✅ Done | PR URL | PR #279. Issue comment posted retrospectively. |
| 5–6. qa-task / qa-fix | ⚠️ Reconstructed | `task.51.qa.1.*`, `task.51.gate.1.*.yml` | Reconstructed PASS from the DoD evidence (no live QA loop ran). |
| 7. finalise | ✅ Done | `task.51.dod.1.*.md`; `status: accepted` | DoD ACCEPTED (4 sections PASS); status `accepted`. |
| 8. commit-changes | ✅ Done | merged | PR #279 merged to develop. |

---

## What shipped (PR #279)

- **`src/mastra/pipeline/workspace/format-artifacts.ts`** — `formatGeneratedArtifacts` (best-effort,
  non-blocking; injected NFR9 runner ⇒ strip-types-safe), `isGeneratedArtifact` (prefix-agnostic;
  matches `implementation`/`review`/`qa`/`gate`/`dod`/`bug`), `formatterArgv`, `detectFormatter`
  (`node_modules/.bin/prettier` → `biome`).
- **Three commit seams** call it via `(cmd,args) => runRepoCommand(sandbox, cmd, args)` immediately
  before `stageChanges`: `steps/create-pr-step.ts:170`, `steps/commit-step.ts:155`,
  `loops/qa-loop-body-step.ts:1262`.
- **`format-artifacts.spec.ts`** (+10): glob matching, prettier/biome argv, formatter detection
  (prettier / biome-fallback / none), best-effort edges (no sandbox, no artifacts, thrown error,
  non-zero exit).

**Files**: 6 changed, +333 (per `git show --stat fdd5bb5`).

---

## Decisions Log

- **Option A over B/C** — format with the consumer's formatter (not document a per-repo ignore, not emit
  pre-canonical artifacts). Rationale recorded in the task doc §3 and the decision block.
- **Staging chokepoint over per-writer hooks** — artifacts are heterogeneous (the review artifact is
  agent-written with no deterministic write seam; the report is appended dozens of times), so the single
  convergence point before the format-gated tree is the robust seam.
- **Best-effort + non-blocking** — a formatting hiccup must never fail the run.
- **Out of scope** — the consumer's own source story/task `.md` (edited for status promotion) is not
  reformatted; generated artifacts only.

---

## Residuals (post-merge review → follow-ups)

- **SC#1 unproven end-to-end** (dogfood excludes `docs/`) → **task.53**.
- **`prettier`-wins detection fragile** for biome-gated consumers with transitive prettier → **task.54**.
