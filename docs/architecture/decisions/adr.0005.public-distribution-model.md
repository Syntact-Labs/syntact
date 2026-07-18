---
title: "ADR 0005: Public distribution model — mirror vs. canonical"
status: Proposed
date: 2026-07-13
applies_to:
  - public release (Syntact-Labs/syntact)
tags: [open-source, distribution, release-model, mirror, decision-pending]
---

# ADR 0005: Public distribution model — mirror vs. canonical

## Status

**Proposed — 2026-07-13. Decision pending.** Option A (mirror) is in effect as the interim
default. This ADR exists so the mirror-vs-canonical choice is made deliberately, with its costs
visible, rather than by inertia.

## Context

syntact was open-sourced on 2026-07-13. Two repositories exist:

- **`Gamaroff/syntact` (private)** — the canonical development repo: full ~8,000-commit history,
  all CI, Gitflow on `develop`.
- **`Syntact-Labs/syntact` (public)** — a **fresh-squash, single-commit mirror**, force-pushed
  from `develop` via `npm run publish:public` (`scripts/publish-public.sh`).

The mirror was chosen to publish **without exposing** the full history — which carries personal
emails (`lorien@gamaroff.org`), the deleted `.plans/` scratchpad, and years of internal churn. It
is clean and works well, but the model has a **structural ceiling**:

- No tagged releases, no version history, no contributor graph (`git log` shows one commit).
- High-friction contribution: external PRs to public `main` are **overwritten** on the next
  force-push unless a maintainer first integrates them into private `develop`.

The question: **keep the mirror, or make the public repo canonical?**

## Options

### Option A — Stay a mirror (current default)

The public repo remains a published snapshot; development stays private. To soften the ceiling,
cut **manually-tagged GitHub Releases** at milestones (from `CHANGELOG.md`) to give version anchors.

- **Pros:** cheap; safe; preserves the private/public separation and the history privacy the
  squash was chosen for; zero migration.
- **Cons:** no real release history/contributor graph; contribution stays high-friction; the large
  internal `docs/` tree keeps shipping (mitigated by the `docs/README.md` index).

### Option B — Public becomes canonical

Move development to `Syntact-Labs/syntact` (add a `develop` branch, PR flow), and retire the
private repo. Unlocks tagged releases, real history, contributor graph, and a normal
fork → PR → merge experience. Requires first resolving a **history sub-decision**:

- **B1 — publish full history as-is** — simplest, but exposes personal emails, the deleted
  `.plans/` scratchpad, and internal churn (reverses the reason the squash was chosen).
- **B2 — scrub first** — run `git-filter-repo`/BFG to purge identity + `.plans/` from history,
  then publish. Preserves privacy, but is a mini-project (rewrites all SHAs) and still exposes the
  shape of the internal development record.

## Decision drivers

The deciding question is: **do we expect (and want) active external contributors and a public
release cadence?**

- **No** (showcase / a base for people to fork) → **Option A**. The mirror is sufficient.
- **Yes** → **Option B**, with **B1 vs B2** resolved first.

## Recommendation (pending owner decision)

Interim, and until there is genuine external-contribution demand: **Option A**. Concretely:

1. Enable Actions at the org level so the public `ci.yml` runs (CI green — the biggest single
   credibility signal). *(Requires `admin:org`.)*
2. Cut a **`v1.0.0` tagged Release** from `CHANGELOG.md` so the public repo has a version anchor
   even under the mirror model.
3. Revisit **Option B** only if real outside contribution materialises. If pursued, prefer **B2**
   (scrub history) to preserve the privacy the squash was chosen for.

## Consequences

- **Option A:** low cost, low risk, but capped on releases / history / contribution quality.
- **Option B:** raises that ceiling but reverses the squash privacy decision and is a workflow
  migration — it should be tracked as its own task, **gated on this decision** and on
  [task.112](../../tasks/task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md)
  (decoupling the eval dataset + registry from `docs/`, an enabler for a cleaner public tree
  regardless of A or B).

## Related

- [task.112 — decouple eval-dataset + registry from `docs/`](../../tasks/task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md)
- `CONTRIBUTING.md` (the mirror contribution model), `AGENTS.md` → "Publishing to the public mirror".
