# QA Traceability Matrix

**Story**: story.13.5.approval-transport-and-audit.md
**Generated**: 2026-06-12

| Criterion | Spec files | Src files | Coverage | Uncertainty |
|-----------|-----------|-----------|----------|-------------|
| AC1: suspend surfaces via Mastra Studio + `run.resume()` with resumeLabel context | `approval-transport.spec.ts` | `approval-transport.ts` `approval-gate-step.ts` | full | — |
| AC2: optionally posts TrackerAdapter comment (PR/issue, non-blocking, FR16) | `approval-transport.spec.ts` `tracker-hooks.spec.ts` | `approval-transport.ts` `tracker-hooks.ts` `finalise-step.ts` | full | — |
| AC3: decision + approver recorded in audit report `## Approvals` and `state.approvalLog` | `approval-transport.spec.ts` `implementation-report.spec.ts` | `approval-transport.ts` `implementation-report.ts` `approval-gate-step.ts` | full | — |
| AC4: no resolved secret appears in state, snapshot, comment, or audit (NFR8/NFR10) | `approval-transport.spec.ts` `approval-transport.harness.ts` | `approval-transport.ts` `index.ts` `with-retry.ts` | full | IV4 harness asserts token absence from state/snapshot/comment/report |
| AC5: gate-unset layer is no-op; autonomous baseline preserved (FR19/FR24) | `approval-transport.spec.ts` `approval-transport.harness.ts` | `approval-gate-step.ts` `finalise-step.ts` | full | IV5 harness verifies gate-inactive → success, no comment, no audit rows |
| IV1: suspend→pendingApproval+resumeLabel; approve resume→success round-trip | `approval-transport.harness.ts` | `approval-gate-step.ts` `approval-transport.ts` | full | Harness Scenario 1 proves suspend status + approve→success via resumeDevelopStoryRun |
| IV2: exactly one marker-keyed comment; throwing adapter non-blocking (FR16); upsert on re-entry | `approval-transport.harness.ts` | `tracker-hooks.ts` `with-retry.ts` `approval-gate-step.ts` | full | Harness Scenario 1b (upsert) + Scenario 2 (throwing) prove marker-keyed idempotency and FR16 |
| IV3: resume appends decision row to `## Approvals` + `approvalLog` entry | `approval-transport.harness.ts` `implementation-report.spec.ts` | `implementation-report.ts` `approval-transport.ts` `approval-gate-step.ts` | full | Harness Scenario 1 reads report + asserts `## Approvals` row + approvalLog entry |
| IV4: injected token absent from state/snapshot/comment/report (NFR8) | `approval-transport.harness.ts` | `approval-transport.ts` `with-retry.ts` | full | Harness Scenario 1 threads FAKE_SECRET, asserts absent from serialized state, snapshot, comment, report |
| IV5: gate-unset run writes no comment + no `## Approvals` rows; baseline unaffected | `approval-transport.harness.ts` | `approval-gate-step.ts` `finalise-step.ts` `on-halt-gate-step.ts` | full | Harness Scenario 3 verifies gate-unset → success (no suspend), no comment, no audit rows |

