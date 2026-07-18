import type { DodDimensionResult } from '../../agents/shared/finalise-output';

/**
 * Deterministic, in-code computation of the finalise **AC** (acceptance-criteria traceability) DoD
 * dimension — task.57.
 *
 * Why this exists: the finalise agent previously derived the AC dimension by calling `readFileTool` to
 * read the work-item doc. On the DeepSeek/OpenModel gateway path a provider JSON-escaping defect dropped
 * those tool calls (`Error converting tool call input to JSON`), so the agent reported
 * `readFileTool unavailable` and the AC dimension degraded to `NEEDS_MANUAL_REVIEW` (surfacing as a
 * spurious ❌ on the DoD). Computing the dimension here — from a doc the STEP reads in code — makes it a
 * real, gateway-independent signal. The repair seam (`tool-call-repair.ts`) fixes the underlying cause;
 * this removes the AC dimension's dependence on a model tool-call entirely (defence in depth).
 *
 * Advisory only: acceptance stays gate-authoritative (`acceptByGate`, task.52). This drives the AC row in
 * the DoD artifact body + the advisory log — it never changes the accept/reject verdict.
 *
 * Kind-aware (mirrors `checkAcTraceability` for stories, adds the task variant):
 *   - **story**: `## Acceptance Criteria` section present; every numbered AC referenced by a task via
 *     `(AC: N)`; `## Dev Agent Record` present; no unchecked `- [ ]` checkboxes.
 *   - **task**: `## Success Criteria` section present; `## Progress Tracking` present (a task's
 *     implementation record lives in a co-located implementation report, NOT a Dev Agent Record); no
 *     unchecked `- [ ]` checkboxes OUTSIDE the read-only Success Criteria section (task.81 — Success
 *     Criteria are the AC-equivalent, read-only surface no agent may tick, so they never checkbox-gate;
 *     only Implementation Plan + Progress Tracking boxes gate, giving story parity).
 *
 * Pure + dependency-free at runtime (`import type` is erased), so it runs under the
 * `node --experimental-strip-types` test runner. [Source: project memory — test-runner-strip-types-constraints]
 */
export type WorkItemKind = 'story' | 'task';

export function computeAcDimension(
  doc: string,
  workItemKind: WorkItemKind | undefined,
): DodDimensionResult {
  const isTask = workItemKind === 'task';
  const criteriaHeading = isTask ? 'Success Criteria' : 'Acceptance Criteria';
  const gaps: string[] = [];

  // The criteria section (task: Success Criteria; story: Acceptance Criteria) is the READ-ONLY
  // AC-equivalent. No agent's FR6 write surface authorizes ticking its checkboxes — a task's develop
  // agent may only write the Progress Tracking section (instruction-templates.ts), so any `- [ ]` in
  // Success Criteria is STRUCTURALLY ORPHANED: nothing may tick it, yet the unchecked-count below would
  // FAIL `ac` on it forever (task.80/task.81 root cause). Build the criteria-section matcher ONCE and
  // reuse it (a) to STRIP the section before counting unchecked boxes (task.81 Phase 1) and (b) to assert
  // the section's PRESENCE (check 2). This gives story parity — criteria are never checkbox-gated; only
  // Tasks/Subtasks (task: Progress Tracking) + Implementation Plan checkboxes gate.
  //   Lazy capture to the next `## ` heading or end of doc. Anchor the heading to a true line start
  //   (`^` or after `\n`) so a level-3+ heading (`### Acceptance Criteria`) cannot match on its 2nd `#`.
  //   No `m`/`g` flag — `$` stays end-of-doc so the LAST section (no trailing `## `) is captured fully,
  //   `.replace` removes the single criteria section, and a subsequent `.exec` reuse is safe (lastIndex
  //   is not advanced). Tolerate an optional numbered prefix (`## 9. Success Criteria`) — the create-task
  //   template emits numbered section headings (task.61 F2), which the un-numbered anchor never matched.
  const numPrefix = '(?:\\d+\\.[ \\t]+)?';
  const criteriaSectionRe = new RegExp(
    `(?:^|\\n)##[ \\t]+${numPrefix}${criteriaHeading}\\b([\\s\\S]*?)(?=\\n##\\s|$)`,
  );

  // 1. No unchecked checkboxes OUTSIDE the read-only criteria section (story: Tasks/Subtasks; task:
  //    Implementation Plan + Progress Tracking). An accepted work item has every AGENT-WRITABLE box
  //    ticked. Strip fenced code blocks first so a `- [ ]` inside an example/snippet (common in task
  //    docs) is not miscounted, THEN strip the criteria section (task.81 Phase 1), then count. Accept any
  //    list marker (`-`/`*`/`+`) with flexible spacing.
  const withoutFences = doc.replace(/```[\s\S]*?```/g, '');
  const withoutCriteria = withoutFences.replace(criteriaSectionRe, '');
  const unchecked = (withoutCriteria.match(/^\s*[-*+] +\[ \]/gm) ?? []).length;
  if (unchecked > 0) {
    gaps.push(`${unchecked} unchecked checkbox(es) found — all must be [x] before acceptance`);
  }

  // 2. The criteria section must exist (reuse the matcher built above).
  const section = criteriaSectionRe.exec(doc);
  if (!section) {
    gaps.push(`${criteriaHeading} section not found in ${workItemKind ?? 'work item'} document`);
  }

  // 3. Story-only AC→task mapping: each numbered AC must be referenced by a task via `(AC: N)`.
  //    Tasks do not use per-AC task references, so this check is skipped for the task variant.
  if (!isTask && section) {
    const acNumbers = [...section[1].matchAll(/^(\d+)\./gm)].map((m) => m[1]);
    for (const acNum of acNumbers) {
      const taskRefRe = new RegExp(`\\(AC:.*?\\b${acNum}\\b`, 'i');
      if (!taskRefRe.test(doc)) {
        gaps.push(
          `AC ${acNum} has no corresponding task reference — every AC must map to at least one task`,
        );
      }
    }
  }

  // 4. Implementation evidence: stories carry a Dev Agent Record; tasks track via Progress Tracking.
  //    Tolerate an optional numbered heading prefix here too (defensive — the create-task template's
  //    Progress Tracking heading is un-numbered today, but a numbered variant must not read as absent).
  if (isTask) {
    if (!/^##\s+(?:\d+\.\s+)?Progress Tracking/m.test(doc)) {
      gaps.push('Progress Tracking section absent — implementation progress not recorded');
    }
  } else if (!/^##\s+(?:\d+\.\s+)?Dev Agent Record/m.test(doc)) {
    gaps.push('Dev Agent Record section absent — implementation coverage not confirmed');
  }

  if (gaps.length === 0) {
    return {
      overall: 'PASS',
      summary: isTask
        ? 'All checkboxes checked; Success Criteria + Progress Tracking present (computed in code, task.57).'
        : 'All task checkboxes checked; every AC maps to a completed task; Dev Agent Record present (computed in code, task.57).',
      gaps: [],
    };
  }
  return {
    overall: 'FAIL',
    summary: 'AC traceability gaps found (computed deterministically in code, task.57).',
    gaps,
  };
}
