---
id: task.129
title: "Re-enable format:check as a gate"
type: task
description: "Clear the 13 current biome format offenders and add format:check to ci.yml and the pre-push hook, so framework-source format drift can't accumulate silently."
tags: [tooling, format, biome, ci, quality, staging-readiness, p1]
category: tooling
status: planned
priority: Low
created: 2026-07-17
updated: 2026-07-17
assignee: TBD
estimated_effort_hours: 4
github_issue: 460
---

# Technical Task: Re-enable format:check as a gate

**Status:** Planned

**GitHub Issue**: [#460](https://github.com/Gamaroff/syntact/issues/460)

**Source:** Staging-readiness assessment 2026-07-17 (gap **P1-10**).

---

## 1. Overview

`format:check` (`biome format .`) is **not wired into any gate** — it's absent from both `.github/workflows/ci.yml`
and `.githooks/pre-push` (which gate typecheck → lint → sync-registry → test). As a result it has drifted **RED**:
a run today reports **13 errors**. Framework-source formatting can therefore accumulate silently. (Note: the
*pipeline* enforces formatting on the target work-item's diff at runtime via the Format Gate — that's separate;
this is about the syntact repo's own source.)

This task clears the 13 offenders and adds `format:check` to the gate chain so the repo's own source stays
formatted.

**Key deliverables:**
1. `biome format --write` applied to clear the 13 current offenders.
2. `format:check` added to `ci.yml` + `.githooks/pre-push`.
3. Confirmation the gate is green and stays green.

**Expected outcome:** `npm run format:check` exits 0 and is enforced on every push/PR.

## 2. Motivation

**Current problems:**
- `format:check` is RED (13 errors) and non-gating → silent drift.
- The four-gate chain omits formatting, so the repo's own style isn't enforced.

**Benefits:**
- Consistent framework-source formatting, enforced automatically.
- Removes a standing red check that muddies the "is the repo green?" signal.
- Cheap, high-signal hygiene before staging scrutiny.

## 3. Technical Background

**Current:** `package.json` has `format` (`biome format --write .`) and `format:check` (`biome format .`).
`biome.jsonc` config (comments require `.jsonc`). `ci.yml` `verify` job + `.githooks/pre-push` run four gates,
no format. Memory/notes confirm `format:check` is red but non-gating.

**Target:** run `biome format --write` to fix the 13, then add a format-check step to both the CI job and the
pre-push hook (positioned with the other fast gates).

## 4. Scope

**In scope:**
- ✅ Formatting fixes for the 13 offenders (`biome format --write`).
- ✅ Adding `format:check` to `ci.yml` + `.githooks/pre-push`.

**Out of scope:**
- ❌ Changing biome format rules/config (accept current config).
- ❌ The runtime Format Gate on target-repo diffs (separate, already working).

## 5. Breaking Changes

None functional — formatting-only changes to source. A large diff touching the 13 files; no behaviour change.
Once gated, a future unformatted push fails the gate (the intended enforcement).

## 6. Implementation Plan

> Detailed implementation guide: [task.129.plan.format-check-gate-reenable.md](task.129.plan.format-check-gate-reenable.md)

**Phase 1 — Clear offenders (Risk: Low)**
- [ ] `npm run format` (biome `--write`) on the 13 files; confirm `format:check` → 0 errors.
- [ ] Sanity: `npm run typecheck` + `npm test` still green (formatting shouldn't change behaviour).

**Phase 2 — Gate it (Risk: Low)**
- [ ] Add a `format:check` step to `.github/workflows/ci.yml` `verify`.
- [ ] Add `npm run format:check` to `.githooks/pre-push`.

## 7. Files Summary

**Formatting:** the 13 offender files (identified by `biome format .`).
**Config:** `.github/workflows/ci.yml`, `.githooks/pre-push`.
**Docs:** `CHANGELOG.md`.

## 8. Testing Strategy

- **Gate:** `npm run format:check` exits 0 post-fix; the CI job + hook fail on an intentionally unformatted file, pass when clean.
- **Regression:** typecheck + test remain green (formatting-only).

## 9. Success Criteria

**Functional:**
- [ ] `npm run format:check` → 0 errors.
- [ ] `format:check` runs in `ci.yml` + pre-push; an unformatted change fails it.

**Quality:**
- [ ] No behavioural change; typecheck + test green.

**Migration/Docs:**
- [ ] CHANGELOG notes the newly-enforced gate.

## 10. Risk Assessment

**LOW — a large formatting diff.** Mitigation: formatting-only, tool-applied; review is mechanical.
**LOW — hook slowdown.** Mitigation: `biome format` is fast (sub-second on this repo).

## 11. Rollback Plan

**Immediate (<1h):** remove the format step from the gate chain (revert the two config edits) — the formatting
fixes stay. **Trigger:** a false-positive format failure blocking legitimate work.
**Forward fix:** adjust biome config rather than dropping the gate.

<!-- github-sync-changelog-start -->
## Change Log

| Date (UTC)       | Change                                |
|------------------|---------------------------------------|
| 2026-07-17 10:20 | Initial GitHub issue created (#460) |
<!-- github-sync-changelog-end -->
