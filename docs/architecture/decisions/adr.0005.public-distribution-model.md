---
title: "ADR 0005: Public distribution model — mirror vs. canonical"
status: Accepted
date: 2026-07-13
decided: 2026-07-18
applies_to:
  - public release (Syntact-Labs/syntact)
tags: [open-source, distribution, release-model, mirror, pinnability, releases]
---

# ADR 0005: Public distribution model — mirror vs. canonical

## Status

**Accepted — 2026-07-18. Option A (stay a mirror), with automated snapshot tagging as the required
mitigation.** Tagging is implemented in `scripts/publish-public.sh` by
[task.133](../../tasks/task.133.public-snapshot-tagging-and-publish-gate/task.133.public-snapshot-tagging-and-publish-gate.md),
so it is a property of the publish flow rather than a manual step someone has to remember.

Authored 2026-07-13 as Proposed; the mirror-vs-canonical choice was left open deliberately so it
would be made on evidence rather than by inertia. What settled it was not the contributor-experience
argument this ADR originally rested on, but the pinnability problem below — a downstream *consumer*
appeared before any outside *contributor* did.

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

### Force-pushed snapshots are structurally unpinnable

The ceiling above is framed entirely as a *contributor-experience* cost. There is a sharper,
**consumer-facing** one this ADR originally missed, and it is what forced the decision.

Each publish builds a **fresh orphan commit** and force-pushes it to public `main`, which
**orphans the previous snapshot commit** — it becomes unreachable from any ref and is eventually
garbage-collected. A public branch SHA therefore **cannot serve as a durable pin**. Any downstream
project consuming syntact as a build input has its pin silently rot at the next publish.

This is not hypothetical. The Rebirth deployment pinned `e328697c`; that commit is now reachable
from neither remote — absent from public, and not an ancestor of private `develop`.

This reframes tags. Under Option A they are not a nice-to-have for contributor experience — they are
**required** for anyone building syntact as a dependency, and they are the only thing that makes
Option A viable for a consumer at all. That is what makes automating them inside the publish script
(rather than cutting them by hand at milestones, as Option A originally proposed) the load-bearing
part of this decision: a tag that depends on someone remembering is a pin that eventually rots.

## Options

### Option A — Stay a mirror (current default)

The public repo remains a published snapshot; development stays private. To soften the ceiling,
cut **manually-tagged GitHub Releases** at milestones (from `CHANGELOG.md`) to give version anchors.

> As decided (2026-07-18), the tagging half of this is **automatic and per-publish**, not manual and
> per-milestone — see `## Decision` item 2. The option is preserved here as originally written.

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

## Decision

**Option A — stay a mirror**, until there is genuine external-contribution demand. Concretely:

1. Enable Actions at the org level so the public `ci.yml` runs (CI green — the biggest single
   credibility signal). *(Requires `admin:org`.)* **Still outstanding.**
2. **Every publish is tagged automatically.** `scripts/publish-public.sh` creates and pushes an
   annotated `snapshot-YYYY-MM-DD` tag as part of the publish, and refuses to publish untagged.
   Published tags are never force-moved — a same-day collision aborts and asks for an explicit
   `--tag=<name>`.

   > **Supersedes the original recommendation item 2** ("cut a `v1.0.0` tagged Release from
   > `CHANGELOG.md`"). Dated tags were chosen over a semver release because they are
   > **auto-derivable**, and auto-derivability is precisely what lets the script refuse to publish
   > untagged without adding per-publish ceremony. A `v1.0.0`-style milestone remains available via
   > `--tag=v1.0.0` whenever the `CHANGELOG.md` `[Unreleased]` roll is worth doing — the door is
   > open, it is just no longer mandatory for every publish.

3. **Revisit Option B if syntact starts taking outside contributions.** That trigger is now the
   *only* one: contribution friction is the cost Option A cannot mitigate, whereas the pinnability
   cost is mitigated by (2) and therefore no longer argues for B. If pursued, prefer **B2** (scrub
   history) to preserve the privacy the squash was chosen for, and note it stays gated on
   [task.112](../../tasks/task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md).

## Consequences

- **Option A:** low cost, low risk, but capped on releases / history / contribution quality.
- **Consumers pin tags, not `main`.** `main` remains a moving "latest snapshot" pointer and is not a
  valid build input; `snapshot-YYYY-MM-DD` is. The current pinnable ref is `snapshot-2026-07-18`.
  This is the operative consequence of the decision for anyone downstream.
- **Option B:** raises that ceiling but reverses the squash privacy decision and is a workflow
  migration — it should be tracked as its own task, **gated on this decision** and on
  [task.112](../../tasks/task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md)
  (decoupling the eval dataset + registry from `docs/`, an enabler for a cleaner public tree
  regardless of A or B).

## Related

- [task.112 — decouple eval-dataset + registry from `docs/`](../../tasks/task.112.decouple-eval-dataset-from-docs/task.112.decouple-eval-dataset-from-docs.md)
- [task.133 — public snapshot tagging + publish divergence gate](../../tasks/task.133.public-snapshot-tagging-and-publish-gate/task.133.public-snapshot-tagging-and-publish-gate.md)
  (implements the tagging mitigation this decision depends on)
- `CONTRIBUTING.md` (the mirror contribution model), `AGENTS.md` → "Publishing to the public mirror".
