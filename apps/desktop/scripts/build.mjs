// Builds dist/: the main process as one file, the offline screen with the
// website's color tokens and fonts, and app-config.json with the website's
// address. Settings come from the environment at build time:
//   SITE_URL         the website (default http://127.0.0.1:3001); https
//                    unless it is this computer
//   UPDATE_FEED_URL  the release feed for automatic updates; unset = off
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

import { DEFAULT_SITE_URL, parseSiteOrigin, parseUpdateFeed } from "../src/config.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const website = path.resolve(root, "../admin/src");
const dist = path.join(root, "dist");
const staticOut = path.join(dist, "static");

const config = {
  siteOrigin: parseSiteOrigin(process.env.SITE_URL || DEFAULT_SITE_URL),
  updateFeed: parseUpdateFeed(process.env.UPDATE_FEED_URL),
};

rmSync(dist, { recursive: true, force: true });
mkdirSync(path.join(staticOut, "fonts"), { recursive: true });

await build({
  entryPoints: [path.join(root, "src/main.ts")],
  outfile: path.join(dist, "main.cjs"),
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron"],
  logLevel: "warning",
});

for (const file of ["offline.html", "offline.css", "offline.js"]) {
  copyFileSync(path.join(root, "static", file), path.join(staticOut, file));
}
// The website's Greenhouse tokens and fonts, so the offline screen matches it.
copyFileSync(path.join(website, "app/tokens.css"), path.join(staticOut, "tokens.css"));
for (const file of ["Manrope-Variable.woff2", "BricolageGrotesque-Variable.woff2", "OFL-Manrope.txt", "OFL-BricolageGrotesque.txt"]) {
  copyFileSync(path.join(website, "fonts", file), path.join(staticOut, "fonts", file));
}

writeFileSync(path.join(dist, "app-config.json"), `${JSON.stringify(config, null, 2)}\n`);
console.log(`Built dist/ for ${config.siteOrigin}; automatic updates ${config.updateFeed ? `from ${config.updateFeed}` : "off"}.`);
