-- Context 2: publishers and what they tell us about their audiences.

create table public.publishers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  publisher_status public.publisher_status not null default 'pending',
  verification_status public.verification_status not null default 'unverified',
  onboarding_completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.publisher_biodata (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null unique references public.publishers(id) on delete restrict,
  date_of_birth date,
  gender text,
  country_code char(2) default 'NG',
  state text,
  city text,
  occupation text,
  interests jsonb not null default '[]'::jsonb,
  biography text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  area text,
  employment_status text,
  industry text,
  institution text,
  languages jsonb not null default '[]'::jsonb
);

create table public.social_accounts (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  platform text not null,
  username text,
  profile_url text,
  connection_status text not null default 'declared',
  verification_status public.verification_status not null default 'unverified',
  follower_count integer,
  last_verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (follower_count is null or follower_count >= 0),
  unique (publisher_id, platform)
);

create table public.audience_profiles (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  version integer not null,
  data_source public.data_provenance not null default 'declared',
  verification_status public.verification_status not null default 'unverified',
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  unique (publisher_id, version),
  check (effective_to is null or effective_to > effective_from),
  estimated_audience_size integer check (estimated_audience_size >= 0),
  typical_status_views integer check (typical_status_views >= 0)
);

create table public.audience_segments (
  id uuid primary key default gen_random_uuid(),
  audience_profile_id uuid not null references public.audience_profiles(id) on delete restrict,
  segment_type text not null,
  segment_value text not null,
  confidence_score numeric(8,4),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (
    confidence_score is null
    or confidence_score between 0 and 1
  ),
  data_source public.data_provenance not null default 'declared',
  estimated_proportion numeric(8,4) check (estimated_proportion between 0 and 1)
);

create table public.audience_evidence (
  id uuid primary key default gen_random_uuid(),
  audience_profile_id uuid not null references public.audience_profiles(id) on delete restrict,
  social_account_id uuid references public.social_accounts(id) on delete restrict,
  evidence_type text not null,
  evidence_reference text,
  evidence_path text,
  verification_status public.verification_status not null default 'pending',
  verified_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.publisher_availability (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  availability_status text not null,
  participation_preferences jsonb not null default '{}'::jsonb,
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to > effective_from)
);

-- Older versions stay for history; only one is current.
create unique index one_current_audience_profile
on public.audience_profiles(publisher_id)
where effective_to is null;
