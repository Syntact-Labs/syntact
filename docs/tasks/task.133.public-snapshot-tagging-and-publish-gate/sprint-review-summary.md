# Sprint Review Summary — Task 133: Public snapshot tagging + publish divergence gate

**Task**: [task.133.public-snapshot-tagging-and-publish-gate.md](./task.133.public-snapshot-tagging-and-publish-gate.md)
**PR**: [#472](https://github.com/Gamaroff/syntact/pull/472) → `develop`
**Issue**: [#471](https://github.com/Gamaroff/syntact/issues/471)
**Status**: Accepted — 2026-07-18
**QA Gate**: PASS (95/100) · **QA cycles**: 1

---

## Summary

Public snapshots were **structurally unpinnable**. Every publish force-pushed a fresh orphan commit to
`Syntact-Labs/syntact` `main`, orphaning its predecessor — so a public branch SHA could never serve as
a durable build input. This had already bitten a real consumer: the Rebirth deployment pinned
`e328697c`, a commit now reachable from neither remote.

This task makes the publish flow emit an annotated, pushed `snapshot-YYYY-MM-DD` tag on every publish
and refuse to publish untagged, and promotes the script's advisory divergence print into a blocking
gate. ADR 0005 is resolved `Proposed` → `Accepted`.

## Success criteria met

**21/21 verified with code citations.** The four the task itself flagged as make-or-break:

- The annotated tag is created **before** any exit path fires `trap restore EXIT` — proven to survive
  it, including under `SIGTERM`. This was the single ordering constraint deciding whether the
  deliverable works at all.
- The divergence gate **blocks a real cross-branch `.gitignore` leak** — the exact vector that put
  `coverage/lcov.info` into a snapshot on 2026-07-18 — aborting at the gate and naming the file.
- **Publishing untagged is impossible** via any argument combination; six paths traced, no hole.
- **No tag is ever force-moved**: collisions abort against both the remote *and* the local ref, as
  preconditions.

## Key features delivered

| Feature | Detail |
|---|---|
| Snapshot tagging | Annotated `snapshot-YYYY-MM-DD`, `--tag=<name>` override, pushed alongside the snapshot |
| Collision safety | Remote + local precondition checks; never forced; partial-push failure prints the exact recovery command |
| Divergence gate | Hard-fails on any path beyond the `PRIVATE_WORKFLOWS` deletions; a *missing* allowlist entry warns and continues |
| ADR 0005 | `Accepted`, with the pinnability argument the ADR never made; `v1.0.0` item reconciled; Option B trigger narrowed |
| Docs | `AGENTS.md` "Pin the tag, not `main`" + gate + dry-run caveat; `CHANGELOG.md` Added/Changed |

## Technical details

**Files changed**: `scripts/publish-public.sh` (+164/−25), `scripts/publish-public-helpers.ts` *(new,
113 lines)*, `scripts/publish-public-helpers.spec.ts` *(new, 32 specs)*, `adr.0005…md`, `AGENTS.md`,
`CHANGELOG.md`, `docs/tasks/task-registry.md`.

`deriveTagName` / `unexpectedDivergence` / `missingAllowlistEntries` are extracted to a TypeScript
helper as the **single implementation** the bash script shells out to — no parallel bash copy, so the
specs exercise the code that actually runs.

## Testing & QA

- **32 specs**, helper at **100% line** / 94.44% branch coverage. 12 run through a real subprocess
  because the prefix-tagged CLI contract only exists at the process boundary.
- **22/22 integration assertions** against a local bare remote — the real mirror was never touched.
- Regression: the pre-existing sensitive-file gate still fires; consumer clone of
  `snapshot-2026-07-18` verified carrying `MODEL_LOCAL_ONLY`.
- Gates: typecheck ✅ · lint ✅ 0 errors · `test:coverage` ✅ 1963/1965, **96.85%** vs the 95% floor ·
  `sync-registry --check` ✅ · `bash -n` ✅.

**Five defects were found by testing and review rather than by inspection**, each fixed and
regression-covered: the helper being unreachable from the post-checkout gate; an nvm shim poisoning
stdout with 8.7 KB of banner text; a pre-existing `restore()` bug that stranded the operator on the
orphan branch; and the two QA code-review bugs below.

The most consequential was **CR-1**: `git rm --cached` is all-or-nothing across pathspecs, so an
absent allowlist entry left all three workflows staged and aborted the publish with a misleading
message — meaning this task's own "subset warns and continues" decision **could never actually
execute**. It is now reachable and directly tested.

## Security & compliance

Security **PASS** — net improvement to the information-disclosure surface: the three pre-existing leak
gates are untouched and still fail-closed before commit, the new gate is fail-closed, tag immutability
holds, and `$TAG_NAME` is validated by `check-ref-format` and consistently quoted. No secrets, no new
dependencies. Compliance **PASS** — no regulatory regime applies; all six project-standards areas pass.

## Impact

A downstream build can now pin an immutable tag that survives the next force-push. The current
pinnable ref is **`snapshot-2026-07-18`**. The verbatim-snapshot claim in the script header is true by
construction rather than by convention.

## Known limitations & follow-up

- **Rebirth re-pin confirmation** is an external handoff, deliberately not a gate for this PR. The
  syntact-side precondition is verified.
- **QA CR-4**: the workflow-set gate still hardcodes `ci.yml`, so `PRIVATE_WORKFLOWS` is not quite the
  sole source of truth documented — adding any *public* workflow would break publishing.
- **QA CR-5 / CR-6**: `deriveTagName` parameter order vs the CLI; detached-HEAD `restore()`.
- **Public `README.md` has no pin-the-tag guidance** — a consumer who never reads the internal
  `AGENTS.md` still has no in-repo signal that `main` is not a valid build input.
- **Tracked-files-only snapshot build** would remove the leak class at source rather than gating it.
- The high-value integration assertions are a manual harness, not CI-enforced — nothing in CI would
  catch a regression in the tag/trap ordering this task exists to establish.

## Merge caveats

- **No human PR review** (`reviewDecision: ""`, 0 reviews) — the pipeline's review + QA chain is the
  review evidence.
- **CI has not run on #472** (0 status checks, 0 workflow runs despite Actions being enabled). The
  four CI gates were verified locally and by the `pre-push` hook.

Confirm or knowingly waive both before merging.
