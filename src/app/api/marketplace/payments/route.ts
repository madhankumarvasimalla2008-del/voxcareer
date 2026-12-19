import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { listPaymentsForUser, recordPayment } from "@/lib/server/marketplace";
import { PaymentRecordInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const payments = await listPaymentsForUser(db(), user.id);
    return Response.json({ payments }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/payments");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = PaymentRecordInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check payment record fields.");
    const payment = await recordPayment(db(), user.id, parsed.data);
    return Response.json({ payment }, { status: 201, headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/payments");
  }
}
