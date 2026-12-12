# SECURITY AUDIT REPORT

## Executive Summary
- Application: food delivery platform (working name), P0 foundation: customer, courier and merchant apps, admin web shell, backend service and database.
- Stack: Flutter 3.50.2 / Dart 3.14.2 (Android and iOS) with supabase_flutter 2.18.4; NestJS 12 on Node 24; Supabase Postgres 17; Next.js 16.5.1 admin; GitHub Actions CI.
- Environment reviewed: the repository on branch `p0-foundations`, 9 Dec 2026. No hosted Supabase project exists yet; database checks ran on local Postgres 17 with a Supabase shim.
- Date: 9 Dec 2026.
- Overall status: 19 findings (1 High, 10 Medium, 8 Low). All are fixed except SEC-012 (Low), which is mitigated in the app and needs CAPTCHA turned on server-side. No Critical or High finding is open. Production use still depends on the manual actions below.
- Remaining manual checks: see "Manual actions before launch" and "Could Not Verify".

> Note: this is a code-level audit, not a penetration test. Infrastructure, cloud configuration, identity providers, DNS, CI/CD, monitoring, backups, and incident response were reviewed only where visible in the repository.

## Attack Surface
- Public endpoints: service `GET /health`. Supabase Auth (send and verify email code) with the publishable key. Database API as `anon`: read access to active stores only.
- Authenticated endpoints: service `GET /v1/me` (caller and roles). Database API as `authenticated`: reads under row-level security (own profile and roles, active stores, own store as staff, orders and jobs per policy). Clients cannot write any table directly.
- Admin endpoints: none yet. The admin is a static shell. Service routes for support and admin require a second factor (aal2).
- File uploads: none.
- Webhooks: none.
- Payments: none yet (Stripe arrives in P2 and P3).
- External services: Supabase Auth (tokens and key set), Supabase mail, GitHub Actions.
- Sensitive data stores: Postgres (profiles, roles, orders; the `private` schema is unreachable from clients); session tokens in the iOS Keychain and Android Keystore-backed storage.

## Findings

### [SEC-013] Apps signed users out at cold start once the access token had expired
- Severity: High
- Category: Session management / availability
- Component: `packages/auth/lib/src/auth_repository.dart`
- Evidence: `loadRoles` sent `currentSession.accessToken`. supabase_flutter restores a stored session without refreshing it, and refreshes later without waiting. A 401 from the service then called `signOut()`, which also revoked the session on the server.
- Risk: after an hour away (`jwt_expiry = 3600`), almost every user in all three apps would be signed out and need a new code each day. That would also eat into the email rate limit.
- Fix implemented: the token now comes from `getSession()`, which refreshes an expired one (`auth_repository.dart:160`). On a 401 the app refreshes once and asks again. The app never signs out on its own: the auth client removes the session itself only when the refresh token is invalid. Otherwise the screen offers a retry.
- Verification: `test/auth_repository_test.dart` covers the refresh and retry, a repeated 401 that keeps the session, an offline refresh reported as "network", and no session meaning no call to the service. A second independent review confirmed that this refresh cannot race the library's own startup refresh: both go through one de-duplicated refresh.
- Residual risk: none known.
- Manual action: none.

### [SEC-001] Client roles had default write, truncate and trigger grants; functions executable by everyone
- Severity: Medium
- Category: Broken access control (database)
- Component: `backend/supabase/migrations/20261209120000_least_privilege_and_signup.sql`
- Evidence: Supabase's default grants gave `anon` and `authenticated` every privilege on public tables. Postgres lets `public` execute new functions by default.
- Risk: any table whose row-level security policy was missed or wrong would be writable or truncatable from the apps.
- Fix implemented: all privileges are revoked on tables, sequences and functions (lines 14-16), including default privileges for later objects (lines 19-24). Only the reads the apps need are granted back. The stores policy is split: anyone sees active stores (line 42), and staff see their own store. A `service_api` role (line 67) can read roles only. A security-definer trigger (line 88, `search_path = ''`, not executable by clients) creates each new user's profile and customer role, so clients never insert roles.
- Verification: 26 database tests pass, applying the migrations from zero. They prove the following: no client write privileges; truncate refused; tables and functions created later stay closed; a new user gets a profile and the customer role; no self-granted role; `service_api` limited to reading roles.
- Residual risk: default privileges cover objects created by the migration role (`postgres`). Objects created as `supabase_admin` would still get Supabase's defaults.
- Manual action: on staging, run `\ddp` and check that nothing grants anon or authenticated by default.

