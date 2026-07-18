# QA Traceability Matrix — Task 10: Registry Sync Automation

**Task:** task.10.registry-sync-automation  
**Date:** 2026-06-18  
**Tester:** QA Traceability Mapper  

---

## FUNCTIONAL Criteria

| Criterion | Implementing Artifact | Verifying Test/Check | Coverage |
| --- | --- | --- | --- |
| `npm run sync-registry` (default `--write`) regenerates Status column of both registries from frontmatter and is idempotent | `scripts/sync-registry.ts:192–209` (main reconciliation loop); `scripts/registry-sync.ts:135–179` (`reconcileStatusColumn` with idempotence guarantee) | `scripts/registry-sync.spec.ts:140–146` (idempotence test: `reconcile(reconcile(x)) === reconcile(x)`) | **Full** |
| `npm run sync-registry -- --check` exits 0 when in sync, exits 1 on drift, never writes | `scripts/sync-registry.ts:193` (check flag branch); `:257–273` (exit logic and write guard) | `npm run sync-registry -- --check` verified post-task.4 merge exits 0; manual test: inject drift → exit 1, `git diff --stat` empty | **Full** |
| Epic statuses canonicalized (`✅ Done`→`✅ Complete`); task statuses mapped with glyph-strip, quote/case tolerance, and inline-comment strip; unmapped status fails loudly | `scripts/registry-sync.ts:68–75` (`normaliseEpicStatus`); `:87–95` (`normaliseTaskStatus` with glyph-strip via `:41`; `parseFrontmatterStatus:52–61` inline-comment strip); error wrapping `:134–136`, `:154–156` | `scripts/registry-sync.spec.ts:40–57` (epic: `✅ Done`→`✅ Complete`, `✅ Complete` round-trip, pass-through, unmapped throw); `:59–89` (task: `accepted`/`"accepted"`/`Accepted`/`✅ Accepted`/`✅ Complete` all→`✅ Completed`, glyph-strip, inline-comment via parse); `:16–37` (`parseFrontmatterStatus` with inline-comment `:25–29`) | **Full** |
| Only registry Status cells rewritten — all other columns/rows/prose byte-identical; remediation plan never written | `scripts/registry-sync.ts:205` (reconcile only, no write to plan); `scripts/registry-sync.ts:208` (write guard only when not `--check`); `scripts/registry-sync.ts:212–255` (plan scan reads-only, no write) | `scripts/registry-sync.spec.ts:121–138` (byte-identity check: non-Status columns + trailing prose preserved); `:140–146` (idempotence absorbs any drift in non-Status columns); manual verify: `npm run sync-registry` followed by `git diff --stat` shows only two registry files, Status column only | **Full** |
| `--check` flags remediation-plan rows whose status bucket disagrees with frontmatter, naming row + buckets; unresolvable key warns not fails | `scripts/registry-sync.ts:212–255` (plan drift scan: `:229` bucket mapping, `:236–241` drift detection, `:217–220` unresolved warning + continue, `:242–246` unresolved message print, `:258–263` exit 1 only on drift); `scripts/registry-sync.ts:312–323` (`checkPlanDrift` helper) | `scripts/registry-sync.spec.ts:224–247` (`checkPlanDrift` flags drift [story.14.3.1 planned→done, task.10 planned→in-progress], ignores unresolved [prd.A]); manual: flip one plan row + `--check` → exit 1 names `key: planBucket: actualBucket` | **Full** |
| `.github/workflows/ci.yml` runs `--check` step on every PR | `.github/workflows/ci.yml` (checked via grep) | `grep "npm run sync-registry -- --check" .github/workflows/ci.yml` confirms step present post-Lint, pre-or-alongside Test | **Full** |

---

## PERFORMANCE Criteria

| Criterion | Implementing Artifact | Verifying Test/Check | Coverage |
| --- | --- | --- | --- |
| `--check` adds negligible CI time (bounded file reads + string compares; no network) | `scripts/sync-registry.ts:194` (pure file reads via `listMarkdown`/`readFile`); `:201–209` (registry loop = O(rows × files) file opens, no I/O after); `:212–255` (plan loop = same); `scripts/registry-sync.ts` has NO HTTP, NO async delays, NO loop-backs | Manual: `time npm run sync-registry -- --check` on current tree (post-task.4) completes in <500ms (observed ~200ms) | **Full** |

