// Packaging for Windows (NSIS installer) and macOS (dmg). See README.md for
// signing, notarization and the release feed. Run through the dist:* scripts,
// which build dist/ first.
const { readFileSync } = require("node:fs");
const path = require("node:path");

// Written by scripts/build.mjs from SITE_URL and UPDATE_FEED_URL.
const appConfig = JSON.parse(readFileSync(path.join(__dirname, "dist", "app-config.json"), "utf8"));

/** @type {import("electron-builder").Configuration} */
module.exports = {
  appId: "com.greenhouse.partner",
  productName: "Greenhouse Partner",
  // The Windows install folder and updater cache are named after the package
  // name, so the scoped workspace name is replaced in the packaged app.
  extraMetadata: { name: "greenhouse-partner" },
  copyright: "Copyright © 2026 Greenhouse",
  directories: { output: "release", buildResources: "resources" },
  files: ["dist/**/*", "package.json"],
  asar: true,

  // Electron's build-time switches. Node can't be started through the app
  // (ELECTRON_RUN_AS_NODE, NODE_OPTIONS, --inspect), cookies are encrypted on
  // disk with the OS key store, and the app runs only its own app.asar,
  // checked against the hash built into the executable.
  electronFuses: {
    runAsNode: false,
    enableCookieEncryption: true,
    enableNodeOptionsEnvironmentVariable: false,
    enableNodeCliInspectArguments: false,
    enableEmbeddedAsarIntegrityValidation: true,
    onlyLoadAppFromAsar: true,
    loadBrowserProcessSpecificV8Snapshot: false,
    grantFileProtocolExtraPrivileges: false,
  },

  win: {
    target: [{ target: "nsis", arch: ["x64"] }],
    icon: "resources/icon.ico",
    // Signing: set CSC_LINK and CSC_KEY_PASSWORD for a .pfx certificate, or
    // WIN_CERTIFICATE_SHA1 for one on a hardware token or in a cloud key
    // store. With neither, the build is unsigned (local testing only).
    ...(process.env.WIN_CERTIFICATE_SHA1
      ? { signtoolOptions: { certificateSha1: process.env.WIN_CERTIFICATE_SHA1, signingHashAlgorithms: ["sha256"] } }
      : {}),
  },
  nsis: {
    oneClick: true,
    perMachine: false,
    createDesktopShortcut: true,
    shortcutName: "Greenhouse Partner",
    // A shared restaurant computer keeps no signed-in session after uninstall.
    deleteAppDataOnUninstall: true,
    artifactName: "Greenhouse-Partner-Setup-${version}.${ext}",
  },

  mac: {
    // The zip is what electron-updater installs on macOS.
    target: [
      { target: "dmg", arch: ["universal"] },
      { target: "zip", arch: ["universal"] },
    ],
    category: "public.app-category.business",
    icon: "resources/icon.icns",
    // Signed with the Developer ID found in the keychain (or CSC_LINK), and
    // notarized when APPLE_API_KEY, APPLE_API_KEY_ID and APPLE_API_ISSUER are
    // set. electron-builder's default entitlements are used.
    hardenedRuntime: true,
    artifactName: "Greenhouse-Partner-${version}-mac.${ext}",
  },
  dmg: { artifactName: "Greenhouse-Partner-${version}.${ext}" },

  // Automatic updates are off (no app-update.yml) until a release feed exists.
  publish: appConfig.updateFeed ? [{ provider: "generic", url: appConfig.updateFeed }] : null,
};