### [SEC-002] Weak authentication settings
- Severity: Medium
- Category: Identification and authentication
- Component: `backend/supabase/config.toml`
- Evidence: the defaults allowed 6-character passwords, no email confirmation, a 1-hour code lifetime and no MFA.
- Risk: account takeover through weak passwords or long-lived codes. Staff accounts had no second factor available.
- Fix implemented: minimum password length 12 with mixed case and digits (lines 175-178). Email confirmation required (line 219). Secure password change. One email a minute per address. 6-digit codes that expire in 10 minutes. TOTP MFA enrolment and verification enabled (line 306).
- Verification: the TOML parses. The values were read back.
- Residual risk: `config.toml` only configures the local stack.
- Manual action: set the same values in each hosted project.

### [SEC-003] Android cloud backup on
- Severity: Medium
- Category: Insecure data storage
- Component: `apps/*/android/app/src/main/AndroidManifest.xml`, `res/xml/*.xml`
- Evidence: backup and device-transfer were allowed by default.
- Risk: app data, including the stored session, could be copied off the device into backups.
- Fix implemented: `allowBackup="false"`, `fullBackupContent="false"`, and data-extraction rules that exclude everything for both cloud backup and device transfer. A network security config allows system trust anchors only and no cleartext. The debug-only variant allows cleartext to the emulator's localhost. A missing `INTERNET` permission was also added: without it, release builds could not reach the network.
- Verification: the XML parses. The cleartext exception exists only in the `debug` source set.
- Residual risk: not exercised on a device yet.
- Manual action: during device QA, check that `adb backup` and device transfer exclude the app.

### [SEC-004] Service had no token check, security headers or rate limits
- Severity: Medium
- Category: Broken authentication / security misconfiguration
- Component: `backend/service/src`
- Evidence: every route was open, with framework default headers and no limits.
- Fix implemented:
  - A global guard that denies by default (`auth/auth.guard.ts`). It verifies Supabase tokens against the project key set and accepts ES256 and RS256 only, so HS256 and `none` are refused. It checks issuer, audience, expiry and a UUID subject.
  - Roles are read from the database on every request, so a revoked role stops working at once.
  - helmet headers and no `x-powered-by` (`bootstrap.ts:12`). 16 kb body limits (`bootstrap.ts:14-15`). 120 requests a minute per client (`app.module.ts:21`).
  - Errors return only a bare code. The service refuses to start when a setting is missing or unsafe.
- Verification: 25 e2e tests cover headers, 12 kinds of refused token, role revocation, MFA, hidden internals, malformed and oversized bodies, and the rate limit. 75 unit tests pass.
- Residual risk: none known for the endpoints that exist.
- Manual action: none.

### [SEC-010] Session tokens stored in plain shared preferences
- Severity: Medium
- Category: Insecure data storage
- Component: `packages/auth/lib/src/secure_session_storage.dart`
- Evidence: supabase_flutter's default session store is SharedPreferences, which is unencrypted.
- Risk: a rooted device, a backup or a device-transfer tool could read the refresh token and take over the session.
- Fix implemented: the session and the sign-in verifier live in the iOS Keychain (this device only, readable after first unlock, never synced) and in Android Keystore-backed encrypted storage (line 31).
- Verification: tests confirm the session is written to and removed from secure storage, and that it never syncs.
- Residual risk: none known.
- Manual action: none.

