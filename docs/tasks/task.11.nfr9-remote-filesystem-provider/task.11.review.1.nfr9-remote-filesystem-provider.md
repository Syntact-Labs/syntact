---
id: task.11.review.1
title: "Task Review Report: Task 11 — NFR9 remote-filesystem provider"
type: review
task-ref: task.11.nfr9-remote-filesystem-provider.md
reviewed: 2026-06-18
review-depth: standard
---

# Task Review Report: Task 11 — NFR9 remote-filesystem provider

**Reviewed:** 2026-06-18
**Review Depth:** Standard
**Task Status:** 📋 Planned
**Overall Assessment:** NEEDS IMPROVEMENT (sound concept, correctable defects)

> **Implementation Status**: ✅ All 5 recommendations (C1, C2, I1, I2, O1) implemented in the task doc, plan, and remediation plan — 2026-06-18. Post-fix readiness: **READY**.

---

## Executive Summary

Task 11 is conceptually strong and well-motivated: the NFR9 gap is real and accurately diagnosed, the chosen approach (a `StubRemoteFilesystem` mirroring task.2's `StubRemoteSandbox`, driven coherently by `sandbox.provider`) is the right shape, and the abstract-surface analysis is correct (`MastraFilesystem`'s 11 abstract members match exactly; `file-edit-ops.ts` does call only `exists`/`readFile`/`writeFile`). However, two **critical** defects block clean handoff: (1) every file path in the doc and plan points to directories that no longer exist after a code reorg, and (2) the central `writeFile` implementation depends on an `executeCommand({ stdin })` option that does not exist in the Mastra API.

**Critical Issues:** 2 🚨
**Important Issues:** 2 ⚠️
**Optional Improvements:** 1 💡

**User Clarifications:** 3 questions asked and answered
**Implementation Readiness:** 6/10
**Recommendation:** NEEDS REVISION

---

## User Decisions & Clarifications

### Question Point — Technical & Readiness

**Q1: writeFile mechanism — `executeCommand({ stdin })` does not exist; which path should the plan specify?**
- **User Decision:** Add a `spawn` passthrough to `StubRemoteSandbox` and implement `writeFile` via `spawn()` + stdin.
- **Impact:** Phase 1 widens to touch `sandbox.ts` (add `processes` passthrough to `StubRemoteSandbox`). The plan's `writeFile` snippet and the spec's "expect `tee` via executeCommand stdin" assertions are rewritten around `sandbox.processes.spawn(...)` + `ProcessHandle.writer.end(content)` + `wait()`.

**Q2: Readiness — remediation plan says "dependency-gated, skip until a real remote sandbox," task doc says "doable now."**
- **User Decision:** Actionable now (stub seam). The task is intentionally decoupled to a stub-only seam proof.
- **Impact:** The remediation plan's "skip / dependency-gated on a real remote sandbox" language should be aligned to "actionable now as a stub seam; real backend deferred." Task doc framing stands.

**Q3: Output format**
- **User Decision:** Comprehensive report (this file).

---

## 1. Template Structure Compliance

**Status:** PASS

All required sections present (Overview → Rollback Plan), frontmatter complete (`status`, `priority`, `estimated_effort_hours: 8`, `risk_level`, `github_issue: 162`), file naming correct (`task.11.nfr9-remote-filesystem-provider.md`), no unfilled placeholders. The co-located plan file is present and detailed. The decision-flow Mermaid diagram is valid and clarifies the current-vs-target seam.

