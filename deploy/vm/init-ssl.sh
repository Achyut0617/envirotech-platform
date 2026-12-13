#!/usr/bin/env bash
# Gets the first free Let's Encrypt certificate for $DOMAIN. Run once, before the first deploy.
# Renewals then happen automatically (certbot container + nginx reload every 6 hours).
set -euo pipefail
cd "$(dirname "$0")/../.."
set -a; . ./.env; set +a

: "${DOMAIN:?Set DOMAIN in .env}"
: "${LETSENCRYPT_EMAIL:?Set LETSENCRYPT_EMAIL in .env}"

if [ -f "deploy/certbot/conf/live/$DOMAIN/fullchain.pem" ]; then
  echo "Certificate for $DOMAIN already exists."
  exit 0
fi

mkdir -p deploy/certbot/conf deploy/certbot/www
# Port 80 must be free: stop nginx if it is running.
docker compose -f docker-compose.yml -f docker-compose.prod.yml stop web 2>/dev/null || true

docker run --rm -p 80:80 \
  -v "$PWD/deploy/certbot/conf:/etc/letsencrypt" \
  -v "$PWD/deploy/certbot/www:/var/www/certbot" \
  certbot/certbot certonly --standalone --non-interactive --agree-tos \
  -m "$LETSENCRYPT_EMAIL" -d "$DOMAIN"

echo "Certificate ready for $DOMAIN."
