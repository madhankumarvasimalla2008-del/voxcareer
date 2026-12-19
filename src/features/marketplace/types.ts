// Pure marketplace domain types, Zod schemas, and strict state-machine transition guards.
// Zero React, Next.js, or database imports so scripts/check-marketplace.ts can test directly via jiti.
import { z } from "zod";

export const USER_ROLES = ["worker", "employer", "admin"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Self-selectable roles during signup/setup. Admin can NEVER be self-assigned. */
export const ASSIGNABLE_ROLES = ["worker", "employer"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const DAILY_STATUSES = [
  "OPEN",
  "MATCHED",
  "WORKER_INTERESTED",
  "OFFERED",
  "ACCEPTED",
  "IN_PROGRESS",
  "COMPLETED",
  "PAYMENT_RECORDED",
  "CLOSED",
  "REJECTED",
  "CANCELLED",
  "DISPUTED",
] as const;
export type DailyStatus = (typeof DAILY_STATUSES)[number];

export const DAILY_TRANSITIONS: Record<DailyStatus, readonly DailyStatus[]> = {
  OPEN: ["MATCHED", "WORKER_INTERESTED", "CANCELLED"],
  MATCHED: ["WORKER_INTERESTED", "OFFERED", "CANCELLED"],
  WORKER_INTERESTED: ["OFFERED", "REJECTED", "CANCELLED"],
  OFFERED: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["IN_PROGRESS", "CANCELLED", "DISPUTED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED", "DISPUTED"],
  COMPLETED: ["PAYMENT_RECORDED", "DISPUTED"],
  PAYMENT_RECORDED: ["CLOSED", "DISPUTED"],
  CLOSED: [],
  REJECTED: [],
  CANCELLED: [],
  DISPUTED: ["PAYMENT_RECORDED", "CLOSED", "CANCELLED"],
};

export function canTransitionDaily(from: DailyStatus, to: DailyStatus): boolean {
  return DAILY_TRANSITIONS[from].includes(to);
}

/** Server-enforced actor guard: employers cannot accept offers for workers; workers cannot issue offers. */
export function canActorTransitionDaily(isOwner: boolean, nextStatus: DailyStatus): boolean {
  if (nextStatus === "WORKER_INTERESTED") return !isOwner;
  if (nextStatus === "OFFERED" || nextStatus === "PAYMENT_RECORDED" || nextStatus === "CLOSED") return isOwner;
  if (nextStatus === "ACCEPTED") return !isOwner;
  return true; // REJECTED, IN_PROGRESS, COMPLETED, CANCELLED, DISPUTED allowed by participant
}

export const MONTHLY_STATUSES = [
  "DRAFT",
  "PUBLISHED",
  "APPLICATIONS_RECEIVED",
  "SHORTLISTED",
  "INTERVIEW",
  "OFFER_SENT",
  "ACCEPTED",
  "ACTIVE_EMPLOYMENT",
  "COMPLETED",
  "WITHDRAWN",
  "REJECTED",
  "CANCELLED",
] as const;
export type MonthlyStatus = (typeof MONTHLY_STATUSES)[number];

export const MONTHLY_TRANSITIONS: Record<MonthlyStatus, readonly MonthlyStatus[]> = {
  DRAFT: ["PUBLISHED", "CANCELLED"],
  PUBLISHED: ["APPLICATIONS_RECEIVED", "CANCELLED"],
  APPLICATIONS_RECEIVED: ["SHORTLISTED", "INTERVIEW", "OFFER_SENT", "WITHDRAWN", "REJECTED"],
  SHORTLISTED: ["INTERVIEW", "OFFER_SENT", "WITHDRAWN", "REJECTED"],
  INTERVIEW: ["OFFER_SENT", "WITHDRAWN", "REJECTED"],
  OFFER_SENT: ["ACCEPTED", "WITHDRAWN", "REJECTED"],
  ACCEPTED: ["ACTIVE_EMPLOYMENT", "WITHDRAWN", "CANCELLED"],
  ACTIVE_EMPLOYMENT: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  WITHDRAWN: [],
  REJECTED: [],
  CANCELLED: [],
};

export function canTransitionMonthly(from: MonthlyStatus, to: MonthlyStatus): boolean {
  return MONTHLY_TRANSITIONS[from].includes(to);
}

/** Server-enforced actor guard for monthly employment workflow. */
export function canActorTransitionMonthly(isOwner: boolean, nextStatus: MonthlyStatus): boolean {
  if (nextStatus === "APPLICATIONS_RECEIVED" || nextStatus === "WITHDRAWN" || nextStatus === "ACCEPTED") return !isOwner;
  if (
    nextStatus === "PUBLISHED" ||
    nextStatus === "SHORTLISTED" ||
    nextStatus === "INTERVIEW" ||
    nextStatus === "OFFER_SENT" ||
    nextStatus === "ACTIVE_EMPLOYMENT" ||
    nextStatus === "COMPLETED" ||
    nextStatus === "CANCELLED"
  ) {
    return isOwner;
  }
  return true; // REJECTED allowed by either party (worker declines offer, employer rejects candidate)
}

export const PAYMENT_STATUSES = ["UNPAID", "PARTIALLY_PAID", "PAID", "DISPUTED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function computePaymentStatus(agreedAmount: number, amountPaid: number, disputed = false): PaymentStatus {
  if (disputed) return "DISPUTED";
  if (amountPaid <= 0) return "UNPAID";
  if (amountPaid < agreedAmount) return "PARTIALLY_PAID";
  return "PAID";
}

export type CompanyProfile = {
  id: string;
  ownerUserId: string;
  name: string;
  tradeFocus: string;
  location: string;
  description: string;
  contactNote: string;
  verificationStatus: "not_verified" | "pending" | "verified";
  demo?: boolean;
};

export type WorkerAvailability = {
  userId: string;
  displayName: string;
  occupation: string;
  skills: string[];
  experienceYears: number;
  location: string;
  travelRadiusKm: number;
  available: boolean;
  jobTypes: ("daily" | "monthly")[];
  expectedDailyRate: number;
  expectedMonthlySalary: number;
  languages: string[];
  shareContactConsent: boolean;
  verificationStatus: "not_verified" | "pending" | "verified";
  demo?: boolean;
};

export type ServiceRequest = {
  id: string;
  companyId: string;
  companyName: string;
  ownerUserId: string;
  title: string;
  trade: string;
  requiredSkills: string[];
  description: string;
  location: string;
  urgency: "low" | "normal" | "urgent";
  expectedDuration: string;
  budgetAmount: number;
  workersNeeded: number;
  schedule: string;
  status: DailyStatus;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
};

export type ServiceEngagement = {
  id: string;
  requestId: string;
  workerUserId: string;
  workerName: string;
  status: DailyStatus;
  workerNote: string;
  offerAmount: number | null;
  agreedAmount: number | null;
  consentAt: string | null;
  shareContact: boolean;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
};

export type MonthlyVacancy = {
  id: string;
  companyId: string;
  companyName: string;
  ownerUserId: string;
  title: string;
  trade: string;
  description: string;
  requiredSkills: string[];
  location: string;
  salaryMin: number;
  salaryMax: number;
  durationMonths: number;
  workingDays: string;
  workingHours: string;
  benefits: string;
  experienceYears: number;
  vacanciesCount: number;
  status: MonthlyStatus;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
};

export type MonthlyApplication = {
  id: string;
  vacancyId: string;
  workerUserId: string;
  workerName: string;
  status: MonthlyStatus;
  coverNote: string;
  offerSalary: number | null;
  offerDurationMonths: number | null;
  offerTerms: string;
  consentAt: string | null;
  shareContact: boolean;
  createdAt: string;
  updatedAt: string;
  demo?: boolean;
};

export type PaymentRecord = {
  id: string;
  ownerUserId: string;
  workerUserId: string;
  kind: "daily" | "monthly";
  refId: string;
  label: string;
  agreedAmount: number;
  amountPaid: number;
  status: PaymentStatus;
  paymentDate: string | null;
  referenceNote: string;
  createdAt: string;
  demo?: boolean;
};

export type FeedbackRecord = {
  id: string;
  fromUserId: string;
  fromName: string;
  toUserId: string;
  kind: "daily" | "monthly";
  refId: string;
  rating: number;
  comment: string;
  createdAt: string;
  demo?: boolean;
};

/** Privacy guard: private contact info is never exposed unless the worker explicitly consented. */
export function canViewContact(record: { consentAt: string | null; shareContact: boolean }): boolean {
  return !!record.consentAt && record.shareContact === true;
}

// ---------------------------------------------------------------- Zod input schemas
export const CompanyInput = z.object({
  name: z.string().trim().min(1, "Company name is required.").max(120),
  tradeFocus: z.string().trim().max(120).default(""),
  location: z.string().trim().min(1, "Location is required.").max(120),
  description: z.string().trim().max(800).default(""),
  contactNote: z.string().trim().max(200).default(""),
});

export const WorkerAvailabilityInput = z.object({
  displayName: z.string().trim().max(80).default(""),
  occupation: z.string().trim().min(1, "Trade / occupation is required.").max(80),
  skills: z.array(z.string().trim().min(1).max(60)).max(25).default([]),
  experienceYears: z.number().min(0).max(60).default(0),
  location: z.string().trim().min(1, "Location is required.").max(120),
  travelRadiusKm: z.number().int().min(0).max(500).default(10),
  available: z.boolean().default(true),
  jobTypes: z.array(z.enum(["daily", "monthly"])).min(1).default(["daily", "monthly"]),
  expectedDailyRate: z.number().int().min(0).max(100_000).default(0),
  expectedMonthlySalary: z.number().int().min(0).max(1_000_000).default(0),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).default(["English"]),
  shareContactConsent: z.boolean().default(false),
});

export const ServiceRequestInput = z.object({
  title: z.string().trim().min(2, "Job title is required.").max(120),
  trade: z.string().trim().min(1, "Trade is required.").max(80),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).min(1, "Add at least one skill.").max(20),
  description: z.string().trim().max(1000).default(""),
  location: z.string().trim().min(1, "Location is required.").max(120),
  urgency: z.enum(["low", "normal", "urgent"]).default("normal"),
  expectedDuration: z.string().trim().max(80).default("1 day"),
  budgetAmount: z.number().int().min(1, "Enter a valid budget in INR.").max(1_000_000),
  workersNeeded: z.number().int().min(1).max(100).default(1),
  schedule: z.string().trim().max(120).default("Flexible"),
});

