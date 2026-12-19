// Server-only PostgreSQL marketplace repository with strict ownership, actor-role & privacy validation.
// Every mutating and private-read query enforces userId from the verified server session cookie.
// No real money transfers or escrow: payment rows are RECORDING ONLY.
import type pg from "pg";
import { HttpError } from "./elevenlabs";
import {
  canActorTransitionDaily,
  canActorTransitionMonthly,
  canTransitionDaily,
  canTransitionMonthly,
  computePaymentStatus,
  type AssignableRole,
  type CompanyProfile,
  type DailyStatus,
  type FeedbackRecord,
  type MonthlyApplication,
  type MonthlyStatus,
  type MonthlyVacancy,
  type PaymentRecord,
  type ServiceEngagement,
  type ServiceRequest,
  type UserRole,
  type WorkerAvailability,
} from "../../features/marketplace/types";

export async function getUserRoleRecord(pool: pg.Pool, userId: string): Promise<{ role: UserRole; explicit: boolean }> {
  const { rows } = await pool.query<{ role: UserRole }>("select role from mp_user_roles where user_id = $1", [userId]);
  return rows[0] ? { role: rows[0].role, explicit: true } : { role: "worker", explicit: false };
}

export async function getUserRole(pool: pg.Pool, userId: string): Promise<UserRole> {
  return (await getUserRoleRecord(pool, userId)).role;
}

/**
 * Assigns a user's initial marketplace role ONCE (worker or employer).
 * Never allows self-assigning `admin` and NEVER silently overwrites an existing role (returns 409).
 */
export async function assignInitialRole(pool: pg.Pool, userId: string, role: AssignableRole): Promise<AssignableRole> {
  const { rows } = await pool.query<{ role: UserRole }>(
    `insert into mp_user_roles (user_id, role, updated_at) values ($1, $2, now())
     on conflict (user_id) do nothing
     returning role`,
    [userId, role],
  );
  if (rows[0]) return rows[0].role as AssignableRole;
  const existing = await getUserRole(pool, userId);
  if (existing === role) return role;
  throw new HttpError(
    409,
    `This account is already registered as a ${existing}. Existing roles cannot be overwritten automatically — create a separate account or request a role review.`,
  );
}

export async function requireRole(pool: pg.Pool, userId: string, allowed: UserRole[]): Promise<UserRole> {
  const role = await getUserRole(pool, userId);
  if (!allowed.includes(role)) {
    throw new HttpError(403, `This action requires a ${allowed.join(" or ")} account.`);
  }
  return role;
}

export async function getCompanyProfile(pool: pg.Pool, ownerUserId: string): Promise<CompanyProfile | null> {
  const { rows } = await pool.query(
    `select id, owner_user_id as "ownerUserId", name, trade_focus as "tradeFocus", location,
            description, contact_note as "contactNote", verification_status as "verificationStatus"
     from mp_company_profiles where owner_user_id = $1`,
    [ownerUserId],
  );
  return rows[0] ?? null;
}

export async function upsertCompanyProfile(
  pool: pg.Pool,
  ownerUserId: string,
  input: { name: string; tradeFocus: string; location: string; description: string; contactNote: string },
): Promise<CompanyProfile> {
  await requireRole(pool, ownerUserId, ["employer", "admin"]);
  const { rows } = await pool.query(
    `insert into mp_company_profiles (owner_user_id, name, trade_focus, location, description, contact_note, updated_at)
     values ($1, $2, $3, $4, $5, $6, now())
     on conflict (owner_user_id) do update set
       name = excluded.name, trade_focus = excluded.trade_focus, location = excluded.location,
       description = excluded.description, contact_note = excluded.contact_note, updated_at = now()
     returning id, owner_user_id as "ownerUserId", name, trade_focus as "tradeFocus", location,
               description, contact_note as "contactNote", verification_status as "verificationStatus"`,
    [ownerUserId, input.name, input.tradeFocus, input.location, input.description, input.contactNote],
  );
  return rows[0];
}

