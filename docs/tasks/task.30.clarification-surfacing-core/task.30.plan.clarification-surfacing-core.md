---
id: task.30.plan
title: "Implementation Plan: Clarification surfacing core — shared renderer + answer-mapping helpers"
type: plan
task-ref: task.30.clarification-surfacing-core.md
---

# Implementation Plan: Clarification Surfacing Core

> Requirements and success criteria: [task.30.clarification-surfacing-core.md](task.30.clarification-surfacing-core.md)

## Overview

Add one pure module, `src/mastra/pipeline/gates/clarification-surface.ts`, exporting a Markdown renderer and an answer-mapping helper that the three surface tasks (31/32/33) reuse. No pipeline wiring. Mirror the existing `approval-transport.ts` style so the new code reads like its neighbour.

## Pre-implementation Verification

- Confirm the **shared subset** of the payload envelope for both gates: `{ gate, questionCount, batches: Clarification[] }` — read `buildReviewClarificationsPayload` and `buildQaClarificationsPayload` in `src/mastra/pipeline/gates/payloads/`. Note the QA builder is **not identical**: it always adds `point: 'qa-gate' | 'qa-fix'` and optionally `gateVerdict`. Both return `Record<string, unknown>`; `pendingApproval.payload` is `unknown`.
- Confirm `reviewClarificationsResumeSchema` and `qaClarificationsResumeSchema` both accept `{ decision, answers: [{ question, answer }] }` (review uses `extractAnswers`; QA adds optional `waiver`). `decision` is `approvalDecisionEnum` = `approve|continue|override|deny|abort`, so `decision: 'approve'` is valid (verified against `approval-decision.ts` and the payload specs). The helper must produce a subset valid for both.
- Confirm marker convention in `tracker-hooks.ts` (`TRACKER_MARKERS`, all `tracker:`-prefixed) and `APPROVAL_REQUEST_MARKER` in `approval-transport.ts` (kept identical to `TRACKER_MARKERS.approvalRequested`). The new marker follows the same `tracker:` convention and is registered in `TRACKER_MARKERS`. The adapter upsert is substring-based (`body.includes(marker)`).

## Phase-by-Phase Implementation Guide

### Phase 1: Helper module

**Files to create:**
- `src/mastra/pipeline/gates/clarification-surface.ts`

**Marker — register in `TRACKER_MARKERS` (`tracker-hooks.ts`), re-export from the module:**
```ts
// src/mastra/pipeline/tracker/tracker-hooks.ts — add to TRACKER_MARKERS
clarificationRequested: '<!-- tracker:clarification-requested -->',
```
```ts
// src/mastra/pipeline/gates/clarification-surface.ts — re-use the registered value
import { TRACKER_MARKERS } from '../tracker/tracker-hooks.ts';
export const CLARIFICATION_REQUEST_MARKER = TRACKER_MARKERS.clarificationRequested;
```
> ⚠️ Verify `tracker-hooks.ts` stays `@mastra/core`-free / strip-types-safe before importing it into this pure module. If it is not, define the literal directly here (`'<!-- tracker:clarification-requested -->'`) AND add the matching entry to `TRACKER_MARKERS`, mirroring how `APPROVAL_REQUEST_MARKER` duplicates `TRACKER_MARKERS.approvalRequested` rather than importing it.

**`renderClarificationsComment` — shape:**
```ts
import type { Clarification } from '../../agents/develop-story/clarification.ts';

export type ClarificationsPayload = {
  gate: string;
  questionCount: number;
  batches: Clarification[];
  point?: 'qa-gate' | 'qa-fix';   // QA-only
  gateVerdict?: string;            // QA-only, optional
};

export type ClarificationFooter = 'runner' | 'comment' | 'skill';

export function renderClarificationsComment(
  payload: ClarificationsPayload,
  opts: { footer?: ClarificationFooter; resumeLabel?: string } = {},
): string {
  const lines = [
    CLARIFICATION_REQUEST_MARKER,
    `### ❓ Clarifications needed — \`${payload.gate}\` (${payload.questionCount})`,
    ...(payload.point ? [`> Source: \`${payload.point}\`${payload.gateVerdict ? ` · verdict: ${payload.gateVerdict}` : ''}`] : []),
    ...(opts.resumeLabel ? ['', `> ${opts.resumeLabel}`] : []),
  ];
  payload.batches.forEach((b, i) => {
    lines.push('', `#### ${i + 1}. ${b.header}`, '', b.question, '');
    b.options.forEach((o, j) => lines.push(`${j + 1}. **${o.label}** — ${o.description}`));
  });
  lines.push('', footerFor(opts.footer));
  return lines.join('\n');
}
```
- `footerFor('comment')` → "Reply with `N: <label>` per question, then resume the run."; `'runner'` → "Pick an option for each question in your terminal."; `'skill'` → "Answer the AskUserQuestion prompts above."
- The renderer receives `payload` as `unknown` from `pendingApproval.payload`; parse/validate it (a light zod parse of the subset + optional QA fields) before rendering rather than blind-casting.

**`mapClarificationsToResume` — shape:**
```ts
import { z } from 'zod';

