// Stand-in for src/lib/server/auth.ts in the offline route checks (aliased in by jiti): routes run without a
// Next request or a database. Signed in as a fixed fictional user unless a test sets `signedIn = false`.
import { HttpError } from "@/lib/server/elevenlabs";

export const session: { signedIn: boolean; guest?: boolean } = { signedIn: true };

export async function requireUser() {
  if (!session.signedIn) throw new HttpError(401, "Please log in to continue.");
  return { id: "00000000-0000-4000-8000-000000000001", email: "test.user@example.com" };
}

/** Same session flag; `guest` simulates the guest demo when signed out. */
export async function requireUserOrGuest() {
  if (session.signedIn) return { id: (await requireUser()).id, guest: false };
  if (session.guest) return { id: "guest:0123456789abcdef", guest: true };
  throw new HttpError(401, "Please log in or continue as a guest.");
}
