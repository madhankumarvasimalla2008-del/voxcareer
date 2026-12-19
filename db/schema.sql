-- VOXCAREER demo accounts (DEMO authentication: no email verification, not production identity).
-- Idempotent: `npm run db:migrate` applies it to DATABASE_URL (Neon in production, Docker Postgres locally).
-- Only the server talks to this database; every query is scoped to the user of the session cookie.

create table if not exists demo_users (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  name text not null check (char_length(name) between 1 and 80),
  password_hash text not null,               -- scrypt$N$r$p$salt$hash, never the password
  created_at timestamptz not null default now()
);
create unique index if not exists demo_users_email on demo_users (lower(email));

create table if not exists demo_sessions (
  token_hash text primary key,               -- sha256 of the cookie token; the token itself is never stored
  user_id uuid not null references demo_users (id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index if not exists demo_sessions_user on demo_sessions (user_id);

-- One career workspace per user. Columns mirror ProfileRow in src/lib/cloud.ts. Resume translations sit
-- apart from `profile`, so a translation never overwrites the original. `version` goes up on every save;
-- saves name the version they started from, so a stale tab or second device can't silently overwrite.
create table if not exists demo_profiles (
  user_id uuid primary key references demo_users (id) on delete cascade,
  prefs jsonb not null default '{}'::jsonb,
  profile jsonb,
  template text not null default 'modern' check (template in ('classic', 'modern', 'minimal')),
  transcript jsonb not null default '[]'::jsonb,
  resume_lang text not null default 'original' check (resume_lang in ('original', 'en', 'te', 'hi')),
  resume_translations jsonb not null default '{}'::jsonb,
  workspace jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now()
);

-- Interview history: one entry per live interview (or a migrated browser transcript).
create table if not exists demo_interviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references demo_users (id) on delete cascade,
  conversation_id text check (char_length(conversation_id) <= 200),
  kind text not null default 'interview' check (kind in ('interview', 'migrated')),
  transcript jsonb not null check (jsonb_typeof(transcript) = 'array'),
  created_at timestamptz not null default now(),
  unique (user_id, conversation_id)
);
create index if not exists demo_interviews_user on demo_interviews (user_id, created_at desc);

-- Login/registration rate limits (fixed windows), shared by every server instance. Keys are SHA-256 hashes of
-- "<rule>:<ip>[:<email>]", so no IP address or email is stored. Rows older than a day are pruned by the app.
create table if not exists demo_rate_limits (
  key text primary key,
  window_start timestamptz not null,
  count integer not null
);
create index if not exists demo_rate_limits_window on demo_rate_limits (window_start);
