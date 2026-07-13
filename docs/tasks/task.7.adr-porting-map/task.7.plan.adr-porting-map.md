---
id: task.7.plan
title: "Implementation Plan: ADR 0002 — skill-to-workflow porting map"
type: plan
task-ref: task.7.adr-porting-map.md
---

# Implementation Plan: ADR 0002 — skill-to-workflow porting map

> Requirements and success criteria: [task.7.adr-porting-map.md](task.7.adr-porting-map.md)

## Overview

Author one ADR — `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — by
**distilling existing material** (remediation plan §Phase 2, ADR 0001, epic narratives 6–13, task.2 &
task.3) into (A) a mechanism→disposition inventory and (B) a reusable porting template. This is a
consolidation/canonicalisation job, not new analysis. The single hard rule: **every disposition must
cite a real in-repo artifact** — no asserted mapping you can't point to.

## Phase-by-Phase Implementation Guide

### Phase 1 — Harvest the source material

**Read (do not edit):**
- `docs/development/pipeline-review-remediation-plan.md` — §"Phase 2 — Framework extraction", esp. the
  task.7 bullet (the mechanism seed list: `hooks/locks → durable workflow state + suspend/resume;
  context hygiene → step boundaries; Q3/high-risk gate → silent skip; bug reports → Task 3; banners →
  observability spans; etc.`).
- `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` — §Context
  (lock file + `advance-pipeline-lock.sh`, the `commit-changes` self-advance bug), §Consequences (the
  "explicitly NON-portable scaffolding" line), §References (the Epic 6–13 map).
- `docs/tasks/task.2.workspace-file-edit-tools/` and `docs/tasks/task.3.qa-bug-report-artifacts/` —
  the realised dispositions for *workspace file edits* and *bug-report artifacts*.
- `src/mastra/{workflows,agents,tools,workspace}/develop-story/` — confirm absences (no lock file, no
  PreCompact/Stop hook) and presences (gates, resume, idempotent tracker adapters).

**Produce:** a working list of `{ mechanism, disposition, evidence-pointer }` triples. Flag any
mechanism whose mapping you cannot ground — surface to the user rather than guess (anti-hallucination
rule from create-task §3.5).

### Phase 2 — ADR skeleton

**File to create:** `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`

**Frontmatter — mirror ADR 0001 exactly in shape:**

```yaml
---
title: "ADR 0002: Skill-to-workflow porting map"
status: Accepted
date: 2026-06-13
applies_to:
  - prd.develop-story-workflow (Epics 6–13)
  - epic.14 (pipeline framework extraction)
  - epic.15 (develop-task pipeline)
tags: [porting, skill-to-workflow, migration, decision-template]
---
```

**Section order (identical to ADR 0001):** `# ADR 0002: …` → `## Status` → `## Context` →
`## Decision` → `## Consequences` → `## References`.

- **Status:** `Accepted — 2026-06-13.` (or Proposed).
- **Context:** 2–3 short paragraphs — the legacy skill framework (markdown/bash under
  `.agents/skills`/`.claude/skills`) vs the Mastra port; *why a porting map* (decisions scattered;
  re-litigation risk on epic.15; omissions invisible). Explicitly position ADR 0002 relative to ADR
  0001: "ADR 0001 governs lifecycle & side-effect *invariants*; ADR 0002 governs the *translation
  decisions* — which skill mechanism became what, or was deliberately dropped."

### Phase 3 — (A) Inventory section (inside `## Decision`)

Render the table below; **complete and verify each row's evidence** during authoring. Disposition
vocabulary: **PORT** (real behaviour kept), **REPLACE** (expressed natively by a Mastra engine
feature), **OMIT** (CLI/context-survival scaffolding the durable engine makes unnecessary).

