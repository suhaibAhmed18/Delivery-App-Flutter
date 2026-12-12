/**
 * The website the app opens, fixed when the app is built (see README). Pure
 * functions, so the build script and the app check it the same way.
 */

/** Where the app looks when no SITE_URL was given at build time. */
export const DEFAULT_SITE_URL = "http://127.0.0.1:3001";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** True for this computer's own addresses, the only ones that may use http. */
export function isLoopbackHost(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/**
 * The website's origin, such as "https://partners.example.com". Throws with a
 * plain reason when the URL is not just an origin, or uses http anywhere but
 * this computer.
 */
export function parseSiteOrigin(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`SITE_URL is not a URL: "${raw}"`);
  }
  if (url.protocol !== "https:" && !(url.protocol === "http:" && isLoopbackHost(url.hostname))) {
    throw new Error(`SITE_URL must use https (http only for this computer): "${raw}"`);
  }
  if (url.username || url.password) throw new Error("SITE_URL must not contain a user name or password");
  if (url.pathname !== "/" || url.search || url.hash) {
    throw new Error(`SITE_URL must be the site's address alone, with no path: "${raw}"`);
  }
  return url.origin;
}

/** The release feed for automatic updates; null (updates off) when unset. */
export function parseUpdateFeed(raw: string | undefined | null): string | null {
  if (raw === undefined || raw === null || raw.trim() === "") return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`UPDATE_FEED_URL is not a URL: "${raw}"`);
  }
  if (url.protocol !== "https:") throw new Error(`UPDATE_FEED_URL must use https: "${raw}"`);
  if (url.username || url.password) throw new Error("UPDATE_FEED_URL must not contain a user name or password");
  return url.href;
}

/** What the build writes to dist/app-config.json. */
export interface AppConfig {
  siteOrigin: string;
  updateFeed: string | null;
}

/** Reads and re-checks the build's config file; throws if it was tampered with. */
export function parseAppConfig(json: string): AppConfig {
  const value: unknown = JSON.parse(json);
  if (typeof value !== "object" || value === null) throw new Error("app-config.json is not an object");
  const { siteOrigin, updateFeed } = value as Record<string, unknown>;
  if (typeof siteOrigin !== "string") throw new Error("app-config.json has no siteOrigin");
  if (updateFeed !== null && typeof updateFeed !== "string") throw new Error("app-config.json updateFeed is invalid");
  return { siteOrigin: parseSiteOrigin(siteOrigin), updateFeed: parseUpdateFeed(updateFeed) };
}
