// Sends visitors without a session cookie from app pages to /login. A fast convenience only: it checks that the
// cookie exists, not that it's valid. Every API route verifies the session against the database (requireUser),
// and the app loads nothing without that check, so an expired or forged cookie gets a 401 and the login page.
import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath } from "./lib/cloud";

const SESSION_COOKIE = "voxcareer_session"; // same name as src/lib/server/auth.ts (kept free of server imports)
const GUEST_COOKIE = "voxcareer_guest"; // guest demo token set by /api/auth/guest (same format as src/lib/server/auth.ts)

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const hasSession = !!request.cookies.get(SESSION_COOKIE)?.value;
  const hasGuest = /^g_[0-9a-f]{32}$/.test(request.cookies.get(GUEST_COOKIE)?.value ?? "");
  if (!hasSession && !hasGuest && !isPublicPath(path)) {
    return NextResponse.redirect(new URL(`/login?next=${encodeURIComponent(path + request.nextUrl.search)}`, request.url));
  }
  return NextResponse.next();
}

export const config = {
  // App pages only: not API routes (they answer 401 themselves), static files or images.
  matcher: ["/((?!api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
