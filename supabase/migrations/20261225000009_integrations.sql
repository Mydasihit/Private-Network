-- References to Creator Network and events for Distribution OS.

create table public.creator_references (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  external_creator_id uuid,
  creator_status text not null default 'active',
  created_at timestamptz not null default now()
);

create table public.content_sources (
  id uuid primary key default gen_random_uuid(),
  creative_asset_id uuid not null references public.creative_assets(id) on delete restrict,
  creator_reference_id uuid references public.creator_references(id) on delete restrict,
  source_type text not null,
  source_reference text,
  created_at timestamptz not null default now()
);

create table public.content_license_references (
  id uuid primary key default gen_random_uuid(),
  creative_asset_id uuid not null references public.creative_assets(id) on delete restrict,
  creator_reference_id uuid references public.creator_references(id) on delete restrict,
  license_reference text not null,
  permitted_usage jsonb not null default '{}'::jsonb,
  valid_from timestamptz,
  valid_until timestamptz,
  created_at timestamptz not null default now(),
  check (valid_until is null or valid_from is null or valid_until > valid_from),
  license_status text not null default 'pending' check (license_status in ('pending', 'approved', 'revoked'))
);

-- Events for Distribution OS. Written in the same transaction as the change they
-- describe; a delivery worker is not part of V1 yet.
create table public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null,
  entity_type text not null,
  entity_id uuid not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  delivered_at timestamptz
);

create index idx_outbox_undelivered
on public.outbox_events(created_at)
where delivered_at is null;
