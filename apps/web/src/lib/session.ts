// Shared-password sign-in. Used by middleware and by the login action, so it sticks to
// Web Crypto (works in both the edge and Node runtimes).
//
// Sign-in is on when APP_PASSWORD is set, and always in production except the public demo (PUBLIC_DEMO=1). The session cookie holds an HMAC of the password
// keyed by SESSION_SECRET, so changing either one signs everyone out.
// The decisions themselves are pure functions in @helpdesk-lab/shared/demo (tested there); the subpath keeps the
// edge middleware from loading the rest of the shared package.
import { publicDemo as publicDemoIn, signInRequired as signInRequiredIn } from "@helpdesk-lab/shared/demo";

export { safeNext } from "@helpdesk-lab/shared/demo";

export const SESSION_COOKIE = "hl_session";
export const SESSION_MAX_AGE = 30 * 24 * 60 * 60; // 30 days, in seconds

/** Public demo: PUBLIC_DEMO=1 opens the site to anyone, on purpose. The API then limits what visitors can do (apps/api/src/demo.ts). */
export const publicDemo = () => publicDemoIn({ PUBLIC_DEMO: process.env.PUBLIC_DEMO });

// Always on in production unless it's the public demo: a missing APP_PASSWORD locks everyone out rather than opening the site.
export const signInRequired = () =>
  signInRequiredIn({ PUBLIC_DEMO: process.env.PUBLIC_DEMO, APP_PASSWORD: process.env.APP_PASSWORD, NODE_ENV: process.env.NODE_ENV });

async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The cookie value a given password earns, or null if SESSION_SECRET isn't set. */
export async function tokenFor(password: string): Promise<string | null> {
  const secret = process.env.SESSION_SECRET;
  return secret ? hmacHex(secret, `helpdesk-lab:${password}`) : null;
}

/** The cookie value that counts as signed in right now, or null if sign-in isn't fully set up. */
export async function currentToken(): Promise<string | null> {
  const password = process.env.APP_PASSWORD;
  return password ? tokenFor(password) : null;
}

/** Constant-time string comparison. */
export function sameString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
