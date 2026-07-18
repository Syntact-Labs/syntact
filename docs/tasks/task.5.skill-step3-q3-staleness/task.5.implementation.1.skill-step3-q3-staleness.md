# Implementation Record — task.5: Skill bundle fix (step-3 Q3 staleness)

**Completed:** 2026-06-15 · **PR:** [#183](https://github.com/Gamaroff/syntact/pull/183) → develop (merged 2026-06-15) · **Issue:** [#156](https://github.com/Gamaroff/syntact/issues/156)

---

## Summary

Rewrote the stale high-risk-gate paragraph in the develop-pipeline step-3 shared reference, rebundled as skills v0.15.2, and re-vendored both auto-generated copies into this repo. Step-3 now agrees with step-0: the pipeline always auto-skips `/qa-planning` with no Q3 question and no interactive pause.

## Approach

### Phase 1 — Edit the shared source (skills repo)

Rewrote the high-risk-gate bullet in `shared/resources/develop-pipeline-step-3-develop-loop.md` for both the develop-story and develop-task variants. Replaced:

> **High-risk gate** (`risk_level: high`): Use the Q3 answer from Upfront Setup … If Q3 = "Pause at that gate", let the user respond interactively.

With:

> **High-risk gate** (`risk_level: high`): qa-planning skip is silent — the pipeline always auto-skips it … Always automatically select **"Skip, I've already planned"** … Never pause for the user at this gate.

The rewrite matches the authoritative contract in step-0 `:533`/`:573` ("No Q3 — qa-planning skip is silent").

### Phase 2 — Bundle & re-vendor

- `npm run bundle` run in the skills source repo; released as **v0.15.2**.
- Re-vendored both generated copies into this repo via `setup-consumer.sh`:
  - `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md`
  - `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md`
- `<!-- AUTO-GENERATED — DO NOT EDIT -->` banners and YAML frontmatter intact in both copies.

### Phase 3 — Verification

```
grep -rn -i "Q3" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md
# → 0 matches (only "no Q3" in the authoritative negation)

grep -rn -i "pause at that gate" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md
# → 0 matches

grep -rn -i "auto-skip" .agents/skills/*/references/develop-pipeline-step-3-develop-loop.md
# → 2 matches (develop-story + develop-task variants confirmed)

git status src/mastra
# → nothing to commit (scope held — no source change)

npm test
# → suite green (no executable regression)
```

## Files Changed

| File | Repo | Change |
|------|------|--------|
| `shared/resources/develop-pipeline-step-3-develop-loop.md` | agent-skills | Rewrote high-risk-gate bullets (both variants) |
| `.agents/skills/develop-story/references/develop-pipeline-step-3-develop-loop.md` | syntact | Re-vendored from v0.15.2 bundle |
| `.agents/skills/develop-task/references/develop-pipeline-step-3-develop-loop.md` | syntact | Re-vendored from v0.15.2 bundle |

## Deferred

- Remediation-plan tracker row (task.5 → ✅ Done): deferred to the epic.14 branch to avoid a cross-branch merge conflict (same precedent as task.7). Resolved post-epic.14 merge.
