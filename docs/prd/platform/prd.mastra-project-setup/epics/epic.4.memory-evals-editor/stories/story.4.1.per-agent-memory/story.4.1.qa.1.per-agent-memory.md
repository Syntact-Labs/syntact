# QA Report: Story 4.1 — Per-agent Memory

**Epic**: Epic 4 — Memory, Evals & Editor
**Story**: 4.1 — Per-agent Memory
**QA Engineer**: QA Agent
**Testing Completed**: 2026-06-02
**Status**: CONCERNS
**PR**: [#25](https://github.com/Gamaroff/syntact/pull/25)

---

## Executive Summary

Story 4.1 installs `@mastra/memory@1.20.0` and wires `memory: new Memory()` additively to
`weatherAgent`. The automated gates (type-check, gitignore) pass. One medium-severity concern
remains: the manual Studio smoke test (multi-turn recall, AC2) cannot be automated — the project
has no test runner configured at this stage. This is the same project-level constraint encountered
in Stories 3.1 and 3.2 (gate CONCERNS 90/100 in both cases). All static checks pass; the story
is ready for the manual Studio boot-and-recall verification step.

---

## Review Methodology

Adaptive strategy: **direct tools** — story is small (2 source-file lines changed), no automated
test runner configured, risk_level medium. Adaptive strategy override: lite mode — direct tools
only (pipeline invocation).

---

## Testing Scope

### Prerequisites Verified

- [x] `@mastra/memory@1.20.0` installed; `memory: new Memory()` wired to `weatherAgent`
- [x] `tsc --noEmit` → 0 errors (NFR1 gate)
- [x] `src/mastra/index.ts` unmodified — all existing keys (`agents`, `storage`, `logger`,
      `observability`) intact (IV1/CR2)
- [x] `git status src/mastra/public/` → no untracked DB files (AC1/FR9)
- [x] API verified against installed `node_modules/@mastra/memory/dist/index.d.ts`:
      `Memory extends MastraMemory`, `constructor(config?: MemoryConstructorConfig)` (optional),
      export from package root ✅

### Testing Approach

- [x] Static analysis (tsc, code reading)
- [ ] Manual testing (Studio smoke test — pending, see Issues)
- [ ] Automated unit/integration tests (N/A — no test runner configured at this project stage)

---

## Test Results Summary

### Acceptance Criteria Status

| AC  | Status         | Verification                                                                      | Notes                                       |
| --- | -------------- | --------------------------------------------------------------------------------- | ------------------------------------------- |
| AC1 | ✅ PASS        | `@mastra/memory^1.20.0` in `package.json`; `memory: new Memory()` in agent file; `git status` clean | Minor version drift (1.20 vs ^1.19) — FR16 flag |
| AC2 | ⚠️ PARTIAL    | `tsc --noEmit` → 0 errors ✅; Studio multi-turn recall = manual verification pending | No automated test runner — project constraint |
| IV1 | ✅ PASS        | `src/mastra/index.ts` unmodified; `agents`, `storage`, `logger`, `observability` keys intact | Additive registration only (CR2)            |

---

## Issues Found

### MEDIUM Severity Issues (1)

#### Issue 1: AC2 Studio smoke test requires manual verification

**Severity**: MEDIUM
**Category**: Test Coverage / Project Constraint
**Observation**: `npm test` is a stub — no automated test runner is configured at this project
stage. Two Task 4 subtasks (Studio boot + multi-turn recall chat) cannot be verified
automatically. The story's Dev Agent Record explicitly notes this constraint.

**Impact**: AC2 ("multi-turn interaction in Studio demonstrates memory") can only be verified by
booting `npm run dev` and sending two messages in the same chat thread. Without this, multi-turn
recall is not confirmed end-to-end.

**Risk Assessment**:
- **Likelihood**: LOW — the `Memory` integration follows the Mastra framework pattern exactly;
  `__registerMastra` auto-wires storage; `tsc` clean means no type mismatch
- **Consequence**: MEDIUM — if recall silently fails, the acceptance criteria is not met
- **Business Impact**: Low for this story (internal dev tooling) but important for Epic 4 goals

**Recommendation**: Run `npm run dev`, open Studio at `http://localhost:4111`, navigate to
Agents → Weather Agent, send "My name is Alex and I'm in London" → "What is my name and where
am I?" in the same thread. Confirm the agent responds with "Alex" and "London".

**Gate Recommendation**: CONCERNS

### LOW Severity Issues (1)

#### Issue 2: @mastra/memory version drift (1.20.0 vs ^1.19.0)

**Severity**: LOW
**Category**: Dependency Management
**Observation**: `tech-stack.md` prescribes `^1.19.0`; `@latest` installed `1.20.0`.
Dev Agent Record includes FR16 flag for Epic 5 reconciliation.

**Impact**: Minor — no breaking change observed (tsc clean, API matched expected shape).
Epic 5 reconciliation task should confirm version compatibility across the stack.

**Recommendation**: No action required this story. Flag for Epic 5 tech-stack update.

**Gate Recommendation**: PASS (non-blocking)

---

## NFR Compliance Assessment

### Security ✅ PASS

No authentication changes. No hardcoded secrets. `GOOGLE_API_KEY` read from `.env` unchanged.
`Memory` uses Mastra instance's LibSQL composite store — no new network surface.
`SensitiveDataFilter` (wired via observability) continues to apply.

### Performance ✅ PASS

Single `new Memory()` instantiation at module load time — zero hot-path overhead.
LibSQL composite store (already in use for agents/storage) handles memory persistence.
No new queries or network calls introduced on the critical path.

### Reliability ✅ PASS

`Memory` self-registers via `__registerMastra` when the agent is first used — no manual init
required. Falls back to the existing LibSQL `mastra.db` composite store. No new failure modes
introduced beyond what the composite store already handles.

### Maintainability ✅ PASS

Change is 2 lines in one file: one import, one additive constructor key. Follows all
coding standards (extension-less ESM named import, additive registration CR2, no default
export). Type-safe (`Memory extends MastraMemory`, confirmed via installed types). Dev Agent
Record fully populated.

---

## Requirements Traceability

| Requirement | Test Evidence                                      | Coverage Level |
| ----------- | -------------------------------------------------- | -------------- |
| AC1 (install + gitignore) | `package.json` diff + `git status` check | Full (static) |
| AC1 (Memory wired)        | `weather-agent.ts` code read             | Full (static) |
| AC2 (tsc clean)           | `tsc --noEmit` → 0 errors                | Full (automated) |
| AC2 (multi-turn recall)   | Manual Studio test — PENDING             | None (automated) |
| IV1 (no regression)       | `index.ts` read + diff shows no mutation | Full (static) |

**Coverage gaps:**

- `ac_gaps`: [AC2-recall] — multi-turn Studio verification pending manual run

---

## Final Assessment

### Gate Status: CONCERNS (90/100)

**Rationale**: All static checks pass (tsc, gitignore, API shape, additive registration).
One medium-severity concern: AC2 Studio smoke test requires manual verification — the project
has no automated test runner, matching the same constraint in Stories 3.1 and 3.2. No HIGH
issues, no NFR failures. Story is structurally correct and safe to merge pending manual Studio
confirmation.

### Deployment Recommendation: APPROVED WITH CONDITIONS

**Conditions**: Manual Studio smoke test must be run before the epic branch is merged to develop.
Reviewer boots `npm run dev`, confirms `weatherAgent` loads in Studio, and verifies two-message
multi-turn recall ("Alex" / "London" pattern documented in story).

### Next Steps

1. **[Manual — reviewer]** Boot Studio, confirm `weatherAgent` loads, run two-message recall
   test (Task 4, Steps 2–3). Mark remaining `[ ]` subtasks `[x]` in story file.
2. **[Deferred — Epic 5]** Update `tech-stack.md` `@mastra/memory` entry from `^1.19.0` to
   `^1.20.0` per FR16 reconciliation.
3. **[Pipeline]** If QA CONCERNS are addressed (manual Studio test confirmed), re-run
   `/finalise` or accept CONCERNS as project-level constraint (same as 3.1/3.2).

---

**QA Report**: `story.4.1.qa.1.per-agent-memory.md` (co-located)
**Gate File**: `story.4.1.gate.1.per-agent-memory.yml` (co-located)
