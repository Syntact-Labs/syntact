# syntact — cloud-agnostic runtime image
#
# Portable, multi-stage build for the Mastra server. Infrastructure-neutral: no registry,
# orchestrator, or secret-store specifics are baked in — the deployer supplies those via env
# (see docs/deployment/deployment-contract.md).
#
# Base: node:22.13-slim (Debian/glibc), NOT Alpine — @mastra/duckdb and @mastra/libsql have
# musl prebuild gaps, so glibc is required for the native modules to resolve. Matches
# package.json `engines.node` (>=22.13.0) and the CI Node 22.x matrix.
#
# Cross-arch build note: to build for an x86_64 target from an Apple-Silicon (arm64) dev
# machine, pin the build platform — the image itself stays generic / multi-arch:
#
#   docker build --platform=linux/amd64 -t syntact:local .
#   docker run --rm -p 4111:4111 --env-file .env -v syntact-data:/app/data syntact:local
#   curl -s http://localhost:4111/api/agents   # -> 200 confirms entrypoint + healthcheck target

# ---- Builder stage: install full deps and produce the server bundle ----
FROM node:22.13-slim AS builder
WORKDIR /app

# Install dependencies first (leverages layer cache when only source changes).
# Full install incl. dev — `mastra build` (a devDependency) needs the toolchain.
COPY package.json package-lock.json ./
RUN npm ci

# Build the Mastra server: `mastra build` bundles src/mastra into .mastra/output/.
COPY . .
RUN npm run build

# ---- Runner stage: production deps + built bundle only ----
FROM node:22.13-slim AS runner
WORKDIR /app
ENV NODE_ENV=production

# Production dependencies only. `mastra` (the CLI) is a devDependency and is intentionally
# NOT installed — the built bundle at .mastra/output/index.mjs is self-launching via plain
# `node` (its own package.json declares `"start": "node ./index.mjs"`), which is exactly what
# `mastra start` runs. Every @mastra/* package the bundle externalizes (core, duckdb, libsql,
# editor, evals, loggers, memory, observability) is a runtime dependency, so --omit=dev keeps
# them — including the glibc-native duckdb/libsql prebuilds.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Carry over the built server bundle from the builder stage.
COPY --from=builder /app/.mastra/output ./.mastra/output

# Writable storage path for the local LibSQL/DuckDB state. The runtime writes `mastra.db`
# (+ WAL/SHM sidecars) relative to its working directory (LibSQLStore url: 'file:./mastra.db'
# in src/mastra/index.ts), so the container runs with /app/data as its CWD and a volume is
# mounted there — see docker-compose.yml and the storage/egress section of the deployment
# contract. Owned by the non-root `node` user so the server can write it.
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
WORKDIR /app/data

EXPOSE 4111

# Healthcheck / readiness probe: GET /api/agents on :4111 (same target the deployment contract
# names). Uses Node 22's global fetch — no curl/wget needed on the slim base.
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4111/api/agents').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Production entrypoint — the built bundle, referenced by absolute path so it resolves
# regardless of the /app/data working directory. Bundle-internal imports resolve relative to
# the module URL; bare @mastra/* imports resolve up-tree to /app/node_modules.
CMD ["node", "/app/.mastra/output/index.mjs"]