### [SEC-014] A key-set outage looked like an invalid token
- Severity: Medium
- Category: Mishandling of exceptional conditions
- Component: `backend/service/src/auth/token-verifier.ts`
- Evidence: `catch {}` turned every failure, including a timeout or a failed fetch of the key set, into a 401.
- Risk: while Supabase's key endpoint was slow, every app would treat its session as rejected.
- Fix implemented: only token faults (expired, bad signature, bad claims, disallowed algorithm, no matching key, malformed) give a 401 (line 62). Anything else is a 500, which the app retries.
- Verification: a new e2e test shows a failed key fetch returns 500 `{code: internal}` without detail. All 12 refused-token cases still return 401. The second review found that no client input can force the 500 path.
- Residual risk: none known.
- Manual action: none.

### [SEC-015] Staff roles reached handlers before the second factor
- Severity: Medium
- Category: Broken access control
- Component: `backend/service/src/auth/auth.guard.ts`
- Evidence: the MFA check ran only when every role that opened a route was a staff role. Meanwhile `request.caller.roles` always included support and admin.
- Risk: every account also holds `customer`. So on a route opened by `customer` or `support`, a support session without MFA would pass, and a handler checking `support` would widen access.
- Fix implemented: before aal2, staff roles are removed from the caller's roles (line 82). `mfa_required` is returned only when a staff role is what would open the route (line 96). The contract notes that `/v1/me` lists staff roles only at aal2.
- Verification: new e2e tests: at aal1 a handler sees only `merchant_owner`, and at aal2 also `support`; `customer` plus `support` at aal1 gets `mfa_required`.
- Residual risk: none known.
- Manual action: none.

### [SEC-016] Behind a proxy, all clients shared one rate-limit bucket
- Severity: Medium
- Category: Availability / abuse protection
- Component: `backend/service/src/config.ts`
- Evidence: `TRUST_PROXY_HOPS` defaulted to 0. Behind a load balancer, every request then comes from the proxy's address.
- Risk: one client sending 120 requests a minute would lock every user out.
- Fix implemented: `TRUST_PROXY_HOPS` is required, with no default (lines 37-38).
- Verification: config tests pass. The built service refuses to start without it ("TRUST_PROXY_HOPS is not set").
- Residual risk: a wrong value is still possible. Too high lets clients choose their own address.
- Manual action: set it to the number of proxies in front of the service (0 if clients connect directly).

### [SEC-017] Connection poolers would refuse the database timeout setting
- Severity: Medium
- Category: Availability
- Component: `backend/service/src/main.ts`
- Evidence: `statement_timeout` in the pool options is sent as a connection parameter, which PgBouncer-style poolers reject. Every request would fail.
- Fix implemented: replaced with the client-side `query_timeout` (line 21). The server-side timeout moves to the login role.
- Verification: build and tests pass.
- Residual risk: none once the role setting is applied.
- Manual action: `alter role <login role> set statement_timeout = '5s';`

### [SEC-018] Sign-in emails could arrive with no code
- Severity: Medium
- Category: Authentication (availability)
- Component: `backend/supabase/config.toml`, `backend/supabase/templates/sign_in_code.html`
- Evidence: sign-in is by code only, and the apps do not open links. Supabase's hosted default emails contain only a link.
- Risk: no one could sign in. A link opened in a browser would also use up the code.
- Fix implemented: one English and Spanish template carries the code and no link. It is used for both the magic-link and the signup-confirmation email (line 242 onward).
- Verification: the TOML parses. `{{ .Token }}` and the template path were checked against the Supabase CLI's conventions by a second reviewer.
- Residual risk: not sent through a real mail server yet.
- Manual action: paste the template into the hosted project's "Magic Link" and "Confirm signup" emails, and keep the code length at 6.

### [SEC-005] Release builds signed with the debug key
- Severity: Low
- Category: Security misconfiguration (mobile)
- Component: `apps/*/android/app/build.gradle.kts`
- Fix implemented: release builds are signed from `key.properties`, which is gitignored (line 19). Without it, the build falls back to the debug key and logs a warning. Google Play rejects those uploads.
- Verification: the file was reviewed. Gradle could not run in this sandbox.
- Manual action: create an upload keystore and `android/key.properties` for each app, and enrol in Play App Signing.

