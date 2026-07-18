# Epic Registry

Global registry of epic numbers. Epic numbers are **globally unique across the entire system**.

> **The Status column is a point-in-time snapshot and decays fast.** The source of truth for an epic's
> status is its own file's frontmatter `status:` — not this table. Status drifts within days as epics
> progress, so when you read, reconcile, or review this column: **re-read each epic file's frontmatter
> at that moment** rather than trusting any cell here (or any table copied from it into a task/plan).
> The Status column is now **regenerated from frontmatter by automation** —
> `task.10.registry-sync-automation` (issue #161) landed, so run `npm run sync-registry` to refresh this
> column (or `npm run sync-registry -- --check` to detect drift in CI). The script canonicalises epic
> statuses to `✅ Complete` (folding the legacy `✅ Done` glyph), so manual reconciliation passes are no
> longer required — prefer the automation over hand-edits.

## How to use

1. Take the **Next Available Epic Number** below.
2. Add a row to the table.
3. Increment the counter.
4. Use that number in your epic filename (`epic.{N}.{descriptive-name}.md`) and directory.
5. Commit the registry update together with the epic file.

## Next Available Epic Number

**17**

## Registry

| Epic | Title | Domain | Status | Location |
| --- | --- | --- | --- | --- |
| 1 | Mastra Runtime Foundation | platform | ✅ Complete | `docs/prd/platform/prd.mastra-project-setup/epics/epic.1.mastra-runtime-foundation/` |
| 2 | Composite Storage | platform | ✅ Complete | `docs/prd/platform/prd.mastra-project-setup/epics/epic.2.composite-storage/` |
| 3 | Observability & Logging | platform | ✅ Complete | `docs/prd/platform/prd.mastra-project-setup/epics/epic.3.observability-and-logging/` |
| 4 | Memory, Evals & Editor | platform | ✅ Complete | `docs/prd/platform/prd.mastra-project-setup/epics/epic.4.memory-evals-editor/` |
| 5 | Docs Reconciliation & Verification | platform | ✅ Complete | `docs/prd/platform/prd.mastra-project-setup/epics/epic.5.docs-reconciliation-and-verification/` |
| 6 | Workspace Provisioning & Multi-Repo Isolation | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/` |
| 7 | Deterministic Tool Layer | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/` |
| 8 | Tracker Integration Adapter | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/` |
| 9 | Functional Agents | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.9.functional-agents/` |
| 10 | Control Flow & Loops | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.10.control-flow-and-loops/` |
| 11 | Resume, Durability & Observability | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/` |
| 12 | Workflow Foundation & State Model | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/` |
| 13 | Supervised Execution & Approvals | development | ✅ Complete | `docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/` |
| 14 | Pipeline Framework Extraction & Work-Item Descriptor | development | ✅ Complete | `docs/prd/development/prd.pipeline-framework/epics/epic.14.pipeline-framework-extraction/` |
| 15 | Develop-Task Pipeline (Second Work-Item Descriptor) | development | ✅ Complete | `docs/prd/development/prd.develop-task-workflow/epics/epic.15.develop-task-pipeline/` |
| 16 | Live Dogfood Test & Analytics Loop | development | 📋 Planned | `docs/prd/development/prd.pipeline-framework/epics/epic.16.live-dogfood-loop/` |