**Tracker linkage:** GitHub issue [#162](https://github.com/Gamaroff/syntact/issues/162) exists, is OPEN, title matches, and the body cross-reference link matches `github_issue: 162`. No tracker action needed.

### Issues
None.

---

## 2. Technical Accuracy

**Status:** ISSUES FOUND
**Hallucinations Detected:** 1 (an API option that does not exist)

### Critical

#### 🚨 C1 — Every file path is stale (directory reorg)

The code was reorganized after this task was authored (2026-06-13). The *intra-file line numbers* are still correct, but every **directory prefix** is wrong. A developer following the plan would create `remote-filesystem.ts` in a directory that does not exist and would fail to find every referenced file.

| Doc/plan path (wrong) | Actual path |
|---|---|
| `src/mastra/workspace/develop-story/workspace.ts` | `src/mastra/pipeline/workspace/workspace.ts` |
| `src/mastra/workspace/develop-story/sandbox.ts` | `src/mastra/pipeline/workspace/sandbox.ts` |
| `src/mastra/workspace/develop-story/remote-filesystem.ts` (new) | `src/mastra/pipeline/workspace/remote-filesystem.ts` |
| `src/mastra/workspace/develop-story/remote-filesystem.spec.ts` (new) | `src/mastra/pipeline/workspace/remote-filesystem.spec.ts` |
| `src/mastra/workspace/develop-story/file-edit-tools.harness.ts` | `src/mastra/pipeline/workspace/file-edit-tools.harness.ts` |
| `src/mastra/tools/develop-story/file-edit-ops.ts` | `src/mastra/pipeline/tools/file-edit-ops.ts` |
| `src/mastra/tools/develop-story/workspace-path-guard.ts` | `src/mastra/pipeline/tools/workspace-path-guard.ts` |
| `src/mastra/tools/develop-story/file-edit-tracking.ts` | `src/mastra/pipeline/tools/file-edit-tracking.ts` |
| `workflows/develop-story/steps/bind-sandbox-step.ts` | `src/mastra/pipeline/workspace/steps/bind-sandbox-step.ts` |

*Verified:* `workspace.ts:35` is still `new LocalFilesystem({ basePath: workingDir, contained: true })`; the NFR9 caveat comment is `workspace.ts:25-28`; `createRunWorkspace` is `workspace.ts:33-47`; `StubRemoteSandbox` is `sandbox.ts:75-116`; `createRunSandbox`/`resolveProvider` is `sandbox.ts:25-47`. Line numbers are fine — only the directories decayed.

- **Recommendation:** Find-and-replace `workspace/develop-story/` → `pipeline/workspace/`, `tools/develop-story/` → `pipeline/tools/`, and `workflows/develop-story/steps/` → `pipeline/workspace/steps/` across both the task doc and the plan.

#### 🚨 C2 — `writeFile` uses a non-existent `executeCommand({ stdin })` option

The plan's core write path is `this.sh('tee', [path], { stdin: asString(content) })`. Verified against `@mastra/core/dist/workspace/sandbox/types.d.ts`: `ExecuteCommandOptions extends CommandOptions`, and `CommandOptions` exposes only `timeout`, `env`, `cwd`, `onStdout`, `onStderr`, `abortSignal`, `maxRetainedBytes` — **no `stdin`/`input` field**. The only stdin facility in the whole sandbox API is `ProcessHandle.sendStdin(data)` / `ProcessHandle.writer` via `sandbox.processes.spawn(...)` (`process-handle.d.ts:69`, `sandbox.d.ts:89-103`). Worse, `StubRemoteSandbox` (the structural template) implements only `executeCommand` — it does **not** expose `processes`/`spawn` — so neither the literal plan nor a naive spawn rewrite works through the stub without a sandbox change.

The plan's risk-2 actually *anticipated* the content-quoting fragility, but its mitigation ("route content via stdin to `tee`") rests on the missing option, and its fallback ("base64-encode and `base64 -d | tee`") was left under-specified.

- **Recommendation (per Q1 decision — spawn + sendStdin):**
  1. **Add a `processes` passthrough to `StubRemoteSandbox`** (in `pipeline/workspace/sandbox.ts`): `get processes() { return this.inner.processes; }` — mirrors the existing `executeCommand` delegation so spawn-based stdin reaches the inner `LocalSandbox`.
  2. **Rewrite `writeFile`** to spawn `tee` and feed content through stdin (never argv): `const h = await this.sandbox.processes.spawn(\`tee ${quote(path)}\`); h.writer.end(asString(content)); const r = await h.wait(); if (r.exitCode !== 0) throw …`. Only the *path* is interpolated into the command string (clone-relative, FR6-guarded) — shell-quote it; the *content* (the real quoting hazard) goes via stdin.
  3. **Update the spec assertions** from "`executeCommand` called with `tee` + stdin" to "`processes.spawn` called with `tee <path>` and content written via the process stdin/writer." Keep the byte-exact multi-line/special-char round-trip case.
  4. Document the residual: a real provider's native fs API avoids both the spawn dance and path-quoting; `exists`/`readFile` stay on `executeCommand` (`test -e`, `cat`) — only `writeFile`/`appendFile` need the spawn path.

### Verified-correct claims (no action)
- `MastraFilesystem` is exported from `@mastra/core/workspace`, is `abstract`, and its abstract members are exactly the 11 the task lists (`readFile`, `writeFile`, `appendFile`, `deleteFile`, `copyFile`, `moveFile`, `mkdir`, `rmdir`, `readdir`, `exists`, `stat`). ✅
- `LocalFilesystem extends MastraFilesystem`; extending the base for lifecycle is correct. ✅
- `file-edit-ops.ts` calls only `fs.exists` / `fs.readFile` / `fs.writeFile` (with `{ overwrite, recursive }`) — the three-member must-implement claim holds; the stub's `writeFile` must honour `recursive` via `mkdir -p`. ✅
- The single-knob design (`createRunWorkspace` branching on `sandbox.provider`, no second env var) is coherent and matches the existing `resolveProvider` seam. ✅

---

## 3. Implementation Plan Completeness

**Status:** GAPS FOUND (driven by C1/C2)

The phase breakdown, risk levels, and dependency ordering are clear and actionable *in intent*. The gaps are the two critical defects above plus a downstream effect:

- **Scope of Phase 1 grows** to include the `StubRemoteSandbox.processes` passthrough in `sandbox.ts` (per Q1). The task currently lists `sandbox.ts` as Phase 3 "comment only" — the spawn passthrough makes it a Phase 1 code change. Update Files Summary item 5 (sandbox.ts) from "Reference (read, not modified)" to "modify (add `processes` passthrough)."
- The `readFile` abstract signature returns `Promise<string | Buffer>`; the plan's stub narrows to `Promise<string>`. This is a legal TS override narrowing and `file-edit-ops.ts` wraps reads in `asText(...)`, so it is **not** a defect — no action, noted for completeness.

### Optional

#### 💡 O1 — Plan import uses a `.ts` extension against an extensionless convention

Plan Phase 2 shows `import { StubRemoteFilesystem } from './remote-filesystem.ts';`. The codebase convention for relative imports in `pipeline/workspace/` is **extensionless** (`from './sandbox'`, `from '../workspace'` — verified in `bind-sandbox-step.ts` and `file-edit-tools.harness.ts`). A developer copying the snippet verbatim would diverge.

- **Recommendation:** Change to `from './remote-filesystem'`.

---

## 4. Consistency & Completeness

**Status:** ISSUES FOUND

### Important

#### ⚠️ I1 — Registry "bump Next Available → 12" is stale

Files Summary item 8 instructs "add task 11 row; bump Next Available → 12." The registry already reads **Next Available Task Number: 14**, and task.11 was registered on 2026-06-13 (per the remediation-plan Change Log). The instruction is a no-op that will confuse the implementer.

- **Recommendation:** Replace with "task.11 is already registered; ensure its registry row reflects the final status — no `Next Available` change."

#### ⚠️ I2 — Readiness contradiction with the source remediation plan

`pipeline-review-remediation-plan.md` still describes task.11 as "dependency-gated… skip until a real remote sandbox provider is wired" (lines 95, 116) with the dependency note "task.2 ✅ + a real remote sandbox." The task doc scopes the work to a **stub** seam doable now, with the real backend explicitly deferred — directly contradicting "skip."

- **Recommendation (per Q2 decision — actionable now):** Align the remediation plan: keep task.11 `📋 Planned`, but reword the "skip / dependency-gated" guidance to "actionable now as a stub seam (mirrors `StubRemoteSandbox`); real remote *backend* deferred until a real remote sandbox provider lands." Add a Change Log row noting the reconciliation.

### Testing Strategy
Sound: zero-host-write assertion + `executeCommand`/`spawn` routing + byte-exact round-trip + FR6-guard-still-fires, plus the `local`-default regression. One adjustment: the spec's routing assertions must follow the C2 rewrite (spawn for writes, executeCommand for reads). The type-strip caveat (test routing via an injected sandbox spy, not a concrete `@mastra/core` import) is correctly carried over from `sandbox.spec.ts`.

---

## 5. Risk & Rollback Assessment

**Status:** ADEQUATE

Risk register is strong — notably risk-2 predicted the content-quoting hazard (though it missed that `executeCommand` has no stdin at all; C2 closes that). Rollback plan is realistic: the `local` default is byte-identical, so reverting the `createRunWorkspace` branch is a clean escape. One addition: the rollback should also cover reverting the new `StubRemoteSandbox.processes` passthrough (additive, low-risk, but now part of the change).

---

## Summary of Recommendations

### Must Fix (Critical) — 2
1. **C1** — Correct all file paths (`workspace/develop-story/`→`pipeline/workspace/`, `tools/develop-story/`→`pipeline/tools/`, `workflows/develop-story/steps/`→`pipeline/workspace/steps/`) across the task doc and plan.
2. **C2** — Replace the `executeCommand({ stdin })` write path with `sandbox.processes.spawn('tee <path>')` + stdin-via-writer + `wait()`; add a `processes` passthrough to `StubRemoteSandbox`; update spec assertions accordingly.

### Should Fix (Important) — 2
3. **I1** — Fix the stale "bump Next Available → 12" instruction (registry is at 14; task.11 already registered).
4. **I2** — Reconcile the remediation plan's "skip/dependency-gated" language with the "actionable now as a stub seam" decision.

### Consider (Optional) — 1
5. **O1** — Plan import → extensionless (`./remote-filesystem`).

---

## Implementation Readiness Assessment

**Score:** 6/10

**Scoring Breakdown:**
- Template Compliance: 9/10
- Technical Accuracy: 4/10 (paths + writeFile mechanism)
- Implementation Clarity: 6/10
- Consistency: 6/10
- Risk Management: 8/10

**Confidence Level for Successful Implementation:** Medium (High once C1/C2 are applied)

**Recommendation:** ⚠️ **NEEDS REVISION** — the concept, structure, and risk analysis are sound; the two critical defects are fully correctable (mechanical path fix + a known-good spawn redesign) and do not require rework.

**Justification:** Both critical issues have concrete, verified fixes and the user has chosen the resolution path for each. After applying C1/C2/I1/I2, the task reaches READY.

---

## Next Steps

1. Apply C1 (paths) and C2 (writeFile via spawn + `StubRemoteSandbox.processes` passthrough).
2. Apply I1 (registry) and I2 (remediation-plan reconciliation + Change Log).
3. Apply O1 (import extension).
4. Per the standing user directive, do **not** auto-run `/develop-task` — implementation handoff is a separate, explicit step.

---

## Review Metadata

- **Reviewer:** Claude (review-task skill)
- **Review Date:** 2026-06-18
- **Review Depth:** Standard
- **Task File:** docs/tasks/task.11.nfr9-remote-filesystem-provider/task.11.nfr9-remote-filesystem-provider.md
- **Sources Consulted:** `pipeline/workspace/workspace.ts`, `pipeline/workspace/sandbox.ts`, `pipeline/tools/file-edit-ops.ts`, `@mastra/core/dist/workspace/{filesystem,sandbox}/*.d.ts`, `task-registry.md`, `pipeline-review-remediation-plan.md`, GitHub issue #162
