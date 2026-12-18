#!/bin/sh
set -eu

if [ -z "${ADMIN_USER:-}" ] || [ -z "${ADMIN_PASSWORD:-}" ]; then
  echo "ADMIN_USER and ADMIN_PASSWORD must be set" >&2
  exit 1
fi

mkdir -p "$(dirname "${ROUTES_FILE:-/data/routes.json}")"
chown -R node:node /data
exec gosu node node /app/.output/server/index.mjs
