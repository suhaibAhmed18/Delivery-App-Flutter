/**
 * Where the app's window may go, what it hands to the system, and which web
 * permissions it grants. Pure functions of a URL and the website's origin, so
 * every rule is unit-tested; main.ts only wires them to Electron's events.
 */

/** Stripe's hosted checkout, where the activation fee is paid. It returns to the website. */
export const STRIPE_CHECKOUT_ORIGIN = "https://checkout.stripe.com";

/** The only kinds of link the app hands to the system's browser, mail or phone app. */
export const EXTERNAL_SCHEMES: ReadonlySet<string> = new Set(["https:", "mailto:", "tel:"]);

/** The one web permission the website may have. */
export const GRANTED_PERMISSION = "notifications";

/**
 * allow: load it in the app's window. external: refuse it here and open it in
 * the system's browser, mail or phone app. refuse: do neither.
 */
export type Decision = "allow" | "external" | "refuse";

function parse(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

function isWeb(url: URL): boolean {
  return url.protocol === "https:" || url.protocol === "http:";
}

/** True when the URL is a page of the website itself. */
export function isSitePage(raw: string, siteOrigin: string): boolean {
  const url = parse(raw);
  return url !== null && isWeb(url) && url.origin === siteOrigin;
}

/** True when the app's window may show this page: the website, or Stripe Checkout. */
export function staysInApp(raw: string, siteOrigin: string): boolean {
  const url = parse(raw);
  if (url === null || !isWeb(url)) return false;
  return url.origin === siteOrigin || url.origin === STRIPE_CHECKOUT_ORIGIN;
}

/**
 * True when the URL may go to shell.openExternal: https, mailto and tel
 * links, and the website's own pages (http only on this computer, see
 * config.ts). Never file:, javascript:, custom app schemes or plain http
 * elsewhere, and never a URL with a user name or password in it.
 */
export function canOpenExternally(raw: string, siteOrigin: string): boolean {
  const url = parse(raw);
  if (url === null) return false;
  if (url.username || url.password) return false;
  if (isSitePage(raw, siteOrigin)) return true;
  if (!EXTERNAL_SCHEMES.has(url.protocol)) return false;
  // mailto: and tel: need somewhere to go.
  if (url.protocol !== "https:" && url.pathname.trim() === "") return false;
  return true;
}

/** A link, script or redirect in the main window wants to go here. */
export function navigationDecision(raw: string, siteOrigin: string): Decision {
  if (staysInApp(raw, siteOrigin)) return "allow";
  return canOpenExternally(raw, siteOrigin) ? "external" : "refuse";
}

/** window.open or a target="_blank" link: never a second app window. */
export function newWindowDecision(raw: string, siteOrigin: string): Exclude<Decision, "allow"> {
  return canOpenExternally(raw, siteOrigin) ? "external" : "refuse";
}

/** The origin a permission request or check comes from, or null when unknown. */
function originOf(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const url = parse(raw);
  return url !== null && isWeb(url) ? url.origin : null;
}

/**
 * Grants only notifications, and only to the website. Every other permission
 * (camera, microphone, location, clipboard reading, USB, MIDI and the rest)
 * is refused, as is anything Stripe or an embedded frame asks for.
 */
export function permissionDecision(permission: string, requestingUrl: string | null | undefined, siteOrigin: string): boolean {
  return permission === GRANTED_PERMISSION && originOf(requestingUrl) === siteOrigin;
}

/**
 * Network failures of a main-frame load that show the offline screen.
 * ERR_ABORTED (-3) is not one: the app itself cancels navigations, and a
 * newer navigation replaces an older one.
 */
export function showsOfflineScreen(errorCode: number, isMainFrame: boolean): boolean {
  return isMainFrame && errorCode !== 0 && errorCode !== -3;
}