export async function getWorkerAvailability(pool: pg.Pool, userId: string): Promise<WorkerAvailability | null> {
  const { rows } = await pool.query(
    `select user_id as "userId", display_name as "displayName", occupation, skills,
            experience_years::float as "experienceYears", location, travel_radius_km as "travelRadiusKm",
            available, job_types as "jobTypes", expected_daily_rate as "expectedDailyRate",
            expected_monthly_salary as "expectedMonthlySalary", languages,
            share_contact_consent as "shareContactConsent", verification_status as "verificationStatus"
     from mp_worker_availability where user_id = $1`,
    [userId],
  );
  return rows[0] ?? null;
}

export async function upsertWorkerAvailability(
  pool: pg.Pool,
  userId: string,
  input: Omit<WorkerAvailability, "userId" | "verificationStatus" | "demo">,
): Promise<WorkerAvailability> {
  await requireRole(pool, userId, ["worker", "admin"]);
  const { rows } = await pool.query(
    `insert into mp_worker_availability (
       user_id, display_name, occupation, skills, experience_years, location,
       travel_radius_km, available, job_types, expected_daily_rate, expected_monthly_salary,
       languages, share_contact_consent, updated_at
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now())
     on conflict (user_id) do update set
       display_name = excluded.display_name, occupation = excluded.occupation, skills = excluded.skills,
       experience_years = excluded.experience_years, location = excluded.location,
       travel_radius_km = excluded.travel_radius_km, available = excluded.available,
       job_types = excluded.job_types, expected_daily_rate = excluded.expected_daily_rate,
       expected_monthly_salary = excluded.expected_monthly_salary, languages = excluded.languages,
       share_contact_consent = excluded.share_contact_consent, updated_at = now()
     returning user_id as "userId", display_name as "displayName", occupation, skills,
               experience_years::float as "experienceYears", location, travel_radius_km as "travelRadiusKm",
               available, job_types as "jobTypes", expected_daily_rate as "expectedDailyRate",
               expected_monthly_salary as "expectedMonthlySalary", languages,
               share_contact_consent as "shareContactConsent", verification_status as "verificationStatus"`,
    [
      userId, input.displayName, input.occupation, JSON.stringify(input.skills), input.experienceYears,
      input.location, input.travelRadiusKm, input.available, JSON.stringify(input.jobTypes),
      input.expectedDailyRate, input.expectedMonthlySalary, JSON.stringify(input.languages), input.shareContactConsent,
    ],
  );
  return rows[0];
}

/** Non-PII public availability profiles for employer matching (never exposes email/phone/password). */
export async function listAvailableWorkersForEmployer(pool: pg.Pool, employerUserId: string): Promise<WorkerAvailability[]> {
  await requireRole(pool, employerUserId, ["employer", "admin"]);
  const { rows } = await pool.query(
    `select user_id as "userId",
            coalesce(nullif(display_name, ''), 'Worker') as "displayName",
            occupation, skills, experience_years::float as "experienceYears",
            location, travel_radius_km as "travelRadiusKm", available,
            job_types as "jobTypes", expected_daily_rate as "expectedDailyRate",
            expected_monthly_salary as "expectedMonthlySalary", languages,
            false as "shareContactConsent", verification_status as "verificationStatus"
     from mp_worker_availability
     where available = true
     order by updated_at desc limit 50`,
  );
  return rows;
}

export async function listServiceRequestsForUser(pool: pg.Pool, userId: string, role: UserRole): Promise<ServiceRequest[]> {
  if (role === "employer") {
    const { rows } = await pool.query(
      `select r.id, r.company_id as "companyId", c.name as "companyName", r.owner_user_id as "ownerUserId",
              r.title, r.trade, r.required_skills as "requiredSkills", r.description, r.location, r.urgency,
              r.expected_duration as "expectedDuration", r.budget_amount as "budgetAmount",
              r.workers_needed as "workersNeeded", r.schedule, r.status,
              r.created_at as "createdAt", r.updated_at as "updatedAt"
       from mp_service_requests r join mp_company_profiles c on c.id = r.company_id
       where r.owner_user_id = $1 order by r.created_at desc`,
      [userId],
    );
    return rows;
  }
  const { rows } = await pool.query(
    `select r.id, r.company_id as "companyId", c.name as "companyName", r.owner_user_id as "ownerUserId",
            r.title, r.trade, r.required_skills as "requiredSkills", r.description, r.location, r.urgency,
            r.expected_duration as "expectedDuration", r.budget_amount as "budgetAmount",
            r.workers_needed as "workersNeeded", r.schedule, r.status,
            r.created_at as "createdAt", r.updated_at as "updatedAt"
     from mp_service_requests r join mp_company_profiles c on c.id = r.company_id
     where r.status in ('OPEN', 'MATCHED')
        or exists (select 1 from mp_service_engagements e where e.request_id = r.id and e.worker_user_id = $1)
     order by r.created_at desc`,
    [userId],
  );
  return rows;
}

