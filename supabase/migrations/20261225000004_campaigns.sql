-- Context 3: advertisers and campaigns.

create table public.advertisers (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.organizations(id) on delete restrict,
  business_name text not null,
  industry text,
  website_url text,
  verification_status public.verification_status not null default 'unverified',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid not null references public.advertisers(id) on delete restrict,
  dos_campaign_id uuid,
  name text not null,
  description text,
  campaign_status public.campaign_status not null default 'draft',
  start_date date,
  end_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date),
  product_or_service text,
  destination_url text check (destination_url ~* '^https://'),
  caption text,
  call_to_action text,
  terms text,
  currency char(3) not null default 'NGN',
  max_placements integer check (max_placements > 0),
  max_placements_per_publisher integer not null default 1 check (max_placements_per_publisher > 0),
  evidence_requirements jsonb not null default '{}'::jsonb,
  evidence_deadline_hours integer not null default 48 check (evidence_deadline_hours > 0),
  platform_fee_rate numeric(8,4) not null check (platform_fee_rate >= 0),
  rejection_reason text,
  created_by uuid references public.profiles(id) on delete restrict
);

create table public.campaign_objectives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  objective_type text not null,
  success_metric text,
  target_value numeric(20,4),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.campaign_audience_requirements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  requirement_type text not null,
  requirement_value text not null,
  matching_priority text not null default 'preferred',
  created_at timestamptz not null default now()
);

create table public.campaign_channels (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  channel text not null,
  is_enabled boolean not null default true,
  channel_requirements jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (campaign_id, channel),
  unique (campaign_id, id)
);

create table public.creative_assets (
  id uuid primary key default gen_random_uuid(),
  title text,
  description text,
  asset_type text not null,
  storage_path text,
  external_asset_url text,
  content_source text not null default 'advertiser',
  usage_status text not null default 'active',
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  advertiser_id uuid references public.advertisers(id) on delete restrict,
  mime_type text,
  file_size_bytes bigint check (file_size_bytes > 0),
  rights_confirmed_by uuid references public.profiles(id) on delete restrict,
  rights_confirmed_at timestamptz,
  -- Every asset has an owner; Creator Network assets are owned outside this system.
  check (advertiser_id is not null or content_source = 'creator_network')
);

create table public.campaign_creatives (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  creative_asset_id uuid not null references public.creative_assets(id) on delete restrict,
  is_primary boolean not null default false,
  approval_status text not null default 'pending',
  created_at timestamptz not null default now(),
  unique (campaign_id, creative_asset_id)
);

create unique index one_primary_creative_per_campaign
on public.campaign_creatives(campaign_id)
where is_primary = true;

create table public.campaign_reward_rules (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  reward_type text not null,
  reward_amount numeric(20,2) not null,
  currency char(3) not null default 'NGN',
  trigger_condition jsonb not null default '{}'::jsonb,
  effective_from timestamptz not null default now(),
  effective_to timestamptz,
  created_at timestamptz not null default now(),
  check (reward_amount >= 0),
  check (effective_to is null or effective_to > effective_from),
  asset_type text,
  rule_version integer not null default 1 check (rule_version > 0),
  -- V1 pays a fixed reward per approved placement only (plan decision 3).
  check (reward_type = 'fixed_placement'),
  unique (campaign_id, id)
);

create table public.campaign_budgets (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  allocated_amount numeric(20,2) not null,
  reserved_amount numeric(20,2) not null default 0,
  spent_amount numeric(20,2) not null default 0,
  currency char(3) not null default 'NGN',
  budget_status text not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (allocated_amount >= 0),
  check (reserved_amount >= 0),
  check (spent_amount >= 0),
  check (reserved_amount + spent_amount <= allocated_amount),
  unique (campaign_id)
);