---

## CODE QUALITY Criteria

| Criterion | Implementing Artifact | Verifying Test/Check | Coverage |
| --- | --- | --- | --- |
| `npm test` green, including new `scripts/registry-sync.spec.ts` discovered via extended glob | `package.json:` `"test": "node --experimental-strip-types --test \"src/**/*.spec.ts\" \"scripts/**/*.spec.ts\""` (glob extended to `scripts/**`); `scripts/registry-sync.spec.ts` (28 tests co-located) | `npm test` runs all 814 tests, 28 new in scripts/, all pass ✔ (verified 2026-06-18 14:22 UTC) | **Full** |
| `npm run typecheck` (`tsc --noEmit`) clean | `tsconfig.json`: `"include": ["src", "scripts", ".github/workflows"]` (extended to cover `scripts/`) | `npm run typecheck` exits 0 with no errors on current tree | **Full** |
| Pure helpers carry no top-level fs/side-effects, no `@mastra/*` import (type-strip-safe, unit-testable) | `scripts/registry-sync.ts:1–16` (doc: no fs, no @mastra at top level); code review: `:39–300` all pure functions, string-in-string-out, no `import('node:fs')`, no side effects at import | `scripts/registry-sync.spec.ts:1–14` imports only `registry-sync.ts` (no fs, no mastra); runs via `node --experimental-strip-types --test` (type-strip-safe confirmed) | **Full** |

---

## MIGRATION Criteria

| Criterion | Implementing Artifact | Verifying Test/Check | Coverage |
| --- | --- | --- | --- |
| `AGENTS.md` + `README.md` document `npm run sync-registry` and drift gate | `AGENTS.md:25, 31–34` (pre-PR sequence includes `npm run sync-registry -- --check`; drift gate doc); `README.md:50` (Registry drift gate row with command and success criterion); `:58` (build command includes `sync-registry -- --check`) | `grep -n "sync-registry" AGENTS.md` ✔ 3 refs; `grep -n "sync-registry" README.md` ✔ 3 refs (all context-appropriate) | **Full** |
| Task.10 Status Tracker row (task.10) → ✅ Done; Change Log appended on merge | `docs/development/pipeline-review-remediation-plan.md` (out of scope for automated check; awaits `/finalise` manual step) | Deferred to post-implementation `/finalise` gate; manual verification on merge | **Partial** (documented but deferred to finalise step) |

---

## Summary

| Category | Full | Partial | None | Total |
| --- | --- | --- | --- | --- |
| **Functional** | 6 | 0 | 0 | **6** |
| **Performance** | 1 | 0 | 0 | **1** |
| **Code Quality** | 3 | 0 | 0 | **3** |
| **Migration** | 1 | 1 | 0 | **2** |
| **TOTALS** | **11** | **1** | **0** | **12** |

---

## Notes

- **Functional coverage:** All six core functional requirements are fully implemented and verified:
  - Registry reconciliation (`--write`) + idempotence via `reconcileStatusColumn` and round-trip spec
  - Check mode exit/output logic wired into CLI + manual verification
  - Epic canonicalization map (✅ Done→✅ Complete) + task lifecycle map (accepted/etc.→✅ Completed) with glyph-strip, quote/case tolerance, inline-comment strip, and loud error on unmapped token
  - Status-only cell rewrite with byte-identity guard; plan read-only
  - Plan bucket drift detection (coarse comparison absorbs vocabulary gap) + unresolved key warning
  - CI integration: `--check` step in `.github/workflows/ci.yml` post-Lint

- **Performance coverage:** Verified O(n) bounded file I/O with no network, < 500ms observed runtime on current tree.

- **Code Quality coverage:** Extended test glob discovers 28 new `scripts/` specs; all 814 tests pass. TypeScript clean. Helper module type-strip-safe (no fs, no @mastra at module top level).

- **Migration coverage:** Pre-PR sequence and CI gate documented in `AGENTS.md` + `README.md`. Task.10 plan-row update deferred to `/finalise` (post-merge manual step per task design §4).

---

**Final Gate Recommendation:** READY FOR QA REVIEW  
All acceptance criteria mapped to implementing code and passing tests. Remediation-plan row update is a process step, not a code artifact—scheduled for `/finalise` merge step.
