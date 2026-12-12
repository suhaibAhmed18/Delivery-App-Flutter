# Greenhouse Partner (desktop)

The restaurant panel and the operations panel as an installed app for Windows and macOS. It is a secure Electron window around the website in `apps/admin`, not a second copy of the panels, so new panel pages appear in the app as soon as the website serves them. Sign-in sends admins and support staff to `/admin` and everyone else to `/restaurant`, as on the website.

"Greenhouse" is the placeholder brand. The name, `appId` (`com.greenhouse.partner`) and icon change with it.

## Develop

Needs Node 24 and pnpm 11, and the website running (`pnpm --filter @delivery/admin dev`, port 3001).

```sh
pnpm install
pnpm --filter @delivery/desktop exec install-electron   # downloads Electron once (about 110 MB)
pnpm --filter @delivery/desktop start                    # builds dist/ and opens the app
```

Checks: `pnpm --filter @delivery/desktop lint`, `typecheck` and `test`.

## Point it at a website

The website's address is fixed when the app is built, from `SITE_URL` (default `http://127.0.0.1:3001`). It must be https, except on this computer (`localhost`, `127.0.0.1`, `[::1]`), and only the address, with no path. The build refuses anything else, and the app checks it again at startup.

```powershell
$env:SITE_URL = "https://partners.example.com"
pnpm --filter @delivery/desktop dist:win
```

## Build installers

| Platform | Command | Output in `release/` |
| --- | --- | --- |
| Windows (on Windows) | `pnpm dist:win` | `Greenhouse-Partner-Setup-<version>.exe` (NSIS, installs for the current user, no admin rights) |
| macOS (on a Mac) | `pnpm dist:mac` | `Greenhouse-Partner-<version>.dmg` (Apple silicon and Intel in one app), plus a zip for updates |

`pnpm dist:dir` makes an unpacked app for a quick test. macOS builds must run on a Mac.

## Signing (the client must provide these)

Local test builds are unsigned: Windows SmartScreen warns about them, and macOS refuses to open them. A release needs:

**Windows: a code-signing certificate** for the publishing company (OV or EV). Since June 2023 certificate authorities issue these keys only on a hardware token or in a cloud key store, not as a `.pfx` file. Microsoft's Trusted Signing service (Azure) is an alternative. Give the build one of:

- `WIN_CERTIFICATE_SHA1`: the thumbprint of a certificate installed on the build machine (token or cloud key store), or
- `CSC_LINK` (path or base64 of a `.pfx`) and `CSC_KEY_PASSWORD`, where a `.pfx` is still available, or
- for Trusted Signing, `win.azureSignOptions` in `electron-builder.config.cjs` with the account's endpoint, account name and certificate profile, plus `AZURE_TENANT_ID`, `AZURE_CLIENT_ID` and `AZURE_CLIENT_SECRET`.

**macOS: an Apple Developer Program membership** for the company, with:

- a **Developer ID Application** certificate in the build Mac's login keychain (or `CSC_LINK` and `CSC_KEY_PASSWORD` for an exported `.p12`), and
- an **App Store Connect API key** for notarization: `APPLE_API_KEY` (path to the `.p8` file), `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`.

The build signs, notarizes and staples when these are present. Keep them in the build machine's environment or CI secrets, never in the repository.

## Automatic updates

electron-updater is built in but off. To turn it on, host the release files (`latest.yml` with the installer on Windows, `latest-mac.yml` with the zip and dmg on macOS) at an https address and build with:

```powershell
$env:UPDATE_FEED_URL = "https://downloads.example.com/partner/"
```

The app then checks at startup and every six hours, downloads in the background and installs on quit. Updates are verified against the code signature, so turn them on only for signed builds.

## What the app allows

The rules are in `src/policy.ts`, with unit tests in `src/policy.test.ts`.

- **The window shows only the website and Stripe Checkout** (`https://checkout.stripe.com`, for the activation fee; Stripe returns to `/restaurant/paid`). Other https, `mailto:` and `tel:` links open in the system's browser, mail or phone app. Everything else (`file:`, `javascript:`, other schemes, plain http) is refused. `window.open` and `target="_blank"` never open a second app window.
- **Permissions:** only notifications, and only from the website. Camera, microphone, location, clipboard reading, USB and the rest are refused.
- **The page has no Node.js and no preload script:** context isolation, the sandbox and `webviewTag: false` are on, and DevTools is off in installed builds.
- **Electron fuses:** no `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` or `--inspect`; cookies encrypted with the OS key store; the app loads only its own `app.asar`, checked against a hash in the executable.
- **Single instance:** opening the app again brings the open window forward.
- **Offline screen:** when the website can't be reached, a page inside the app (`static/offline.html`, served over `app://shell/`) offers Try again.
- **Background:** the panel keeps full speed while minimized (`backgroundThrottling: false`), so new-order checks and sounds aren't delayed.

The session persists between launches like a browser profile, so people stay signed in. On Windows, uninstalling removes it.
