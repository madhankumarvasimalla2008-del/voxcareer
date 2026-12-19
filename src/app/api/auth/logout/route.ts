import { endSession } from "@/lib/server/auth";
import { assertSameOrigin, errorResponse } from "@/lib/server/elevenlabs";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await endSession(); // removes the session from the database and the cookie from the browser
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/auth/logout");
  }
}
