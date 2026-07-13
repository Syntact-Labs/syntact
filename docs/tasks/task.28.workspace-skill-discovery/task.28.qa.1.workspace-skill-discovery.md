# QA Report: Task 28 — Per-Run Workspace Skill Discovery

**Task**: [task.28.workspace-skill-discovery.md](./task.28.workspace-skill-discovery.md)
**Gate File**: [task.28.gate.1.workspace-skill-discovery.yml](./task.28.gate.1.workspace-skill-discovery.yml)
**QA Engineer**: QA Engineer
**Review Date**: 2026-06-21
**Testing Completed**: 2026-06-21
**Gate Status**: PASS

---

## Executive Summary

Task 28 adds a hand-rolled per-run skill-discovery seam (mirroring the file-edit-tools pattern) so the
develop/qa-fix agents can load target-repo Agent-Skills from `.agents/skills/`. The implementation is
clean, additive, and fully covered by automated tests: typecheck/lint clean, the full unit suite is
green (982 + 11 new), and a dedicated harness exercises the real Mastra `Workspace` seam (4 cases).

**Overall Assessment**: PASS
**Deployment Recommendation**: APPROVED

---

## Testing Scope

### Prerequisites Verified

- [x] Task document exists and complete
- [x] All implementation phases completed (5/5)
- [x] Tests passing
- [x] Breaking changes documented (None — purely additive)
- [x] Code on feature branch `feature/task.28.workspace-skill-discovery` with open PR #234

### Testing Approach

- [x] Automated Testing (unit + runtime harness)
- [x] Code Review
- [x] Regression Testing (full unit suite)
- [x] Security Review (path-bounding, NFR9 routing)

### Review Methodology

**Direct tools** — the task is Low risk and additive (a new seam mirroring the proven file-edit tools),
with comprehensive automated coverage already in place. Adaptive strategy: direct tools sufficient; no
parallel agents needed. Traceability matrix supplied by the pipeline mapper
(`.summaries/qa-traceability-matrix.md`, 4 Success Criteria mapped).

---

## Implementation Verification

| Phase | Status | Test Result | Notes |
|-------|--------|-------------|-------|
| Phase 1: ops + spec (`skill-ops.ts`, `.spec.ts`) | PASS | 11/11 | Zero runtime `@mastra/core` import; ordered-provider helpers with first-match-wins |
| Phase 2: workspace skill config (`workspace.ts`) | PASS | Verified | `skills: ['.agents/skills']` on `createRunWorkspace` |
| Phase 3: tools + harness (`skill-tools.ts`, `.harness.ts`) | PASS | 4/4 | `skillTool`/`skillReadTool` + `resolveRunSkills` + `WorkspaceSkills` adapter |
| Phase 4: agent registration (`develop-agent.ts`, `qa-fix-agent.ts`) | PASS | Verified | Both tools + shared instruction fragment registered on both agents |
| Phase 5: docs (`dogfood-test-repo.md`) | PASS | Verified | Opt-in `.agents/skills/` convention section added |

**Overall Phase Completion**: 5/5 phases passed

---

## Success Criteria Verification

### Functional

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `SKILL.md` discoverable via `skillTool.list` + loadable via `get` | Yes | Yes (harness IV1/IV2) | PASS |
| `skillReadTool` reads `references/`/`scripts/` file | Yes | Yes (harness IV3) | PASS |
| No `.agents/skills/` → empty discovery, no error | Yes | Yes (harness IV4) | PASS |
| Both agents expose the two tools | Yes | Yes (code-verified, both `tools` maps) | PASS |

### Performance

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| No measurable overhead when dir absent | Single bounded stat | Single path `.agents/skills`, no glob; empty list when absent | PASS |
| No added per-run network/sandbox cost | None | Routes through existing workspace fs provider | PASS |

### Code Quality

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| `skill-ops.ts` no runtime `@mastra/core`; strip-types-safe; ≥1 spec/helper | Yes | Zero `@mastra/core` import; 11 specs cover list/get/read | PASS |
| typecheck / lint / test pass | All pass | typecheck 0 errors; lint 0 errors; test 982/982 | PASS |

### Migration

| Criterion | Target | Actual | Status |
|-----------|--------|--------|--------|
| Convention documented; no change for repos without skills | Yes | dogfood-test-repo.md updated; absent dir behaves as before | PASS |

---

## Breaking Changes Validation

**None.** The change is purely additive: `createRunWorkspace` gains an optional `skills` config; the two
agents gain two tools. No state-schema, signature, or persisted-shape change; the resume path is
unaffected (the workspace is reconstructed by `bind-sandbox-step` and now simply carries the config).
**Assessment**: PASS (N/A).

