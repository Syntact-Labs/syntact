# Sprint Review Summary — Task 63: Remove Cognee Integration

**Task:** task.63.remove-cognee-integration
**Status:** ✅ Accepted
**Acceptance Date:** 2026-07-01
**PR:** [#313](https://github.com/Gamaroff/syntact/pull/313) → `develop`
**Issue:** [#312](https://github.com/Gamaroff/syntact/issues/312)
**QA Gate:** PASS (100/100)

---

## Summary

Fully reverted the Cognee memory integration from syntact — both task.47's shipped Mastra-native pipeline feature (`cogneeQueryTool`, per-run ingest step, agent + instruction wiring) and the repo-side glue for the globally-installed Cognee Claude Code plugin (env vars, ingest script, `package.json` script, `setup-dev.sh` section, onboarding docs). No functional regression: the pipeline feature was opt-in and off by default in every target repo.

## Key Changes

- **Deleted** 12 files: `cognee-adapter`/`-factory`/`-ingest-core`/`-query-tool` (+ specs), `cognee-ingest.harness`, `cognee-ingest-step`, `cognee-config` (+ spec), `scripts/cognee-ingest-docs.sh`, `docs/development/cognee-memory.md`.
- **Unwired** `cogneeIngestStep` from the develop pipeline factory and removed `cogneeQueryTool` from all 6 develop/QA agents.
- **Removed** the `cogneeRecall` instruction fragment (3 interpolation sites) and its 3 baseline copies — byte-equivalence spec passes unmodified.
- **Stripped** repo-side plugin glue: `.claude/settings.json` env vars, the `cognee:ingest` npm script, and Cognee sections of `setup-dev.sh` + `getting-started.md` (renumbered).
- **Annotated** task-registry row 47 as reverted (row retained).

## Testing & QA

- `npm run typecheck` ✅ · `npm run lint` ✅ (0 errors) · `npm test` **1307/1307** (byte-equivalence 15/15) · `npm run harness` 55 pass (1 pre-existing flake, passes in isolation).
- `grep -ri cognee` across `src/ scripts/ docs/development .claude/settings.json package.json` — clean.
- Adversarial diff code review (blocking): 0 findings.
- NFRs: Security / Performance / Reliability / Maintainability all PASS.

## Impact

Smaller pipeline surface (one fewer optional tool, one fewer Phase -1 step, 6 fewer agent registrations), simpler onboarding, less instruction-prose upkeep. No runtime behaviour change for any target repo.

## Known Limitations / Follow-up

- **Out of scope (manual, out-of-band):** uninstalling the global Cognee Claude Code plugin itself (`/plugin uninstall cognee-memory@cognee` + `~/.claude` cleanup) — lives outside this repo and affects every project for the user.
- Historical `task.47`/`task.48`/`task.49` docs deliberately preserved as delivered-work history.
