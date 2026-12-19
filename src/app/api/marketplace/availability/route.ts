import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { getWorkerAvailability, requireRole, upsertWorkerAvailability } from "@/lib/server/marketplace";
import { WorkerAvailabilityInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    await requireRole(pool, user.id, ["worker", "admin"]);
    return Response.json({ availability: await getWorkerAvailability(pool, user.id) }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/availability");
  }
}

export async function PUT(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = WorkerAvailabilityInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check availability fields.");
    const availability = await upsertWorkerAvailability(db(), user.id, parsed.data);
    return Response.json({ availability }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/availability");
  }
}
