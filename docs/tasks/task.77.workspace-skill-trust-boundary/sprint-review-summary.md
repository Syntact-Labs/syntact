# Sprint Review Summary — Task 77

**Task:** Trust boundary for target-repo workspace skills pulled into privileged pipeline agents
**Status:** ✅ Accepted (2026-07-06)
**PR:** [#351](https://github.com/Gamaroff/syntact/pull/351) → develop · **Issue:** [#347](https://github.com/Gamaroff/syntact/issues/347)
**QA Gate:** PASS (100/100)

## Summary

Established a fail-closed trust boundary that gates attacker-authorable target-repo Agent-Skills (`.agents/skills/`) out of the pipeline's six privileged agents unless the run is explicitly marked `skillTrust: 'trusted'`. Closes a prompt-injection channel into agents that hold file-edit, commit, and shell-capable tools before third-party repos are onboarded.

## Key Features Delivered

- **Control C — fail-closed provider gate:** `resolveRunSkills` includes the target-repo skill provider only on a `'trusted'` run; every other value (incl. the default `'untrusted'` and unset) → baseline-only. Decision extracted to the pure `isRepoSkillTrusted`.
- **Control B — delimiting + firewall:** trusted repo skill bodies are wrapped in per-run unforgeable `<<repo-skill:NONCE>>` boundary tokens; a scoped-authority firewall instruction (inherited by all six agents) voids any in-marker privilege escalation. Not Base64/neutralization — legitimate skill-following is preserved.
- **Trust plumbing:** `skillTrust` run input (default `'untrusted'`) threaded run-input → state → requestContext + per-run `crypto.randomUUID()` nonce.
- **Safe-by-default wiring:** dogfood live runs marked `trusted`; opt-in `--trust-repo` CLI flag; every other entry point fail-closed.

## Technical Details / Files

- Core: `skill-ops.ts` (pure helpers), `skill-tools.ts` (gate + firewall), `skill-adapter.ts` (delimiting), 3 input schemas, `work-item-extension.ts`, `parse-repo-url-step.ts`, `bind-sandbox-step.ts`.
- Tests: new `skill-tools.spec.ts`, harness IV9/IV10, input-schema specs.
- Config: `run-e2e-live.ts`, `scripts/pipeline.ts`.

## Testing & QA

- typecheck ✓, biome lint ✓, spec **1476/1476**, harness **60/60** (skill-tools IV1–IV10), byte-lock **15/15**.
- Adversarial diff code review: **0 correctness bugs**; QA gate PASS 100/100; all NFRs PASS.

## Breaking Changes

`resolveRunSkills` no longer returns the target-repo provider by default (fail-closed). Migrated in-change: dogfood/self-owned scenarios marked `trusted`.

## Known Limitations / Future Work

- **Phase 4 (A′ skill lockfile / hash-of-definition gate)** deferred — seam left via `AdaptWorkspaceSkillsOptions.lock`.
- **Runtime isolation** (real sandbox jail + secret/egress containment) is the actual severity driver per the blast-radius audit — sibling task **[#350](https://github.com/Gamaroff/syntact/issues/350)**. Task 77 is necessary but not sufficient; ship both.

## Demo Notes

Run the pipeline against any non-dogfood repo → its `.agents/skills/` are no longer loaded into the develop/qa agents (baseline-only). Dogfood runs (`--trust-repo` / scenario default) retain full skill discovery, now with delimited bodies.
