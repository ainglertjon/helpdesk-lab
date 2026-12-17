import { ZodError } from "zod";

interface IssueLike { path: (string | number)[]; message: string }

/**
 * The message for a validation error, or null when `err` isn't one.
 * Matches by shape as well as by class: under `tsx` (npm run dev) the shared package can load its own copy of zod,
 * so a ZodError thrown by a settings parser isn't `instanceof` the API's ZodError and used to surface as a 500.
 */
export function validationMessage(err: unknown): string | null {
  const isZod = err instanceof ZodError
    || (typeof err === "object" && err !== null && (err as { name?: unknown }).name === "ZodError" && Array.isArray((err as { issues?: unknown }).issues));
  if (!isZod) return null;
  return (err as { issues: IssueLike[] }).issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; ");
}
