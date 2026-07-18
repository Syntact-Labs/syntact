import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolError';
  }
}

export type DirReader = (dir: string) => string[];
export type StatReader = (file: string) => { mtimeMs: number };

export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};
export const defaultStatReader: StatReader = (file) => statSync(file);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** CR6 plan pattern: story.{epic}.{story}.plan.{name}.md */
function planRegex(epic: string, story: string): RegExp {
  return new RegExp(`^story\\.${escapeRe(epic)}\\.${escapeRe(story)}\\.plan\\..+\\.md$`);
}

/** First (lexicographically last, when several) matching plan basename, or null. */
export function findPlanFile(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
}): string | null {
  const readDir = opts.readDir ?? defaultDirReader;
  const re = planRegex(opts.epic, opts.story);
  const matches = readDir(opts.storyDirAbs)
    .filter((n) => re.test(n))
    .sort();
  return matches.length ? matches[matches.length - 1] : null;
}

export interface PlanFreshnessResult {
  planFile: string | null;
  planExists: boolean;
  planMtimeMs: number | null;
  storyMtimeMs: number;
  isStale: boolean;
}

export function comparePlanFreshness(opts: {
  storyDirAbs: string;
  storyFileAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
  statFile?: StatReader;
}): PlanFreshnessResult {
  const statFile = opts.statFile ?? defaultStatReader;

  let storyMtimeMs: number;
  try {
    storyMtimeMs = statFile(opts.storyFileAbs).mtimeMs;
  } catch {
    throw new ToolError(`comparePlanFreshness: cannot stat story file at ${opts.storyFileAbs}`);
  }

  const planFile = findPlanFile({
    storyDirAbs: opts.storyDirAbs,
    epic: opts.epic,
    story: opts.story,
    readDir: opts.readDir,
  });
  if (!planFile) {
    return { planFile: null, planExists: false, planMtimeMs: null, storyMtimeMs, isStale: false };
  }

  const planMtimeMs = statFile(path.join(opts.storyDirAbs, planFile)).mtimeMs;
  return {
    planFile,
    planExists: true,
    planMtimeMs,
    storyMtimeMs,
    isStale: planMtimeMs < storyMtimeMs, // plan older than story ⇒ stale (FR6); equal ⇒ fresh
  };
}
