# QA Traceability Matrix

**Story**: story.14.6.adr-porting-map.md
**Generated**: 2026-06-16

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: ADR 0002 exists with ADR-0001 structure (frontmatter + Status/Context/Decision/Consequences/References) | — | `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` | full | — |
| AC2: Each legacy skill mechanism classified PORT/REPLACE/OMIT with cited reason; seed mechanisms covered | — | `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md`, `docs/tasks/task.7.adr-porting-map/task.7.adr-porting-map.md` | full | — |
| AC2 (IV2): Bug-report PORT row matches Task 3 shipped step side-effect | `src/mastra/tools/develop-story/bug-report.spec.ts` | `src/mastra/tools/develop-story/bug-report.ts` | full | — |
| AC2 (IV2): Workspace file-edit PORT row matches Task 2 shipped FR6-guarded workspace tools | `src/mastra/pipeline/tools/workspace-path-guard.spec.ts` | `src/mastra/pipeline/tools/workspace-path-guard.ts`, `src/mastra/agents/develop-story/develop-agent.ts`, `src/mastra/agents/develop-story/qa-fix-agent.ts` | full | — |
| AC2 (IV1): No src/mastra changes attributable to this story | — | `src/mastra/` (working tree clean) | full | — |
| AC3: (B) porting template 3-way classification flowchart present and parses | — | `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` (Mermaid diagram section) | full | — |
| AC3: Forward "how Epic 15 applies this" note present for template reuse | — | `docs/architecture/decisions/adr.0002.skill-to-workflow-porting-map.md` | full | — |
| AC3: Cross-references resolve (ADR 0002 ↔ ADR 0001 + Epics 6–13 + task.2/task.3/task.5) | — | `docs/architecture/decisions/adr.0001.pipeline-lifecycle-and-side-effect-ownership.md`, `docs/prd/development/prd.develop-story-workflow/epics/epic.6.workspace-provisioning-multi-repo-isolation/`, `docs/prd/development/prd.develop-story-workflow/epics/epic.7.deterministic-tool-layer/`, `docs/prd/development/prd.develop-story-workflow/epics/epic.8.tracker-integration-adapter/`, `docs/prd/development/prd.develop-story-workflow/epics/epic.11.resume-durability-and-observability/`, `docs/prd/development/prd.develop-story-workflow/epics/epic.12.workflow-foundation-and-state-model/`, `docs/prd/development/prd.develop-story-workflow/epics/epic.13.supervised-execution-and-approvals/`, `docs/tasks/task.2.workspace-file-edit-tools/`, `docs/tasks/task.3.qa-bug-report-artifacts/`, `docs/tasks/task.5.step-text-q3-gate-fix/` | full | — |
| IV2: OMIT rows confirmed against actual absence in src/mastra/ (no lock file, no PreCompact/Stop hooks) | `src/mastra/pipeline/workspace/sandbox.spec.ts`, `src/mastra/pipeline/workspace/re-materialize.spec.ts`, `src/mastra/pipeline/workspace/cleanup.spec.ts`, `src/mastra/pipeline/workspace/provision.spec.ts`, `src/mastra/pipeline/workspace/resume-readiness.spec.ts` | `src/mastra/pipeline/workspace/workspace.ts` | partial | Workspace test suite confirms absence of legacy lock mechanisms; `current_step` reference only in ADR-0001 comment stating typed state supersedes it |
