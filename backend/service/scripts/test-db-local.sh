#!/usr/bin/env bash
# Runs the database tests against a throwaway local Postgres cluster.
# Needs initdb, pg_ctl and postgres (17 or later) on PATH. CI uses a
# Postgres service container instead.
set -euo pipefail

cd "$(dirname "$0")/.."

PORT="${PGTEST_PORT:-54329}"
WORK="$(mktemp -d)"

cleanup() {
  pg_ctl -D "$WORK/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

initdb -D "$WORK/data" -U postgres --auth=trust --encoding=UTF8 --no-locale >/dev/null
pg_ctl -D "$WORK/data" -o "-p $PORT -c listen_addresses=localhost" -l "$WORK/postgres.log" -w start >/dev/null

DATABASE_URL="postgres://postgres@localhost:$PORT/postgres" \
  pnpm exec vitest run --config ./vitest.config.db.ts "$@"
