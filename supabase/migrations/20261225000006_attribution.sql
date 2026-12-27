-- Context 5: tracking links, events and conversions.

create table public.tracking_links (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  tracking_code text not null unique,
  destination_url text not null,
  link_status text not null default 'active',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.tracking_events (
  id uuid primary key default gen_random_uuid(),
  tracking_link_id uuid not null references public.tracking_links(id) on delete restrict,
  event_type text not null,
  anonymous_visitor_id text,
  occurred_at timestamptz not null default now(),
  event_metadata jsonb not null default '{}'::jsonb
);

create table public.conversion_events (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  tracking_link_id uuid references public.tracking_links(id) on delete restrict,
  conversion_type text not null,
  conversion_value numeric(20,2),
  currency char(3),
  external_reference text,
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  check (conversion_value is null or conversion_value >= 0)
);

create table public.attribution_records (
  id uuid primary key default gen_random_uuid(),
  conversion_event_id uuid not null references public.conversion_events(id) on delete restrict,
  placement_id uuid not null references public.placements(id) on delete restrict,
  attribution_model text not null,
  attribution_weight numeric(8,4) not null default 1,
  attributed_value numeric(20,2),
  attributed_at timestamptz not null default now(),
  check (attribution_weight between 0 and 1),
  unique (conversion_event_id, placement_id, attribution_model)
);

create table public.campaign_performance_summaries (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  reporting_date date not null,
  clicks integer not null default 0,
  conversions integer not null default 0,
  conversion_value numeric(20,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (campaign_id, reporting_date)
);

create table public.publisher_performance_summaries (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  reporting_date date not null,
  placements integer not null default 0,
  clicks integer not null default 0,
  conversions integer not null default 0,
  rewards_earned numeric(20,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (publisher_id, reporting_date)
);

create unique index one_active_link_per_placement
on public.tracking_links(placement_id)
where link_status = 'active';

create unique index one_import_per_conversion
on public.conversion_events(campaign_id, conversion_type, external_reference)
where external_reference is not null;
