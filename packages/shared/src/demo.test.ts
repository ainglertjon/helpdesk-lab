import { describe, expect, it } from "vitest";
import { clientAddress, publicDemo, safeNext, signInRequired } from "./demo.js";

const headers = (h: Record<string, string>) => ({ get: (name: string) => h[name] ?? null });

describe("publicDemo", () => {
  it("is on only for exactly PUBLIC_DEMO=1", () => {
    expect(publicDemo({ PUBLIC_DEMO: "1" })).toBe(true);
    for (const v of [undefined, "", "0", "true", "yes", " 1", "1 "]) expect(publicDemo({ PUBLIC_DEMO: v }), String(v)).toBe(false);
    expect(publicDemo({})).toBe(false);
  });
});

describe("signInRequired", () => {
  it("is required in production unless PUBLIC_DEMO is exactly 1", () => {
    for (const v of [undefined, "", "0", "true", " 1"]) {
      expect(signInRequired({ PUBLIC_DEMO: v, NODE_ENV: "production" }), String(v)).toBe(true);
      expect(signInRequired({ PUBLIC_DEMO: v, NODE_ENV: "production", APP_PASSWORD: "pw" }), String(v)).toBe(true);
    }
    expect(signInRequired({ PUBLIC_DEMO: "1", NODE_ENV: "production" })).toBe(false);
    expect(signInRequired({ PUBLIC_DEMO: "1", NODE_ENV: "production", APP_PASSWORD: "pw" })).toBe(false);
  });

  it("in development, is required only when APP_PASSWORD is set", () => {
    expect(signInRequired({ NODE_ENV: "development" })).toBe(false);
    expect(signInRequired({ NODE_ENV: "development", APP_PASSWORD: "" })).toBe(false);
    expect(signInRequired({})).toBe(false);
    expect(signInRequired({ NODE_ENV: "development", APP_PASSWORD: "pw" })).toBe(true);
  });
});

describe("safeNext", () => {
  it("keeps paths inside this site", () => {
    for (const p of ["/", "/calls", "/tickets/abc?view=all", "/tickets/abc#feed"]) expect(safeNext(p)).toBe(p);
  });

  it("turns anything that could leave the site, or isn't a path, into /", () => {
    for (const bad of ["/\t/x", "/\n/x", "/\r/x", "/ /x", "/\\x", "//x", "/x\\y", "/x\u0000", "/x\u007f", "", "x", "https://evil.example", 42, null, undefined, ["/calls"]]) {
      expect(safeNext(bad), JSON.stringify(bad)).toBe("/");
    }
  });
});

describe("clientAddress", () => {
  it("prefers X-Real-IP", () => {
    expect(clientAddress(headers({ "x-real-ip": " 203.0.113.7 ", "x-forwarded-for": "198.51.100.1" }))).toBe("203.0.113.7");
  });
  it("else takes the last X-Forwarded-For entry (the one the proxy added), ignoring what the client sent before it", () => {
    expect(clientAddress(headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9 , " }))).toBe("198.51.100.9");
  });
  it("is unknown without either header", () => {
    expect(clientAddress(headers({}))).toBe("unknown");
    expect(clientAddress(headers({ "x-real-ip": " ", "x-forwarded-for": " , " }))).toBe("unknown");
  });
});
