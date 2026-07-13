import { posix } from 'node:path';
import type {
  WorkspaceSandbox,
  FileContent,
  FileStat,
  FileEntry,
  ReadOptions,
  WriteOptions,
  RemoveOptions,
  CopyOptions,
  ListOptions,
} from '@mastra/core/workspace';

/**
 * Sandbox-routed filesystem core (task.11 / NFR9).
 *
 * The actual file-op routing for `StubRemoteFilesystem`, extracted into a type-strip-safe module so
 * it can be unit-tested under the project test runner. The ONLY `@mastra/core` reference here is
 * `import type { ... }`, which is erased by `node --experimental-strip-types` — exactly the
 * "extract a type-strip-safe helper" accommodation the sandbox/file-edit layers already use, because
 * the concrete `MastraFilesystem` base class (imported by `remote-filesystem.ts`) does NOT load under
 * the stripper. [Source: project memory — test-runner-strip-types-constraints]
 *
 * Every operation routes through the bound per-run sandbox and NEVER through host `node:fs`:
 * reads/metadata via `sandbox.executeCommand` (POSIX `cat`/`test`/`rm`/`cp`/`mv`/`mkdir`/`rmdir`),
 * content writes via `sandbox.processes.spawn('tee …')` with the content delivered through the
 * process stdin (never argv). Only the clone-relative, FR6-guarded path is interpolated into the
 * command string, and it is shell-quoted; the content — the real quoting hazard — never touches argv.
 * Like `StubRemoteSandbox`, the underlying executor is still a `LocalSandbox`, so this proves ROUTING,
 * not real isolation.
 */
export interface SandboxRoutedFs {
  exists(path: string): Promise<boolean>;
  readFile(path: string, options?: ReadOptions): Promise<string>;
  writeFile(path: string, content: FileContent, options?: WriteOptions): Promise<void>;
  appendFile(path: string, content: FileContent): Promise<void>;
  deleteFile(path: string, options?: RemoveOptions): Promise<void>;
  copyFile(src: string, dest: string, options?: CopyOptions): Promise<void>;
  moveFile(src: string, dest: string, options?: CopyOptions): Promise<void>;
  mkdir(path: string, options?: { recursive?: boolean }): Promise<void>;
  rmdir(path: string, options?: RemoveOptions): Promise<void>;
  readdir(path: string, options?: ListOptions): Promise<FileEntry[]>;
  stat(path: string): Promise<FileStat>;
}

