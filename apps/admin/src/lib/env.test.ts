import { describe, expect, it } from "vitest";

import { parseEnv } from "./env";

const local = {
  SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc_DEF-123",
  API_URL: "http://127.0.0.1:3000/",
};

const deployed = {
  SUPABASE_URL: "https://project.supabase.co",
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc",
  API_URL: "https://api.example.org",
  SUPPORT_EMAIL: "help@shop.example.org",
};

describe("parseEnv", () => {
  it("accepts local http and trims origins", () => {
    expect(parseEnv(local, false)).toEqual({
      SUPABASE_URL: "http://127.0.0.1:54321",
      SUPABASE_PUBLISHABLE_KEY: "sb_publishable_abc_DEF-123",
      API_URL: "http://127.0.0.1:3000",
      SUPPORT_EMAIL: "support@example.com",
    });
  });

  it("accepts https settings in production", () => {
    expect(parseEnv(deployed, true).API_URL).toBe("https://api.example.org");
  });

  it("refuses a secret key", () => {
    expect(() => parseEnv({ ...local, SUPABASE_PUBLISHABLE_KEY: "sb_secret_abc" }, false)).toThrow(
      /must be a publishable key/,
    );
  });

  it("refuses plain http except on this machine's loopback address", () => {
    expect(() => parseEnv({ ...deployed, API_URL: "http://api.example.org" }, true)).toThrow(/API_URL must use https/);
    expect(() => parseEnv({ ...local, SUPABASE_URL: "http://10.0.0.5:54321" }, false)).toThrow(/must use https/);
    expect(parseEnv({ ...deployed, API_URL: "http://127.0.0.1:3000" }, true).API_URL).toBe("http://127.0.0.1:3000");
  });

  it("refuses URLs with a path, and missing settings", () => {
    expect(() => parseEnv({ ...local, API_URL: "http://127.0.0.1:3000/v1" }, false)).toThrow(/no path/);
    expect(() => parseEnv({ ...local, SUPABASE_URL: undefined }, false)).toThrow(/SUPABASE_URL is not set/);
  });

  it("needs a real support address in production", () => {
    expect(() => parseEnv({ ...deployed, SUPPORT_EMAIL: undefined }, true)).toThrow(/SUPPORT_EMAIL/);
    expect(() => parseEnv({ ...deployed, SUPPORT_EMAIL: "support@example.com" }, true)).toThrow(/real address/);
  });
});
