# syntax=docker/dockerfile:1.7
# All-in-one image: the API also serves the built web app from the same address.
# Used for single-container hosts (Render, Railway, Fly, Koyeb...). Same-origin means
# sign-in cookies are first-party everywhere (Safari / iOS included).
# For the nginx + multi-replica setup, see docker-compose.yml (apps/api + apps/web images).

FROM node:22-alpine AS web
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w apps/web --include-workspace-root=false --ignore-scripts
COPY apps/web apps/web
ENV VITE_API_URL=/api
RUN npm run build -w apps/web && find apps/web/dist -name '*.map' -delete

FROM node:22-alpine AS api
WORKDIR /app
RUN apk add --no-cache openssl
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/api/prisma apps/api/prisma
RUN npm ci -w apps/api --include-workspace-root=false --ignore-scripts
COPY apps/api apps/api
RUN cd apps/api && npx prisma generate && npx tsc -p tsconfig.build.json
RUN npm prune --omit=dev -w apps/api

FROM node:22-alpine
RUN apk add --no-cache openssl tini
ENV NODE_ENV=production PORT=4000 WEB_DIR=/app/web
WORKDIR /app
COPY --from=api --chown=node:node /app/node_modules ./node_modules
COPY --from=api --chown=node:node /app/apps/api/package.json ./package.json
COPY --from=api --chown=node:node /app/apps/api/dist ./dist
COPY --from=api --chown=node:node /app/apps/api/prisma ./prisma
COPY --from=web --chown=node:node /app/apps/web/dist ./web
COPY --chown=node:node apps/api/docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x docker-entrypoint.sh && mkdir -p /app/uploads && chown node:node /app/uploads
USER node
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=30s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/api/health || exit 1
ENTRYPOINT ["/sbin/tini", "--", "./docker-entrypoint.sh"]
CMD ["node", "dist/server.js"]
