// task.122 (roadmap P0-4, Phase 3 — OPTIONAL) — the broker-gated queue-consumer SEAM for job intake.
//
// Design constraints that shape this file:
//   • Inert by default. With no `SYNTACT_JOB_QUEUE_URL` set, `resolveQueueConfig` → `{ enabled: false }`
//     and `startQueueConsumer` is a no-op — the surface adds nothing to an unconfigured runtime.
//   • No new dependency. No AMQP client (`amqplib`) is in the tree (task.118 would introduce one), so the
//     concrete broker binding is INJECTED via `deps.subscribe` (the deployer's wiring) rather than imported
//     here. That keeps this module `@mastra/core`-free and strip-types-testable with a fake broker.
//   • Reuse the Phase-1 path. A pulled message is handed to `deps.submit` — the SAME `submitRun`-backed
//     submission the HTTP `POST /runs` route uses — so job intake stays one code path (job intake ≠ task.118
//     model transport, even if they later share a broker).
//
// This is the config seam + inert default + injection point. Standing up a live consumer is a deployer step
// documented in docs/runbooks/trigger-develop-pipeline.md; it is intentionally NOT auto-started at boot
// (that would require a concrete broker client this task does not add).

/** Resolved queue config, discriminated on `enabled` (mirrors `resolveApiAuth`'s `mode` discriminant). */
export type QueueConfig = { enabled: false } | { enabled: true; url: string };

export interface ResolveQueueConfigOptions {
  /** Overrides `SYNTACT_JOB_QUEUE_URL`. */
  url?: string;
}

/** Treat unset / empty / whitespace-only as absent (preserves the inert default) — same rule as auth-backend. */
function coalesceBlank(value: string | undefined): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/**
 * Resolve the job-intake queue config: explicit arg → env `SYNTACT_JOB_QUEUE_URL` → inert default.
 * Absent / blank ⇒ `{ enabled: false }` (the surface is dormant). A non-blank URL ⇒ `{ enabled: true, url }`.
 */
export function resolveQueueConfig(opts: ResolveQueueConfigOptions = {}): QueueConfig {
  const url = coalesceBlank(opts.url) ?? coalesceBlank(process.env.SYNTACT_JOB_QUEUE_URL);
  return url === undefined ? { enabled: false } : { enabled: true, url };
}

/** A message pulled off the broker: the run submission payload (`{ kind, input }`, same as `POST /runs`). */
export type QueueMessage = unknown;

export interface QueueConsumerDeps {
  /**
   * Submit a pulled message as a run — wire this to the Phase-1 `POST /runs` handler / `submitRun` so queue
   * and HTTP intake share one submission path. Returns the acknowledged `{ runId }`.
   */
  submit: (message: QueueMessage) => Promise<{ runId: string }>;
  /**
   * The INJECTED broker binding: subscribe to the queue and invoke `onMessage` per delivery. Provided by the
   * deployer's wiring (e.g. an `amqplib` consumer) — deliberately not imported here so this module adds no
   * dependency. Returns an unsubscribe/close handle. REQUIRED when the config is enabled.
   */
  subscribe?: (
    url: string,
    onMessage: (message: QueueMessage) => Promise<void>,
  ) => Promise<() => Promise<void>>;
  /** Optional structured logger; defaults to no-op so the helper stays dependency-free. */
  onError?: (error: unknown, message: QueueMessage) => void;
}

/** Handle returned by `startQueueConsumer`: whether it wired up, and a `stop` to unsubscribe when it did. */
export interface QueueConsumerHandle {
  enabled: boolean;
  stop?: () => Promise<void>;
}

/**
 * Start the queue consumer when `config.enabled`, else return an inert handle.
 *
 * When enabled, subscribes via the injected `deps.subscribe` and, per delivery, hands the message to
 * `deps.submit` (the Phase-1 submission path). A per-message `submit` rejection is routed to `deps.onError`
 * so one poisoned message cannot tear down the subscription. Throws only for the misconfiguration of an
 * enabled config with no `subscribe` binding — a loud, actionable failure (mirrors `resolveApiAuth`'s throw).
 */
export async function startQueueConsumer(
  config: QueueConfig,
  deps: QueueConsumerDeps,
): Promise<QueueConsumerHandle> {
  if (!config.enabled) return { enabled: false };

  if (!deps.subscribe) {
    throw new Error(
      "Job-intake queue is enabled (SYNTACT_JOB_QUEUE_URL is set) but no broker 'subscribe' binding was " +
        'provided. Inject a concrete broker consumer (e.g. an amqplib subscription) via ' +
        'startQueueConsumer(config, { submit, subscribe }), or unset SYNTACT_JOB_QUEUE_URL to disable the ' +
        'queue intake. See docs/runbooks/trigger-develop-pipeline.md.',
    );
  }

  const unsubscribe = await deps.subscribe(config.url, async (message) => {
    try {
      await deps.submit(message);
    } catch (error) {
      // At-least-once: a failed submission must not kill the subscription — log and move on so a poisoned
      // message is skipped, not fatal. Redelivery/DLQ policy is the broker's concern (documented).
      deps.onError?.(error, message);
    }
  });

  return { enabled: true, stop: unsubscribe };
}
