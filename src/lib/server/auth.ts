// Server-only: the demo session cookie. Every user-facing API route calls requireUser() first (the proxy's
// redirect is a convenience for pages, not the security boundary).
import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { deleteSession, SESSION_DAYS, userForToken, type DemoUser } from "./accounts";
import { db } from "./db";
import { HttpError } from "./elevenlabs";

export const SESSION_COOKIE = "voxcareer_session";
/** Guest demo: no database, no account. Grants the AI feature routes only (requireUserOrGuest), never account data. */
export const GUEST_COOKIE = "voxcareer_guest";
const GUEST_TOKEN = /^g_[0-9a-f]{32}$/;
const GUEST_DAYS = 7;

/** On unless GUEST_MODE=off (kill switch for the guest demo). */
export const guestModeEnabled = () => process.env.GUEST_MODE?.trim().toLowerCase() !== "off";

/** The signed-in demo user, or 401. */
export async function requireUser(): Promise<DemoUser> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const user = token ? await userForToken(db(), token) : null;
  if (!user) throw new HttpError(401, "Please log in to continue.");
  return user;
}

/** The guest token from the cookie, if guest mode is on and it's well formed. */
export async function guestToken(): Promise<string | null> {
  const value = (await cookies()).get(GUEST_COOKIE)?.value;
  return guestModeEnabled() && value && GUEST_TOKEN.test(value) ? value : null;
}

/**
 * For the AI feature routes (profile extraction, translation, voice, job search): a signed-in user, or else a guest
 * who started the demo. Account routes keep requireUser(). A guest's id is per browser, never a database id.
 */
export async function requireUserOrGuest(): Promise<{ id: string; guest: boolean }> {
  const hasSession = !!(await cookies()).get(SESSION_COOKIE)?.value;
  let failure: unknown = null;
  if (hasSession) {
    try { return { id: (await requireUser()).id, guest: false }; } catch (e) {
      if (!(e instanceof HttpError)) throw e;
      failure = e; // invalid session or no database: a guest cookie still works
    }
  }
  const token = await guestToken();
  if (token) return { id: `guest:${token.slice(2, 18)}`, guest: true };
  throw failure ?? new HttpError(401, "Please log in or continue as a guest.");
}

/** Starts (or keeps) the guest demo cookie. httpOnly like the session cookie. */
export async function startGuest() {
  if (await guestToken()) return;
  (await cookies()).set(GUEST_COOKIE, `g_${randomBytes(16).toString("hex")}`, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: GUEST_DAYS * 86_400,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endGuest() {
  (await cookies()).delete(GUEST_COOKIE);
}

/** httpOnly: scripts can't read it. SameSite=Lax: not sent on cross-site POSTs. Secure on HTTPS deployments. */
export async function setSessionCookie(token: string) {
  const store = await cookies();
  if (store.get(GUEST_COOKIE)) store.delete(GUEST_COOKIE); // a real login ends the guest demo
  store.set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: SESSION_DAYS * 86_400,
    secure: process.env.NODE_ENV === "production",
  });
}

export async function endSession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  try { if (token) await deleteSession(db(), token); } catch { /* no database: the cookie goes regardless */ }
  store.delete(SESSION_COOKIE);
  store.delete(GUEST_COOKIE);
}
