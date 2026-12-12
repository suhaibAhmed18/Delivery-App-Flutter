/**
 * The app's own pages (only the offline screen for now), served from inside
 * the app over app://shell/ rather than file://. Pure helpers, unit-tested.
 */
import path from "node:path";

import { staysInApp } from "./policy";

export const SHELL_SCHEME = "app";
export const SHELL_ORIGIN = `${SHELL_SCHEME}://shell`;
const OFFLINE_PAGE = `${SHELL_ORIGIN}/offline.html`;

/**
 * The offline screen's address. `retry` is the page that failed, which its
 * Try again button goes back to; `error` is Chromium's short error name.
 */
export function offlinePageUrl(retry: string, error: string): string {
  const url = new URL(OFFLINE_PAGE);
  url.searchParams.set("retry", retry);
  url.searchParams.set("error", error.slice(0, 80));
  return url.href;
}

export function isOfflinePage(raw: string): boolean {
  return raw.startsWith(`${OFFLINE_PAGE}?`) || raw === OFFLINE_PAGE;
}

/**
 * Where to go when the person asks to try again: the page that failed, if it
 * may be shown in the app, else the website's home page.
 */
export function retryTarget(failedUrl: string, siteOrigin: string): string {
  return staysInApp(failedUrl, siteOrigin) ? failedUrl : `${siteOrigin}/`;
}

/** The retry target carried by an offline-screen address. */
export function retryTargetOfOfflinePage(raw: string, siteOrigin: string): string {
  let retry = "";
  try {
    retry = new URL(raw).searchParams.get("retry") ?? "";
  } catch {
    // Not a URL: fall through to the home page.
  }
  return retryTarget(retry, siteOrigin);
}

const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

/**
 * The file an app://shell/ request may read: a known kind of file inside
 * `root`, never outside it (no "..", encoded or not), else null.
 */
export function resolveShellFile(raw: string, root: string): { file: string; contentType: string } | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (`${url.protocol}//${url.host}` !== SHELL_ORIGIN) return null;
  let relative: string;
  try {
    relative = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  } catch {
    return null;
  }
  if (relative === "" || relative.includes("\0") || relative.includes("\\")) return null;
  const base = path.resolve(root);
  const file = path.resolve(base, relative);
  if (file !== base && !file.startsWith(base + path.sep)) return null;
  const contentType = CONTENT_TYPES[path.extname(file).toLowerCase()];
  return contentType ? { file, contentType } : null;
}
