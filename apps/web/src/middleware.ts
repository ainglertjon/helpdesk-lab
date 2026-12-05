import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, currentToken, sameString, signInRequired } from "@/lib/session";

// Every page needs the session cookie when APP_PASSWORD is set. Without it, everything is open (local dev).
export async function middleware(req: NextRequest) {
  if (!signInRequired()) return NextResponse.next();
  const want = await currentToken();
  const got = req.cookies.get(SESSION_COOKIE)?.value;
  if (want && got && sameString(got, want)) return NextResponse.next();

  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (req.nextUrl.pathname !== "/") url.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!login|healthz|_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
