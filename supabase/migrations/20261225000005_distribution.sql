-- Context 4: opportunities, matches and placements.

create table public.distribution_opportunities (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  creative_asset_id uuid not null,
  opportunity_status public.opportunity_status not null default 'open',
  target_publisher_count integer,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (target_publisher_count is null or target_publisher_count > 0),
  foreign key (campaign_id, creative_asset_id)
    references public.campaign_creatives(campaign_id, creative_asset_id) on delete restrict,
  unique (campaign_id, id)
);

create table public.publisher_matches (
  id uuid primary key default gen_random_uuid(),
  distribution_opportunity_id uuid not null references public.distribution_opportunities(id) on delete restrict,
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  match_score numeric(8,4),
  match_reason jsonb not null default '{}'::jsonb,
  response_status public.match_status not null default 'offered',
  matched_at timestamptz not null default now(),
  responded_at timestamptz,
  unique (distribution_opportunity_id, publisher_id),
  check (match_score is null or match_score between 0 and 1),
  allocation_source text not null default 'rule' check (allocation_source in ('rule', 'admin')),
  -- Saving is separate from responding, so accepting never erases it.
  saved_at timestamptz
);

create table public.placements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  creative_asset_id uuid not null,
  campaign_channel_id uuid not null,
  distribution_opportunity_id uuid,
  reward_rule_id uuid not null,
  placement_status public.placement_status not null default 'initiated',
  agreed_reward numeric(20,2) not null,
  currency char(3) not null default 'NGN',
  platform_fee numeric(20,2) not null check (platform_fee >= 0),
  reward_rule_snapshot jsonb not null,
  creative_snapshot jsonb not null,
  initiated_at timestamptz not null default now(),
  published_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (agreed_reward >= 0),
  evidence_due_at timestamptz,
  -- A placement can only use parts of its own campaign.
  foreign key (campaign_id, creative_asset_id)
    references public.campaign_creatives(campaign_id, creative_asset_id) on delete restrict,
  foreign key (campaign_id, campaign_channel_id)
    references public.campaign_channels(campaign_id, id) on delete restrict,
  foreign key (campaign_id, distribution_opportunity_id)
    references public.distribution_opportunities(campaign_id, id) on delete restrict,
  foreign key (campaign_id, reward_rule_id)
    references public.campaign_reward_rules(campaign_id, id) on delete restrict
);

create table public.publishing_instructions (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  instruction_type text not null,
  instruction_content text,
  publishing_url text,
  created_at timestamptz not null default now()
);

create table public.placement_evidence (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  evidence_type text not null,
  evidence_storage_path text,
  evidence_url text,
  submitted_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  -- Used to spot the same screenshot submitted twice.
  content_sha256 text
);

create table public.placement_reviews (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  reviewer_user_id uuid not null references public.profiles(id) on delete restrict,
  decision public.review_decision not null,
  review_notes text,
  reviewed_at timestamptz not null default now()
);

create table public.placement_status_history (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  previous_status public.placement_status,
  new_status public.placement_status not null,
  changed_by uuid references public.profiles(id) on delete restrict,
  reason text,
  changed_at timestamptz not null default now()
);