// A selection is either a chosen option label OR a free-text answer (AskUserQuestion's "Other").
// At least one of `label` / `text` must be present.
export type ClarificationSelection = { label?: string; text?: string };

export function mapClarificationsToResume<S extends z.ZodTypeAny>(
  batches: Clarification[],
  selections: ClarificationSelection[],
  resumeSchema: S,
): z.infer<S> {
  if (batches.length !== selections.length) {
    throw new Error(`clarification map: ${batches.length} questions but ${selections.length} answers`);
  }
  const answers = batches.map((b, i) => {
    const sel = selections[i];
    // Free-text wins when supplied (the "Other" path); otherwise resolve the chosen option label.
    if (sel.text != null && sel.text !== '') {
      return { question: b.question, answer: sel.text };
    }
    const picked = b.options.find((o) => o.label === sel.label);
    if (!picked) {
      throw new Error(`clarification map: "${sel.label ?? ''}" is neither a known option nor free-text for "${b.header}"`);
    }
    return { question: b.question, answer: picked.label };
  });
  return resumeSchema.parse({ decision: 'approve', answers });
}
```
- Pass `reviewClarificationsResumeSchema` or `qaClarificationsResumeSchema` from the call site so the output is gate-correct.
- Free-text support matters most for task.33 (skill bridge), where Claude Code's `AskUserQuestion` always offers an "Other" free-text response.

### Phase 2: Specs

**Files to create:**
- `src/mastra/pipeline/gates/clarification-surface.spec.ts`

**Cases:**
- Render review payload (2 questions, 2–3 options) → assert marker first line, both `#### N.` headers, every option line, `footer='comment'` text.
- Render QA payload **with `point` (+ `gateVerdict`)** → same structure, plus assert the source/verdict context line is present.
- Map valid label selections against `reviewClarificationsResumeSchema` → `answers.length === batches.length`, each `answer` equals the picked `label`.
- Map valid selections against `qaClarificationsResumeSchema` → parses (waiver optional, omitted).
- Map a **free-text** selection (`{ text: '…' }`) → accepted, `answer` equals the free text.
- Map with mismatched length → throws; map with a label that is neither a known option nor free-text → throws.

### Phase 3: Type surface

- Export `ClarificationsPayload` (incl. optional `point`/`gateVerdict`), `ClarificationSelection` (label-or-free-text), `ClarificationFooter` from the module so tasks 31–33 import one place.
- If `src/mastra/pipeline/gates/` has a barrel/index, re-export there; otherwise downstream imports the file directly (match the repo's existing import style — most gate modules are imported by path).

## Key Patterns and References

- Style sibling: `src/mastra/pipeline/gates/approval-transport.ts` — `renderApprovalRequestComment` (heading + `<details>` + marker). Reuse its marker convention, not its JSON-dump body.
- Schemas to validate against: `gates/payloads/review-clarifications-payload.ts`, `gates/payloads/qa-clarifications-payload.ts`.
- Zod usage + type-strip-safety: `docs/architecture/concepts/coding-standards.md` (schemas section). Keep the module free of `@mastra/core` so the spec runs under `node --experimental-strip-types`.

## Testing Approach

- `npm test` runs the co-located `.spec.ts` (strip-types safe — no `@mastra/core`).
- `npm run typecheck && npm run lint` for the new module.
- No harness needed (no runtime/sandbox surface in this task).
