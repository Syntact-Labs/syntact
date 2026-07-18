# Bug Report: Task 126 - Coverage denominator ratchet lets deleting tests raise the reported number

**Task**: [Link](./task.126.code-coverage-measurement-gate.md)
**Bug ID**: TASK-126-BUG-1
**Severity**: MEDIUM
**Priority**: P2
**Status**: Closed
**Found By**: QA Engineer
**Date Found**: 2026-07-18
**Date Closed**: 2026-07-18

## Description

The coverage denominator is the set of modules the spec run actually **loads**. Node instruments loaded modules
only — `--test-coverage-include` **cannot** extend the denominator to unloaded files (verified, see below).

The consequence: **deleting a spec removes its module from the denominator entirely**, so the reported coverage
percentage can *rise* while real coverage *falls*. The 95% gate does not detect this — a PR that deletes tests
can pass greener than the branch it came from.

This is the inverse of what a coverage gate exists to prevent.

## Steps to Reproduce

Measured on this branch:

```bash
# WITH the spec for a low-coverage module (src/mastra/server/runs-route.ts, 65.03% lines)
node --experimental-strip-types --experimental-test-coverage --test-coverage-exclude="**/*.spec.ts" \
  --test src/mastra/server/runs-route.spec.ts src/mastra/evals/eval-scorecard.spec.ts
#   → all files | 72.53 | 89.19 | 42.25

# WITHOUT it — simulating deletion of that spec
node --experimental-strip-types --experimental-test-coverage --test-coverage-exclude="**/*.spec.ts" \
  --test src/mastra/evals/eval-scorecard.spec.ts
#   → all files | 82.30 | 91.80 | 65.12
```

Deleting a test file **raised** reported line coverage by **~10 points** (72.53% → 82.30%).

Confirmation that `--test-coverage-include` cannot mitigate this:

```bash
node --experimental-strip-types --experimental-test-coverage \
  --test-coverage-exclude="**/*.spec.ts" --test-coverage-include="src/**/*.ts" \
  --test src/mastra/evals/eval-scorecard.spec.ts
# → src/mastra/pipeline/lite-mode.ts is STILL absent from the report.
#   include/exclude filter the loaded set; they cannot extend it.
```

## Expected Behavior

Removing test coverage should never improve the gate's reported metric. A coverage gate should make coverage
regressions visible, including regressions caused by deleting tests.

## Actual Behavior

Deleting the only spec that imports a poorly-covered module silently removes that module from the denominator,
raising the aggregate percentage. The gate passes and reports an improvement.

## Impact

- **Gate blind spot**: the primary regression the gate should catch (losing test coverage) is the one case where
  it can report improvement.
- **Silent**: nothing in the output, the gate, or the docs signals that the denominator moved.
- **Undocumented**: `tech-stack.md` documents the *static* 135/245 denominator caveat but not this *dynamic*
  ratchet, so a reviewer seeing coverage go up has no reason to suspect a loss.

Not higher severity because deleting a spec is visible in code review, and the gate still works correctly for the
common case (adding under-tested code to already-loaded modules).

## Recommendation

`--test-coverage-include` is **not** a fix — do not reach for it. Options, cheapest first:

1. **Document the ratchet** (minimum) — add it to the existing denominator warning in
   `docs/architecture/concepts/tech-stack.md` so a rising number is not read as unambiguously good.
2. **Guard the denominator** — assert the measured-file count (135 at baseline) does not drop, e.g. parse
   `coverage/lcov.info` `SF:` record count against a checked-in baseline.
3. **Gate on absolute covered lines** in addition to percentage, so shrinking the denominator cannot mask a loss.

Option 1 is sufficient to close this bug; 2 or 3 are the durable fix and could be a follow-up task.

---

## Resolution

**Date**: 2026-07-18 · **Resolved by**: qa-fix cycle 1 · **Status**: Closed

**Fix applied**: Option 1 (documentation). Added a second blockquote to the Coverage section of
`docs/architecture/concepts/tech-stack.md`, immediately after the existing denominator caveat, titled
*"A rising number is not automatically good — the denominator ratchets."* It records:

- The mechanism (denominator = loaded-module set; deleting a spec removes its module).
- The concrete demonstrated numbers — `runs-route.spec.ts` dropped → **72.53% → 82.30%**, a ~10-point rise
  produced by deleting a test.
- The explicit warning that the 95% floor does **not** catch this.
- That `--test-coverage-include` cannot mitigate it, with the verification result, so a future reader does not
  waste time reaching for it.
- A concrete reviewer instruction: **when coverage goes up in a PR, check whether specs were deleted.**
- That a durable guard (lcov `SF:` count vs baseline, or absolute covered-line gating) is deliberate follow-up
  work, not implemented here.

**Why documentation is sufficient**: the ratchet is a property of Node's coverage model, not a defect in this
implementation, and it cannot be fixed by any available flag. The actionable risk was that a reviewer would read
a rising number as unambiguously good; naming the failure mode and giving the reviewer a specific check closes
that. The mechanical guard remains available as a follow-up task if the risk proves real in practice.

**Verification**: doc renders correctly; no code or config changed, so no test impact.

