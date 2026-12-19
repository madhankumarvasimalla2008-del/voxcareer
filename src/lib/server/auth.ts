// Server-only: the demo session cookie. Every user-facing API route calls requireUser() first (the proxy's
// redirect is a convenience for pages, not the security boundary).
import { cookies } from "next/headers";
import { deleteSession, SESSION_DAYS, userForToken, type DemoUser } from "./accounts";
import { db } from "./db";
import { HttpError } from "./elevenlabs";

export const SESSION_COOKIE = "voxcareer_session";

/** The signed-in demo user, or 401. */
export async function requireUser(): Promise<DemoUser> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = token ? await userForToken(db(), token) : null;
  if (!user) throw new HttpError(401, "Please log in to continue.");
  return user;
}

/** httpOnly: scripts can't read it. SameSite=Lax: not sent on cross-site POSTs. Secure on HTTPS deployments. */
export async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endSession() {
  const store = await cookies();
  await deleteSession(db(), store.get(SESSION_COOKIE)?.value).catch(() => {}); // the cookie goes regardless
  store.delete(SESSION_COOKIE);
}
