import { readdirSync } from 'node:fs';

export class ArtifactToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ArtifactToolError';
  }
}

/** Injectable directory reader — default over node:fs; spec overrides with a fixed list. */
export type DirReader = (dir: string) => string[];

/** Default reader: missing dir ⇒ [] (not an error — pre-work state is "nothing done yet"). */
export const defaultDirReader: DirReader = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

export type ArtifactType = 'review' | 'qa' | 'gate' | 'dod' | 'bug';

const TYPE_EXT: Record<ArtifactType, string> = {
  review: 'md',
  qa: 'md',
  gate: 'yml',
  dod: 'md',
  bug: 'md',
};

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** CR6: story.{epic}.{story}.{type}.{num}.{name}.{ext} — captures {num}. */
export function artifactRegex(epic: string, story: string, type: ArtifactType): RegExp {
  const e = escapeRe(epic);
  const s = escapeRe(story);
  const ext = TYPE_EXT[type];
  return new RegExp(`^story\\.${e}\\.${s}\\.${type}\\.(\\d+)\\..+\\.${ext}$`);
}

export interface ArtifactSignal {
  exists: boolean;
  count: number;
  latestNum: number | null;
  files: string[];
}

export interface ArtifactReport {
  review: ArtifactSignal;
  qa: ArtifactSignal;
  gate: ArtifactSignal;
  dod: ArtifactSignal;
  bug: ArtifactSignal;
}

export function verifyArtifacts(opts: {
  storyDirAbs: string;
  epic: string;
  story: string;
  readDir?: DirReader;
}): ArtifactReport {
  const readDir = opts.readDir ?? defaultDirReader;
  const names = readDir(opts.storyDirAbs);
  const signalFor = (type: ArtifactType): ArtifactSignal => {
    const re = artifactRegex(opts.epic, opts.story, type);
    const matched: { file: string; num: number }[] = [];
    for (const name of names) {
      const m = re.exec(name);
      if (m) matched.push({ file: name, num: Number(m[1]) });
    }
    const nums = matched.map((x) => x.num);
    return {
      exists: matched.length > 0,
      count: matched.length,
      latestNum: nums.length ? Math.max(...nums) : null,
      files: matched.map((x) => x.file),
    };
  };
  return {
    review: signalFor('review'),
    qa: signalFor('qa'),
    gate: signalFor('gate'),
    dod: signalFor('dod'),
    bug: signalFor('bug'),
  };
}
