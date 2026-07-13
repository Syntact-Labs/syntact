# Sprint Review Summary — Task 10: Registry status automation

**Status:** ✅ Accepted (2026-06-18) · **PR:** [#200](https://github.com/Gamaroff/syntact/pull/200) → `develop` · **Issue:** [#161](https://github.com/Gamaroff/syntact/issues/161) · **QA Gate:** PASS (95/100)

## What was delivered

A `sync-registry` maintenance tool that makes `epic-registry.md` and `task-registry.md` **derived views** of work-item frontmatter, plus a CI drift gate — the durable fix for **F4** (registries silently rotting out of sync).

- **`scripts/registry-sync.ts`** — pure, type-strip-safe helpers (frontmatter parsing, epic canonicalisation + task lifecycle normalisation, Status-cell-only idempotent table reconciliation, and the check-only remediation-plan drift scan).
- **`scripts/sync-registry.ts`** — CLI: `--write` regenerates both registries; `--check` (CI) reports registry + plan drift, exits 1, writes nothing.
- **`scripts/registry-sync.spec.ts`** — 28 co-located `node:test` cases.
- **CI** — `.github/workflows/ci.yml` runs `npm run sync-registry -- --check` after Lint.
- **Config/docs** — `package.json` (script + test glob), `tsconfig.json` + `biome.jsonc` (scripts/ scope), `AGENTS.md` + `README.md`.

## Notable outcome

The new drift-check, on first run, surfaced real pre-existing staleness. With user approval ("correct data to reality") the first `--write` reconciled 10 registry cells and the stale source-of-truth frontmatter was corrected: epic.14/epic.15 → ✅ Complete (PRs #186/#197 merged), prd.B → Approved; the remediation plan's task.11 row aligned to its frontmatter. The registries and plan are now trustworthy and CI-guarded.

## Testing & QA

- `npm test` 814 pass (28 new) · `tsc --noEmit` clean · `biome lint .` 0 errors · `sync-registry --check` exit 0.
- Scratch-drift test: mutate a frontmatter status → `--check` exit 1 naming the cell → revert → exit 0.
- NFR: Security / Performance / Reliability / Maintainability all PASS.

## Known limitations / follow-up

- LOW: `diffStatusColumn` is exported + unit-tested but not yet wired into the CLI report path.
- Deferred (out of scope): finalise-stage auto-sync (`--write` from the Mastra finalise step).
