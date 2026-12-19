// Job search for /find-work and Vox's search_jobs / get_job_details tools.
// Input and output are both schema-validated; results come only from listVacancies().
import { z } from "zod";
import { assertSameOrigin, errorResponse, HttpError } from "@/lib/server/elevenlabs";
import { listVacancies } from "@/lib/server/job-source";
import { currentJob, jobDetails, searchJobs, SearchInput } from "@/features/jobs/search";
import { requireUserOrGuest } from "@/lib/server/auth";

const Body = z.union([z.object({ job_id: z.string().min(1).max(80) }).strict(), SearchInput]);

export async function POST(req: Request) {
  try {
    assertSameOrigin(req);
    await requireUserOrGuest(); // signed-in users or the guest demo (401 otherwise)
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new HttpError(400, "Invalid search request.");
    const jobs = await listVacancies();
    const body = parsed.data;
    if ("job_id" in body) {
      const r = currentJob(jobs, body.job_id);
      if ("error" in r) throw new HttpError(r.error === "expired" ? 410 : 404, r.error === "expired" ? "This vacancy has closed." : "No job with that id.");
      return Response.json(jobDetails(r.job), { headers: { "Cache-Control": "no-store" } });
    }
    return Response.json(searchJobs(jobs, body), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return errorResponse(e, "jobs/search");
  }
}
