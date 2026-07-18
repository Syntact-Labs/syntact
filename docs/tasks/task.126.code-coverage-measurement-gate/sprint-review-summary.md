# Sprint Review Summary — task.126: Code-coverage measurement + threshold gate

**Accepted:** 2026-07-18 · **PR:** [#470](https://github.com/Gamaroff/syntact/pull/470) · **Issue:** [#457](https://github.com/Gamaroff/syntact/issues/457)
**Roadmap:** item 126 (P2-12, Phase 3 — Staging-readiness hardening) · **Effort:** 8h estimated

---

## Summary

Test thoroughness in this repo was previously **asserted, not measured** — `npm test` reported pass/fail only,
so "what fraction of the code do the specs exercise?" was unanswerable. This task makes it measurable and
guards it: coverage is now measured on every run, reported as a machine-readable lcov artifact, and gated at a
**95% line-coverage floor** in both CI and the pre-push hook.

Notably, it does this with **no new dependency** — the task's headline risk (that Node's
`--experimental-test-coverage` might be incompatible with `--experimental-strip-types`) was disproven
empirically during review, so the planned `c8` fallback was dropped rather than added speculatively.

## Success criteria met

| Criterion | Result |
|---|---|
| Coverage % + machine-readable report | ✅ 96.84% lines; `coverage/lcov.info` (309 KB, gitignored) |
| Gate chain includes coverage, `Test` step replaced | ✅ `ci.yml` + `.githooks/pre-push`, no double run |
| `coveragePct` sourced or documented `null` | ✅ Documented `null` with rationale at both call sites |
| Figure reproducible | ✅ Two full runs, bit-identical |
| Denominator pinned + documented | ✅ Specs/harnesses excluded; 135/245 stated |
| No material wall-clock regression | ✅ Single run; 1.74× instrumentation cost measured + justified |
| Docs + CHANGELOG | ✅ `tech-stack.md`, `CHANGELOG.md`, plus 4 corrected gate-reference docs |

## Key numbers

| Metric | Value |
|---|---|
| Line coverage (baseline) | **96.84%** |
| Branch / function coverage | 91.69% / 93.58% |
| Threshold enforced | **95% lines** (~1.8pp headroom) |
| Tests | 1,933 (1,931 pass, 0 fail, 2 skipped) |
| Denominator | **135 of 245** production files (~55%) |
| Instrumentation cost | ~1.74× (+127 s on the pipeline subset) |
| New dependencies | **0** |

## Technical details

- **Native Node coverage**, not c8/nyc — the two experimental flags do coexist, verified empirically.
- **Specs excluded from their own denominator.** The first measurement read 98.29% because spec files were
  scoring themselves; excluding `**/*.spec.ts` and `**/*.harness.ts` gives the honest 96.84%.
- **Gate replaces rather than supplements `npm test`** — coverage is a strict superset (same suite, same
  failure behaviour, plus the floor), so running both would double suite wall-clock on every push for no
  added signal.
- **Lines gated only.** Branches and functions are reported but ungated, to keep the gate from turning brittle.

## Two things worth surfacing at review

1. **The reported number is not repo-wide coverage.** Node measures only modules the run *loads*, and the spec
   suite is deliberately `@mastra/core`-free — so ~45% of production files are structurally absent from the
   denominator. The figure is "coverage of the strip-types-loadable subset". Documented prominently rather
   than left as a footgun.
2. **Phase 3 narrowed a stated deliverable.** Original SC3 was "the scorecard receives a non-null
   `coveragePct`". It was rewritten: both call sites grade **dogfood-repo** artifacts, so syntact's own
   coverage would score the wrong subject. Challenged during QA and upheld — an honest `null` beats a
   confidently wrong number in a scorecard used for cross-model comparison.

## Quality journey

| Stage | Outcome |
|---|---|
| Review 1 | 6/10 → **8.5/10** after 2 critical + 5 important fixes (wrong file paths; Phase 3's premise was factually wrong) |
| QA cycle 1 | CONCERNS 80/100 → **PASS 95/100** after 2 MEDIUM + 1 LOW closed |
| Finalise DoD | 4 stale gate-reference docs found and corrected |

**Defects caught by process, not luck:**
- **Review** disproved the headline compatibility risk empirically, avoiding an unnecessary c8 dependency.
- **Implementation** hit a real `ENOENT` — Node's lcov reporter doesn't create its destination directory —
  caught only by running the gate end-to-end rather than trusting a flag probe.
- **QA** demonstrated a **denominator ratchet**: deleting a spec *raises* the reported number (72.53% →
  82.30%), and proved `--test-coverage-include` cannot mitigate it. Also measured the previously-unbudgeted
  1.74× pre-push cost.
- **Finalise** found the gate change had made `README.md` and `AGENTS.md` state something *false* about what
  CI runs, and left `CONTRIBUTING.md` + the PR template naming a stale gate.

## Known limitations / future work

- **No mechanical guard against the denominator ratchet.** Deleting a spec can still raise the reported
  number. Documented in `tech-stack.md` with a reviewer instruction ("when coverage rises, check whether
  specs were deleted"); a guard (lcov `SF:` count vs a checked-in baseline, or gating absolute covered lines)
  is recorded as follow-up work.
- **Overhead measured on a subset**, not the full suite — the ratio is representative but imprecise.
- **Pre-push placement is a deliberate trade-off.** Revisit if suite runtime grows enough to push developers
  toward `git push --no-verify`, which bypasses all four gates.
- **Pre-existing, out of scope:** `format:check` is listed in `tech-stack.md` as a per-PR CI gate but is
  absent from `ci.yml`/`pre-push`; two `scripts/e2e/` files fail `biome format` at `HEAD` on untouched lines.

## Files changed

14 files: `package.json`, `.github/workflows/ci.yml`, `.githooks/pre-push`, `.gitignore`,
`scripts/e2e/eval-matrix.ts`, `scripts/e2e/eval-grade-pr.ts`,
`docs/architecture/concepts/tech-stack.md`, `CHANGELOG.md`, `docs/tasks/task-registry.md`,
`README.md`, `AGENTS.md`, `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE.md`, plus the task document.

## Demo

```bash
npm run test:coverage     # 1,933 tests, 96.84% lines, exit 0; writes coverage/lcov.info
git push                  # pre-push runs the same gate — fails the push if coverage drops below 95%
```
