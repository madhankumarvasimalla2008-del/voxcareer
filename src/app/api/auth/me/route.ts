import { cookies } from "next/headers";
import { guestToken, requireUser, SESSION_COOKIE } from "@/lib/server/auth";
import { errorResponse, HttpError } from "@/lib/server/elevenlabs";

/** The signed-in demo user ({ user }), the guest demo ({ guest: true }), or 401 (an invalid cookie is removed). */
export async function GET() {
  try {
    return Response.json({ user: await requireUser() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) (await cookies()).delete(SESSION_COOKIE);
    if (e instanceof HttpError && (await guestToken())) return Response.json({ guest: true }, { headers: { "Cache-Control": "no-store" } });
    return errorResponse(e, "api/auth/me");
  }
}
