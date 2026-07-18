# Sprint Review Summary — Task 49

**Task:** New-developer getting-started guide + dev-environment setup script (incl. local Cognee)
**Status:** ✅ Accepted — 2026-06-27
**PR:** [#274](https://github.com/Gamaroff/syntact/pull/274) → `develop`
**Issue:** [#270](https://github.com/Gamaroff/syntact/issues/270) (closed)
**QA Gate:** PASS (100/100) · **QA Cycles:** 1

## What shipped

A single front-door onboarding path for new developers:

- **`scripts/setup-dev.sh` + `npm run setup`** — idempotent, safe-to-re-run dev-environment bootstrap: Node gate, non-clobbering `.env` scaffold with a tiered "needed now / needed later" key scan, `npm ci` + typecheck smoke, Cognee verify-and-guide (never installs), opt-in `--vendor-skills`. `--check`/`--dry-run` are read-only aliases; exits non-zero only on the Node gate.
- **`docs/development/getting-started.md`** — a link-heavy day-one spine that routes to the README runtime procedure, the Cognee Setup section, AGENTS.md, and the architecture concepts (links, never duplicates).
- **README** "New here?" pointer + **`cognee-memory.md` "Setup (first time)"** section documenting the per-user plugin install and the required global `~/.claude/settings.json` LLM/embedding keys.

## Quality evidence

- Full pre-PR gate green: typecheck, lint, `sync-registry --check`, and **1185 tests pass / 0 fail**.
- `bash -n` clean; dry-run verified zero-writes/exit-0 (0.18s); fresh-clone `.env` scaffold + re-run idempotency (no clobber) verified.
- All 12 success criteria mapped and met; no breaking changes (purely additive).
- One high-confidence code-review finding was adversarially verified as a false positive (not a real bug).

## Demo notes

`npm run setup -- --dry-run` previews the full flow without side effects; `npm run setup` on a fresh clone produces `.env`, lists missing keys by tier, runs deps + typecheck, reports Cognee status, and points to `getting-started.md`.

## Known limitations / follow-ups

- No Windows `.ps1` variant (bash/macOS+Linux only for v1) — noted as out of scope.
- One advisory cosmetic cleanup (quote `$AGENT_SKILLS_DIR` in a dry-run echo) deferred as non-blocking.
