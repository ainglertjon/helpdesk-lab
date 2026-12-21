// Public demo mode and sign-in decisions shared by the web app (including its edge middleware) and the API.
// Pure functions with structural parameters: no Node types, no imports, so the edge runtime can load this file
// on its own (`@helpdesk-lab/shared/demo`).

/** Header the web app sends on every API call while it runs as a public demo; the API refuses it unless it does too. */
export const PUBLIC_DEMO_HEADER = "x-public-demo";
/** Header with the visitor's pseudonymous id (a hash of the IP address), used only for the public demo's limits. */
export const VISITOR_HEADER = "x-visitor";

/** Public demo: exactly PUBLIC_DEMO=1 opens the site to anyone, on purpose. Any other value keeps it closed. */
export function publicDemo(env: { PUBLIC_DEMO?: string | undefined }): boolean {
  return env.PUBLIC_DEMO === "1";
}

/**
 * Whether the web app asks for the shared password. On when APP_PASSWORD is set, and always in production
 * (a missing APP_PASSWORD locks everyone out rather than opening the site), except in the public demo.
 */
export function signInRequired(env: { PUBLIC_DEMO?: string | undefined; APP_PASSWORD?: string | undefined; NODE_ENV?: string | undefined }): boolean {
  return !publicDemo(env) && (Boolean(env.APP_PASSWORD) || env.NODE_ENV === "production");
}

/**
 * Only allow redirects back into this site: a path starting with one "/", then no slash or backslash, and no
 * whitespace, backslash or control character anywhere (browsers strip tabs and newlines from a Location, so
 * "/\t/evil.example" would become "//evil.example"). Anything else is "/".
 */
export function safeNext(value: unknown): string {
  return typeof value === "string" && /^\/(?![/\\])[^\s\\\u0000-\u001f\u007f]*$/.test(value) ? value : "/";
}

/**
 * The client address as the hosting proxy saw it: X-Real-IP, else the LAST X-Forwarded-For entry (the one the
 * proxy appended; earlier entries come from the client and can be made up). "unknown" when neither is there.
 */
export function clientAddress(h: { get(name: string): string | null }): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return forwarded?.at(-1) ?? "unknown";
}
