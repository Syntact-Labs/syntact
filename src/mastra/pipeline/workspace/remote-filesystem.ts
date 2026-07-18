import { MastraFilesystem } from '@mastra/core/workspace';
import type {
  WorkspaceSandbox,
  WorkspaceFilesystem,
  ProviderStatus,
  FileContent,
  FileStat,
  FileEntry,
  ReadOptions,
  WriteOptions,
  RemoveOptions,
  CopyOptions,
  ListOptions,
} from '@mastra/core/workspace';
import { createSandboxRoutedFs, type SandboxRoutedFs } from './remote-filesystem-routing.ts';

/**
 * Offline stub "remote" filesystem (task.11 / NFR9).
 *
 * A real `WorkspaceFilesystem` that proves the per-run `Workspace` filesystem seam is
 * provider-agnostic: every file op routes through the bound sandbox (reads/metadata via
 * `executeCommand`, content writes via `processes.spawn` + stdin) and NEVER through the host
 * `node:fs`. No remote SDK, no network — like `StubRemoteSandbox`, the underlying executor is still a
 * `LocalSandbox`, so this proves ROUTING, not real isolation. It is selected by `createRunWorkspace`
 * whenever a non-local sandbox provider is active, closing the standing NFR9 gap where a remote
 * sandbox could be paired with a host-process filesystem.
 *
 * Extends `MastraFilesystem` (the same abstract base `LocalFilesystem` extends) for the
 * `_init`/`_destroy`/status lifecycle; the actual routing lives in the type-strip-safe
 * `remote-filesystem-routing.ts` helper so it can be unit-tested under the project test runner
 * (this module's concrete `MastraFilesystem` import does not load under `--experimental-strip-types`).
 */
export class StubRemoteFilesystem extends MastraFilesystem implements WorkspaceFilesystem {
  readonly id: string;
  readonly name = 'StubRemoteFilesystem';
  readonly provider = 'remote-stub';
  status: ProviderStatus = 'ready';
  private readonly routed: SandboxRoutedFs;

  constructor(sandbox: WorkspaceSandbox) {
    super({ name: 'StubRemoteFilesystem' });
    this.routed = createSandboxRoutedFs(sandbox);
    this.id = `remote-stub-fs-${sandbox.id}`;
  }

  readFile(path: string, options?: ReadOptions): Promise<string | Buffer> {
    return this.routed.readFile(path, options);
  }

  writeFile(path: string, content: FileContent, options?: WriteOptions): Promise<void> {
    return this.routed.writeFile(path, content, options);
  }

  appendFile(path: string, content: FileContent): Promise<void> {
    return this.routed.appendFile(path, content);
  }

  deleteFile(path: string, options?: RemoveOptions): Promise<void> {
    return this.routed.deleteFile(path, options);
  }

  copyFile(src: string, dest: string, options?: CopyOptions): Promise<void> {
    return this.routed.copyFile(src, dest, options);
  }

  moveFile(src: string, dest: string, options?: CopyOptions): Promise<void> {
    return this.routed.moveFile(src, dest, options);
  }

  mkdir(path: string, options?: { recursive?: boolean }): Promise<void> {
    return this.routed.mkdir(path, options);
  }

  rmdir(path: string, options?: RemoveOptions): Promise<void> {
    return this.routed.rmdir(path, options);
  }

  readdir(path: string, options?: ListOptions): Promise<FileEntry[]> {
    return this.routed.readdir(path, options);
  }

  exists(path: string): Promise<boolean> {
    return this.routed.exists(path);
  }

  stat(path: string): Promise<FileStat> {
    return this.routed.stat(path);
  }
}
