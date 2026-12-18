import { Suspense } from "react";
import { PageSkeleton } from "@/components/states";
import { JobDetails } from "./job-details";

// Job ids include employer-demo jobs created in the browser, so params are runtime data (needs Suspense).
export default function JobPage() {
  return <Suspense fallback={<PageSkeleton />}><JobDetails /></Suspense>;
}