export const MonthlyVacancyInput = z.object({
  title: z.string().trim().min(2, "Job title is required.").max(120),
  trade: z.string().trim().min(1, "Trade is required.").max(80),
  description: z.string().trim().max(1200).default(""),
  requiredSkills: z.array(z.string().trim().min(1).max(60)).min(1, "Add at least one skill.").max(20),
  location: z.string().trim().min(1, "Location is required.").max(120),
  salaryMin: z.number().int().min(1).max(5_000_000),
  salaryMax: z.number().int().min(1).max(5_000_000),
  durationMonths: z.number().int().min(1).max(120).default(12),
  workingDays: z.string().trim().min(1).max(60).default("Mon–Sat"),
  workingHours: z.string().trim().min(1).max(60).default("9 AM – 6 PM"),
  benefits: z.string().trim().max(300).default(""),
  experienceYears: z.number().min(0).max(40).default(0),
  vacanciesCount: z.number().int().min(1).max(200).default(1),
  publishNow: z.boolean().default(true),
}).refine((v) => v.salaryMax >= v.salaryMin, { message: "Maximum salary must be at least minimum salary." });

export const PaymentRecordInput = z.object({
  workerUserId: z.string().min(1),
  kind: z.enum(["daily", "monthly"]),
  refId: z.string().min(1),
  label: z.string().trim().max(120).default(""),
  agreedAmount: z.number().int().min(0).max(10_000_000),
  amountPaid: z.number().int().min(0).max(10_000_000),
  disputed: z.boolean().default(false),
  paymentDate: z.string().trim().max(20).optional().nullable(),
  referenceNote: z.string().trim().max(160).default(""),
});

export const FeedbackInput = z.object({
  toUserId: z.string().min(1),
  kind: z.enum(["daily", "monthly"]),
  refId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(500).default(""),
});
