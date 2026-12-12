import { describe, expect, it } from "vitest";

import { contentSecurityPolicy, newNonce } from "./csp";

function directives(csp: string) {
  return new Map(csp.split("; ").map((d) => [d.split(" ")[0], d.split(" ").slice(1)]));
}

describe("contentSecurityPolicy", () => {
  it("runs only scripts that carry the nonce, with no inline or eval in production", () => {
    const d = directives(contentSecurityPolicy("abc123", false));
    expect(d.get("script-src")).toEqual(["'self'", "'nonce-abc123'", "'strict-dynamic'"]);
    expect(d.get("style-src")).toEqual(["'self'", "'nonce-abc123'"]);
    expect(d.get("connect-src")).toEqual(["'self'"]);
    expect(d.get("object-src")).toEqual(["'none'"]);
    expect(d.get("frame-ancestors")).toEqual(["'none'"]);
    // Only the activation-fee form goes on, by redirect, to Stripe Checkout.
    expect(d.get("form-action")).toEqual(["'self'", "https://checkout.stripe.com"]);
    expect(d.has("upgrade-insecure-requests")).toBe(true);
  });

  it("allows eval and the reload socket only in development", () => {
    const d = directives(contentSecurityPolicy("n", true));
    expect(d.get("script-src")).toContain("'unsafe-eval'");
    expect(d.get("connect-src")).toEqual(["'self'", "ws:"]);
    expect(d.has("upgrade-insecure-requests")).toBe(false);
  });
});

describe("newNonce", () => {
  it("is fresh each time and safe to put in a header", () => {
    const a = newNonce();
    expect(a).not.toEqual(newNonce());
    expect(a).toMatch(/^[A-Za-z0-9+/]+=*$/);
    expect(a.length).toBeGreaterThanOrEqual(40);
  });
});
