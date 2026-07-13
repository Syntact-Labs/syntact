import path from 'node:path';
import fs from 'node:fs';
import { qaCycleCount, defaultDirReader, type DirReader } from './qa-cycle.ts';
import {
  gateFileName,
  serializeGateYaml,
  type QaGate,
} from '../../agents/shared/qa-gate-output.ts';

/**
 * Pure, `@mastra/core`-free gate-file write helper for `gateFileTool`.
 *
 * Imports only `zod`-free `node:*` + sibling pure modules (`qa-cycle`, `qa-gate-output`) with `.ts`
 * extensions so it loads under the configured test runner (`node --experimental-strip-types`). The thin
 * `createTool` wrapper in `gate-file-tool.ts` (which imports `@mastra/core`) gets no spec.
 * [Source: project memory — test-runner-strip-types-constraints; story.9.2 run-tests.ts pattern]
 */

/** Injectable writer — default over node:fs; spec overrides to capture the written contents. */
export type FileWriter = (file: string, contents: string) => void;
const defaultWriter: FileWriter = (file, contents) => fs.writeFileSync(file, contents, 'utf8');

/**
 * Resolve the next gate number from existing artifacts (`qaCycleCount.gateLatest + 1`, or `1` when none),
 * serialize the gate, and write it to the canonical co-located
 * `story.{epic}.{story}.gate.{num}.{name}.yml` path. Returns the file name (NOT absolute — the tool
 * combines it with the clone-relative storyDir) and the resolved number.
 */
export function writeGateFile(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  name: string;
  gate: QaGate;
  dirReader?: DirReader;
  writer?: FileWriter;
}): { gateFile: string; num: number } {
  const readDir = opts.dirReader ?? defaultDirReader;
  const { gateLatest } = qaCycleCount({
    storyDirAbs: opts.storyDirAbs,
    epic: opts.epic,
    story: opts.story,
    readDir,
  });
  const num = (gateLatest ?? 0) + 1;
  const fileName = gateFileName({ epic: opts.epic, story: opts.story, num, name: opts.name });
  const abs = path.join(opts.storyDirAbs, fileName);
  (opts.writer ?? defaultWriter)(abs, serializeGateYaml(opts.gate));
  return { gateFile: fileName, num };
}