/** Single-quote a path for safe interpolation into a POSIX command string. */
export function shellQuote(path: string): string {
  return `'${path.replace(/'/g, `'\\''`)}'`;
}

/** Normalise FileContent to a stdin-writable payload (string passthrough; bytes → Buffer). */
function toStdin(content: FileContent): string | Buffer {
  return typeof content === 'string' ? content : Buffer.from(content);
}

/**
 * Build the sandbox-routed file-op surface for a bound sandbox handle.
 *
 * @param sandbox The per-run sandbox whose `executeCommand` / `processes.spawn` every op routes through.
 */
export function createSandboxRoutedFs(sandbox: WorkspaceSandbox): SandboxRoutedFs {
  async function sh(command: string, args: string[] = []) {
    if (!sandbox.executeCommand) {
      throw new Error(
        `StubRemoteFilesystem: sandbox provider '${sandbox.provider}' has no executeCommand`,
      );
    }
    return sandbox.executeCommand(command, args);
  }

  /** Spawn `<tee …>` and deliver content through stdin, then assert a clean exit. */
  async function teeWrite(path: string, content: FileContent, append: boolean): Promise<void> {
    if (!sandbox.processes) {
      throw new Error(
        `StubRemoteFilesystem: sandbox provider '${sandbox.provider}' has no processes/spawn — ` +
          `cannot route content writes off-host`,
      );
    }
    // mkdir -p the parent so the write never fails on a missing directory (matches recursive write).
    await sh('mkdir', ['-p', posix.dirname(path)]);
    const command = append ? `tee -a ${shellQuote(path)}` : `tee ${shellQuote(path)}`;
    const proc = await sandbox.processes.spawn(command);
    // Content flows through stdin + EOF, never argv — the whole point of the spawn path.
    proc.writer.end(toStdin(content));
    const result = await proc.wait();
    if (result.exitCode !== 0) {
      throw new Error(
        `StubRemoteFilesystem.writeFile ${path}: tee exited ${result.exitCode}: ${result.stderr}`,
      );
    }
  }

  return {
    async exists(path: string): Promise<boolean> {
      const r = await sh('test', ['-e', path]);
      return r.exitCode === 0;
    },

    async readFile(path: string, _options?: ReadOptions): Promise<string> {
      const r = await sh('cat', [path]);
      if (r.exitCode !== 0) {
        throw new Error(
          `StubRemoteFilesystem.readFile ${path}: cat exited ${r.exitCode}: ${r.stderr}`,
        );
      }
      return r.stdout;
    },

    writeFile(path: string, content: FileContent, _options?: WriteOptions): Promise<void> {
      return teeWrite(path, content, false);
    },

    appendFile(path: string, content: FileContent): Promise<void> {
      return teeWrite(path, content, true);
    },

    async deleteFile(path: string, options?: RemoveOptions): Promise<void> {
      const flags = options?.force ? '-f' : '';
      const args = flags ? [flags, path] : [path];
      const r = await sh('rm', args);
      if (r.exitCode !== 0 && !options?.force) {
        throw new Error(
          `StubRemoteFilesystem.deleteFile ${path}: rm exited ${r.exitCode}: ${r.stderr}`,
        );
      }
    },

    async copyFile(src: string, dest: string, options?: CopyOptions): Promise<void> {
      const args = options?.recursive ? ['-r', src, dest] : [src, dest];
      const r = await sh('cp', args);
      if (r.exitCode !== 0) {
        throw new Error(
          `StubRemoteFilesystem.copyFile ${src}→${dest}: cp exited ${r.exitCode}: ${r.stderr}`,
        );
      }
    },

    async moveFile(src: string, dest: string, _options?: CopyOptions): Promise<void> {
      const r = await sh('mv', [src, dest]);
      if (r.exitCode !== 0) {
        throw new Error(
          `StubRemoteFilesystem.moveFile ${src}→${dest}: mv exited ${r.exitCode}: ${r.stderr}`,
        );
      }
    },

    async mkdir(path: string, options?: { recursive?: boolean }): Promise<void> {
      const args = options?.recursive ? ['-p', path] : [path];
      const r = await sh('mkdir', args);
      if (r.exitCode !== 0) {
        throw new Error(
          `StubRemoteFilesystem.mkdir ${path}: mkdir exited ${r.exitCode}: ${r.stderr}`,
        );
      }
    },

    async rmdir(path: string, options?: RemoveOptions): Promise<void> {
      const r = options?.recursive ? await sh('rm', ['-rf', path]) : await sh('rmdir', [path]);
      if (r.exitCode !== 0 && !options?.force) {
        throw new Error(`StubRemoteFilesystem.rmdir ${path}: exited ${r.exitCode}: ${r.stderr}`);
      }
    },

    // readdir/stat return shapes that cannot be faithfully reconstructed from a single POSIX command
    // without brittle output parsing, and the develop/qa-fix path never reaches them (file-edit-ops
    // calls only exists/readFile/writeFile). Throw a clear NotSupported-style error rather than
    // returning a silently-wrong shape; a real remote provider's native fs API supplies these.
    readdir(path: string, _options?: ListOptions): Promise<FileEntry[]> {
      return Promise.reject(
        new Error(
          `StubRemoteFilesystem.readdir ${path}: not supported by the offline remote stub — ` +
            `wire a real remote filesystem provider for directory listing`,
        ),
      );
    },

    stat(path: string): Promise<FileStat> {
      return Promise.reject(
        new Error(
          `StubRemoteFilesystem.stat ${path}: not supported by the offline remote stub — ` +
            `wire a real remote filesystem provider for metadata`,
        ),
      );
    },
  };
}
