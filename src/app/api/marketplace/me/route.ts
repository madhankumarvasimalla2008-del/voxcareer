import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import {
  assignInitialRole,
  getCompanyProfile,
  getUserRoleRecord,
  getWorkerAvailability,
} from "@/lib/server/marketplace";
import { ASSIGNABLE_ROLES } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    const { role, explicit } = await getUserRoleRecord(pool, user.id);
    const company = role === "employer" || role === "admin" ? await getCompanyProfile(pool, user.id) : null;
    const availability = role === "worker" || role === "admin" ? await getWorkerAvailability(pool, user.id) : null;
    return Response.json({ role, roleAssigned: explicit, company, availability }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/me");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({ role: z.enum(ASSIGNABLE_ROLES) }).strict().safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Choose worker or employer role.");
    // Only sets the INITIAL role — refuses to silently overwrite an existing role (409) or assign admin.
    const role = await assignInitialRole(db(), user.id, body.data.role);
    return Response.json({ role, roleAssigned: true }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/me");
  }
}
