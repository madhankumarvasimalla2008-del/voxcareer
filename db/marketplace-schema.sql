-- VOXCAREER Skilled Workforce Marketplace (ADDITIVE, BACKWARD-COMPATIBLE).
-- Does NOT alter or drop any existing table (demo_users, demo_sessions, demo_profiles, demo_interviews, demo_rate_limits).
-- Run manually only after reviewing and confirming the target database.
-- Payment rows are RECORDING ONLY (no real money transfer, escrow, or automatic payroll).

create table if not exists mp_user_roles (
  user_id uuid primary key references demo_users (id) on delete cascade,
  role text not null check (role in ('worker', 'employer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists mp_company_profiles (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null unique references demo_users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  trade_focus text not null default '',
  location text not null default '',
  description text not null default '',
  contact_note text not null default '',
  verification_status text not null default 'not_verified' check (verification_status in ('not_verified', 'pending', 'verified')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mp_company_owner on mp_company_profiles (owner_user_id);

create table if not exists mp_worker_availability (
  user_id uuid primary key references demo_users (id) on delete cascade,
  display_name text not null default '',
  occupation text not null default '',
  skills jsonb not null default '[]'::jsonb,
  experience_years numeric(4,1) not null default 0 check (experience_years >= 0),
  location text not null default '',
  travel_radius_km integer not null default 10 check (travel_radius_km >= 0 and travel_radius_km <= 500),
  available boolean not null default true,
  job_types jsonb not null default '["daily", "monthly"]'::jsonb,
  expected_daily_rate integer not null default 0 check (expected_daily_rate >= 0),
  expected_monthly_salary integer not null default 0 check (expected_monthly_salary >= 0),
  languages jsonb not null default '["en"]'::jsonb,
  share_contact_consent boolean not null default false,
  verification_status text not null default 'not_verified' check (verification_status in ('not_verified', 'pending', 'verified')),
  updated_at timestamptz not null default now()
);
create index if not exists mp_worker_available on mp_worker_availability (available, occupation);

create table if not exists mp_service_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references mp_company_profiles (id) on delete cascade,
  owner_user_id uuid not null references demo_users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  trade text not null,
  required_skills jsonb not null default '[]'::jsonb,
  description text not null default '',
  location text not null,
  urgency text not null default 'normal' check (urgency in ('low', 'normal', 'urgent')),
  expected_duration text not null default '',
  budget_amount integer not null check (budget_amount >= 0),
  workers_needed integer not null default 1 check (workers_needed >= 1 and workers_needed <= 100),
  schedule text not null default '',
  status text not null default 'OPEN' check (status in (
    'OPEN', 'MATCHED', 'WORKER_INTERESTED', 'OFFERED', 'ACCEPTED',
    'IN_PROGRESS', 'COMPLETED', 'PAYMENT_RECORDED', 'CLOSED',
    'REJECTED', 'CANCELLED', 'DISPUTED'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mp_service_req_owner on mp_service_requests (owner_user_id, created_at desc);
create index if not exists mp_service_req_status on mp_service_requests (status, trade);

create table if not exists mp_service_engagements (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references mp_service_requests (id) on delete cascade,
  worker_user_id uuid not null references demo_users (id) on delete cascade,
  status text not null default 'WORKER_INTERESTED' check (status in (
    'WORKER_INTERESTED', 'OFFERED', 'ACCEPTED', 'IN_PROGRESS',
    'COMPLETED', 'PAYMENT_RECORDED', 'CLOSED', 'REJECTED', 'CANCELLED', 'DISPUTED'
  )),
  worker_note text not null default '',
  offer_amount integer check (offer_amount is null or offer_amount >= 0),
  agreed_amount integer check (agreed_amount is null or agreed_amount >= 0),
  consent_at timestamptz,
  share_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, worker_user_id)
);
create index if not exists mp_eng_worker on mp_service_engagements (worker_user_id, updated_at desc);

create table if not exists mp_monthly_vacancies (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references mp_company_profiles (id) on delete cascade,
  owner_user_id uuid not null references demo_users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  trade text not null,
  description text not null default '',
  required_skills jsonb not null default '[]'::jsonb,
  location text not null,
  salary_min integer not null check (salary_min >= 0),
  salary_max integer not null check (salary_max >= salary_min),
  duration_months integer not null default 12 check (duration_months >= 1 and duration_months <= 120),
  working_days text not null default 'Mon–Sat',
  working_hours text not null default '9 AM – 6 PM',
  benefits text not null default '',
  experience_years numeric(4,1) not null default 0 check (experience_years >= 0),
  vacancies_count integer not null default 1 check (vacancies_count >= 1 and vacancies_count <= 200),
  status text not null default 'DRAFT' check (status in (
    'DRAFT', 'PUBLISHED', 'APPLICATIONS_RECEIVED', 'SHORTLISTED',
    'INTERVIEW', 'OFFER_SENT', 'ACCEPTED', 'ACTIVE_EMPLOYMENT', 'COMPLETED', 'CANCELLED'
  )),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mp_vacancies_owner on mp_monthly_vacancies (owner_user_id, created_at desc);
create index if not exists mp_vacancies_status on mp_monthly_vacancies (status, trade);

create table if not exists mp_monthly_applications (
  id uuid primary key default gen_random_uuid(),
  vacancy_id uuid not null references mp_monthly_vacancies (id) on delete cascade,
  worker_user_id uuid not null references demo_users (id) on delete cascade,
  status text not null default 'APPLICATIONS_RECEIVED' check (status in (
    'APPLICATIONS_RECEIVED', 'SHORTLISTED', 'INTERVIEW', 'OFFER_SENT',
    'ACCEPTED', 'ACTIVE_EMPLOYMENT', 'COMPLETED', 'WITHDRAWN', 'REJECTED'
  )),
  cover_note text not null default '',
  offer_salary integer check (offer_salary is null or offer_salary >= 0),
  offer_duration_months integer check (offer_duration_months is null or offer_duration_months >= 1),
  offer_terms text not null default '',
  consent_at timestamptz,
  share_contact boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vacancy_id, worker_user_id)
);
create index if not exists mp_apps_worker on mp_monthly_applications (worker_user_id, updated_at desc);

create table if not exists mp_payments (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references demo_users (id) on delete cascade,
  worker_user_id uuid not null references demo_users (id) on delete cascade,
  kind text not null check (kind in ('daily', 'monthly')),
  ref_id uuid not null,
  label text not null default '',
  agreed_amount integer not null check (agreed_amount >= 0),
  amount_paid integer not null default 0 check (amount_paid >= 0),
  status text not null default 'UNPAID' check (status in ('UNPAID', 'PARTIALLY_PAID', 'PAID', 'DISPUTED')),
  payment_date date,
  reference_note text not null default '',
  recorded_by_user_id uuid not null references demo_users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mp_payments_worker on mp_payments (worker_user_id, updated_at desc);
create index if not exists mp_payments_owner on mp_payments (owner_user_id, updated_at desc);

create table if not exists mp_feedback (
  id uuid primary key default gen_random_uuid(),
  from_user_id uuid not null references demo_users (id) on delete cascade,
  to_user_id uuid not null references demo_users (id) on delete cascade,
  kind text not null check (kind in ('daily', 'monthly')),
  ref_id uuid not null,
  rating integer not null check (rating between 1 and 5),
  comment text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists mp_feedback_to on mp_feedback (to_user_id, created_at desc);
