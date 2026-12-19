import { checkCredentials, createSession, Credentials } from "@/lib/server/accounts";
import { setSessionCookie } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { getUserRole } from "@/lib/server/marketplace";
import { clear, clientIp, hit, LOGIN_FAIL, LOGIN_IP, peek, tooMany } from "@/lib/server/rate-limit";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const ip = clientIp(req);
    const perIp = await hit(db(), LOGIN_IP, [ip]); // every attempt from this IP
    if (!perIp.allowed) return tooMany(perIp, "login attempts from your network");
    const body = Credentials.safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, body.error.issues[0]?.message ?? "Enter your email and password.");
    const failKey = [ip, body.data.email];
    const failures = await peek(db(), LOGIN_FAIL, failKey); // refused before the password is even checked
    if (!failures.allowed) return tooMany(failures, "failed logins for this account");
    const user = await checkCredentials(db(), body.data.email, body.data.password);
    if (!user) {
      await hit(db(), LOGIN_FAIL, failKey);
      throw new HttpError(401, "That email and password don't match. Check them and try again.");
    }
    const pool = db();
    await clear(pool, LOGIN_FAIL, failKey); // a successful login starts the count again
    await setSessionCookie(await createSession(pool, user.id));
    let role: "worker" | "employer" | "admin" = "worker";
    try {
      role = await getUserRole(pool, user.id);
    } catch (e) {
      if ((e as { code?: string })?.code !== "42P01") throw e;
    }
    return Response.json({ user, role }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/auth/login");
  }
}
