// Health check for the host. Public, and returns only ok / not ok.
// /healthz: the web app is up (used by Railway). /healthz?deep=1: web → API (with its token) → database.
import { apiFetch } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!new URL(req.url).searchParams.has("deep")) return Response.json({ ok: true });
  try {
    await apiFetch("/health?deep=1");
    return Response.json({ ok: true, deep: true });
  } catch {
    return Response.json({ ok: false }, { status: 503 });
  }
}
