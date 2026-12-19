import { describe, expect, it } from "vitest";
import { AssistantUnavailable, effortFrom } from "./model.js";

describe("effortFrom (ASSIST_EFFORT)", () => {
  it("leaves the assistant's default when unset or empty", () => {
    expect(effortFrom(undefined)).toBeUndefined();
    expect(effortFrom("")).toBeUndefined();
    expect(effortFrom("  ")).toBeUndefined();
  });
  it("accepts the supported levels", () => {
    expect(effortFrom("low")).toBe("low");
    expect(effortFrom("medium")).toBe("medium");
    expect(effortFrom(" high ")).toBe("high");
  });
  it("makes the assistant unavailable (503) for anything else instead of silently using a default", () => {
    expect(() => effortFrom("LOW")).toThrow(/ASSIST_EFFORT must be one of low, medium, high/);
    expect(() => effortFrom("max")).toThrow(AssistantUnavailable);
  });
});
