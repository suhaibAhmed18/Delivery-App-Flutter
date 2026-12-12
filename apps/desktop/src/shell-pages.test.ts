import path from "node:path";

import { describe, expect, it } from "vitest";

import { isOfflinePage, offlinePageUrl, resolveShellFile, retryTarget, retryTargetOfOfflinePage } from "./shell-pages";

const SITE = "http://127.0.0.1:3001";
const ROOT = path.resolve("/app/dist/static");

describe("offline page address", () => {
  it("carries the page to retry and the error", () => {
    const url = offlinePageUrl(`${SITE}/restaurant?tab=menu`, "ERR_CONNECTION_REFUSED");
    expect(isOfflinePage(url)).toBe(true);
    expect(new URL(url).searchParams.get("error")).toBe("ERR_CONNECTION_REFUSED");
    expect(retryTargetOfOfflinePage(url, SITE)).toBe(`${SITE}/restaurant?tab=menu`);
  });

  it("retries Stripe Checkout, which may be shown in the app", () => {
    const stripe = "https://checkout.stripe.com/c/pay/cs_test_1";
    expect(retryTarget(stripe, SITE)).toBe(stripe);
  });

  it("falls back to the home page for anything else", () => {
    expect(retryTarget("https://evil.test/", SITE)).toBe(`${SITE}/`);
    expect(retryTarget("javascript:alert(1)", SITE)).toBe(`${SITE}/`);
    expect(retryTargetOfOfflinePage("app://shell/offline.html?retry=file:///C:/x", SITE)).toBe(`${SITE}/`);
    expect(retryTargetOfOfflinePage("app://shell/offline.html", SITE)).toBe(`${SITE}/`);
  });

  it("is not fooled by other app pages or look-alikes", () => {
    expect(isOfflinePage("app://shell/offline.html.evil")).toBe(false);
    expect(isOfflinePage(`${SITE}/offline.html`)).toBe(false);
  });
});

describe("resolveShellFile", () => {
  it("serves files inside the static folder with their type", () => {
    expect(resolveShellFile("app://shell/offline.html?retry=x", ROOT)).toEqual({
      file: path.join(ROOT, "offline.html"),
      contentType: "text/html; charset=utf-8",
    });
    expect(resolveShellFile("app://shell/fonts/Manrope-Variable.woff2", ROOT)?.file).toBe(
      path.join(ROOT, "fonts", "Manrope-Variable.woff2"),
    );
  });

  it.each([
    // Climbing out of the static folder to an .html file one level up.
    "app://shell/%2E%2E%2Fsecret.html",
    "app://shell/fonts/..%2F..%2Fsecret.html",
    "app://shell/fonts/%2e%2e%2f%2e%2e%2fsecret.html",
    "app://shell/..%5Csecret.html",
    // Files that are there but are not pages or assets.
    "app://shell/../main.cjs",
    "app://shell/%2e%2e/main.cjs",
    "app://shell/offline.html%00.css",
    "app://shell/%E0%A4%A",
    "app://shell/",
    "app://shell/app-config.json",
    "app://shell/notes.txt",
    "app://other/offline.html",
    "https://shell/offline.html",
    "not a url",
  ])("refuses %s", (raw) => {
    expect(resolveShellFile(raw, ROOT)).toBeNull();
  });
});
