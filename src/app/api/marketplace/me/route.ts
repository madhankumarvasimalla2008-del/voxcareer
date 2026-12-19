import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { getCompanyProfile, getUserRole, getWorkerAvailability, setUserRole } from "@/lib/server/marketplace";
import { ASSIGNABLE_ROLES } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    const role = await getUserRole(pool, user.id);
    const company = role === "employer" ? await getCompanyProfile(pool, user.id) : null;
    const availability = await getWorkerAvailability(pool, user.id);
    return Response.json({ role, company, availability }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/me");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({ role: z.enum(ASSIGNABLE_ROLES) }).safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Choose worker or employer role.");
    const role = await setUserRole(db(), user.id, body.data.role);
    return Response.json({ role }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/me");
  }
}
