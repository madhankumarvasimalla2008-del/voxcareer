// Isolated, clearly fictional DEMO marketplace state for Guest Demo mode.
// Every company, worker, request, vacancy, application, and payment record is marked `demo: true`.
// NEVER contacts real employers, NEVER writes to Neon, NEVER shares real phone numbers.
import {
  canTransitionDaily,
  canTransitionMonthly,
  computePaymentStatus,
  type CompanyProfile,
  type DailyStatus,
  type FeedbackRecord,
  type MonthlyApplication,
  type MonthlyStatus,
  type MonthlyVacancy,
  type PaymentRecord,
  type ServiceEngagement,
  type ServiceRequest,
  type WorkerAvailability,
} from "./types";

export const MARKETPLACE_DEMO_KEY = "voxcareer:marketplace-demo:v1";
export const DEMO_COMPANY_OWNER = "demo-company-1";
export const DEMO_WORKER_ID = "demo-worker-self";

export type DemoMarketplaceState = {
  company: CompanyProfile;
  workerSelf: WorkerAvailability;
  directoryWorkers: WorkerAvailability[];
  serviceRequests: ServiceRequest[];
  engagements: ServiceEngagement[];
  vacancies: MonthlyVacancy[];
  applications: MonthlyApplication[];
  payments: PaymentRecord[];
  feedback: FeedbackRecord[];
};

