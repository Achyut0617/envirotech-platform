#!/bin/sh
set -e

# Migrations and seeding are idempotent. With several replicas starting together, Prisma's
# migration lock lets only one apply changes; the others wait and then find nothing to do.
if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  echo "applying database migrations..."
  node node_modules/prisma/build/index.js migrate deploy
fi

if [ "${RUN_SEED:-true}" = "true" ]; then
  node dist/seed.js
fi

exec "$@"
