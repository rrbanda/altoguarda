import { describe, expect, it } from "vitest";
import { parsePlanEntryMid, parsePlanPrice } from "@/lib/chart/plan-levels";

describe("parsePlanPrice", () => {
  it("parses dollar singles", () => {
    expect(parsePlanPrice("$352")).toBe(352);
    expect(parsePlanPrice("$420")).toBe(420);
  });

  it("parses decimals and commas", () => {
    expect(parsePlanPrice("$1,234.50")).toBe(1234.5);
    expect(parsePlanPrice("131.38")).toBe(131.38);
  });

  it("returns first bound of a range", () => {
    expect(parsePlanPrice("$375-$380")).toBe(375);
  });

  it("returns null for empty or non-numeric", () => {
    expect(parsePlanPrice("")).toBeNull();
    expect(parsePlanPrice("   ")).toBeNull();
    expect(parsePlanPrice("n/a")).toBeNull();
  });
});

describe("parsePlanEntryMid", () => {
  it("returns midpoint for dollar ranges", () => {
    expect(parsePlanEntryMid("$375-$380")).toBe(377.5);
    expect(parsePlanEntryMid("$180-$182")).toBe(181);
  });

  it("returns the single price when not a range", () => {
    expect(parsePlanEntryMid("$352")).toBe(352);
    expect(parsePlanEntryMid("131.38")).toBe(131.38);
  });

  it("handles formatted bounds", () => {
    expect(parsePlanEntryMid("$1,000-$1,010")).toBe(1005);
  });

  it("returns null when unparseable", () => {
    expect(parsePlanEntryMid("")).toBeNull();
    expect(parsePlanEntryMid("TBD")).toBeNull();
  });
});
