import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import {
  createServiceRequest,
  getUserRole,
  listAvailableWorkersForEmployer,
  listEngagementsForUser,
  listServiceRequestsForUser,
  transitionDailyEngagement,
} from "@/lib/server/marketplace";
import { DAILY_STATUSES, ServiceRequestInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    const role = await getUserRole(pool, user.id);
    const [requests, engagements, directoryWorkers] = await Promise.all([
      listServiceRequestsForUser(pool, user.id, role),
      listEngagementsForUser(pool, user.id, role),
      role === "employer" || role === "admin" ? listAvailableWorkersForEmployer(pool, user.id) : Promise.resolve([]),
    ]);
    return Response.json({ requests, engagements, directoryWorkers }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/requests");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = ServiceRequestInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check service request fields.");
    const request = await createServiceRequest(db(), user.id, parsed.data);
    return Response.json({ request }, { status: 201, headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/requests");
  }
}

export async function PATCH(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({
      requestId: z.string().min(1),
      nextStatus: z.enum(DAILY_STATUSES),
      workerUserId: z.string().optional(),
      offerAmount: z.number().int().min(0).optional(),
      workerNote: z.string().max(400).optional(),
      shareContact: z.boolean().optional(),
    }).safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Invalid state transition request.");
    const engagement = await transitionDailyEngagement(db(), user.id, body.data.requestId, body.data.nextStatus, {
      workerUserId: body.data.workerUserId,
      offerAmount: body.data.offerAmount,
      workerNote: body.data.workerNote,
      shareContact: body.data.shareContact,
    });
    return Response.json({ engagement }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/requests");
  }
}
