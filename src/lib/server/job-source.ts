// Where vacancies come from. The only place to change when a real verified-vacancy provider or an
// employer database exists: return its listings here (with verified_employer set by that provider's
// verification, and expires_at so closed vacancies drop out of search).
// ponytail: demo dataset only; employer-portal jobs live in each browser's storage and aren't searchable here yet.
import { DEMO_JOBS } from "../../features/jobs/demo-jobs";
import type { JobListing } from "../../features/jobs/types";

export async function listVacancies(): Promise<JobListing[]> {
  return DEMO_JOBS;
}
