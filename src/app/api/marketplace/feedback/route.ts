import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { createFeedback, listFeedbackForUser } from "@/lib/server/marketplace";
import { FeedbackInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const feedback = await listFeedbackForUser(db(), user.id);
    return Response.json({ feedback }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/feedback");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = FeedbackInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check feedback fields.");
    const feedback = await createFeedback(db(), user.id, parsed.data);
    return Response.json({ feedback }, { status: 201, headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/feedback");
  }
}