### [SEC-006] Release builds not obfuscated
- Severity: Low
- Category: Resilience (reverse engineering)
- Component: `.github/workflows/ci.yml:114-118`, `.github/workflows/ios.yml:29-33`
- Fix implemented: `--obfuscate --split-debug-info` on Android and iOS release builds. The symbol files are kept as CI artifacts for 90 days.
- Verification: the YAML parses. The flags run on the next CI build.
- Manual action: upload the symbol files to the crash reporter once it is wired up.

### [SEC-007] CI actions pinned to movable tags
- Severity: Low
- Category: Software supply chain
- Component: `.github/workflows/*.yml`
- Fix implemented: all six actions are pinned to full commit SHAs, with the tag in a comment.
- Verification: the SHAs were resolved with `git ls-remote` and re-confirmed against upstream by a second reviewer.
- Manual action: update the pins deliberately, for example with Dependabot.

### [SEC-008] Admin had no Content-Security-Policy
- Severity: Low
- Category: Security misconfiguration (web)
- Component: `apps/admin/next.config.ts:24-30`
- Fix implemented: the CSP limits every resource to the site itself and forbids plugins and framing. It allows inline scripts because the statically rendered shell cannot carry a per-request nonce, and allows eval only in development. Also added: Permissions-Policy (camera, microphone, location, payment and USB off) and Cross-Origin-Opener-Policy.
- Verification: the production build was served locally and opened in Brave. The headers were present, the console showed no messages and all 8 requests returned 200.
- Residual risk: `'unsafe-inline'` scripts.
- Manual action: add the Supabase and API origins to `connect-src` once the admin calls them.

### [SEC-009] minimatch advisory GHSA-3924-r96c-gp9w
- Severity: Low
- Category: Vulnerable dependency (lint tooling only)
- Component: `pnpm-workspace.yaml`
- Fix implemented: an override to `minimatch >=11.0.10` until eslint ships the fix.
- Verification: `pnpm audit` found no vulnerabilities (it found 1 low before). `pnpm audit --prod` also found none.
- Manual action: remove the override once eslint pulls a fixed minimatch.

### [SEC-011] Nothing stopped a secret key from shipping in an app
- Severity: Low
- Category: Secrets management
- Component: `packages/auth/lib/src/auth_config.dart:84-93`
- Fix implemented: the app refuses to start with an `sb_secret_` key or a legacy JWT key whose role is not `anon`. Server URLs must be plain https origins.
- Verification: `auth_config_test.dart`. Its secret-looking value is a placeholder.
- Manual action: give the apps only the publishable key.

### [SEC-012] Sign-in could reveal which emails have accounts
- Severity: Low
- Category: User enumeration
- Component: `auth_repository.dart:125`, `sign_in_cubit.dart:77`
- Fix implemented: in the courier and merchant apps, an unknown email gets the same "code sent" screen as a known one. Within 60 seconds, an address that was just sent a code is not sent another. Sending again would be refused only for existing accounts, which would give the answer away.
- Verification: unit tests cover both behaviours.
- Residual risk: the Supabase Auth API itself still answers differently for unknown emails, and the 60-second guard resets when the app restarts.
- Manual action: turn on CAPTCHA (hCaptcha or Turnstile) in Supabase Auth. The apps must first be changed to send the CAPTCHA token; turning it on without that blocks every sign-in.

### [SEC-019] On iOS the session survived deleting the app
- Severity: Low
- Category: Session management
- Component: `packages/auth/lib/src/secure_session_storage.dart:19`
- Evidence: Keychain items outlive the app, so a reinstall brought back the previous session. This matters on a shared courier phone or store tablet.
- Fix implemented: on the first launch of an install, the app deletes what an earlier install left. The marker sits in shared preferences, which uninstalling removes. The second review noted that a keychain error here could stop the app launching, so the cleanup now fails open.
- Verification: a unit test checks that the old session is deleted once and a new session is kept.
- Residual risk: on devices upgraded from a build without the marker, users are signed out once (pre-release only).
- Manual action: none.

## Verification
- Build:
  - Service: `nest build`, exit 0.
  - Admin: `next build`, exit 0.
  - Flutter: `flutter build bundle --release` (release compile of the Dart code and assets) for the three apps, exit 0.
  - Android app bundles and iOS were not built here (see Could Not Verify).
