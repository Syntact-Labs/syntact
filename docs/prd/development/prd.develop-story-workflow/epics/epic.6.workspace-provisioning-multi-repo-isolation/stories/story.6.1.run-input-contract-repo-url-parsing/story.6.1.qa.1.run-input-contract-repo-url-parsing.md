# QA Report: Story 6.1 — Run-Input Contract + repo-URL parsing

**Epic**: epic.6.workspace-provisioning-multi-repo-isolation
**Story**: 6.1 — Run-Input Contract + repo-URL parsing
**QA Engineer**: QA Agent (claude-sonnet-4-6)
**Testing Completed**: 2026-06-06
**Status**: CONCERNS
**PR**: [#51](https://github.com/Gamaroff/syntact/pull/51)

---

## Executive Summary

Story 6.1 delivers a well-structured set of headless framework modules: the Run-Input Contract
`inputSchema`, a partial `stateSchema` (repo fields), a pure deterministic `parseRepoUrl` parser,
a co-located `node:test` spec, and a `createStep` parse step. All 9 test fixtures pass; TypeScript
compilation is clean; `src/mastra/index.ts` is unmodified (IV2 satisfied).

One **medium-severity** finding: the `outputSchema` success variant is returned flat (`{ ok: true,
repoHost, repoOwner, repoName }`) rather than as the nested `{ ok: true, repo: RepoInfo }` shape
specified in AC4 and confirmed by the Review #1 report. The story document and its review report
both specify the nested form; the implementation deviates. This needs to be aligned before Story 6.2
wires up this step — downstream code consuming `result.repo.repoHost` would fail at runtime.

---

## Review Methodology

Adaptive strategy: **HYBRID (direct tools)** — story is low-risk, no auth/payments/security, first
review. No lite-mode directive received.

No caller-supplied traceability matrix. Internal mapping performed.

---

## Testing Scope

### Prerequisites Verified

- [x] All 6 task checkboxes marked complete in story file
- [x] 9/9 `node:test` fixtures pass (`npm test`)
- [x] TypeScript compilation clean (`npx tsc --noEmit` exits 0)
- [x] PR #51 open and targeting `feature/epic.6.workspace-provisioning-multi-repo-isolation`
- [x] No QA artifacts pre-exist (first review)

### Testing Approach

- [x] Automated Testing (Node native test runner, 9 fixtures)
- [x] TypeScript strict compliance check
- [x] Static code review — all 5 new source files
- [x] Requirements traceability mapping (AC1–AC4, IV1–IV3)
- [x] NFR validation (security, performance, reliability, maintainability)
- [ ] Manual Integration Testing — not applicable (no assembled workflow yet; modules only)

---

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status       | Test Result                     | Notes                                                                 |
|-----|--------------|---------------------------------|-----------------------------------------------------------------------|
| AC1 | ✅ PASS      | Static review + spec fixture     | All 8 input fields present with `.describe()`, correct types/defaults |
| AC2 | ✅ PASS      | 6 parser spec fixtures pass      | HTTPS, SSH, enterprise, .git stripping, ambiguous+override all pass   |
| AC3 | ✅ PASS      | Code review of step execute      | `await setState({...state, repoUrl, repoHost, repoOwner, repoName, baseBranch})` |
| AC4 | ⚠️ PARTIAL  | Error-halt path passes; output shape deviates | Step error path works; success `outputSchema` is flat, not nested `{ ok: true, repo: RepoInfo }` as specified |

### Integration Verifications

| IV  | Status  | Evidence                                            |
|-----|---------|-----------------------------------------------------|
| IV1 | ✅ PASS | `repo-url.spec.ts` fixtures for github.com, bitbucket.org, enterprise host all pass |
| IV2 | ✅ PASS | `git status src/mastra/index.ts` — clean (no modification) |
| IV3 | ✅ PASS | `npx tsc --noEmit` — exits 0, no errors             |

---

## Issues Found

### MEDIUM Severity (1)

#### Issue 1: `outputSchema` success variant is flat, not `{ ok: true, repo: RepoInfo }` as specified

**Severity**: MEDIUM
**Category**: Requirements Compliance / API Contract
**Observation**:
AC4 explicitly specifies the step's `outputSchema` success path as `{ ok: true, repo: RepoInfo }`
(a nested `repo` property). The Review #1 report confirmed this shape and recorded it as an
Important fix applied in Step 9.5. The implementation returns `{ ok: true, ...info }` which spreads
`repoHost`, `repoOwner`, `repoName` directly onto the result object (flat shape), and the
`outputSchema` definition also reflects the flat shape.

**Deviation locations**:
- `steps/parse-repo-url-step.ts:45` — `return { ok: true as const, ...info }`
- `steps/parse-repo-url-step.ts:7-18` — `parseRepoUrlOutputSchema` success member uses flat fields

**Impact**:
- Story 6.2 and the Workflow Foundation epic (global Epic 12) will wire up this step's output.
  Code expecting `result.repo.repoHost` (as the AC specifies) will fail at runtime with
  `undefined` on the `repo` property.
- The `discriminatedUnion` itself is structurally correct; only the success member's shape differs.

**Risk Assessment**:
- **Likelihood**: HIGH — shape mismatch is guaranteed to surface when downstream code accesses
  `result.repo.*`.
- **Consequence**: MEDIUM — isolated to the one step; the fix is surgical (add `repo` wrapper).
- **Business Impact**: Blocks Story 6.2 integration if not corrected first.

**Recommendation**:
1. Change `steps/parse-repo-url-step.ts` success return to:
   ```typescript
   return { ok: true as const, repo: info };
   ```
2. Update `parseRepoUrlOutputSchema` success member to:
   ```typescript
   z.object({
     ok: z.literal(true),
     repo: z.object({
       repoHost: z.enum(['github', 'bitbucket']),
       repoOwner: z.string(),
       repoName: z.string(),
     }),
   })
   ```
3. Confirm `npm test` and `npx tsc --noEmit` still pass after the change.

**Retest Strategy**: Static review of updated step + run `npm test`.

**Gate Recommendation**: CONCERNS (MEDIUM issue present; no HIGH/FAIL issues)

**Suggested Owner**: dev

---

## Performance Results

### Parser throughput ✅

- **Test execution time**: 175ms for 9 fixtures (well under 1s)
- **Parser complexity**: O(1) — pure string parsing, no iteration over data structures
- No async operations in the parser; only the step `execute` is async (for `setState`)

---

## Security Assessment

### Findings ✅

- No secrets or credentials resolved in this story — `credentialsRef` is an opaque reference, never
  logged or echoed
- Error messages in `RepoUrlParseError` are constructed from the input URL hostname/pathname only,
  not from any resolved secret
- No IO, no network calls, no filesystem access in the parser
- No hardcoded credentials or tokens in any file

---

## NFR Compliance Assessment

### Security ✅

- **Status**: PASS
- **Notes**: Pure string parsing, no secret resolution, error messages are secret-free

### Performance ✅

- **Status**: PASS
- **Notes**: O(1) parser, sub-millisecond per fixture, no async in critical path

### Reliability ✅

- **Status**: PASS
- **Notes**: `RepoUrlParseError` returns `{ ok: false, blockingIssues }` rather than crashing;
  non-`RepoUrlParseError` exceptions rethrow correctly

### Maintainability ⚠️

- **Status**: CONCERNS
- **Notes**: 9/9 tests pass; strong co-location and naming. One maintainability concern:
  the flat outputSchema deviates from the documented API contract — this is a latent integration
  risk that grows as Story 6.2 consumes this step's output. All else is well-structured.

---

## Requirements Traceability

| Requirement | Test Evidence | Coverage |
|-------------|---------------|----------|
| AC1 — inputSchema all fields/defaults/.describe() | Static review `input-schema.ts` | full |
| AC2 — parseRepoUrl HTTPS + SSH + enterprise + .git strip | `repo-url.spec.ts` 6 happy-path fixtures | full |
| AC2 — ambiguous host → RepoUrlParseError | `repo-url.spec.ts` ambiguous-no-override fixture | full |
| AC3 — parsed fields written to state | `parse-repo-url-step.ts` execute: `await setState(...)` | full |
| AC4 — error path → `{ ok: false, blockingIssues }` | `repo-url.spec.ts` 3 error fixtures + step catch block | full |
| AC4 — success path → `{ ok: true, repo: RepoInfo }` | Shape deviates — flat, not nested | **partial** |
| IV1 — github.com / bitbucket.org / enterprise | `repo-url.spec.ts` test lines 5-27 | full |
| IV2 — index.ts unmodified | `git status src/mastra/index.ts` clean | full |
| IV3 — tsc clean | `npx tsc --noEmit` exits 0 | full |

**Coverage Summary**: 8/9 requirements fully covered; 1 partial (AC4 success shape).

### Coverage Gaps

```yaml
coverage_gaps:
  - requirement: 'AC4 — success path outputSchema shape { ok: true, repo: RepoInfo }'
    gap: 'Implementation returns flat { ok: true, repoHost, repoOwner, repoName }; no spec fixture tests the nested shape'
    severity: medium
    suggested_fix: 'Add repo wrapper in step return and outputSchema; add fixture asserting result.repo.repoHost'
```

---

## Code Quality Review

### Positives

- **Separation of concerns**: parser (`repo-url.ts`) is fully decoupled from the step
  (`parse-repo-url-step.ts`); easy to test in isolation.
- **Named exports, no default exports**: consistent with project conventions.
- **Extensionless imports in production modules**: spec file correctly uses `.ts` extension (run-by-node
  exception); production modules use bundler resolution.
- **`RepoUrlParseError` is a proper Error subclass**: `name` property set, `instanceof` works.
- **Error message quality**: all error messages include the offending value without leaking secrets.
- **Known limitation documented**: deep-path forms (Bitbucket Server `/scm/PROJ/repo.git`) documented
  in a JSDoc comment.
- **`stateSchema` partial-port comment**: accurately describes the incremental extension pattern.

### Minor Observations (no action required)

- `parse-repo-url-step.ts` uses `inputData?.repoUrl` optional chain — this is correct defensive
  programming given that `inputData` can be `undefined` per Mastra step contract.
- `baseBranch: inputData.baseBranch ?? 'develop'` — the double-default (also in `input-schema.ts`)
  is harmless; the schema `.default('develop')` ensures `baseBranch` is always defined when the
  schema validates, but the nullish coalescing guard is safe.

---

## Definition of Done Check

| Criterion | Status | Notes |
|-----------|--------|-------|
| All AC checkboxes marked in story | ✅ | All 6 tasks + subtasks marked [x] |
| File List complete in Dev Agent Record | ✅ | 5 created + 2 modified listed |
| Change Log has dated entries | ✅ | v1.0, v1.1, v1.2 entries present |
| Dev Agent Record has Implementation Summary | ✅ | Agent model, completion notes, file list present |
| Story status is 'Ready for Review' | ✅ | frontmatter `status: "Ready for Review"` |
| No hardcoded secrets in changed files | ✅ | Confirmed via code review |
| `src/mastra/index.ts` unmodified (IV2) | ✅ | Confirmed via git status |

---

## Recommendations

### Must Fix Before Story 6.2 Integration

1. **Align outputSchema success variant to `{ ok: true, repo: RepoInfo }`** (MEDIUM — dev)
   - Change `steps/parse-repo-url-step.ts` return value and `parseRepoUrlOutputSchema` success
     member to use a nested `repo` property, matching the AC4 specification and the Review #1
     confirmed shape.
   - Estimated effort: ~30 minutes

### No Further Issues

All other AC, IV, NFR, and DoD criteria are met. No HIGH severity issues. No security concerns.
The module is well-structured and ready for Story 6.2 integration pending the one fix above.

---

## Final Assessment

### Gate Status: CONCERNS

**Rationale**: One MEDIUM issue (AC4 output schema shape mismatch). No HIGH issues, no security
concerns, no TypeScript violations, no missing tests. All ACs except the output shape are fully
verified. The fix is surgical and low-risk.

### Deployment Recommendation: APPROVED WITH CONDITIONS

**Conditions**: Resolve the `outputSchema` success variant shape before Story 6.2 is implemented
or before this module is consumed by downstream steps.

### Next Steps

1. Developer: align `steps/parse-repo-url-step.ts` success output to `{ ok: true, repo: info }` and
   update `parseRepoUrlOutputSchema` success member
2. Re-run `npm test` and `npx tsc --noEmit` to confirm no regressions
3. QA sign-off: static re-review of the two changed lines — no full re-review needed

---

**QA Report**: `story.6.1.qa.1.run-input-contract-repo-url-parsing.md` (co-located)
**Gate File**: `story.6.1.gate.1.run-input-contract-repo-url-parsing.yml` (co-located)
