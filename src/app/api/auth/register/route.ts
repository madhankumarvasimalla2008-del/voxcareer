// DEMO account sign-up: name, email, password. No email verification (see README: Demo accounts).
import { createSession, createUser, Registration } from "@/lib/server/accounts";
import { setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { clientIp, hit, REGISTER_IP, tooMany } from "@/lib/server/rate-limit";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const body = Registration.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, body.error.issues[0]?.message ?? "Check the form and try again.");
    const perIp = await hit(db(), REGISTER_IP, [clientIp(req)]); // counted for valid sign-up attempts, before any work
    if (!perIp.allowed) return tooMany(perIp, "new accounts from your network");
    const user = await createUser(db(), body.data);
    await setSessionCookie(await createSession(db(), user.id));
    return Response.json({ user }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/auth/register");
  }
}
