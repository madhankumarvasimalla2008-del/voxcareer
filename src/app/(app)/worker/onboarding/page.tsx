import { Suspense } from "react";
import { PageSkeleton } from "@/components/states";
import { WorkerOnboardingWizard } from "@/features/worker-onboarding/worker-onboarding-wizard";

export default function WorkerOnboardingPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <WorkerOnboardingWizard />
    </Suspense>
  );
}
