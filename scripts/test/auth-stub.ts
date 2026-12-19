// Stand-in for src/lib/server/auth.ts in the offline route checks (aliased in by jiti): routes run without a
// Next request or a database. Signed in as a fixed fictional user unless a test sets `signedIn = false`.
import { HttpError } from "@/lib/server/elevenlabs";

export const session = { signedIn: true };

export async function requireUser() {
  if (!session.signedIn) throw new HttpError(401, "Please log in to continue.");
  return { id: "00000000-0000-4000-8000-000000000001", email: "test.user@example.com" };
}
