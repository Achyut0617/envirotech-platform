#!/usr/bin/env bash
# Zero-downtime deploy on the VM. Called by GitHub Actions after CI passes, or by hand:
#   IMAGE_TAG=<git sha or latest> ./deploy/vm/deploy.sh
#
# How it avoids downtime:
#   1. pulls the new images
#   2. starts NEW API containers next to the old ones and waits until they are healthy
#   3. stops the OLD ones gracefully (they finish in-flight requests; nginx retries elsewhere)
#   4. recreates nginx last (about 1 second) only if its image changed
# Database migrations run when the new API starts; keep them backward compatible
# (add columns/tables first, remove old ones in a later release).
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a

TAG="${IMAGE_TAG:-latest}"
: "${IMAGE_PREFIX:?Set IMAGE_PREFIX in .env, e.g. ghcr.io/<owner>/envirotech-platform}"
export API_IMAGE="$IMAGE_PREFIX-api:$TAG"
export WEB_IMAGE="$IMAGE_PREFIX-web:$TAG"
REPLICAS="${API_REPLICAS:-2}"
COMPOSE="docker compose -f docker-compose.yml -f docker-compose.prod.yml"

echo "==> Pulling $TAG"
$COMPOSE pull api web

$COMPOSE up -d --no-recreate db certbot backup

OLD=$(docker ps -q --filter "label=com.docker.compose.service=api" --filter "label=com.docker.compose.project=envirotech")

echo "==> Starting $REPLICAS new API container(s)"
$COMPOSE up -d --no-deps --no-recreate --scale api=$(( $(echo "$OLD" | grep -c . || true) + REPLICAS )) api

echo "==> Waiting for the new containers to become healthy"
for _ in $(seq 1 60); do
  NEW=$(docker ps -q --filter "label=com.docker.compose.service=api" --filter "label=com.docker.compose.project=envirotech" | grep -vxF -f <(echo "$OLD") || true)
  HEALTHY=0
  for c in $NEW; do [ "$(docker inspect -f '{{.State.Health.Status}}' "$c")" = healthy ] && HEALTHY=$((HEALTHY + 1)); done
  [ "$HEALTHY" -ge "$REPLICAS" ] && break
  sleep 3
done
if [ "${HEALTHY:-0}" -lt "$REPLICAS" ]; then
  echo "!! New API containers did not become healthy. Rolling back (old containers keep serving)."
  for c in $NEW; do docker rm -f "$c" >/dev/null; done
  exit 1
fi

if [ -n "$OLD" ]; then
  echo "==> Stopping old API containers gracefully"
  sleep 12 # let nginx's DNS (valid=10s) learn the new addresses first
  docker stop -t 20 $OLD >/dev/null && docker rm $OLD >/dev/null
fi

echo "==> Updating nginx"
$COMPOSE up -d --no-deps web

docker image prune -f >/dev/null
echo "==> Deployed $TAG"
$COMPOSE ps
