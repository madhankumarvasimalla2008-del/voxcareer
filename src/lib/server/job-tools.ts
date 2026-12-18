// Handlers behind the ElevenLabs webhook tools. Pure (jobs and clock passed in) so scripts/ can test them.
// Input is the tool's request body as ElevenLabs sends it; output is schema-validated before it leaves.
import { currentJob, jobDetails, searchJobsForTool, ToolDetailsInput, ToolSearchInput } from "../../features/jobs/search";
import type { JobListing } from "../../features/jobs/types";

type Reply = { status: number; body: unknown };
const invalid = (issues: { path: PropertyKey[] }[]): Reply => ({
  status: 400,
  // Field names only, never the values the caller sent.
  body: { error: "Invalid parameters.", fields: [...new Set(issues.map((i) => i.path.join(".") || "(body)"))] },
});

export function toolSearch(raw: unknown, jobs: JobListing[], now = new Date()): Reply {
  const p = ToolSearchInput.safeParse(raw ?? {});
  if (!p.success) return invalid(p.error.issues);
  return { status: 200, body: searchJobsForTool(jobs, p.data, now) };
}

export function toolDetails(raw: unknown, jobs: JobListing[], now = new Date()): Reply {
  const p = ToolDetailsInput.safeParse(raw);
  if (!p.success) return invalid(p.error.issues);
  const r = currentJob(jobs, p.data.job_id, now);
  if ("error" in r) {
    return r.error === "expired"
      ? { status: 410, body: { error: "This vacancy has closed. Do not offer it." } }
      : { status: 404, body: { error: "No job with that id. Only offer jobs returned by search_jobs." } };
  }
  return { status: 200, body: jobDetails(r.job) };
}
