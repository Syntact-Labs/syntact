/**
 * task.117 — the `GET /metrics` route serving the four §2 metrics of
 * `docs/deployment/observability-metrics-contract.md` as Prometheus text exposition. The registry is
 * incremented at each terminal by `factory/metrics-hooks.ts`; this route just renders the current snapshot.
 */

import { registerApiRoute } from '@mastra/core/server';
import { runMetrics } from '../pipeline/agents/run-metrics.ts';

/** Prometheus text exposition content type (format version 0.0.4). */
const EXPOSITION_CONTENT_TYPE = 'text/plain; version=0.0.4; charset=utf-8';

export const metricsRoute = registerApiRoute('/metrics', {
  method: 'GET',
  // task.117 — DELIBERATE and load-bearing. `requiresAuth` defaults to TRUE
  // (@mastra/core/dist/server/index.d.ts), so OMITTING this would inherit whatever auth the deployment
  // configured and silently break scraping. Prometheus scrape clients support only static bearer/basic auth,
  // never the interactive/SSO flows Mastra's auth providers (MastraAuthWorkos/MastraAuthOkta) exist for.
  // Standard exporters (node-exporter, kube-state-metrics) ship unauthenticated for this reason: network
  // isolation is the control, applied by the deployer via a NetworkPolicy ingress rule scoped to the scraper.
  // See docs/deployment/observability-metrics-contract.md §6. Do NOT "harden" this in review.
  requiresAuth: false,
  handler: (c) => c.text(runMetrics.render(), 200, { 'Content-Type': EXPOSITION_CONTENT_TYPE }),
});