export function createDemoMarketplaceState(now = "2026-12-01T09:00:00.000Z"): DemoMarketplaceState {
  return {
    company: {
      id: "demo-comp-1",
      ownerUserId: DEMO_COMPANY_OWNER,
      name: "Sri Lakshmi Electricals & Maintenance (DEMO)",
      tradeFocus: "Electrician & Plumbing",
      location: "Hyderabad",
      description: "Fictional sample company used to demonstrate daily service requests and monthly hiring.",
      contactNote: "Demo only — no real employer contact",
      verificationStatus: "not_verified",
      demo: true,
    },
    workerSelf: {
      userId: DEMO_WORKER_ID,
      displayName: "Ramesh K. (DEMO Worker)",
      occupation: "Electrician",
      skills: ["House wiring", "MCB & DB installation", "Fault finding", "Inverter setup"],
      experienceYears: 4,
      location: "Hyderabad",
      travelRadiusKm: 15,
      available: true,
      jobTypes: ["daily", "monthly"],
      expectedDailyRate: 850,
      expectedMonthlySalary: 20000,
      languages: ["Telugu", "Hindi", "English"],
      shareContactConsent: false,
      verificationStatus: "not_verified",
      demo: true,
    },
    directoryWorkers: [
      {
        userId: DEMO_WORKER_ID,
        displayName: "Ramesh K. (DEMO Worker)",
        occupation: "Electrician",
        skills: ["House wiring", "MCB & DB installation", "Fault finding", "Inverter setup"],
        experienceYears: 4,
        location: "Hyderabad",
        travelRadiusKm: 15,
        available: true,
        jobTypes: ["daily", "monthly"],
        expectedDailyRate: 850,
        expectedMonthlySalary: 20000,
        languages: ["Telugu", "Hindi", "English"],
        shareContactConsent: false,
        verificationStatus: "not_verified",
        demo: true,
      },
      {
        userId: "demo-worker-2",
        displayName: "Suresh M. (DEMO Worker)",
        occupation: "Motorcycle / Auto Mechanic",
        skills: ["Engine servicing", "Brake repair", "Clutch & gear work"],
        experienceYears: 5,
        location: "Hyderabad",
        travelRadiusKm: 12,
        available: true,
        jobTypes: ["daily", "monthly"],
        expectedDailyRate: 900,
        expectedMonthlySalary: 22000,
        languages: ["Telugu", "Hindi"],
        shareContactConsent: false,
        verificationStatus: "not_verified",
        demo: true,
      },
      {
        userId: "demo-worker-3",
        displayName: "Anitha R. (DEMO Worker)",
        occupation: "Tailor",
        skills: ["Women's stitching", "Alterations", "Industrial machine"],
        experienceYears: 3,
        location: "Vijayawada",
        travelRadiusKm: 8,
        available: true,
        jobTypes: ["monthly"],
        expectedDailyRate: 650,
        expectedMonthlySalary: 16000,
        languages: ["Telugu", "English"],
        shareContactConsent: false,
        verificationStatus: "not_verified",
        demo: true,
      },
    ],
    serviceRequests: [
      {
        id: "demo-req-1",
        companyId: "demo-comp-1",
        companyName: "Sri Lakshmi Electricals & Maintenance (DEMO)",
        ownerUserId: DEMO_COMPANY_OWNER,
        title: "2BHK Switchboard & MCB Check (DEMO)",
        trade: "Electrician",
        requiredSkills: ["House wiring", "MCB & DB installation"],
        description: "Sample daily service request: inspect tripping MCB and replace two modular switches.",
        location: "Hyderabad",
        urgency: "urgent",
        expectedDuration: "4 hours",
        budgetAmount: 1100,
        workersNeeded: 1,
        schedule: "Tomorrow, 10 AM – 2 PM",
        status: "OPEN",
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
      {
        id: "demo-req-2",
        companyId: "demo-comp-1",
        companyName: "Sri Lakshmi Electricals & Maintenance (DEMO)",
        ownerUserId: DEMO_COMPANY_OWNER,
        title: "Two-Wheeler Fleet Servicing (DEMO)",
        trade: "Motorcycle / Auto Mechanic",
        requiredSkills: ["Engine servicing", "Brake repair"],
        description: "Sample request: oil change and brake inspection for 4 delivery scooters.",
        location: "Hyderabad",
        urgency: "normal",
        expectedDuration: "1 day",
        budgetAmount: 1800,
        workersNeeded: 1,
        schedule: "This weekend",
        status: "MATCHED",
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
    ],
    engagements: [
      {
        id: "demo-eng-1",
        requestId: "demo-req-2",
        workerUserId: "demo-worker-2",
        workerName: "Suresh M. (DEMO Worker)",
        status: "OFFERED",
        workerNote: "Can finish all 4 scooters in one day.",
        offerAmount: 1800,
        agreedAmount: null,
        consentAt: now,
        shareContact: false,
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
    ],
    vacancies: [
      {
        id: "demo-vac-1",
        companyId: "demo-comp-1",
        companyName: "Sri Lakshmi Electricals & Maintenance (DEMO)",
        ownerUserId: DEMO_COMPANY_OWNER,
        title: "Residential Electrician — Monthly (DEMO)",
        trade: "Electrician",
        description: "Sample monthly contract for apartment complex maintenance. Not a real vacancy.",
        requiredSkills: ["House wiring", "Fault finding", "Inverter setup"],
        location: "Hyderabad",
        salaryMin: 18000,
        salaryMax: 24000,
        durationMonths: 12,
        workingDays: "Mon–Sat",
        workingHours: "9 AM – 6 PM",
        benefits: "Weekly off, tea allowance (sample terms)",
        experienceYears: 2,
        vacanciesCount: 2,
        status: "PUBLISHED",
        createdAt: now,
        updatedAt: now,
        demo: true,
      },
    ],
    applications: [],
    payments: [
      {
        id: "demo-pay-1",
        ownerUserId: DEMO_COMPANY_OWNER,
        workerUserId: DEMO_WORKER_ID,
        kind: "daily",
        refId: "demo-req-old",
        label: "Sample: Inverter Battery Setup (DEMO)",
        agreedAmount: 1200,
        amountPaid: 600,
        status: "PARTIALLY_PAID",
        paymentDate: now.slice(0, 10),
        referenceNote: "DEMO-REF-001 (payment record only — no real transfer)",
        createdAt: now,
        demo: true,
      },
    ],
    feedback: [
      {
        id: "demo-fb-1",
        fromUserId: DEMO_COMPANY_OWNER,
        fromName: "Sri Lakshmi Electricals (DEMO)",
        toUserId: DEMO_WORKER_ID,
        kind: "daily",
        refId: "demo-req-old",
        rating: 5,
        comment: "Sample feedback: punctual and neat wiring work. (Fictional demo record)",
        createdAt: now,
        demo: true,
      },
    ],
  };
}

export function transitionDemoDaily(
  state: DemoMarketplaceState,
  engagementId: string,
  nextStatus: DailyStatus,
  extra?: { offerAmount?: number; agreedAmount?: number },
): DemoMarketplaceState {
  const target = state.engagements.find((e) => e.id === engagementId);
  if (!target || !canTransitionDaily(target.status, nextStatus)) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    engagements: state.engagements.map((e) =>
      e.id === engagementId
        ? {
            ...e,
            status: nextStatus,
            offerAmount: extra?.offerAmount ?? e.offerAmount,
            agreedAmount: extra?.agreedAmount ?? (nextStatus === "ACCEPTED" ? e.offerAmount : e.agreedAmount),
            updatedAt: now,
          }
        : e,
    ),
    serviceRequests: state.serviceRequests.map((r) =>
      r.id === target.requestId ? { ...r, status: nextStatus, updatedAt: now } : r,
    ),
  };
}

export function transitionDemoMonthly(
  state: DemoMarketplaceState,
  appId: string,
  nextStatus: MonthlyStatus,
  offer?: { salary?: number; durationMonths?: number; terms?: string },
): DemoMarketplaceState {
  const target = state.applications.find((a) => a.id === appId);
  if (!target || !canTransitionMonthly(target.status, nextStatus)) return state;
  const now = new Date().toISOString();
  return {
    ...state,
    applications: state.applications.map((a) =>
      a.id === appId
        ? {
            ...a,
            status: nextStatus,
            offerSalary: offer?.salary ?? a.offerSalary,
            offerDurationMonths: offer?.durationMonths ?? a.offerDurationMonths,
            offerTerms: offer?.terms ?? a.offerTerms,
            updatedAt: now,
          }
        : a,
    ),
  };
}

export function recordDemoPayment(
  state: DemoMarketplaceState,
  input: {
    workerUserId: string;
    kind: "daily" | "monthly";
    refId: string;
    label: string;
    agreedAmount: number;
    amountPaid: number;
    disputed?: boolean;
    paymentDate?: string | null;
    referenceNote?: string;
  },
): DemoMarketplaceState {
  const now = new Date().toISOString();
  const status = computePaymentStatus(input.agreedAmount, input.amountPaid, input.disputed);
  const rec: PaymentRecord = {
    id: `demo-pay-${Date.now().toString(36)}`,
    ownerUserId: DEMO_COMPANY_OWNER,
    workerUserId: input.workerUserId,
    kind: input.kind,
    refId: input.refId,
    label: input.label,
    agreedAmount: input.agreedAmount,
    amountPaid: input.amountPaid,
    status,
    paymentDate: input.paymentDate ?? now.slice(0, 10),
    referenceNote: input.referenceNote || "DEMO record only — no real transfer",
    createdAt: now,
    demo: true,
  };
  return { ...state, payments: [rec, ...state.payments] };
}
