#!/usr/bin/env bash
# Runs the database tests against a throwaway Postgres 17 with PostGIS: the
# same image CI uses, in Docker. CI runs it as a service container instead.
set -euo pipefail

cd "$(dirname "$0")/.."

IMAGE='postgis/postgis:17-3.7@sha256:d13c1e99e114865fa4194129f5f0631abb192eba184d697b1da5277b287831e6'
PORT="${PGTEST_PORT:-54329}"
NAME="delivery-db-test-$$"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is needed for the database tests (PostGIS). Install Docker Desktop." >&2
  exit 1
fi

cleanup() {
  docker rm -f "$NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

docker run -d --rm --name "$NAME" -e POSTGRES_PASSWORD=postgres \
  -p "127.0.0.1:$PORT:5432" "$IMAGE" >/dev/null

for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -U postgres -h localhost >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

DATABASE_URL="postgres://postgres:postgres@localhost:$PORT/postgres" \
  pnpm exec vitest run --config ./vitest.config.db.ts "$@"
