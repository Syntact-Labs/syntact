export interface RepoInfo {
  repoHost: 'github' | 'bitbucket';
  repoOwner: string;
  repoName: string;
}

export class RepoUrlParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepoUrlParseError';
  }
}

interface ParseOpts {
  /** Host-type override for enterprise/self-hosted hosts (from input.repoHost). */
  repoHost?: 'github' | 'bitbucket';
}

/**
 * Deterministic, IO-free parse of a git clone URL into { repoHost, repoOwner, repoName }.
 * Supports HTTPS (https://host/owner/name(.git)) and SSH (git@host:owner/name(.git)).
 * Throws RepoUrlParseError on any unparseable input. No process.cwd(), no network.
 *
 * Known limitation: deep-path forms (Bitbucket Server /scm/PROJ/repo.git, GitLab subgroups)
 * are out of MVP scope — the first-two-segments rule will mis-derive them.
 */
export function parseRepoUrl(repoUrl: string, opts: ParseOpts = {}): RepoInfo {
  if (!repoUrl || typeof repoUrl !== 'string') {
    throw new RepoUrlParseError('repoUrl is required and must be a string');
  }

  const { host, pathname } = splitHostAndPath(repoUrl);

  const segments = pathname
    .replace(/\.git$/i, '')
    .split('/')
    .filter(Boolean);
  if (segments.length < 2) {
    throw new RepoUrlParseError(
      `Cannot derive owner/name from repoUrl path "${pathname}" — expected host/owner/name`,
    );
  }
  const [repoOwner, repoName] = segments;

  const repoHost = resolveHost(host, opts.repoHost);
  return { repoHost, repoOwner, repoName };
}

function splitHostAndPath(repoUrl: string): { host: string; pathname: string } {
  // SCP-like SSH: git@host:owner/name(.git)
  const ssh = repoUrl.match(/^[^@]+@([^:]+):(.+)$/);
  if (ssh) {
    return { host: ssh[1].toLowerCase(), pathname: ssh[2] };
  }
  try {
    const u = new URL(repoUrl);
    return { host: u.hostname.toLowerCase(), pathname: u.pathname };
  } catch {
    throw new RepoUrlParseError(`Unparseable repoUrl: "${repoUrl}"`);
  }
}

function resolveHost(host: string, override?: 'github' | 'bitbucket'): 'github' | 'bitbucket' {
  if (host === 'github.com') return 'github';
  if (host === 'bitbucket.org') return 'bitbucket';
  if (host.includes('github')) return 'github';
  if (host.includes('bitbucket')) return 'bitbucket';
  if (override) return override;
  throw new RepoUrlParseError(
    `Cannot determine host type for "${host}". Pass an explicit repoHost ('github'|'bitbucket').`,
  );
}
