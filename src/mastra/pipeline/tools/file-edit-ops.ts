import type { WorkspaceFilesystem } from '@mastra/core/workspace';
import { isWritableRepoPath } from './workspace-path-guard.ts';
import { recordWrite, type WriteLogStore } from './file-edit-tracking.ts';

/**
 * Core write / read / edit operations for the Task 2 file-edit tools.
 *
 * Type-strip-safe: the ONLY `@mastra/core` reference is `import type { WorkspaceFilesystem }`,
 * which is erased under `node --experimental-strip-types`. The functions take an injected
 * filesystem + write-log store, so this module (and its `.spec.ts`) run under the project test
 * runner and are drivable by a real-fs harness — matching the "extract a type-strip-safe helper
 * to test step/tool logic" convention. [Source: project memory — test-runner-strip-types-constraints;
 * src/mastra/tools/develop-story/implementation-report-tool.ts:14]
 *
 * The createTool wrappers in `file-edit-tools.ts` only resolve `fs` + `store` from
 * `requestContext` and delegate here.
 */

function guardWritablePath(relPath: string): void {
  const guard = isWritableRepoPath(relPath);
  if (!guard.ok) {
    throw new Error(`file-edit rejected: ${guard.reason} (${relPath})`);
  }
}

function asText(raw: string | Buffer): string {
  return typeof raw === 'string' ? raw : raw.toString('utf8');
}

export interface WriteRepoFileResult {
  path: string;
  bytes: number;
}

/** Create or overwrite a source file (FR6-guarded); records the write for reconciliation. */
export async function writeRepoFile(
  fs: WorkspaceFilesystem,
  store: WriteLogStore,
  rel: string,
  content: string,
): Promise<WriteRepoFileResult> {
  guardWritablePath(rel);
  await fs.writeFile(rel, content, { overwrite: true, recursive: true });
  recordWrite(store, rel);
  return { path: rel, bytes: Buffer.byteLength(content, 'utf8') };
}

export interface ReadRepoFileResult {
  path: string;
  content: string;
  exists: boolean;
}

/** Read a UTF-8 file ("" + exists:false when absent). Not guarded — reads are unrestricted. */
export async function readRepoFile(
  fs: WorkspaceFilesystem,
  rel: string,
): Promise<ReadRepoFileResult> {
  if (!(await fs.exists(rel))) {
    return { path: rel, content: '', exists: false };
  }
  const raw = await fs.readFile(rel, { encoding: 'utf8' });
  return { path: rel, content: asText(raw), exists: true };
}

export interface EditRepoFileResult {
  path: string;
  replacements: number;
}

/**
 * Apply a targeted old→new replacement (FR6-guarded). requireReadBeforeWrite: the file must
 * already exist. Throws when `oldText` is absent (no silent no-op).
 */
export async function editRepoFile(
  fs: WorkspaceFilesystem,
  store: WriteLogStore,
  rel: string,
  oldText: string,
  newText: string,
  replaceAll = false,
): Promise<EditRepoFileResult> {
  guardWritablePath(rel);
  if (!(await fs.exists(rel))) {
    throw new Error(`edit-repo-file: ${rel} does not exist — create it with write-repo-file first`);
  }
  const current = asText(await fs.readFile(rel, { encoding: 'utf8' }));
  if (!current.includes(oldText)) {
    throw new Error(`edit-repo-file: oldText not found in ${rel} — no replacement made`);
  }
  let replacements: number;
  let next: string;
  if (replaceAll) {
    replacements = current.split(oldText).length - 1;
    next = current.split(oldText).join(newText);
  } else {
    replacements = 1;
    next = current.replace(oldText, newText);
  }
  await fs.writeFile(rel, next, { overwrite: true });
  recordWrite(store, rel);
  return { path: rel, replacements };
}
