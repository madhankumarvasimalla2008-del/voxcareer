import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { getCompanyProfile, requireRole, upsertCompanyProfile } from "@/lib/server/marketplace";
import { CompanyInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    await requireRole(pool, user.id, ["employer", "admin"]);
    return Response.json({ company: await getCompanyProfile(pool, user.id) }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/company");
  }
}

export async function PUT(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = CompanyInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check company profile fields.");
    const company = await upsertCompanyProfile(db(), user.id, parsed.data);
    return Response.json({ company }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/company");
  }
}
