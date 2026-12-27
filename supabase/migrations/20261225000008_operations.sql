-- Context 7: verification, moderation, disputes and audit.

create table public.verification_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete restrict,
  organization_id uuid references public.organizations(id) on delete restrict,
  verification_type text not null,
  case_status public.case_status not null default 'open',
  decision text,
  reviewer_user_id uuid references public.profiles(id) on delete restrict,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  check (user_id is not null or organization_id is not null),
  -- Shown to the person when a case is rejected.
  decision_reason text,
  check (decision is null or decision in ('approved', 'rejected'))
);

create table public.moderation_cases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete restrict,
  campaign_id uuid references public.campaigns(id) on delete restrict,
  placement_id uuid references public.placements(id) on delete restrict,
  case_type text not null,
  case_status public.case_status not null default 'open',
  decision text,
  reviewer_user_id uuid references public.profiles(id) on delete restrict,
  notes text,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.disputes (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  raised_by_user_id uuid not null references public.profiles(id) on delete restrict,
  dispute_type text not null,
  dispute_status public.case_status not null default 'open',
  description text,
  resolution text,
  resolved_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create table public.administrative_actions (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.profiles(id) on delete restrict,
  action_type text not null,
  target_type text not null,
  target_id uuid not null,
  reason text,
  performed_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  change_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create unique index one_open_case_per_user
on public.verification_cases(user_id, verification_type)
where user_id is not null and case_status in ('open', 'under_review', 'escalated');

create unique index one_open_case_per_organization
on public.verification_cases(organization_id, verification_type)
where organization_id is not null and case_status in ('open', 'under_review', 'escalated');

-- Campaign managers only work on campaigns they are assigned to (PRD 4.4).
create table public.campaign_assignments (
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  assigned_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (campaign_id, user_id)
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  notification_type text not null,
  title text not null,
  body text,
  link_path text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_notifications_user
on public.notifications(user_id, created_at desc);
