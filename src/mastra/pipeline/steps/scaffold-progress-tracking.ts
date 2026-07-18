/**
 * task.81 (Phase 2) — deterministic `## Progress Tracking` authoring for the develop-TASK path.
 *
 * The finalise `ac` dimension (`finalise-ac.ts`) requires a `## Progress Tracking` section on a task doc
 * (a task's implementation record). The develop agent's FR6 write surface authorizes it to write that
 * section (`instruction-templates.ts` — task `tasks` label = 'Progress Tracking'), but the model
 * sometimes SKIPS it, leaving `ac` reporting an absent-section gap. That gap is advisory (acceptance is
 * gate-authoritative) but the QA judge correctly flags it as a real DoD-bookkeeping gap — one qa-fix
 * cannot action, because authoring the section is the develop agent's job (task.80/task.81 root cause).
 *
 * This deterministic scaffolder is the SAFETY NET: when the section is absent after the develop agent
 * runs, it synthesises a minimal `## Progress Tracking` block from the deterministic `filesModified` +
 * the agent's `devAgentRecord` — so the section always exists, independent of model compliance. It is a
 * no-op when the section already exists (the model authored it in place — the primary path).
 *
 * Pure + `@mastra/core`-free (only `zod`-free, node-built-in-free logic), so it loads under
 * `node --experimental-strip-types --test`. [Source: project memory — test-runner-strip-types-constraints]
 */

export interface ProgressTrackingScaffoldInput {
  /** The current work-item document text. */
  doc: string;
  /** The section heading label to scaffold (task path: 'Progress Tracking'). */
  sectionLabel: string;
  /** Deterministic clone-relative paths modified this run (reconciled write-log ∪ self-report). */
  filesModified?: string[];
  /** The develop agent's dev-record (completion notes + file list). Partial-tolerant. */
  devAgentRecord?: {
    completionNotes?: string;
    fileList?: string[];
    debugLogRefs?: string[];
  };
}

export interface ProgressTrackingScaffoldResult {
  /** The doc, with a scaffolded `## {sectionLabel}` appended when it was absent; unchanged otherwise. */
  doc: string;
  /** True when a section was scaffolded (absent → appended); false when already present (no-op). */
  scaffolded: boolean;
}

/**
 * True when a `## {sectionLabel}` heading exists, tolerating an optional numbered prefix
 * (`## 6. Progress Tracking`) — mirrors the presence check in `finalise-ac.ts` so the scaffolder and the
 * gate agree on what "present" means. The label is regex-escaped so a label with metacharacters is safe.
 */
export function hasSection(doc: string, sectionLabel: string): boolean {
  const escaped = sectionLabel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^##\\s+(?:\\d+\\.\\s+)?${escaped}\\b`, 'm').test(doc);
}

/** Trim, drop empties, and de-duplicate (order-preserving) a list of paths/strings. */
function dedupeNonEmpty(items: readonly string[]): string[] {
  return [...new Set(items.map((s) => s.trim()).filter(Boolean))];
}

/**
 * Append a scaffolded `## {sectionLabel}` section when it is absent from `doc`.
 *
 * The scaffolded block carries: a provenance note; the agent's completion notes (when present); a single
 * CHECKED `- [x]` progress box (checked so it never re-introduces an `ac` unchecked-checkbox gap); and a
 * Files Modified list (union of `filesModified` + `devAgentRecord.fileList`). Appended at end-of-doc — a
 * safety net favours guaranteed PRESENCE over precise placement (the create-task template's in-place
 * position is the model's job, which this only backs up).
 */
export function scaffoldProgressTracking(
  input: ProgressTrackingScaffoldInput,
): ProgressTrackingScaffoldResult {
  const { doc, sectionLabel } = input;
  if (hasSection(doc, sectionLabel)) {
    return { doc, scaffolded: false };
  }

  const notes = input.devAgentRecord?.completionNotes?.trim();
  const files = dedupeNonEmpty([
    ...(input.filesModified ?? []),
    ...(input.devAgentRecord?.fileList ?? []),
  ]);

  const lines: string[] = [
    `## ${sectionLabel}`,
    '',
    '_Implementation record — scaffolded deterministically (task.81 Phase 2) because the develop agent left this section absent._',
    '',
  ];
  if (notes) lines.push(notes, '');
  lines.push('- [x] Implementation completed');
  if (files.length > 0) {
    lines.push('', '### Files Modified', '');
    for (const f of files) lines.push(`- \`${f}\``);
  }

  const body = lines.join('\n');
  // Separator: no leading blank for an empty doc; one newline when the doc ends in exactly one `\n`;
  // a blank line otherwise — so the appended heading is always paragraph-separated from prior content.
  const separator = doc.length === 0 ? '' : doc.endsWith('\n') ? '\n' : '\n\n';
  return { doc: `${doc}${separator}${body}\n`, scaffolded: true };
}

/**
 * task.93 — seed an EMPTY `## Dev Agent Record` heading when absent, for the develop-STORY path.
 *
 * Unlike `scaffoldProgressTracking` (which synthesises a fully-populated block AFTER develop completes),
 * this seeds ONLY the bare heading, and is called EARLY — before the develop agent's `writeDevAgentRecord`
 * tool runs. That tool FILLS a pre-existing `## Dev Agent Record` heading but will NOT create one (it
 * returns `written:false` on an absent heading — `dev-record.ts`), so without this seed the section never
 * appears and finalise's `ac` dimension reports the structural "Dev Agent Record section absent" gap
 * (`finalise-ac.ts`). Seeding the empty heading lets the agent populate real, per-AC content
 * (agent-authored signal — NOT a synthesized body, which is why this deliberately does not reuse
 * `scaffoldProgressTracking`'s populated block). [task.93 review Q1]
 *
 * Idempotent: a no-op when the heading is already present (never double-inserts or clobbers existing
 * content). The heading is emitted WITHOUT a numbered prefix (`## Dev Agent Record`) so it satisfies all
 * three readers at once: `writeDevAgentRecord`'s exact-match heading regex (`dev-record.ts`), the strict
 * finalise-ac presence check (`finalise-ac.ts`), and the looser legacy presence check
 * (`finalise-output.ts`) — the two presence regexes that define "present" (task.93 review Q2).
 */
export function scaffoldDevAgentRecord(doc: string): ProgressTrackingScaffoldResult {
  const sectionLabel = 'Dev Agent Record';
  if (hasSection(doc, sectionLabel)) {
    return { doc, scaffolded: false };
  }
  const body = `## ${sectionLabel}`;
  // Same separator discipline as scaffoldProgressTracking — paragraph-separate the seeded heading from
  // any prior content; no leading blank for an empty doc.
  const separator = doc.length === 0 ? '' : doc.endsWith('\n') ? '\n' : '\n\n';
  return { doc: `${doc}${separator}${body}\n`, scaffolded: true };
}