```markdown
### (A) Mechanism inventory

| Skill mechanism | Disposition | Mastra replacement / reason | Evidence |
| --- | --- | --- | --- |
| Lock file `current_step` + `advance-pipeline-lock.sh` | OMIT | Engine-owned typed `stateSchema` + graph owns sequencing | ADR 0001 inv.1 §Consequences; Epic 12 |
| PreCompact / Stop hooks | OMIT | Durable state + suspend/resume remove the need | Epic 11 |
| Context-hygiene prose | REPLACE | Step boundaries / fresh step inputs | Epic 10/12 |
| `commit-changes` self-advance ("pipeline complete") | OMIT | Engine owns "run complete"; commit is single-owned idempotent side-effect | ADR 0001 inv.1 & 4 §Context |
| Q3 / high-risk gate ("Pause at that gate") | OMIT (silent skip) | step-0: "No Q3 — qa-planning skip is silent"; Epic 13 = future home for a supervised variant | step-0 contract; task.5 (✅ done — step-3 text fixed) |
| Bug-report artifacts (`.bug.N.*.md`) | PORT (step side-effect) | Deterministic QA-loop step I/O, not an agent tool | task.3 (Done); ADR 0001 inv.2 & 4 |
| Workspace file edits | PORT (workspace tools) | FR6-guarded `@mastra/core/workspace` fs tools on developAgent/qaFixAgent | task.2 (Done) |
| Banners / progress prose | REPLACE | Observability spans / run telemetry | Epic 11 |
| Lite-mode routing | PORT | Low-risk path in the workflow | (verify in workflow) |
| Tracker side-effects (comment/close/transition/board-move) | PORT (idempotent adapters) | Marker-keyed upsert, target-state no-op, single-owned | ADR 0001 inv.4; Epic 8 |
| Resume / re-materialization | PORT (first-class) | Re-materialize gate + artifact reconstruction | Epics 6, 7, 11 |
| Approval gates | PORT | Suspend before irreversible side-effects | Epic 13 |
```

> Verify the **Lite-mode** and **Resume** rows against the actual workflow code before asserting the
> mechanism name/path. Add any mechanism Phase 1 surfaced that isn't in this seed set.

### Phase 4 — (B) Porting template section (inside `## Decision`)

Distil the inventory into the reusable 3-way classification + decision procedure. Include the Mermaid
flowchart from the task doc §3 (the omit/replace/port decision tree). Then a short forward-usage
paragraph:

> **How the next port applies this (epic.15 / `/develop-task`):** run each `/develop-task` *skill*
> mechanism through the decision tree; CLI/context-survival scaffolding → OMIT (record the reason);
> an engine-native expression → REPLACE; surviving pipeline behaviour → PORT as a deterministic step
> side-effect or `WorkItemDescriptor`-supplied fragment, honouring ADR 0001's four invariants. The
> result is a `taskDescriptor` mapping, not a re-argument of settled decisions.

### Phase 5 — Consequences, References, cross-links

- **`## Consequences`** — mirror ADR 0001's Positive/Cost shape: *Positive* — porting decisions
  recorded once; omissions defensible; a repeatable method for the next `/develop-*`. *Cost* — the map
  must be kept current as the port evolves (point at the remediation plan as the living index).
- **`## References`** — ADR 0001; Epics 6–13 (one line each, like ADR 0001's reference block); task.2,
  task.3, task.5; the remediation plan §Phase 2.
- **ADR 0001 edit (minimal):** append a single line to its `## References` or a new "See also" —
  `- ADR 0002 — skill-to-workflow porting map (the translation decisions this ADR's invariants govern).`
- **Remediation plan edit (on merge):** Status Tracker row task.7 → ✅ Done with the ADR path; Phase 2
  task.7 bullet links the ADR; append a Change Log row.
- **Standards:** run `documentation-standards-validator` on `adr.0002.*.md`; fix any naming/frontmatter
  /structure violations. Confirm relative links resolve and the Mermaid block parses.

## Key Patterns and References

- **Structural template:** `adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` — copy its
  frontmatter shape, section order, reference-block style, and decision-record register (records
  *decisions + reasons*, not a how-to). ADR 0002 should read as a sibling, not a different genre.
- **Content source of record:** remediation plan §"Phase 2" (task.7 bullet) is the seed; ADR 0001
  §Context/§Consequences supplies the lock/hook/commit omissions; task.2 & task.3 supply the two PORT
  rows that are now real.
- **Anti-hallucination discipline (create-task §3.5):** every disposition cites an artifact. If a
  mapping can't be grounded, flag it — don't invent.

## Testing Approach

No code, no `npm test`/`tsc`. Verification is:
1. **Traceability** — each inventory row's evidence pointer resolves to a real file/epic/ADR/task.
2. **Absence-matches-OMIT** — grep `src/mastra/` to confirm omitted mechanisms are genuinely absent
   (no `*.lock`, no PreCompact/Stop hook wiring).
3. **Standards** — `documentation-standards-validator` clean; links resolve; Mermaid parses.
4. **Register** — prose matches ADR 0001's decision-record voice (a reviewer check, enforced by
   `qa-task` against the task's §9 accuracy + doc-quality criteria).
</content>
