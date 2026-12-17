import { describe, expect, it } from "vitest";
import { z } from "zod";
import { validationMessage } from "./errors.js";

describe("validationMessage", () => {
  it("formats the API's own zod errors", () => {
    const r = z.object({ name: z.string().min(2) }).safeParse({ name: "x" });
    expect(validationMessage(r.error)).toMatch(/^name: /);
  });

  it("recognizes a ZodError from another copy of zod (shared package under tsx)", () => {
    const foreign = Object.assign(new Error("[...]"), { name: "ZodError", issues: [{ path: ["macros", 0, "body"], message: "Unknown placeholder {{x}}" }] });
    expect(validationMessage(foreign)).toBe("macros.0.body: Unknown placeholder {{x}}");
  });

  it("leaves other errors alone", () => {
    expect(validationMessage(new Error("boom"))).toBeNull();
    expect(validationMessage({ name: "ZodError" })).toBeNull(); // no issues array
    expect(validationMessage(null)).toBeNull();
  });
});
