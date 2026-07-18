import { LocalSandbox } from '@mastra/core/workspace';
import type {
  WorkspaceSandbox,
  CommandResult,
  ExecuteCommandOptions,
  ProviderStatus,
} from '@mastra/core/workspace';

// Pluggable per-run sandbox (Story 6.3). LocalSandbox is the trusted-local default; the
// provider is selectable per run (config, not code) so a remote sandbox can be swapped in
// for untrusted repos with no call-site change (NFR9). No remote SDK dependency is added
// here — the `remote-stub` provider proves the abstraction is provider-agnostic.
// This module intentionally avoids relative imports so Node's native type-stripping can
// run its co-located spec directly (the 6.1/6.2 node:test caveat).

export type SandboxProvider = 'local' | 'remote-stub';

export interface CreateRunSandboxOptions {
  /** Absolute per-run clone root (Story 6.2 `state.workingDir`) the sandbox binds to. */
  workingDir: string;
  /** Overrides `SYNTACT_SANDBOX_PROVIDER`; defaults to `'local'`. */
  provider?: SandboxProvider;
}

/** Resolve the provider key: explicit arg → env → 'local' (the per-run swap seam, NFR9). */
function resolveProvider(provider?: SandboxProvider): SandboxProvider {
  return provider ?? (process.env.SYNTACT_SANDBOX_PROVIDER as SandboxProvider) ?? 'local';
}

/**
 * Construct a per-run sandbox bound to the run's clone (`workingDir`). `LocalSandbox` is the
 * trusted-local default; a remote provider (E2B/Modal/Daytona/Blaxel) swaps in per run with
 * no call-site change. No remote SDK dependency is added here — `remote-stub` proves the seam.
 *
 * @throws {Error} when the resolved provider key is not recognised.
 */
export function createRunSandbox(opts: CreateRunSandboxOptions): WorkspaceSandbox {
  const provider = resolveProvider(opts.provider);
  switch (provider) {
    case 'local':
      return new LocalSandbox({ workingDirectory: opts.workingDir });
    case 'remote-stub':
      return new StubRemoteSandbox(opts.workingDir);
    default:
      throw new Error(`Unknown sandbox provider: ${provider as string}`);
  }
}

/**
 * The single command-execution seam. EVERY target-repo command (tests/build/install/lint) must
 * call this — it routes through `sandbox.executeCommand` and never host `node:child_process`
 * (NFR9: untrusted repo code never runs in the Mastra host process).
 *
 * @throws {Error} when the selected provider does not implement `executeCommand`.
 */
export async function runRepoCommand(
  sandbox: WorkspaceSandbox,
  command: string,
  args: string[] = [],
  opts?: ExecuteCommandOptions,
): Promise<CommandResult> {
  if (!sandbox.executeCommand) {
    throw new Error(`Sandbox provider '${sandbox.provider}' does not support executeCommand`);
  }
  return sandbox.executeCommand(command, args, opts);
}

/**
 * Offline stub "remote" provider. A real `WorkspaceSandbox` that proves routing is
 * provider-agnostic (no remote SDK, no network). It advertises `provider = 'remote-stub'`
 * while delegating execution to an internal `LocalSandbox` so the returned `CommandResult`
 * is real. Lifecycle members are optional on the interface; only `id`/`name`/`provider` are
 * required, so the stub implements just the members it actually needs.
 */
export class StubRemoteSandbox implements WorkspaceSandbox {
  readonly id: string;
  readonly name = 'StubRemoteSandbox';
  readonly provider = 'remote-stub';
  private readonly inner: LocalSandbox;

  constructor(workingDir: string) {
    this.inner = new LocalSandbox({ workingDirectory: workingDir });
    this.id = `remote-stub-${this.inner.id}`;
  }

  // `status` is a required (read-write) member of the WorkspaceSandbox lifecycle contract;
  // delegate it to the inner LocalSandbox so it reflects the real lifecycle state.
  get status(): ProviderStatus {
    return this.inner.status;
  }
  set status(value: ProviderStatus) {
    this.inner.status = value;
  }

  start() {
    return this.inner.start();
  }

  stop() {
    return this.inner.stop();
  }

  destroy() {
    return this.inner.destroy();
  }

  getInfo() {
    return this.inner.getInfo();
  }

  executeCommand(command: string, args?: string[], options?: ExecuteCommandOptions) {
    // LocalSandbox always provides executeCommand (default spawn+wait from MastraSandbox);
    // the interface types it optional, so assert it here.
    return this.inner.executeCommand!(command, args, options);
  }

  // Forward the process manager so the stdin-based write path (StubRemoteFilesystem.writeFile →
  // `processes.spawn('tee …')`) reaches the inner LocalSandbox — mirrors the executeCommand
  // delegation above. `executeCommand` has no stdin field, so content writes must spawn (task.11).
  get processes() {
    return this.inner.processes;
  }
}
