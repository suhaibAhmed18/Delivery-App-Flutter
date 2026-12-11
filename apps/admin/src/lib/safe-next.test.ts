import { describe, expect, it } from "vitest";

import { safeNext } from "./safe-next";

describe("safeNext", () => {
  it.each(["/account", "/restaurant/menu", "/admin/orders?state=placed&page=2", "/account/delete"])("keeps %s", (path) => {
    expect(safeNext(path)).toBe(path);
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "account",
    "/a b",
    "/a<script>",
    "",
    undefined,
    ["/account"],
    `/${"a".repeat(600)}`,
  ])("drops %s", (value) => {
    expect(safeNext(value)).toBeNull();
  });
});
