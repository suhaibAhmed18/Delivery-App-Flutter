import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { fieldErrors } from "./auth-forms";
import {
  CUISINES,
  FIELD_MESSAGES,
  formatPhone,
  formatUsd,
  formatWhen,
  US_STATES,
  US_TIME_ZONES,
  usPhone,
} from "./onboarding";
import { applicationSchema } from "./onboarding-schema";

const VALID = {
  restaurantName: "Lucia’s “Famous” Grill – Downtown",
  cuisine: "Mexican",
  legalName: "Lucia's Kitchen LLC",
  contactName: "Lucia Ortiz",
  phone: "(512) 555-0142",
  addressLine1: "100 Congress Ave",
  addressLine2: "",
  city: "Austin",
  state: "TX",
  postalCode: "78701",
  timeZone: "America/Chicago",
  terms: "on",
};

describe("usPhone", () => {
  it("accepts US numbers however they are typed", () => {
    for (const typed of ["(512) 555-0142", "512-555-0142", "512.555.0142", "5125550142", "+1 512 555 0142", "1 (512) 555-0142"]) {
      expect(usPhone(typed)).toBe("+15125550142");
    }
  });

  it("refuses numbers that can't exist in the US", () => {
    // Area codes and exchanges never start with 0 or 1; other countries and
    // short or long numbers are refused; letters are not digits.
    for (const typed of ["(012) 555-0142", "(512) 155-0142", "+44 20 7946 0958", "555-0142", "512555014299", "512-JKL-0142", ""]) {
      expect(usPhone(typed)).toBeNull();
    }
  });
});

describe("applicationSchema", () => {
  it("accepts a complete application, curly quotes and dashes included", () => {
    expect(applicationSchema.safeParse(VALID).success).toBe(true);
  });

  it("names every missing field with its own message", () => {
    const empty = Object.fromEntries(Object.keys(VALID).map((k) => [k, ""]));
    const result = applicationSchema.safeParse({ ...empty, terms: undefined });
    expect(result.success).toBe(false);
    const fields = fieldErrors(result.error!);
    for (const key of Object.keys(VALID).filter((k) => k !== "addressLine2")) {
      expect(fields[key]).toBe(FIELD_MESSAGES[key]);
    }
    // The suite or unit is optional.
    expect(fields.addressLine2).toBeUndefined();
  });

  it("refuses values outside the lists and over the limits", () => {
    const bad = (patch: Record<string, string>) => applicationSchema.safeParse({ ...VALID, ...patch }).success;
    expect(bad({ cuisine: "Martian" })).toBe(false);
    expect(bad({ state: "PR" })).toBe(false);
    expect(bad({ timeZone: "Europe/London" })).toBe(false);
    expect(bad({ postalCode: "7870" })).toBe(false);
    expect(bad({ postalCode: "78701-123" })).toBe(false);
    expect(bad({ postalCode: "78701-1234" })).toBe(true);
    expect(bad({ restaurantName: "x".repeat(81) })).toBe(false);
    expect(bad({ restaurantName: "x".repeat(80) })).toBe(true);
    expect(bad({ terms: "yes" })).toBe(false);
  });
});

/** An enum from the API contract, written as a block or a flow list. */
function contractEnum(schema: string): string[] {
  const path = fileURLToPath(new URL("../../../../backend/contracts/openapi.yaml", import.meta.url));
  const yaml = readFileSync(path, "utf8");
  const start = yaml.indexOf(`\n    ${schema}:\n`);
  expect(start).toBeGreaterThan(0);
  const body = yaml.slice(start + schema.length + 7).split(/\n {4}\S/)[0];
  const flow = /enum: \[([^\]]+)\]/.exec(body);
  if (flow) return flow[1].split(",").map((v) => v.trim());
  return [...body.matchAll(/^ {8}- (.+)$/gm)].map((m) => m[1].trim());
}

describe("lists", () => {
  it("match the API contract exactly", () => {
    expect([...CUISINES]).toEqual(contractEnum("Cuisine"));
    expect(US_STATES.map(([code]) => code)).toEqual(contractEnum("UsState"));
    expect(US_TIME_ZONES.map(([zone]) => zone)).toEqual(contractEnum("UsTimeZone"));
  });
});

describe("formatting", () => {
  it("shows dollars, phones and times the US way", () => {
    expect(formatUsd(19900)).toBe("$199.00");
    expect(formatUsd(50)).toBe("$0.50");
    expect(formatPhone("+15125550142")).toBe("(512) 555-0142");
    // In the restaurant's own zone, with the zone named.
    expect(formatWhen("2026-12-11T21:04:00Z", "America/Chicago")).toBe("Dec 11, 2026, 3:04 PM CST");
    expect(formatWhen("2026-07-04T16:00:00Z", "America/Phoenix")).toBe("Jul 4, 2026, 9:00 AM MST");
  });
});
