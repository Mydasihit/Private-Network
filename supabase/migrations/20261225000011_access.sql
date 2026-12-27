-- Who can see and do what.
--
-- The rule: browsers never write to tables. Every change goes through a database
-- function that checks the caller. Reads are limited by row level security, and a
-- table nobody has been granted stays closed until the phase that needs it.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
alter default privileges revoke execute on functions from public;

-- Settings hold the amounts and limits from the build plan, so changing one later
-- is an update, not a release.
create table public.platform_settings (
  key text primary key,
  value jsonb not null,
  description text not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

insert into public.platform_settings (key, value, description, is_public) values
  ('platform_fee_rate', '0.30', 'Fee added on top of each publisher reward. A starting guess, to be tested in the pilot.', false),
  ('reward_default_image', '300', 'Suggested reward for an image placement, in naira.', false),
  ('reward_default_video', '600', 'Suggested reward for a video placement, in naira.', false),
  ('withdrawal_minimum', '1000', 'Smallest withdrawal, in naira.', true),
  ('publisher_minimum_age', '18', 'Youngest age at which someone can be a publisher.', true),
  ('evidence_minimum_hours_live', '12', 'How long a Status must have been up when the screenshot is taken.', true),
  ('evidence_deadline_hours', '48', 'Time to send evidence after accepting.', true),
  ('evidence_resubmissions', '1', 'How many times rejected evidence can be sent again.', true),
  ('evidence_retention_days', '90', 'How long evidence is kept after a campaign closes.', true),
  ('placements_per_publisher', '1', 'Default placements per publisher per campaign.', false),
  ('terms_version', '"draft-1"', 'Version of the terms people accept.', true),
  ('privacy_version', '"draft-1"', 'Version of the privacy notice people accept.', true);

create table public.legal_acceptances (
  user_id uuid not null references public.profiles(id) on delete restrict,
  document text not null check (document in ('terms', 'privacy')),
  version text not null,
  accepted_at timestamptz not null default now(),
  primary key (user_id, document, version)
);

-- Roles and permissions -----------------------------------------------------

insert into public.roles (name, description) values
  ('publisher', 'Shares campaign content with their own network'),
  ('advertiser', 'Acts for a business that runs campaigns'),
  ('creator', 'Creator Network participant'),
  ('administrator', 'Full operational control'),
  ('operations', 'Reviews people, businesses, campaigns and placements'),
  ('finance', 'Handles funding, withdrawals and reconciliation'),
  ('moderator', 'Investigates content and behaviour'),
  ('campaign_manager', 'Works only on campaigns they are assigned to');

insert into public.permissions (name, description) values
  ('publishers.read', 'See publisher profiles'),
  ('publishers.verify', 'Approve or reject publishers'),
  ('advertisers.read', 'See advertiser profiles'),
  ('advertisers.verify', 'Approve or reject advertisers'),
  ('accounts.suspend', 'Suspend and reactivate accounts'),
  ('roles.manage', 'Give and remove staff roles'),
  ('settings.read', 'See platform settings'),
  ('audit.read', 'See the audit log');

insert into public.role_permissions (role_id, permission_id)
select r.id, p.id
from public.roles r
join public.permissions p on
  r.name = 'administrator'
  or (r.name = 'operations' and p.name in
      ('publishers.read', 'publishers.verify', 'advertisers.read', 'advertisers.verify', 'accounts.suspend'))
  or (r.name in ('moderator', 'finance') and p.name in ('publishers.read', 'advertisers.read'));

-- Checks used by policies and functions --------------------------------------

create function private.has_permission(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles pr
    join public.user_roles ur on ur.user_id = pr.id
    join public.role_permissions rp on rp.role_id = ur.role_id
    join public.permissions p on p.id = rp.permission_id
    where pr.id = (select auth.uid())
      and pr.account_status = 'active'
      and p.name = p_name
  );
$$;

create function private.is_org_member(p_organization_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.organization_members m
    where m.organization_id = p_organization_id
      and m.user_id = (select auth.uid())
      and m.membership_status = 'active'
  );
$$;

create function private.owns_publisher(p_publisher_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.publishers p
    where p.id = p_publisher_id and p.user_id = (select auth.uid())
  );
$$;

create function private.can_read_audience(p_audience_profile_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.audience_profiles a
    join public.publishers p on p.id = a.publisher_id
    where a.id = p_audience_profile_id
      and (p.user_id = (select auth.uid()) or private.has_permission('publishers.read'))
  );
$$;

revoke execute on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- Row level security on every table --------------------------------------------

do $$
declare t record;
begin
  for t in select tablename from pg_catalog.pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end;
$$;

grant select on
  public.profiles, public.roles, public.user_roles,
  public.organizations, public.organization_members, public.advertisers,
  public.publishers, public.publisher_biodata, public.social_accounts,
  public.audience_profiles, public.audience_segments,
  public.verification_cases, public.legal_acceptances, public.notifications,
  public.platform_settings, public.administrative_actions, public.audit_logs
to authenticated;

create policy "Own profile" on public.profiles for select to authenticated
using (
  id = (select auth.uid())
  or (select private.has_permission('publishers.read'))
  or (select private.has_permission('roles.manage'))
);

create policy "Role names" on public.roles for select to authenticated using (true);

create policy "Own roles" on public.user_roles for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_permission('roles.manage')));

