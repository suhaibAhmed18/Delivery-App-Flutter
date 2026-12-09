# Delivery platform

A US delivery marketplace: customer, courier and merchant apps in Flutter, a
Next.js back office, and a NestJS service on Supabase Postgres.

## Layout

| Path | What |
| :--- | :--- |
| `apps/customer`, `apps/courier`, `apps/merchant` | Flutter apps, flavors `dev`, `staging`, `prod` |
| `apps/admin` | Next.js back office |
| `packages/core` | Pure Dart: money in integer cents, `Result` and `Failure` |
| `packages/domain` | Order and delivery vocabulary, checked against the API contract |
| `packages/platform_kit` | Build flavors (later: push, flags, crash reporting) |
| `backend/contracts/openapi.yaml` | The API contract shared by service and apps |
| `backend/service` | NestJS service: order and delivery-job state machines, ledger, rules engine |
| `backend/supabase` | Supabase config and SQL migrations |

## Prerequisites

- [FVM](https://fvm.app) with the Flutter version pinned in `.fvmrc`: `fvm install`.
  Melos reads the SDK from `.fvm/flutter_sdk`, which `fvm use` creates as a
  symlink. On Windows that needs Developer Mode; otherwise set
  `MELOS_SDK_PATH` to the FVM version folder.
- Node 24 and pnpm 11 (`corepack enable`)
- Postgres 17 or later on `PATH`, for the database tests
- iOS builds need a Mac with Xcode

## Common commands

```sh
pnpm install                       # service and admin
fvm flutter pub get                # all Dart packages and apps (one workspace)

# Service
cd backend/service
pnpm test                          # unit tests
pnpm test:e2e                      # HTTP tests
bash scripts/test-db-local.sh      # database tests on a throwaway Postgres
pnpm build

# Admin
cd apps/admin && pnpm dev

# Flutter
fvm dart analyze --fatal-infos
cd packages/core && fvm dart test
cd apps/customer && fvm flutter run --flavor dev
```

CI runs all of the above on every pull request (`.github/workflows/ci.yml`).
iOS compiles nightly on macOS (`.github/workflows/ios.yml`).
