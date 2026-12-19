// Transparent, deterministic matching engine for daily service requests & monthly contracts.
// Explains every reason in plain language. NEVER invents AI accuracy percentages or fake verification badges.
import type { MonthlyVacancy, ServiceRequest, WorkerAvailability } from "./types";

export type MatchExplanation = {
  matchedSkills: string[];
  missingSkills: string[];
  tradeMatch: boolean;
  locationMatch: boolean;
  availabilityMatch: boolean;
  experienceMatch: boolean;
  budgetMatch: boolean;
  reasons: string[];
  /** Internal deterministic ranking key only — never shown as a fake "AI %" score. */
  rankKey: number;
};

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const fuzzy = (a: string, b: string) => {
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
};

function compareSkills(required: string[], workerSkills: string[]) {
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  for (const r of required) {
    if (workerSkills.some((ws) => fuzzy(ws, r))) matchedSkills.push(r);
    else missingSkills.push(r);
  }
  return { matchedSkills, missingSkills };
}

export function matchWorkerToRequest(worker: WorkerAvailability, req: ServiceRequest): MatchExplanation {
  const { matchedSkills, missingSkills } = compareSkills(req.requiredSkills, worker.skills);
  const tradeMatch = fuzzy(worker.occupation, req.trade);
  const locationMatch = fuzzy(worker.location, req.location);
  const availabilityMatch = worker.available && worker.jobTypes.includes("daily");
  const experienceMatch = true; // daily requests prioritize hands-on skills over strict tenure
  const budgetMatch = worker.expectedDailyRate <= 0 || req.budgetAmount >= worker.expectedDailyRate;

  const reasons: string[] = [];
  reasons.push(tradeMatch ? `Trade matches (${req.trade}).` : `Different trade (${worker.occupation || "not set"} vs ${req.trade}).`);
  if (req.requiredSkills.length) {
    reasons.push(`${matchedSkills.length} of ${req.requiredSkills.length} required skills match.`);
  }
  if (missingSkills.length) reasons.push(`Missing skills: ${missingSkills.join(", ")}.`);
  reasons.push(locationMatch ? `Same area (${req.location}).` : `Different area (${worker.location} vs ${req.location}, willing to travel ${worker.travelRadiusKm} km).`);
  reasons.push(availabilityMatch ? "Available for daily service jobs." : "Currently not marked available for daily jobs.");
  reasons.push(
    budgetMatch
      ? `Budget (₹${req.budgetAmount}) fits expected daily rate.`
      : `Budget (₹${req.budgetAmount}) is below expected rate (₹${worker.expectedDailyRate}).`,
  );

  const rankKey =
    (tradeMatch ? 20 : 0) +
    matchedSkills.length * 10 +
    (locationMatch ? 8 : 0) +
    (availabilityMatch ? 6 : 0) +
    (budgetMatch ? 4 : 0);

  return { matchedSkills, missingSkills, tradeMatch, locationMatch, availabilityMatch, experienceMatch, budgetMatch, reasons, rankKey };
}

export function matchWorkerToVacancy(worker: WorkerAvailability, vac: MonthlyVacancy): MatchExplanation {
  const { matchedSkills, missingSkills } = compareSkills(vac.requiredSkills, worker.skills);
  const tradeMatch = fuzzy(worker.occupation, vac.trade);
  const locationMatch = fuzzy(worker.location, vac.location);
  const availabilityMatch = worker.available && worker.jobTypes.includes("monthly");
  const experienceMatch = worker.experienceYears >= vac.experienceYears;
  const budgetMatch = worker.expectedMonthlySalary <= 0 || vac.salaryMax >= worker.expectedMonthlySalary;

  const reasons: string[] = [];
  reasons.push(tradeMatch ? `Trade matches (${vac.trade}).` : `Different trade (${worker.occupation || "not set"} vs ${vac.trade}).`);
  if (vac.requiredSkills.length) {
    reasons.push(`${matchedSkills.length} of ${vac.requiredSkills.length} required skills match.`);
  }
  if (missingSkills.length) reasons.push(`Missing skills: ${missingSkills.join(", ")}.`);
  reasons.push(
    experienceMatch
      ? `Meets experience (${worker.experienceYears} yr vs ${vac.experienceYears} yr needed).`
      : `Needs ${vac.experienceYears} yr experience (worker lists ${worker.experienceYears} yr).`,
  );
  reasons.push(locationMatch ? `Same city/area (${vac.location}).` : `Different area (${worker.location} vs ${vac.location}).`);
  reasons.push(availabilityMatch ? "Open to monthly contracts." : "Not currently set for monthly contracts.");
  reasons.push(
    budgetMatch
      ? `Salary range (₹${vac.salaryMin.toLocaleString("en-IN")}–₹${vac.salaryMax.toLocaleString("en-IN")}/mo) fits expectation.`
      : `Top salary (₹${vac.salaryMax.toLocaleString("en-IN")}/mo) is below expectation (₹${worker.expectedMonthlySalary.toLocaleString("en-IN")}).`,
  );

  const rankKey =
    (tradeMatch ? 20 : 0) +
    matchedSkills.length * 10 +
    (experienceMatch ? 8 : 0) +
    (locationMatch ? 8 : 0) +
    (availabilityMatch ? 6 : 0) +
    (budgetMatch ? 4 : 0);

  return { matchedSkills, missingSkills, tradeMatch, locationMatch, availabilityMatch, experienceMatch, budgetMatch, reasons, rankKey };
}