---

## Issues Found

### HIGH Severity (0)
None.

### MEDIUM Severity (0)
None.

### LOW Severity (0 actionable — informational notes)

Two contract findings were surfaced and resolved/documented during development; neither is an open issue:

1. **`getReference`/`getScript` path contract (resolved).** `@mastra/core` 1.43 expects the file path
   *including* its `references/`/`scripts/` prefix (the `.d.ts` comment describes the listing, not the
   accessor argument). The adapter passes the prefix-qualified path; verified by harness IV3 and a code
   comment records the contract.
2. **`remote-stub` discovery degrades (documented, by-design).** The offline `StubRemoteFilesystem` has
   no `readdir`, so discovery returns an empty list (logged, not thrown) under `remote-stub`. This matches
   the existing stub-deferral posture (the stub proves routing, not isolation); a real remote fs provider
   supports `readdir`. Harness IV6 asserts the graceful, no-throw degradation.

**Total Issues**: HIGH: 0, MEDIUM: 0, LOW: 0 (2 informational notes)

---

## NFR Assessment

### Performance — PASS
Absent `.agents/skills/` resolves to a single bounded path stat → empty list. No glob, no `node_modules`
scan, no per-run network, no extra sandbox cost beyond the existing filesystem provider.

### Reliability — PASS
Safe-by-default: absent dir yields empty discovery, never an error. `resolveRunSkills` throws a clear
message when the workspace/requestContext is missing (mirrors `resolveRunFilesystem`). `remote-stub`
discovery degrades to empty without crashing.

### Security — PASS
Discovery is bounded to the single `.agents/skills` path. Reads route through the workspace filesystem
(NFR9), never host `child_process`. No secrets introduced; no new external surface.

### Maintainability — PASS
Mirrors the proven file-edit-tools/ops seam; type-strip-safe ops/tools split keeps logic unit-testable.
The ordered-provider design lets Task 29 add a baseline provider + search with no tool rework. The
instruction fragment is appended at construction to preserve the byte-equivalence-locked shared builders.

---

## Regression Testing

| Area | Result |
|------|--------|
| Full unit suite (`npm test`) | PASS — 982/982 (incl. instruction byte-equivalence specs, unaffected) |
| Existing file-edit/agent tests | PASS — no regressions |
| Typecheck (whole project) | PASS — 0 errors |
| Lint (whole project) | PASS — 0 errors (44 pre-existing warnings unchanged) |

---

## Test Artifacts

### Files Reviewed
- `src/mastra/pipeline/tools/skill-ops.ts`, `skill-ops.spec.ts`, `skill-tools.ts`, `skill-tools.harness.ts`
- `src/mastra/pipeline/workspace/workspace.ts`
- `src/mastra/agents/develop-story/develop-agent.ts`, `qa-fix-agent.ts`
- `docs/development/dogfood-test-repo.md`

### Test Commands Executed
```bash
npm run typecheck                                              # 0 errors
npm run lint                                                   # 0 errors
npm test                                                       # 982/982
npx tsx --test src/mastra/pipeline/tools/skill-ops.spec.ts     # 11/11
npx tsx --test src/mastra/pipeline/tools/skill-tools.harness.ts # 4/4 (local IV1–5 + remote-stub IV6)
```

### Coverage
Dedicated ops coverage: ≥1 spec per public helper (`listSkills`, `getSkill`, `readSkillFile`) plus
ordered-provider precedence and empty-provider edge cases. Runtime harness validates the real
`createRunWorkspace` → `WorkspaceSkills` → adapter → ops path.

---

## Recommendations

### Immediate Actions (Blocking)
None.

### Short-term Actions (Non-Blocking)
1. Task 29 — add the syntact baseline provider (repo-wins precedence) and `skillSearchTool`.
2. Drop the IV6 graceful-degradation caveat once a real remote filesystem provider is wired.

---

## Final Assessment

**Gate Status**: PASS
**Rationale**: All 5 phases implemented and verified; all success criteria met with automated evidence;
no breaking changes; full suite green; all four NFRs PASS.
**Quality Score**: 100/100

**Deployment Recommendation**: APPROVED
**Conditions**: None

---

**QA Report**: co-located at `task.28.qa.1.workspace-skill-discovery.md`
**Gate File**: co-located at `task.28.gate.1.workspace-skill-discovery.yml`
**Next Steps**: Proceed to finalise (DoD) and merge PR #234.
