---
id: story.14.6.plan
title: "Implementation Plan: ADR 0002 acceptance gate (skill-to-workflow porting map)"
type: plan
story-ref: story.14.6.adr-porting-map.md
---

# Implementation Plan: ADR 0002 acceptance gate

> Requirements and acceptance criteria: [story.14.6.adr-porting-map.md](story.14.6.adr-porting-map.md)

## Overview

This story is a **verification/acceptance gate**, not an authoring task. The implementer reads the
ADR that **Task 7** produced (`docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`),
checks it against the FR8 criteria, and either records acceptance or routes a defect back to Task 7.
There is **no** `src/mastra` change and **no** new ADR prose written here. The "how" below is a
reviewer's procedure, not a code-change guide.

## Pre-flight: is the gate runnable yet?

```bash
test -f docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md \
  && echo "ADR present — gate is runnable" \
  || echo "BLOCKED on Task 7 — ADR not yet authored"
```

If the ADR is absent, **stop**: this story is *blocked on Task 7*, not failed. Update status to
Blocked, note the dependency, and resume once Task 7 lands.

## Task-by-Task Implementation Guide

### Task 1: Confirm artifact exists + mirrors ADR 0001 structure (AC1)

**Files to read (no edits):**
- `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` — the artifact under review
- `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md` — the template

**Checks:**
- Frontmatter keys present and ADR-0001-shaped: `title`, `status`, `date`, `applies_to`, `tags`.
- Section order: `## Status` → `## Context` → `## Decision` → `## Consequences` → `## References`.
- Run the standards validator:
  ```
  invoke documentation-standards-validator on
    docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md
  ```
  Expect: dots-as-separators filename, kebab-case descriptive part, valid YAML frontmatter, correct
  heading hierarchy.

**Pass condition:** all of the above true. **Fail → route to Task 7** (structural fix).

### Task 2: Verify (A) inventory completeness + classification (AC2)

**Reference list** — the seed mechanisms that MUST each have a row (from the story Dev Notes table /
[task.7 source material](../../../../../../../tasks/task.7.adr-porting-map/task.7.adr-porting-map.md)):

1. Lock file `current_step` + `advance-pipeline-lock.sh` → OMIT
2. PreCompact / Stop hooks → OMIT
3. Context-hygiene prose → REPLACE
4. `commit-changes` self-advance → OMIT
5. Q3 / high-risk gate → OMIT (silent skip)
6. Bug-report artifacts → PORT
7. Workspace file edits → PORT
8. Banners / progress prose → REPLACE
9. Lite-mode routing → PORT
10. Tracker side-effects → PORT
11. Resume / re-materialization → PORT
12. Approval gates (Epic 13) → PORT

**Checks per row:**
- A PORT/REPLACE/OMIT disposition label is present.
- A one-line reason is present.
- The reason **cites a concrete in-repo artifact** (file path / epic / ADR 0001 invariant / task).

**Special-attention row — Q3/high-risk:** must say **silent skip** (step-0 canonical contract) and
reference **task.5** as the in-flight skill-text fix. A row that endorses the stale step-3 "pause at
that gate" prose is a **defect** → route to Task 7.

### Task 3: Verify dispositions against ground truth (AC2; IV1, IV2)

**OMIT absence spot-checks** (confirm the mechanism is genuinely gone from `src/mastra/`):
```bash
# Expect NO results for the non-portable scaffolding:
grep -rn "advance-pipeline-lock\|current_step\|PreCompact" src/mastra/ || echo "absent (good)"
```
Map each OMIT row to its absence. ADR 0001 §Consequences is the authority that these are
"explicitly NON-portable scaffolding".

**IV2 PORT-row evidence checks (both dependencies are Done):**
- **Bug reports → PORT:** confirm the row points at **Task 3**'s shipped `.bug.N.*.md` step
  side-effect (deterministic QA-loop step I/O, not an agent tool). Cross-ref:
  `docs/tasks/task.3.qa-bug-report-artifacts/`.
- **Workspace edits → PORT:** confirm the row points at **Task 2**'s FR6-guarded workspace tools on
  developAgent/qaFixAgent. Cross-ref: `docs/tasks/task.2.workspace-file-edit-tools/`.

**IV1 no-source-change check:**
```bash
git status --porcelain src/mastra/   # expect empty
```

### Task 4: Verify (B) porting template + finalise acceptance (AC3)

**Checks:**
- The (B) section contains the 3-way classification (OMIT / REPLACE / PORT) and the decision-procedure
  **Mermaid flowchart** — confirm it parses (no syntax error; renders in a Markdown preview).
- A forward "how Epic 15 applies this" paragraph is present (so prd.B/Epic 15 consumes, not re-derives).
- Cross-references resolve:
  - ADR 0002 → ADR 0001, Epics 6–13, task.2, task.3, task.5, remediation plan.
  - ADR 0001 carries a single additive "See also: ADR 0002" line.
  - `docs/development/pipeline-review-remediation-plan.md` Phase 2 + Status Tracker row links the ADR.

**Finalise:** record the acceptance verdict in the QA Report / DoD. If any check failed, the verdict is
*not accepted* and the defect is filed against **Task 7** — never patched from this story.

## Key Patterns and References

- **Acceptance, not authorship.** The single most important constraint: this story verifies; Task 7
  authors. Every defect is routed back. (Story §Technical Constraints; PRD FR8.)
- **Anti-hallucination on acceptance.** A disposition without an in-repo citation fails even if it
  reads as plausible. Absence of evidence = fail.
- **ADR 0001 as the oracle** for (a) structure to mirror and (b) the four invariants the inventory
  rows cite, plus the existing "NON-portable scaffolding" note that ADR 0002 completes.

## Testing Approach

No automated suite is exercised (no source change). Verification artifacts:
- `documentation-standards-validator` pass on the ADR.
- Manual link-resolution + Mermaid-parse check.
- `git status` proving zero `src/mastra` diff (IV1).
- The QA report (`/qa-story`) graded against AC1–AC3 + IV1/IV2; DoD accepted via `/finalise`.
