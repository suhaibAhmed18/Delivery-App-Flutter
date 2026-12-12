import { describe, expect, it } from "vitest";

import {
  canOpenExternally,
  navigationDecision,
  newWindowDecision,
  permissionDecision,
  showsOfflineScreen,
  staysInApp,
} from "./policy";

const LOCAL = "http://127.0.0.1:3001";
const PROD = "https://partners.example.com";

describe("navigationDecision: what stays in the app window", () => {
  it.each([
    [`${LOCAL}/sign-in`, LOCAL],
    [`${LOCAL}/restaurant`, LOCAL],
    [`${LOCAL}/admin/applications?status=pending#top`, LOCAL],
    [`${LOCAL}/restaurant/paid?session_id=cs_test_123`, LOCAL],
    [`${PROD}/restaurant`, PROD],
    ["https://checkout.stripe.com/c/pay/cs_test_a1b2c3", LOCAL],
    ["https://checkout.stripe.com/c/pay/cs_live_a1b2c3", PROD],
  ])("allows %s", (url, site) => {
    expect(navigationDecision(url, site)).toBe("allow");
  });

  it.each([
    // Look-alikes of the website and of Stripe.
    ["https://partners.example.com.evil.test/restaurant", PROD],
    ["https://evil.test/https://partners.example.com", PROD],
    ["https://partners.example.com:8443/restaurant", PROD],
    ["https://checkout.stripe.com.evil.test/c/pay", LOCAL],
    ["https://evil-checkout.stripe.com/c/pay", LOCAL],
    ["https://dashboard.stripe.com/", LOCAL],
    // Same host, other scheme or port.
    ["http://partners.example.com/restaurant", PROD],
    ["http://checkout.stripe.com/c/pay", LOCAL],
    ["https://127.0.0.1:3001/restaurant", LOCAL],
    ["http://localhost:3001/restaurant", LOCAL],
    ["http://127.0.0.1:3002/", LOCAL],
  ])("does not keep %s in the app", (url, site) => {
    expect(navigationDecision(url, site)).not.toBe("allow");
  });

  it.each([
    ["https://www.example.org/help", LOCAL],
    ["https://partners.example.com.evil.test/restaurant", PROD],
    ["https://dashboard.stripe.com/", LOCAL],
    ["mailto:privacy@example.com", LOCAL],
    ["tel:+15555550123", LOCAL],
  ])("sends %s to the system", (url, site) => {
    expect(navigationDecision(url, site)).toBe("external");
  });

  it.each([
    ["file:///C:/Windows/System32/calc.exe", LOCAL],
    ["javascript:alert(1)", LOCAL],
    ["data:text/html,<script>alert(1)</script>", LOCAL],
    [`blob:${LOCAL}/0f8c1d2e-1111-2222-3333-444455556666`, LOCAL],
    ["about:blank", LOCAL],
    ["app://shell/offline.html", LOCAL],
    ["ms-msdt:/id PCWDiagnostic", LOCAL],
    ["smb://attacker.test/share", LOCAL],
    ["http://www.example.org/plain-http", LOCAL],
    ["http://partners.example.com/restaurant", PROD],
    ["https://user:secret@www.example.org/", LOCAL],
    ["mailto:", LOCAL],
    ["tel:", LOCAL],
    ["not a url", LOCAL],
    ["", LOCAL],
  ])("refuses %s", (url, site) => {
    expect(navigationDecision(url, site)).toBe("refuse");
  });
});

describe("newWindowDecision: window.open and target=_blank", () => {
  it("never opens a second app window, even for the website", () => {
    expect(newWindowDecision(`${LOCAL}/legal/terms`, LOCAL)).toBe("external");
    expect(newWindowDecision("https://checkout.stripe.com/c/pay/cs_test_1", LOCAL)).toBe("external");
  });

  it("opens https, mailto and tel links in the system", () => {
    expect(newWindowDecision("https://www.example.org/", LOCAL)).toBe("external");
    expect(newWindowDecision("mailto:help@example.com", LOCAL)).toBe("external");
    expect(newWindowDecision("tel:+15555550123", LOCAL)).toBe("external");
  });

  it("refuses everything else", () => {
    expect(newWindowDecision("about:blank", LOCAL)).toBe("refuse");
    expect(newWindowDecision("file:///etc/passwd", LOCAL)).toBe("refuse");
    expect(newWindowDecision("javascript:void(0)", LOCAL)).toBe("refuse");
    expect(newWindowDecision("http://www.example.org/", LOCAL)).toBe("refuse");
  });
});

describe("canOpenExternally", () => {
  it("allows the website's own pages, including local http while developing", () => {
    expect(canOpenExternally(`${LOCAL}/legal/privacy`, LOCAL)).toBe(true);
    expect(canOpenExternally(`${PROD}/legal/privacy`, PROD)).toBe(true);
  });

  it("refuses local http that is not the website", () => {
    expect(canOpenExternally("http://127.0.0.1:9999/", LOCAL)).toBe(false);
    expect(canOpenExternally("http://localhost:3001/", LOCAL)).toBe(false);
  });
});

describe("staysInApp", () => {
  it("compares whole origins, not prefixes", () => {
    expect(staysInApp("https://partners.example.com/x", PROD)).toBe(true);
    expect(staysInApp("https://partners.example.co/x", PROD)).toBe(false);
    expect(staysInApp("https://partners.example.com@evil.test/x", PROD)).toBe(false);
  });
});

describe("permissionDecision", () => {
  it("grants notifications to the website", () => {
    expect(permissionDecision("notifications", `${LOCAL}/restaurant`, LOCAL)).toBe(true);
    expect(permissionDecision("notifications", PROD, PROD)).toBe(true);
  });

  it("refuses notifications to anyone else", () => {
    expect(permissionDecision("notifications", "https://checkout.stripe.com/c/pay", LOCAL)).toBe(false);
    expect(permissionDecision("notifications", "https://evil.test/", PROD)).toBe(false);
    expect(permissionDecision("notifications", "http://partners.example.com/", PROD)).toBe(false);
    expect(permissionDecision("notifications", "app://shell/offline.html", LOCAL)).toBe(false);
    expect(permissionDecision("notifications", "", LOCAL)).toBe(false);
    expect(permissionDecision("notifications", null, LOCAL)).toBe(false);
    expect(permissionDecision("notifications", undefined, LOCAL)).toBe(false);
  });

  it.each([
    "media",
    "geolocation",
    "clipboard-read",
    "clipboard-sanitized-write",
    "display-capture",
    "fullscreen",
    "hid",
    "idle-detection",
    "midi",
    "midiSysex",
    "openExternal",
    "pointerLock",
    "serial",
    "usb",
    "storage-access",
    "top-level-storage-access",
    "window-management",
    "unknown",
  ])("refuses %s, even to the website", (permission) => {
    expect(permissionDecision(permission, `${LOCAL}/restaurant`, LOCAL)).toBe(false);
  });
});

describe("showsOfflineScreen", () => {
  it.each([
    -102, // ERR_CONNECTION_REFUSED
    -105, // ERR_NAME_NOT_RESOLVED
    -106, // ERR_INTERNET_DISCONNECTED
    -118, // ERR_CONNECTION_TIMED_OUT
    -200, // ERR_CERT_COMMON_NAME_INVALID
  ])("shows it when the main frame fails with %i", (code) => {
    expect(showsOfflineScreen(code, true)).toBe(true);
  });

  it("does not show it for cancelled loads or failing frames inside a page", () => {
    expect(showsOfflineScreen(-3, true)).toBe(false);
    expect(showsOfflineScreen(-102, false)).toBe(false);
  });
});
