// Health check for the host. Public, and doesn't call the API.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true });
}
