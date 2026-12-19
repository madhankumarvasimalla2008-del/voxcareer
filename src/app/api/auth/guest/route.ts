// Guest demo: POST starts it (sets the guest cookie), DELETE ends it. No database involved.
import { endGuest, guestModeEnabled, startGuest } from "@/lib/server/auth";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    if (!guestModeEnabled()) throw new HttpError(403, "The guest demo is turned off on this server. Please log in.");
    await startGuest();
    return Response.json({ guest: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/auth/guest");
  }
}

export async function DELETE(req: Request) {
  try {
    assertSameOrigin(req);
    await endGuest();
    return Response.json({ ok: true });
  } catch (e) {
    return errorResponse(e, "api/auth/guest");
  }
}
