-- Context 1: people, roles and organisations.

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  full_name text,
  username text unique,
  phone text,
  avatar_path text,
  account_status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete restrict,
  role_id uuid not null references public.roles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (user_id, role_id),
  assigned_by uuid references public.profiles(id) on delete restrict
);

create table public.permissions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now()
);

create table public.role_permissions (
  id uuid primary key default gen_random_uuid(),
  role_id uuid not null references public.roles(id) on delete restrict,
  permission_id uuid not null references public.permissions(id) on delete restrict,
  unique (role_id, permission_id)
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  organization_type text not null,
  registration_number text,
  country_code char(2) not null default 'NG',
  verification_status public.verification_status not null default 'unverified',
  organization_status public.account_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  state text,
  city text
);

create table public.organization_members (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  membership_role text not null default 'member',
  created_at timestamptz not null default now(),
  unique (organization_id, user_id),
  membership_status public.account_status not null default 'active',
  check (membership_role in ('owner', 'administrator', 'manager', 'member'))
);
