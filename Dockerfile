# ForgeOps container image.
# NOTE: written but not built during development (no Docker daemon was available). See docs/DEPLOYMENT.md.

FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV BUILD_STANDALONE=1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build

FROM node:22-bookworm-slim AS run
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0 FORGEOPS_DATA_DIR=/app/data
RUN groupadd --system forgeops && useradd --system --gid forgeops --home-dir /app forgeops \
    && mkdir -p /app/data && chown forgeops:forgeops /app/data
COPY --from=build --chown=forgeops:forgeops /app/.next/standalone ./
COPY --from=build --chown=forgeops:forgeops /app/.next/static ./.next/static
# Migrations are read from disk at start-up, so they must ship with the server.
COPY --from=build --chown=forgeops:forgeops /app/drizzle ./drizzle
USER forgeops
VOLUME ["/app/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "server.js"]
