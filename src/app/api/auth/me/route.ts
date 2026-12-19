import { cookies } from "next/headers";
import { requireUser, SESSION_COOKIE } from "@/lib/server/auth";
import { errorResponse, HttpError } from "@/lib/server/elevenlabs";

/** The signed-in demo user ({ user }), or 401 (an expired or invalid cookie is removed). */
export async function GET() {
  try {
    return Response.json({ user: await requireUser() }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof HttpError && e.status === 401) (await cookies()).delete(SESSION_COOKIE);
    return errorResponse(e, "api/auth/me");
  }
}