- Tests, all passing:
  - Flutter, 149 tests: core 7, domain 4, platform_kit 7, design_system 41, auth 48, preview 19, customer 7, courier 8, merchant 8.
  - Service: 75 unit, 25 e2e.
  - Database: 26 tests (migrations from zero on Postgres 17).
- Dependency audit: `pnpm audit` and `pnpm audit --prod` found no vulnerabilities. `flutter pub get` reported no advisories and no discontinued or retracted packages.
- Static and security checks:
  - Format and `dart analyze --fatal-infos`: clean.
  - Service: oxlint with type information and `tsc`: clean.
  - Admin: eslint and `tsc`: clean.
  - Secret scan of the working tree: no real secrets; one placeholder in a test.
  - SonarQube: not set up on this machine (no `sonar` CLI).
- Re-scan: an independent security reviewer read all the changed code and found SEC-013 to SEC-019. After the fixes, a second targeted review confirmed each fix closed its finding, except SEC-012 (partly), and found one new Low issue (SEC-019's launch risk), which is now fixed.
- Production configuration review: `config.toml`, Android manifests, network security and backup rules, Gradle signing, CI workflows and admin headers.

## Production Checklist
- [x] Secrets protected (none in the repository; apps refuse secret keys; `key.properties` and the local signing key are gitignored)
- [x] Authorization verified (service guard and row-level security, both tested)
- [x] Rate limits configured (service per client; Supabase Auth email and code limits)
- [x] Input schemas enforced (no endpoint accepts input yet; bodies capped at 16 kb; malformed JSON refused)
- [ ] Uploads isolated (no uploads yet)
- [x] Errors sanitized
- [x] Dependencies audited
- [ ] Webhooks verified (no webhooks yet)
- [ ] Payment/business logic protected (no payments yet; P2 and P3)
- [ ] Monitoring/logging reviewed (crash reporting and Sentry not wired up yet)
- [ ] Backup/recovery reviewed (no hosted database yet)
- [ ] Manual security review completed

## Manual actions before launch
1. Create the Supabase projects (dev, staging, prod) and apply the migrations through CI.
2. Use asymmetric signing keys. Check that `<SUPABASE_URL>/auth/v1/.well-known/jwks.json` lists an EC or RSA key: the service refuses HS256 tokens. Locally, run `supabase gen signing-key` into `backend/supabase/signing_keys.json` (gitignored) and set `signing_keys_path`.
3. Match each hosted project to `config.toml`: password rules, confirmations, 6-digit codes with a 10-minute expiry, TOTP MFA, and the sign-in email template (SEC-018). Set up custom SMTP: Supabase's built-in mailer is for testing only.
4. Create the service's login role and use it in `DATABASE_URL`. Never use `postgres` or `service_role`:
   `create role <login> login password '<from the secret manager>' in role service_api;`
   `alter role <login> set statement_timeout = '5s';`
5. Service settings: `SUPABASE_URL`, `DATABASE_URL`, `TRUST_PROXY_HOPS`, and optionally `PORT`.
6. App builds: pass `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `API_URL` with `--dart-define`. Use the publishable key only.
7. Android: an upload keystore and `android/key.properties` for each app.
8. Plan CAPTCHA support in the apps, then turn it on in Supabase Auth (SEC-012).
9. Run `\ddp` on staging (SEC-001).

## Could Not Verify
- A live Supabase stack (no Docker on this machine and no hosted project). Grants and policies were tested on plain Postgres 17 with a shim and a single owner role. Auth settings, email templates, signing keys and Auth rate limits were not exercised against real Supabase Auth.
- Android release builds through Gradle. Gradle cannot run inside this machine's sandbox; CI builds them.
- iOS builds and Keychain behaviour. These need a Mac; the nightly CI workflow builds unsigned.
- On-device behaviour: sign-in end to end, backup exclusion, the network security config, obfuscated stack traces.
- Hosted Supabase default privileges for objects created as `supabase_admin`.
- Residual risks accepted for now:
  - no certificate pinning;
  - no root or jailbreak detection;
  - email enumeration through the Auth API until CAPTCHA is on;
  - `'unsafe-inline'` scripts in the admin CSP.