export async function listEngagementsForUser(pool: pg.Pool, userId: string, role: UserRole): Promise<ServiceEngagement[]> {
  if (role === "employer") {
    const { rows } = await pool.query(
      `select e.id, e.request_id as "requestId", e.worker_user_id as "workerUserId",
              coalesce(nullif(w.display_name, ''), u.name, 'Worker') as "workerName",
              e.status, e.worker_note as "workerNote", e.offer_amount as "offerAmount",
              e.agreed_amount as "agreedAmount", e.consent_at as "consentAt",
              e.share_contact as "shareContact", e.created_at as "createdAt", e.updated_at as "updatedAt"
       from mp_service_engagements e
       join mp_service_requests r on r.id = e.request_id
       join demo_users u on u.id = e.worker_user_id
       left join mp_worker_availability w on w.user_id = e.worker_user_id
       where r.owner_user_id = $1 and e.consent_at is not null
       order by e.updated_at desc`,
      [userId],
    );
    return rows;
  }
  const { rows } = await pool.query(
    `select e.id, e.request_id as "requestId", e.worker_user_id as "workerUserId",
            coalesce(nullif(w.display_name, ''), u.name, 'Worker') as "workerName",
            e.status, e.worker_note as "workerNote", e.offer_amount as "offerAmount",
            e.agreed_amount as "agreedAmount", e.consent_at as "consentAt",
            e.share_contact as "shareContact", e.created_at as "createdAt", e.updated_at as "updatedAt"
     from mp_service_engagements e
     join demo_users u on u.id = e.worker_user_id
     left join mp_worker_availability w on w.user_id = e.worker_user_id
     where e.worker_user_id = $1
     order by e.updated_at desc`,
    [userId],
  );
  return rows;
}

export async function createServiceRequest(
  pool: pg.Pool,
  ownerUserId: string,
  input: {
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
  },
): Promise<ServiceRequest> {
  await requireRole(pool, ownerUserId, ["employer", "admin"]);
  const company = await getCompanyProfile(pool, ownerUserId);
  if (!company) throw new HttpError(400, "Create your company profile before posting a service request.");
  const { rows } = await pool.query(
    `insert into mp_service_requests (
       company_id, owner_user_id, title, trade, required_skills, description,
       location, urgency, expected_duration, budget_amount, workers_needed, schedule, status
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'OPEN')
     returning id, company_id as "companyId", owner_user_id as "ownerUserId", title, trade,
               required_skills as "requiredSkills", description, location, urgency,
               expected_duration as "expectedDuration", budget_amount as "budgetAmount",
               workers_needed as "workersNeeded", schedule, status,
               created_at as "createdAt", updated_at as "updatedAt"`,
    [
      company.id, ownerUserId, input.title, input.trade, JSON.stringify(input.requiredSkills),
      input.description, input.location, input.urgency, input.expectedDuration, input.budgetAmount,
      input.workersNeeded, input.schedule,
    ],
  );
  return { ...rows[0], companyName: company.name };
}

