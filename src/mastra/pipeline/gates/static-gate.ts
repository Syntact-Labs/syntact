import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';

export const StaticGateVerdictSchema = z.object({
  status: z.enum(['PASS', 'FAIL']),
  failedCheck: z.string().optional(),
  actionableFeedback: z.string(),
});
export type StaticGateVerdict = z.infer<typeof StaticGateVerdictSchema>;

export interface StaticGateConstraints {
  /** Markdown headings (## or ###) that must be present in the document. */
  requiredDocSections: string[];
  /** Absolute file paths that must exist on disk. */
  requiredFiles?: string[];
}

export function runStaticGate(
  docPath: string,
  constraints: StaticGateConstraints,
): StaticGateVerdict {
  if (!existsSync(docPath)) {
    return {
      status: 'FAIL',
      failedCheck: 'doc-exists',
      actionableFeedback: `Work-item document not found at path: ${docPath}. The document must exist before QA can proceed.`,
    };
  }

  const content = readFileSync(docPath, 'utf8');

  for (const heading of constraints.requiredDocSections) {
    // Match ## Heading or ### Heading — case-insensitive, at line start (multiline)
    const re = new RegExp(`^#{2,3}\\s+${escapeRegExp(heading)}`, 'im');
    if (!re.test(content)) {
      return {
        status: 'FAIL',
        failedCheck: `missing-section:${heading}`,
        actionableFeedback: `Required section "${heading}" is absent from the task document at ${docPath}. Add the section before QA can proceed.`,
      };
    }
  }

  for (const filePath of constraints.requiredFiles ?? []) {
    if (!existsSync(filePath)) {
      return {
        status: 'FAIL',
        failedCheck: `missing-file:${filePath}`,
        actionableFeedback: `Required output file is missing: ${filePath}. The implementation step must create this file.`,
      };
    }
  }

  return { status: 'PASS', actionableFeedback: '' };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
