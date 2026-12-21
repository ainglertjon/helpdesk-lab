// A visitor id for the public demo's limits: a pseudonymous id (a hash of the visitor's IP address as the hosting
// proxy reports it). The API receives only this id, never the address itself. Server-side only: apiFetch adds it
// to every API call.
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { clientAddress, VISITOR_HEADER } from "@helpdesk-lab/shared/demo";

/**
 * { "x-visitor": id } for the request being handled, or {} outside a request (no incoming headers to read).
 * Next's own signals (for example "this page is dynamic" during a build) are rethrown, not swallowed.
 */
export async function visitorHeader(): Promise<Record<string, string>> {
  let address: string;
  try {
    address = clientAddress(await headers());
  } catch (e) {
    unstable_rethrow(e);
    return {};
  }
  const id = createHash("sha256").update(`helpdesk-lab-visitor:${address}`).digest("hex").slice(0, 32);
  return { [VISITOR_HEADER]: id };
}
