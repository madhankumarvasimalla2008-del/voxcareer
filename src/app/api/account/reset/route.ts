// Reset demo data: profile, resume, translations, transcript, job activity and interview history are cleared.
// The account and its name stay (unlike DELETE /api/account).
import { z } from "zod";
import { resetData } from "@/lib/server/accounts";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    if (!z.object({ confirm: z.literal("RESET") }).strict().safeParse(await req.json().catch(() => null)).success) {
      throw new HttpError(400, "Reset wasn't confirmed. Nothing was changed.");
    }
    return Response.json({ row: await resetData(db(), user.id) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "api/account/reset");
  }
}
