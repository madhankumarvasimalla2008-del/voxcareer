import { z } from "zod";
import { requireUser } from "@/lib/server/auth";
import { db } from "@/lib/server/db";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import {
  createMonthlyVacancy,
  getUserRole,
  listApplicationsForUser,
  listMonthlyVacanciesForUser,
  transitionMonthlyApplication,
} from "@/lib/server/marketplace";
import { MONTHLY_STATUSES, MonthlyVacancyInput } from "@/features/marketplace/types";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  try {
    const user = await requireUser();
    const pool = db();
    const role = await getUserRole(pool, user.id);
    const [vacancies, applications] = await Promise.all([
      listMonthlyVacanciesForUser(pool, user.id, role),
      listApplicationsForUser(pool, user.id, role),
    ]);
    return Response.json({ vacancies, applications }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/vacancies");
  }
}

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const parsed = MonthlyVacancyInput.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, parsed.error.issues[0]?.message ?? "Check monthly vacancy fields.");
    const vacancy = await createMonthlyVacancy(db(), user.id, parsed.data);
    return Response.json({ vacancy }, { status: 201, headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/vacancies");
  }
}

export async function PATCH(req: Request) {
  try {
    assertSameOrigin(req);
    const user = await requireUser();
    const body = z.object({
      vacancyId: z.string().min(1),
      nextStatus: z.enum(MONTHLY_STATUSES),
      workerUserId: z.string().optional(),
      coverNote: z.string().max(400).optional(),
      shareContact: z.boolean().optional(),
      offerSalary: z.number().int().min(0).optional(),
      offerDurationMonths: z.number().int().min(1).optional(),
      offerTerms: z.string().max(400).optional(),
    }).safeParse(await req.json().catch(() => null));
    if (!body.success) throw new HttpError(400, "Invalid application transition.");
    const application = await transitionMonthlyApplication(db(), user.id, body.data.vacancyId, body.data.nextStatus, {
      workerUserId: body.data.workerUserId,
      coverNote: body.data.coverNote,
      shareContact: body.data.shareContact,
      offerSalary: body.data.offerSalary,
      offerDurationMonths: body.data.offerDurationMonths,
      offerTerms: body.data.offerTerms,
    });
    return Response.json({ application }, { headers: noStore });
  } catch (e) {
    return errorResponse(e, "api/marketplace/vacancies");
  }
}
