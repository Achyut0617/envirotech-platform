# syntax=docker/dockerfile:1.7
# Builds the web app, then serves it with nginx, which also load-balances /api to the API replicas.
# Build from the repo root:  docker build -f apps/web/Dockerfile .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci -w apps/web --include-workspace-root=false --ignore-scripts
COPY apps/web apps/web
ARG VITE_API_URL=/api
ARG VITE_APP_NAME="Envirotech Platform"
ENV VITE_API_URL=$VITE_API_URL VITE_APP_NAME=$VITE_APP_NAME
RUN npm run build -w apps/web

# nginx >= 1.27.3 is required for `resolve` in upstream blocks (dynamic API replicas).
FROM nginx:1.28-alpine AS runtime
# Defaults; override with container environment variables.
ENV API_UPSTREAM=api:4000 \
    DNS_RESOLVER=127.0.0.11 \
    SERVER_NAME=_ \
    NGINX_MAX_UPLOAD=26m
COPY deploy/nginx/templates/ /etc/nginx/templates/
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
RUN find /usr/share/nginx/html -name '*.map' -delete
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1/nginx-health || exit 1
