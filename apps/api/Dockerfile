# syntax=docker/dockerfile:1.7
# Multi-stage build: small final image, no dev tools, runs as a non-root user.
# Build from the repo root:  docker build -f apps/api/Dockerfile .

FROM node:26-alpine AS deps
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
RUN npm ci -w apps/api --include-workspace-root=false --ignore-scripts

FROM deps AS build
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate && npx tsc -p tsconfig.build.json
# Keep only production dependencies (prisma CLI is one: it runs migrations at start-up).
RUN npm prune --omit=dev -w apps/api

FROM node:26-alpine AS runtime
RUN apk add --no-cache openssl tini
ENV NODE_ENV=production PORT=4000
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/apps/api/package.json ./package.json
COPY --from=build --chown=node:node /app/apps/api/dist ./dist
COPY --from=build --chown=node:node /app/apps/api/prisma ./prisma
COPY --from=build --chown=node:node /app/apps/api/scripts ./scripts
COPY --chown=node:node apps/api/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh && mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://127.0.0.1:4000/api/health || exit 1
# tini forwards SIGTERM so the API can finish in-flight requests before exiting.
ENTRYPOINT ["/sbin/tini", "--", "./docker-entrypoint.sh"]
CMD ["node", "dist/server.js"]
