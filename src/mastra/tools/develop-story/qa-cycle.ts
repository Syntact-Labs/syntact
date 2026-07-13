import { readdirSync } from 'node:fs';

/** Injectable directory reader — default over node:fs; spec overrides with a fixed list. */
export type DirReader = (dir: string) => string[];

/** Default reader: missing dir ⇒ [] (not an error — pre-work state is "nothing run yet"). */
export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

type CycleType = 'qa' | 'gate';
const TYPE_EXT: Record<CycleType, string> = { qa: 'md', gate: 'yml' };

/**
 * Work-item discriminant. Restated locally (not imported from
 * `agents/shared/work-item-stem.ts`) to keep this core relative-import-free for
 * `--experimental-strip-types` — same self-containment rationale the file header
 * documents, mirroring the duplicate unions in `pipeline/tools/pr-title.ts` and
 * `pipeline/steps/finalise-ac.ts`. Kept a byte-identical subset of `WorkItemKind`.
 */
export type WorkItemKind = 'story' | 'task';

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * CR6 cycle-artifact matcher, kind-aware (task.61 F3). The artifact-name STEM matches
 * `buildWorkItemStem` (task.44 — the single source of truth `gateFileName` uses):
 *   - story → `^story\.{epic}\.{story}\.{type}\.(\d+)\..+\.{ext}$`
 *   - task  → `^task\.{id}\.{type}\.(\d+)\..+\.{ext}$`  (the task id is carried in `story`)
 * The story-only anchor previously here never matched `task.{id}.gate.{num}.qa-task.yml`,
 * so finalise's advisory `nfr` dimension saw zero gate files on every task run.
 */
function cycleRegex(kind: WorkItemKind, epic: string, story: string, type: CycleType): RegExp {
  const s = escapeRe(story);
  const stem = kind === 'task' ? `task\\.${s}` : `story\\.${escapeRe(epic)}\\.${s}`;
  return new RegExp(`^${stem}\\.${type}\\.(\\d+)\\..+\\.${TYPE_EXT[type]}$`);
}

export interface QaCycleResult {
  cycleCount: number;
  qaLatest: number | null;
  qaCount: number;
  gateLatest: number | null;
  gateCount: number;
}

export function qaCycleCount(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  /**
   * Work-item kind (task.61 F3). Defaults to `epic ? 'story' : 'task'`, mirroring
   * `buildWorkItemStem`'s fallback — so existing story callers (which pass a non-empty
   * `epic`) are unchanged, and a task caller passes `kind: 'task'` with the task id in `story`.
   */
  kind?: WorkItemKind;
  readDir?: DirReader;
}): QaCycleResult {
  const readDir = opts.readDir ?? defaultDirReader;
  const names = readDir(opts.storyDirAbs);
  const kind: WorkItemKind = opts.kind ?? (opts.epic ? 'story' : 'task');

  const scan = (type: CycleType): { latest: number | null; count: number } => {
    const re = cycleRegex(kind, opts.epic, opts.story, type);
    const nums: number[] = [];
    for (const name of names) {
      const m = re.exec(name);
      if (m) nums.push(Number(m[1]));
    }
    return { latest: nums.length ? Math.max(...nums) : null, count: nums.length };
  };

  const qa = scan('qa');
  const gate = scan('gate');
  const cycleCount = Math.max(qa.latest ?? 0, gate.latest ?? 0);
  return {
    cycleCount,
    qaLatest: qa.latest,
    qaCount: qa.count,
    gateLatest: gate.latest,
    gateCount: gate.count,
  };
}
