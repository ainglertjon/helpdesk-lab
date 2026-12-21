// A visitor id for the public demo's assistant limits: a hash of the visitor's IP address, so the API never sees
// or logs the address itself. Server-side only (server actions).
import { createHash } from "node:crypto";
import { headers } from "next/headers";

/**
 * The client address as the hosting proxy saw it: X-Real-IP, else the LAST X-Forwarded-For entry (the one the
 * proxy appended; earlier entries come from the client and can be made up).
 */
export function clientAddress(h: Pick<Headers, "get">): string {
  const real = h.get("x-real-ip")?.trim();
  if (real) return real;
  const forwarded = h.get("x-forwarded-for")?.split(",").map((s) => s.trim()).filter(Boolean);
  return forwarded?.at(-1) ?? "unknown";
}

export async function visitorHeader(): Promise<Record<string, string>> {
  const id = createHash("sha256").update(`helpdesk-lab-visitor:${clientAddress(await headers())}`).digest("hex").slice(0, 32);
  return { "x-visitor": id };
}