export async function transitionDailyEngagement(
  pool: pg.Pool,
  actorUserId: string,
  requestId: string,
  nextStatus: DailyStatus,
  opts: { workerUserId?: string; offerAmount?: number; workerNote?: string; shareContact?: boolean } = {},
) {
  const { rows: [reqRow] } = await pool.query<{ id: string; owner_user_id: string; status: DailyStatus }>(
    "select id, owner_user_id, status from mp_service_requests where id = $1",
    [requestId],
  );
  if (!reqRow) throw new HttpError(404, "Service request not found.");
  const isOwner = reqRow.owner_user_id === actorUserId;
  if (!canActorTransitionDaily(isOwner, nextStatus)) {
    throw new HttpError(403, "You are not allowed to perform this action.");
  }
  const targetWorkerId = isOwner ? opts.workerUserId : actorUserId;
  if (!targetWorkerId) throw new HttpError(400, "Target worker is required.");

  if (nextStatus === "WORKER_INTERESTED") {
    const { rows } = await pool.query(
      `insert into mp_service_engagements (request_id, worker_user_id, status, worker_note, consent_at, share_contact)
       values ($1, $2, 'WORKER_INTERESTED', $3, now(), $4)
       on conflict (request_id, worker_user_id) do update set
         status = 'WORKER_INTERESTED', worker_note = excluded.worker_note,
         share_contact = excluded.share_contact, consent_at = coalesce(mp_service_engagements.consent_at, now()),
         updated_at = now()
       returning id, request_id as "requestId", worker_user_id as "workerUserId", status,
                 worker_note as "workerNote", offer_amount as "offerAmount", agreed_amount as "agreedAmount",
                 consent_at as "consentAt", share_contact as "shareContact",
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [requestId, actorUserId, opts.workerNote ?? "", opts.shareContact === true],
    );
    await pool.query(
      "update mp_service_requests set status = 'WORKER_INTERESTED', updated_at = now() where id = $1 and status in ('OPEN','MATCHED')",
      [requestId],
    );
    return rows[0];
  }

  const { rows: [eng] } = await pool.query(
    "select * from mp_service_engagements where request_id = $1 and worker_user_id = $2",
    [requestId, targetWorkerId],
  );
  if (!eng) throw new HttpError(404, "Engagement not found.");
  if (!isOwner && eng.worker_user_id !== actorUserId) throw new HttpError(403, "Forbidden.");
  if (!canTransitionDaily(eng.status as DailyStatus, nextStatus)) {
    throw new HttpError(409, `Cannot move from ${eng.status} to ${nextStatus}.`);
  }
  const { rows: [updated] } = await pool.query(
    `update mp_service_engagements
     set status = $3, offer_amount = coalesce($4, offer_amount),
         agreed_amount = case when $3 = 'ACCEPTED' then coalesce(offer_amount, agreed_amount) else agreed_amount end,
         updated_at = now()
     where id = $1 and worker_user_id = $2
     returning id, request_id as "requestId", worker_user_id as "workerUserId", status,
               worker_note as "workerNote", offer_amount as "offerAmount", agreed_amount as "agreedAmount",
               consent_at as "consentAt", share_contact as "shareContact",
               created_at as "createdAt", updated_at as "updatedAt"`,
    [eng.id, targetWorkerId, nextStatus, opts.offerAmount ?? null],
  );
  await pool.query("update mp_service_requests set status = $2, updated_at = now() where id = $1", [requestId, nextStatus]);
  return updated;
}

export async function listMonthlyVacanciesForUser(pool: pg.Pool, userId: string, role: UserRole): Promise<MonthlyVacancy[]> {
  if (role === "employer") {
    const { rows } = await pool.query(
      `select v.id, v.company_id as "companyId", c.name as "companyName", v.owner_user_id as "ownerUserId",
              v.title, v.trade, v.description, v.required_skills as "requiredSkills", v.location,
              v.salary_min as "salaryMin", v.salary_max as "salaryMax", v.duration_months as "durationMonths",
              v.working_days as "workingDays", v.working_hours as "workingHours", v.benefits,
              v.experience_years::float as "experienceYears", v.vacancies_count as "vacanciesCount",
              v.status, v.created_at as "createdAt", v.updated_at as "updatedAt"
       from mp_monthly_vacancies v join mp_company_profiles c on c.id = v.company_id
       where v.owner_user_id = $1 order by v.created_at desc`,
      [userId],
    );
    return rows;
  }
  const { rows } = await pool.query(
    `select v.id, v.company_id as "companyId", c.name as "companyName", v.owner_user_id as "ownerUserId",
            v.title, v.trade, v.description, v.required_skills as "requiredSkills", v.location,
            v.salary_min as "salaryMin", v.salary_max as "salaryMax", v.duration_months as "durationMonths",
            v.working_days as "workingDays", v.working_hours as "workingHours", v.benefits,
            v.experience_years::float as "experienceYears", v.vacancies_count as "vacanciesCount",
            v.status, v.created_at as "createdAt", v.updated_at as "updatedAt"
     from mp_monthly_vacancies v join mp_company_profiles c on c.id = v.company_id
     where v.status <> 'DRAFT' and v.status <> 'CANCELLED' order by v.created_at desc`,
  );
  return rows;
}

export async function listApplicationsForUser(pool: pg.Pool, userId: string, role: UserRole): Promise<MonthlyApplication[]> {
  if (role === "employer") {
    const { rows } = await pool.query(
      `select a.id, a.vacancy_id as "vacancyId", a.worker_user_id as "workerUserId",
              coalesce(nullif(w.display_name, ''), u.name, 'Worker') as "workerName",
              a.status, a.cover_note as "coverNote", a.offer_salary as "offerSalary",
              a.offer_duration_months as "offerDurationMonths", a.offer_terms as "offerTerms",
              a.consent_at as "consentAt", a.share_contact as "shareContact",
              a.created_at as "createdAt", a.updated_at as "updatedAt"
       from mp_monthly_applications a
       join mp_monthly_vacancies v on v.id = a.vacancy_id
       join demo_users u on u.id = a.worker_user_id
       left join mp_worker_availability w on w.user_id = a.worker_user_id
       where v.owner_user_id = $1 and a.consent_at is not null
       order by a.updated_at desc`,
      [userId],
    );
    return rows;
  }
  const { rows } = await pool.query(
    `select a.id, a.vacancy_id as "vacancyId", a.worker_user_id as "workerUserId",
            coalesce(nullif(w.display_name, ''), u.name, 'Worker') as "workerName",
            a.status, a.cover_note as "coverNote", a.offer_salary as "offerSalary",
            a.offer_duration_months as "offerDurationMonths", a.offer_terms as "offerTerms",
            a.consent_at as "consentAt", a.share_contact as "shareContact",
            a.created_at as "createdAt", a.updated_at as "updatedAt"
     from mp_monthly_applications a
     join demo_users u on u.id = a.worker_user_id
     left join mp_worker_availability w on w.user_id = a.worker_user_id
     where a.worker_user_id = $1
     order by a.updated_at desc`,
    [userId],
  );
  return rows;
}

export async function createMonthlyVacancy(
  pool: pg.Pool,
  ownerUserId: string,
  input: {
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
    publishNow: boolean;
  },
): Promise<MonthlyVacancy> {
  await requireRole(pool, ownerUserId, ["employer", "admin"]);
  const company = await getCompanyProfile(pool, ownerUserId);
  if (!company) throw new HttpError(400, "Create your company profile before publishing a monthly vacancy.");
  const status: MonthlyStatus = input.publishNow ? "PUBLISHED" : "DRAFT";
  const { rows } = await pool.query(
    `insert into mp_monthly_vacancies (
       company_id, owner_user_id, title, trade, description, required_skills, location,
       salary_min, salary_max, duration_months, working_days, working_hours, benefits,
       experience_years, vacancies_count, status
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
     returning id, company_id as "companyId", owner_user_id as "ownerUserId", title, trade, description,
               required_skills as "requiredSkills", location, salary_min as "salaryMin", salary_max as "salaryMax",
               duration_months as "durationMonths", working_days as "workingDays", working_hours as "workingHours",
               benefits, experience_years::float as "experienceYears", vacancies_count as "vacanciesCount",
               status, created_at as "createdAt", updated_at as "updatedAt"`,
    [
      company.id, ownerUserId, input.title, input.trade, input.description, JSON.stringify(input.requiredSkills),
      input.location, input.salaryMin, input.salaryMax, input.durationMonths, input.workingDays, input.workingHours,
      input.benefits, input.experienceYears, input.vacanciesCount, status,
    ],
  );
  return { ...rows[0], companyName: company.name };
}

export async function transitionMonthlyApplication(
  pool: pg.Pool,
  actorUserId: string,
  vacancyId: string,
  nextStatus: MonthlyStatus,
  opts: {
    workerUserId?: string;
    coverNote?: string;
    shareContact?: boolean;
    offerSalary?: number;
    offerDurationMonths?: number;
    offerTerms?: string;
  } = {},
) {
  const { rows: [vac] } = await pool.query<{ id: string; owner_user_id: string }>(
    "select id, owner_user_id from mp_monthly_vacancies where id = $1",
    [vacancyId],
  );
  if (!vac) throw new HttpError(404, "Vacancy not found.");
  const isOwner = vac.owner_user_id === actorUserId;
  if (!canActorTransitionMonthly(isOwner, nextStatus)) {
    throw new HttpError(403, "You are not allowed to perform this action.");
  }
  if (isOwner && (nextStatus === "PUBLISHED" || nextStatus === "CANCELLED") && !opts.workerUserId) {
    const { rows: [updatedVac] } = await pool.query(
      "update mp_monthly_vacancies set status = $2, updated_at = now() where id = $1 and owner_user_id = $3 returning *",
      [vacancyId, nextStatus, actorUserId],
    );
    return updatedVac;
  }
  const targetWorkerId = isOwner ? opts.workerUserId : actorUserId;
  if (!targetWorkerId) throw new HttpError(400, "Target worker is required.");

  if (nextStatus === "APPLICATIONS_RECEIVED") {
    const { rows } = await pool.query(
      `insert into mp_monthly_applications (vacancy_id, worker_user_id, status, cover_note, consent_at, share_contact)
       values ($1, $2, 'APPLICATIONS_RECEIVED', $3, now(), $4)
       on conflict (vacancy_id, worker_user_id) do update set
         status = 'APPLICATIONS_RECEIVED', cover_note = excluded.cover_note,
         share_contact = excluded.share_contact, consent_at = coalesce(mp_monthly_applications.consent_at, now()),
         updated_at = now()
       returning id, vacancy_id as "vacancyId", worker_user_id as "workerUserId", status,
                 cover_note as "coverNote", offer_salary as "offerSalary",
                 offer_duration_months as "offerDurationMonths", offer_terms as "offerTerms",
                 consent_at as "consentAt", share_contact as "shareContact",
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [vacancyId, actorUserId, opts.coverNote ?? "", opts.shareContact === true],
    );
    return rows[0];
  }
  const { rows: [app] } = await pool.query(
    "select * from mp_monthly_applications where vacancy_id = $1 and worker_user_id = $2",
    [vacancyId, targetWorkerId],
  );
  if (!app) throw new HttpError(404, "Application not found.");
  if (!isOwner && app.worker_user_id !== actorUserId) throw new HttpError(403, "Forbidden.");
  if (!canTransitionMonthly(app.status as MonthlyStatus, nextStatus)) {
    throw new HttpError(409, `Cannot move from ${app.status} to ${nextStatus}.`);
  }
  const { rows: [updated] } = await pool.query(
    `update mp_monthly_applications
     set status = $2,
         offer_salary = coalesce($3, offer_salary),
         offer_duration_months = coalesce($4, offer_duration_months),
         offer_terms = coalesce($5, offer_terms),
         updated_at = now()
     where id = $1
     returning id, vacancy_id as "vacancyId", worker_user_id as "workerUserId", status,
               cover_note as "coverNote", offer_salary as "offerSalary",
               offer_duration_months as "offerDurationMonths", offer_terms as "offerTerms",
               consent_at as "consentAt", share_contact as "shareContact",
               created_at as "createdAt", updated_at as "updatedAt"`,
    [app.id, nextStatus, opts.offerSalary ?? null, opts.offerDurationMonths ?? null, opts.offerTerms ?? null],
  );
  return updated;
}

export async function listPaymentsForUser(pool: pg.Pool, userId: string): Promise<PaymentRecord[]> {
  const { rows } = await pool.query(
    `select id, owner_user_id as "ownerUserId", worker_user_id as "workerUserId", kind,
            ref_id as "refId", label, agreed_amount as "agreedAmount", amount_paid as "amountPaid",
            status, payment_date as "paymentDate", reference_note as "referenceNote", created_at as "createdAt"
     from mp_payments
     where owner_user_id = $1 or worker_user_id = $1
     order by created_at desc`,
    [userId],
  );
  return rows;
}

export async function recordPayment(
  pool: pg.Pool,
  ownerUserId: string,
  input: {
    workerUserId: string;
    kind: "daily" | "monthly";
    refId: string;
    label: string;
    agreedAmount: number;
    amountPaid: number;
    disputed: boolean;
    paymentDate?: string | null;
    referenceNote: string;
  },
): Promise<PaymentRecord> {
  await requireRole(pool, ownerUserId, ["employer", "admin"]);
  // Verify the employer genuinely owns the referenced request/vacancy and the worker is attached to it.
  if (input.kind === "daily") {
    const { rowCount } = await pool.query(
      `select 1 from mp_service_requests r
       join mp_service_engagements e on e.request_id = r.id
       where r.id = $1 and r.owner_user_id = $2 and e.worker_user_id = $3`,
      [input.refId, ownerUserId, input.workerUserId],
    );
    if (!rowCount) throw new HttpError(403, "You can only record payments for your own service engagements.");
  } else {
    const { rowCount } = await pool.query(
      `select 1 from mp_monthly_vacancies v
       join mp_monthly_applications a on a.vacancy_id = v.id
       where v.id = $1 and v.owner_user_id = $2 and a.worker_user_id = $3`,
      [input.refId, ownerUserId, input.workerUserId],
    );
    if (!rowCount) throw new HttpError(403, "You can only record payments for your own monthly contracts.");
  }

  const status = computePaymentStatus(input.agreedAmount, input.amountPaid, input.disputed);
  const { rows } = await pool.query(
    `insert into mp_payments (
       owner_user_id, worker_user_id, kind, ref_id, label, agreed_amount,
       amount_paid, status, payment_date, reference_note, recorded_by_user_id
     ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$1)
     returning id, owner_user_id as "ownerUserId", worker_user_id as "workerUserId", kind,
               ref_id as "refId", label, agreed_amount as "agreedAmount", amount_paid as "amountPaid",
               status, payment_date as "paymentDate", reference_note as "referenceNote", created_at as "createdAt"`,
    [
      ownerUserId, input.workerUserId, input.kind, input.refId, input.label,
      input.agreedAmount, input.amountPaid, status, input.paymentDate ?? null, input.referenceNote,
    ],
  );
  return rows[0];
}

export async function listFeedbackForUser(pool: pg.Pool, userId: string): Promise<FeedbackRecord[]> {
  const { rows } = await pool.query(
    `select f.id, f.from_user_id as "fromUserId", coalesce(u.name, 'User') as "fromName",
            f.to_user_id as "toUserId", f.kind, f.ref_id as "refId",
            f.rating, f.comment, f.created_at as "createdAt"
     from mp_feedback f join demo_users u on u.id = f.from_user_id
     where f.to_user_id = $1 or f.from_user_id = $1
     order by f.created_at desc`,
    [userId],
  );
  return rows;
}

export async function createFeedback(
  pool: pg.Pool,
  fromUserId: string,
  input: { toUserId: string; kind: "daily" | "monthly"; refId: string; rating: number; comment: string },
): Promise<FeedbackRecord> {
  if (fromUserId === input.toUserId) throw new HttpError(400, "You cannot leave feedback for yourself.");
  // Ensure sender and recipient actually share the referenced engagement/application.
  const query =
    input.kind === "daily"
      ? `select 1 from mp_service_requests r
         join mp_service_engagements e on e.request_id = r.id
         where r.id = $1 and ((r.owner_user_id = $2 and e.worker_user_id = $3) or (r.owner_user_id = $3 and e.worker_user_id = $2))`
      : `select 1 from mp_monthly_vacancies v
         join mp_monthly_applications a on a.vacancy_id = v.id
         where v.id = $1 and ((v.owner_user_id = $2 and a.worker_user_id = $3) or (v.owner_user_id = $3 and a.worker_user_id = $2))`;
  const { rowCount } = await pool.query(query, [input.refId, fromUserId, input.toUserId]);
  if (!rowCount) throw new HttpError(403, "Feedback is only allowed between participants of the same job.");

  const { rows: [created] } = await pool.query(
    `insert into mp_feedback (from_user_id, to_user_id, kind, ref_id, rating, comment)
     values ($1, $2, $3, $4, $5, $6)
     returning id, from_user_id as "fromUserId", to_user_id as "toUserId", kind,
               ref_id as "refId", rating, comment, created_at as "createdAt"`,
    [fromUserId, input.toUserId, input.kind, input.refId, input.rating, input.comment],
  );
  const { rows: [u] } = await pool.query<{ name: string }>("select name from demo_users where id = $1", [fromUserId]);
  return { ...created, fromName: u?.name ?? "User" };
}
