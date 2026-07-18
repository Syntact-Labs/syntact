# Sprint Review Summary: Story 1.1 — Dependencies, scripts & engines

**Story**: Story 1.1 — Dependencies, scripts & engines
**Epic**: Epic 1 — Mastra Runtime Foundation
**Accepted Date**: 2026-06-01
**PR**: [#3 — chore(mastra): install runtime + TS toolchain, add scripts and engines](https://github.com/Gamaroff/syntact/pull/3)
**Branch**: `feature/story.1.1.dependencies-scripts-engines`

---

## Summary

Installed the Mastra runtime and TypeScript toolchain at `@latest` and made additive edits to `package.json` to give the `syntact` repo a real, lockfile-pinned dependency graph. This is the hard prerequisite for the rest of Epic 1 (TypeScript config, src scaffolding, operator verification).

**All 3 acceptance criteria met; all 3 integration verifications pass.**

---

## Acceptance Criteria Met

| AC/IV | Status | Description |
|-------|--------|-------------|
| AC1 | ✅ | `@mastra/core@1.37.1`, `mastra@1.10.2`, `zod@4.4.3`, `typescript@6.0.3`, `@types/node@25.9.1` installed and in `package.json` + `package-lock.json` |
| AC2 | ✅ | `scripts.dev/build/start` added; `engines.node >=22.13.0` added; `"type":"module"` preserved |
| AC3 | ✅ | `rm -rf node_modules && npm install` → exit 0 |
| IV1 | ✅ | `skills-config.yaml`, `skills-lock.json`, `.claude/`, `.agents/` unchanged |
| IV2 | ✅ | `package.json` edits additive-only; stub `test` script and all metadata intact |
| IV3 | ✅ | Second install produces zero diff in `package-lock.json` (deterministic) |

---

## Key Features Implemented

- **Mastra runtime** (`@mastra/core@1.37.1`) and **Mastra CLI** (`mastra@1.10.2`) installed at `@latest`
- **Zod v4** (`zod@4.4.3`) — schema validation library required by Mastra
- **TypeScript toolchain**: `typescript@6.0.3`, `@types/node@25.9.1`
- **Lifecycle scripts**: `dev`, `build`, `start` all wired to Mastra CLI commands
- **Node engines constraint**: `>=22.13.0`
- **Committed `package-lock.json`** for reproducible installs across environments

---

## Technical Details

### Files Modified

| File | Change Type | Description |
|------|-------------|-------------|
| `package.json` | Modified | Added scripts (dev/build/start), engines field; npm wrote deps/devDeps |
| `package-lock.json` | Created | Deterministic lockfile (543 packages audited) |

### Architecture Notes

- Installed `@latest` per PRD FR1 version policy — deliberately diverges from `tech-stack.md` `1.36.0` pin (reconciled in Story 5.1/Epic 5)
- `zod@^4` required by PRD; causes peer dep warnings from `@ai-sdk/ui-utils-v5` (expects `zod@^3.23.8`) — expected, non-blocking, documented in story
- ESM-only (`"type":"module"`) preserved — no CommonJS

---

## Testing & QA

**QA Gate**: ✅ PASS (100/100)
**QA Method**: Mechanical verification (no test runner — out of scope for this story; added in Story 1.3)

| Verification | Result |
|--------------|--------|
| `npm ls` all 5 packages | ✅ All present |
| Clean install (rm + npm install) | ✅ Exit 0 |
| `git status` isolation check | ✅ No unintended changes |
| Second install reproducibility | ✅ Zero diff in lockfile |

---

## Security & Compliance

- ✅ **Security**: No hardcoded secrets; public npm registry deps only; lockfile pins supply chain
- ✅ **Compliance**: Not applicable (infrastructure story — no user data, no PII)

---

## Documentation

- ✅ Story file updated (Dev Agent Record, File List, Change Log, QA Handoff)
- ✅ QA Report co-located: `story.1.1.qa.1.dependencies-scripts-engines.md`
- ✅ Gate file co-located: `story.1.1.gate.1.dependencies-scripts-engines.yml`
- ✅ DoD log: `story.1.1.dod.1.dependencies-scripts-engines.md`

---

## Known Limitations

1. `node_modules/` is not gitignored yet — Story 1.3 adds `.gitignore`
2. `npm test` remains a stub — test runner added in Story 1.3
3. Zod peer dep warning from `@ai-sdk/ui-utils-v5` — expected; reconciled in Story 1.5

---

## Demo Notes

No UI to demo. Sprint Review verification:
```bash
cat package.json                                    # verify scripts + engines + deps
npm ls @mastra/core mastra zod typescript @types/node  # verify all 5 packages
rm -rf node_modules && npm install                  # clean install → exit 0
```

---

## Impact Assessment

**Unblocks**: Story 1.2 (TypeScript config), Story 1.3 (.gitignore + src scaffold), Story 1.5 (operator verification spike). Without this story, no Mastra code can be compiled or run.

**Risk**: Low. Pure config/infrastructure change. Rollback: `git checkout -- package.json package-lock.json && rm -rf node_modules`.
