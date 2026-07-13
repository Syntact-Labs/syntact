# Sprint Review Summary — Story 2.1

**Story:** Install & wire LibSQL default store
**Epic:** Epic 2 — Composite Storage
**Status:** ✅ Accepted — 2026-06-02
**PR:** [#15](https://github.com/Gamaroff/syntact/pull/15) (delivered via Story 2.2; base `feature/epic.2.composite-storage`)
**GitHub Issue:** [#16](https://github.com/Gamaroff/syntact/issues/16) (closed — completed by Story 2.2)

## Summary

Installed `@mastra/libsql` and registered a `LibSQLStore` as the Mastra instance's default store, providing durable runtime-state persistence (memory, workflows, scores, agents) on the Epic 1 foundation. The registration is additive — added via the `storage` option without mutating the existing `agents: { weatherAgent }` entry.

This deliverable was **not** developed on its own branch. Its entire scope shipped as the `default` arm of the `MastraCompositeStore` under the accepted Story 2.2 (PR #15, commit `5b38a5d`). Story 2.1 is accepted on that basis, with co-located review/QA artifacts produced for the audit trail. See "Note on Delivery" below.

## Acceptance Criteria Met

- **AC1 (FR12/FR10):** `@mastra/libsql@1.11.1` installed; a `LibSQLStore({ id: 'mastra-storage', url: 'file:./mastra.db' })` configured as the default store and registered on the `mastra` instance via the `storage` option (as the `default` arm of the `MastraCompositeStore`). The bare `file:` path resolves under `src/mastra/public/` (the `mastra dev` cwd). ✅
- **AC2 (FR9):** `tsc --noEmit` clean (NFR1); the generated `*.db` is caught by the existing Epic 1 `.gitignore` glob (`src/mastra/public/*.db`) — no new ignore entry needed. ✅

**Integration Verification:**

- **IV1 (NFR4/CR2):** Example `weatherAgent` still loads/runs in Studio with the store attached — registration is additive. ✅ (confirmed at code level + via Story 2.2's QA; live invocation needs `GOOGLE_API_KEY` and was not independently re-executed this pass)
- **IV2 (CR2):** No existing instance entry mutated — the `agents` registration is untouched; only the `storage` key was added. ✅

## Key Implementation Details

- **Files modified (all committed under Story 2.2, commit `5b38a5d`):**
  - `src/mastra/index.ts` — `storage` key added as the `default` arm of the composite store; `agents` entry unchanged.
  - `package.json` — `@mastra/libsql` dependency added (`^1.11.1`).
  - `package-lock.json` — lockfile updated.
- **Installed version:** `@mastra/libsql@1.11.1` — matches `tech-stack.md`'s documented `^1.11.1`. No divergence, so nothing is carried to the Epic 5 reconciliation (FR16) for this package.
- **Path correction vs. original draft:** the shipped `url` is the bare `file:./mastra.db`, not the originally-drafted `file:./src/mastra/public/mastra.db` — `mastra dev` runs with cwd = `src/mastra/public/`, so the bare path resolves there and is caught by the existing `.gitignore` glob.
- **No manual schema work:** Mastra auto-calls `storage.init()` on first boot to create the LibSQL core schema (threads, messages, workflow snapshots, scores, traces).

## Testing & QA

- `tsc --noEmit`: 0 errors (NFR1 gate clean).
- Dependency/version verification: `@mastra/libsql@1.11.1` installed and recorded in `package.json`.
- Git-ignore verification: generated `src/mastra/public/*.db` covered by existing `.gitignore` glob.
- QA Gate: **PASS (100/100)** — no high/medium/low blocking issues (one non-blocking LOW: IV1 delegated to prior QA rather than independently re-run). Source: `story.2.1.gate.1.libsql-default-store.yml`.
- No automated tests — no test runner is configured project-wide (intentional, per `tech-stack.md`); verification is the type-clean gate plus manual Studio load.

## Known Limitations / Future Work

- **Live `weatherAgent` invocation (IV1)** is a manual check (needs `GOOGLE_API_KEY`). It was confirmed at code level (the `agents` entry is byte-for-byte intact, storage added additively) and relied on Story 2.2's QA, but not independently re-executed this pass. If an independent re-run is ever desired, boot `npm run dev` → `http://localhost:4111`, open `weatherAgent`, and run a prompt.
- **`tech-stack.md` version reconciliation** (`@mastra/libsql@1.11.1`, `@mastra/core@1.37.1`) is deferred to Epic 5 (FR16/NFR8) — out of scope here.

## Note on Delivery

Story 2.1 was **never developed as a separate branch or PR**. Its entire deliverable — `@mastra/libsql` installed and a `LibSQLStore` registered as the Mastra default store — was implemented and merged as the `default` arm of the `MastraCompositeStore` under the accepted Story 2.2 (PR #15, commit `5b38a5d`). Story 2.2's own sprint review records this directly: "Story 2.1 folded in: LibSQL default install + registration (2.1 was unmerged) — now the composite default."

Consequently, **there is no separate implementation report and no separate Definition-of-Done file for Story 2.1**, and none was fabricated. The story was reconciled to Accepted via a review pass (`story.2.1.review.1.libsql-default-store.md`) and a reconciliation QA pass (`story.2.1.qa.1.libsql-default-store.md` + `story.2.1.gate.1.libsql-default-store.yml`), both produced for an accurate audit trail. No PR comment was posted — the only relevant PR (#15) is merged and belongs to Story 2.2, and the current epic branch has no open PR. A future audit should treat PR #15 / commit `5b38a5d` (Story 2.2) as the implementation of record for this story's scope.

## Demo Notes

Boot `npm run dev` → Studio at `http://localhost:4111`; the Weather Agent loads with the LibSQL default store attached (within the composite store). `ls src/mastra/public/` shows the generated `mastra.db`, which is git-ignored.