create policy "Own organisations" on public.organizations for select to authenticated
using (private.is_org_member(id) or (select private.has_permission('advertisers.read')));

create policy "Own organisation members" on public.organization_members for select to authenticated
using (private.is_org_member(organization_id) or (select private.has_permission('advertisers.read')));

create policy "Own advertiser" on public.advertisers for select to authenticated
using (private.is_org_member(organization_id) or (select private.has_permission('advertisers.read')));

create policy "Own publisher record" on public.publishers for select to authenticated
using (user_id = (select auth.uid()) or (select private.has_permission('publishers.read')));

create policy "Own biodata" on public.publisher_biodata for select to authenticated
using (private.owns_publisher(publisher_id) or (select private.has_permission('publishers.read')));

create policy "Own social accounts" on public.social_accounts for select to authenticated
using (private.owns_publisher(publisher_id) or (select private.has_permission('publishers.read')));

create policy "Own audience profiles" on public.audience_profiles for select to authenticated
using (private.owns_publisher(publisher_id) or (select private.has_permission('publishers.read')));

create policy "Own audience segments" on public.audience_segments for select to authenticated
using (private.can_read_audience(audience_profile_id));

create policy "Own verification cases" on public.verification_cases for select to authenticated
using (
  user_id = (select auth.uid())
  or (organization_id is not null and private.is_org_member(organization_id))
  or (user_id is not null and (select private.has_permission('publishers.read')))
  or (organization_id is not null and (select private.has_permission('advertisers.read')))
);

create policy "Own acceptances" on public.legal_acceptances for select to authenticated
using (user_id = (select auth.uid()));

create policy "Own notifications" on public.notifications for select to authenticated
using (user_id = (select auth.uid()));

create policy "Public settings" on public.platform_settings for select to authenticated
using (is_public or (select private.has_permission('settings.read')));

create policy "Staff actions" on public.administrative_actions for select to authenticated
using ((select private.has_permission('audit.read')));

create policy "Audit log" on public.audit_logs for select to authenticated
using ((select private.has_permission('audit.read')));

-- History cannot be rewritten, whoever asks --------------------------------------

create function private.refuse_change()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  raise exception '% records cannot be changed or deleted', tg_table_name;
end;
$$;

create trigger append_only before update or delete on public.audit_logs
for each row execute function private.refuse_change();
create trigger append_only before update or delete on public.administrative_actions
for each row execute function private.refuse_change();
create trigger append_only before update or delete on public.placement_status_history
for each row execute function private.refuse_change();
create trigger append_only before update or delete on public.legal_acceptances
for each row execute function private.refuse_change();

create function private.set_updated_at()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t record;
begin
  for t in
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'updated_at'
  loop
    execute format(
      'create trigger set_updated_at before update on public.%I for each row execute function private.set_updated_at()',
      t.table_name);
  end loop;
end;
$$;
