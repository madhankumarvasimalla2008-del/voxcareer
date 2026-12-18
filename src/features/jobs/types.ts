export type EmploymentType = "full_time" | "part_time" | "contract";
export type SalaryPeriod = "hour" | "day" | "month";

export const EMPLOYMENT_TYPES: { id: EmploymentType; label: string }[] = [
  { id: "full_time", label: "Full-time" },
  { id: "part_time", label: "Part-time" },
  { id: "contract", label: "Contract" },
];

export const CATEGORIES = [
  "Electrician", "Plumber", "Construction worker", "Painter", "Driver", "Delivery worker",
  "Security guard", "Tailor", "Farm worker", "Computer operator", "Entry-level IT",
] as const;
export type JobCategory = (typeof CATEGORIES)[number];

export type JobListing = {
  id: string;
  title: string;
  employer: string;
  location: string;
  salary_min: number;
  salary_max: number;
  salary_period: SalaryPeriod;
  employment_type: EmploymentType;
  description: string;
  required_skills: string[];
  /** Years of experience asked for. 0 = no experience needed. */
  experience_required: number;
  /** Only true once a real verification process exists. Never set for demo data. */
  verified_employer: boolean;
  /** True for fictional listings that are not real vacancies. */
  demo_listing: boolean;
  category: JobCategory;
  responsibilities?: string[];
  working_hours?: string;
  application_requirements?: string[];
  contact?: string;
  /** "employer" = created in the employer demo portal on this device. */
  source?: "seed" | "employer";
  /** ISO date after which the vacancy is closed. Expired listings are never returned by search. */
  expires_at?: string;
};

export const APPLICATION_STATUSES = [
  "draft", "submitted", "under_review", "shortlisted", "interview_scheduled", "rejected", "selected",
] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type JobApplication = {
  id: string;
  job_id: string;
  /** Snapshots, so the application still reads well if the listing is removed. */
  job_title: string;
  employer: string;
  status: ApplicationStatus;
  created_at: string;
  updated_at: string;
  history: { status: ApplicationStatus; at: string }[];
  /** Set when the candidate ticks the consent box. Required to leave "draft". */
  consent_at: string | null;
  /** Exactly what the candidate agreed to share. Employers see nothing else. */
  shared: { name: string; skills: string[]; phone?: string; email?: string };
  /** The exact consent wording the candidate agreed to (consent record). */
  consent_text?: string;
  /** Set only when a real backend confirms the employer received it. Never set while demo is true. */
  delivered_at?: string | null;
  /** Always true until applications are sent to a real backend. */
  demo: true;
};

export type JobPrefs = { location: string; employment_type: EmploymentType | "" };

/** Extra choices the candidate tapped on /find-work (location and work type live in JobPrefs). */
export type FindWorkPrefs = { category?: string; min_monthly_salary?: number; availability?: string };

/** "This job looks wrong" report. Stored on this device until a moderation backend exists. */
export type JobReport = { job_id: string; reason: string; at: string; sent: false };
