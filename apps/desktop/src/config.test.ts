import { describe, expect, it } from "vitest";

import { DEFAULT_SITE_URL, parseAppConfig, parseSiteOrigin, parseUpdateFeed } from "./config";

describe("parseSiteOrigin", () => {
  it("accepts https sites and returns their origin", () => {
    expect(parseSiteOrigin("https://partners.example.com")).toBe("https://partners.example.com");
    expect(parseSiteOrigin("https://partners.example.com/")).toBe("https://partners.example.com");
    expect(parseSiteOrigin(" https://Partners.Example.com:8443 ")).toBe("https://partners.example.com:8443");
  });

  it("accepts http only on this computer", () => {
    expect(parseSiteOrigin(DEFAULT_SITE_URL)).toBe("http://127.0.0.1:3001");
    expect(parseSiteOrigin("http://localhost:3001")).toBe("http://localhost:3001");
    expect(parseSiteOrigin("http://[::1]:3001")).toBe("http://[::1]:3001");
  });

  it.each([
    "http://partners.example.com",
    "http://localhost.evil.test:3001",
    "http://127.0.0.2:3001",
    "http://192.168.1.20:3001",
    "ftp://partners.example.com",
    "file:///C:/site",
  ])("refuses %s, which is not https", (raw) => {
    expect(() => parseSiteOrigin(raw)).toThrow(/https/);
  });

  it.each([
    "https://partners.example.com/restaurant",
    "https://partners.example.com/?next=/admin",
    "https://partners.example.com/#x",
  ])("refuses %s, which is more than an address", (raw) => {
    expect(() => parseSiteOrigin(raw)).toThrow(/no path/);
  });

  it("refuses credentials and garbage", () => {
    expect(() => parseSiteOrigin("https://admin:pw@partners.example.com")).toThrow(/user name or password/);
    expect(() => parseSiteOrigin("partners.example.com")).toThrow(/not a URL/);
    expect(() => parseSiteOrigin("")).toThrow(/not a URL/);
  });
});

describe("parseUpdateFeed", () => {
  it("is off when unset", () => {
    expect(parseUpdateFeed(undefined)).toBeNull();
    expect(parseUpdateFeed(null)).toBeNull();
    expect(parseUpdateFeed("  ")).toBeNull();
  });

  it("needs https", () => {
    expect(parseUpdateFeed("https://downloads.example.com/partner/")).toBe("https://downloads.example.com/partner/");
    expect(() => parseUpdateFeed("http://downloads.example.com/")).toThrow(/https/);
    expect(() => parseUpdateFeed("https://u:p@downloads.example.com/")).toThrow(/user name or password/);
  });
});

describe("parseAppConfig", () => {
  it("reads what the build wrote", () => {
    expect(parseAppConfig('{"siteOrigin":"http://127.0.0.1:3001","updateFeed":null}')).toEqual({
      siteOrigin: "http://127.0.0.1:3001",
      updateFeed: null,
    });
  });

  it("re-checks the values, so an edited file cannot point the app at plain http", () => {
    expect(() => parseAppConfig('{"siteOrigin":"http://evil.test","updateFeed":null}')).toThrow(/https/);
    expect(() => parseAppConfig('{"siteOrigin":"https://ok.example.com","updateFeed":"http://evil.test"}')).toThrow(/https/);
    expect(() => parseAppConfig('{"updateFeed":null}')).toThrow(/siteOrigin/);
    expect(() => parseAppConfig("[]")).toThrow(/siteOrigin/);
    expect(() => parseAppConfig("null")).toThrow(/not an object/);
  });
});
