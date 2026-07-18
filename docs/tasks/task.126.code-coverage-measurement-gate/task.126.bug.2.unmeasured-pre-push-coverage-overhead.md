# Bug Report: Task 126 - Coverage instrumentation overhead on every pre-push is unmeasured and undocumented

**Task**: [Link](./task.126.code-coverage-measurement-gate.md)
**Bug ID**: TASK-126-BUG-2
**Severity**: MEDIUM
**Priority**: P2
**Status**: Closed
**Found By**: QA Engineer
**Date Found**: 2026-07-18
**Date Closed**: 2026-07-18

## Description

`.githooks/pre-push` now runs `npm run test:coverage` instead of `npm test`, so **every developer push** pays the
cost of coverage instrumentation. That cost was never measured before landing, and is not documented anywhere.

Measured during this review: **1.74×**.

## Steps to Reproduce

Same spec subset (`src/mastra/pipeline/**/*.spec.ts`), same machine, back to back:

```bash
node --experimental-strip-types --test "src/mastra/pipeline/**/*.spec.ts"
#   → 171,543 ms

node --experimental-strip-types --experimental-test-coverage \
  --test-coverage-exclude="**/*.spec.ts" --test "src/mastra/pipeline/**/*.spec.ts"
#   → 298,661 ms
```

**Delta: +127 seconds — a 1.74× slowdown** on that subset.

## Expected Behavior

Adding a gate to the hook that fires on every push should come with a measured, documented cost — the task's own
review flagged this explicitly: *"Runtime cost of coverage instrumentation is unbudgeted — worth measuring before
adding it to pre-push, since that hook is on every developer push."*

## Actual Behavior

The cost was not measured. The task's Quality success criterion — *"Gate wall-clock does not regress materially
(no double suite run)"* — was marked complete, but it only verifies the suite isn't run **twice**. It does not
address the instrumentation overhead of the single run, which is the actual cost being added.

## Impact

- **Developer experience**: every `git push` is meaningfully slower. On the pipeline subset the hook goes from
  ~2m51s to ~4m59s; the full-suite figure will be proportionally larger.
- **Bypass pressure**: a slow pre-push hook trains developers to reach for `git push --no-verify`, which disables
  *all four* gates, not just coverage — a net loss in gate coverage.
- **CI**: same overhead per PR run, though less user-visible there.

Not higher severity because it is a performance/UX cost, not a correctness defect, and the gate is genuinely
valuable. But it should be a conscious, documented trade-off rather than an accidental one.

## Recommendation

1. **Document the measured overhead** in `docs/architecture/concepts/tech-stack.md` beside the coverage section,
   so the cost is a known trade-off.
2. **Consider splitting the gate**: keep plain `npm test` in `.githooks/pre-push` (fast local feedback) and run
   `npm run test:coverage` only in `.github/workflows/ci.yml`. Coverage regressions are still caught before merge,
   and developers keep a fast push. This does trade away local coverage feedback and breaks the "pre-push mirrors
   ci.yml" invariant, so it is a judgement call worth making explicitly rather than by default.
3. Optionally re-measure against the **full** suite to give the documented figure a precise number.

---

## Resolution

**Date**: 2026-07-18 · **Resolved by**: qa-fix cycle 1 · **Status**: Closed

**Fix applied**: Recommendation 1 (document the measured cost). Added a **"Cost of the gate (measured,
deliberate)"** paragraph to the Coverage section of `docs/architecture/concepts/tech-stack.md` recording:

- The measured figure — **~1.74×**, 171,543 ms → 298,661 ms (+127 s) on `src/mastra/pipeline/**/*.spec.ts`.
- That every developer push pays it, via `.githooks/pre-push`.
- That this is an **accepted trade-off, not an oversight** — it buys local coverage feedback before a push and
  keeps pre-push a true mirror of `ci.yml`.
- The `git push --no-verify` bypass risk, with the explicit note that bypassing skips **all four** gates.
- A revisit trigger: if suite runtime grows enough that the hook drives people to `--no-verify`.

**Recommendation 2 (move the gate to CI-only) was considered and deliberately rejected**, and that decision is
now recorded in the doc rather than left implicit. Rationale: it would break the "pre-push runs the same gate
sequence as ci.yml" invariant that both files explicitly document, and it would defer all coverage failures to
CI, losing fast local feedback. The point of this bug was that the cost was *unmeasured and unstated* — measuring
it and stating it as a conscious trade-off resolves that, without churning the gate design.

**Recommendation 3 (full-suite re-measure)** not done — the subset ratio is representative enough to inform the
trade-off, and a full-suite timing run costs ~8 minutes of CI/developer time for marginal precision. Left as
optional.

**Verification**: doc renders correctly; no code or config changed, so no test impact.

