-- Sign-up, profiles, verification and staff roles.
-- Messages raised with "raise exception" and no error code reach the person as written.

-- A phone number belongs to one account (ERD 14.1).
create unique index one_account_per_phone on public.profiles(phone) where phone is not null;

create function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 120), ''));
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- Helpers -----------------------------------------------------------------------

create function private.require_active_user()
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
begin
  if v_user is null then
    raise exception 'Please sign in first.';
  end if;
  if not exists (select 1 from public.profiles where id = v_user and account_status = 'active') then
    raise exception 'This account is suspended. Contact support.';
  end if;
  return v_user;
end;
$$;

create function private.require_permission(p_name text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
begin
  if not private.has_permission(p_name) then
    raise exception 'You do not have permission to do this.';
  end if;
  return v_user;
end;
$$;

create function private.setting(p_key text)
returns jsonb
language sql stable security definer set search_path = ''
as $$ select value from public.platform_settings where key = p_key; $$;

create function private.audit(p_action text, p_entity_type text, p_entity_id uuid, p_metadata jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.audit_logs (actor_user_id, action, entity_type, entity_id, change_metadata)
  values ((select auth.uid()), p_action, p_entity_type, p_entity_id, p_metadata);
$$;

create function private.emit(p_event text, p_entity_type text, p_entity_id uuid, p_payload jsonb default '{}'::jsonb)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.outbox_events (event_name, entity_type, entity_id, payload)
  values (p_event, p_entity_type, p_entity_id, p_payload);
$$;

create function private.accept_legal(p_user uuid, p_terms text, p_privacy text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_terms is distinct from (private.setting('terms_version') #>> '{}')
     or p_privacy is distinct from (private.setting('privacy_version') #>> '{}') then
    raise exception 'Please accept the current terms and privacy notice.';
  end if;
  insert into public.legal_acceptances (user_id, document, version)
  values (p_user, 'terms', p_terms), (p_user, 'privacy', p_privacy)
  on conflict do nothing;
end;
$$;

create function private.give_role(p_user uuid, p_role text, p_by uuid)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.user_roles (user_id, role_id, assigned_by)
  select p_user, id, p_by from public.roles where name = p_role
  on conflict (user_id, role_id) do nothing;
$$;

create function private.my_publisher()
returns public.publishers
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_row public.publishers;
begin
  select * into v_row from public.publishers where user_id = v_user for update;
  if v_row.id is null then
    raise exception 'Set up your publisher account first.';
  end if;
  return v_row;
end;
$$;

-- Everything a publisher must fill in before verification, and how much is done.
create function private.publisher_progress(p_publisher_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with facts as (
    select
      pr.full_name is not null as has_name,
      pr.phone is not null as has_phone,
      b.date_of_birth is not null as has_dob,
      b.state is not null and b.city is not null as has_location,
      b.occupation is not null as has_occupation,
      coalesce(jsonb_array_length(b.interests), 0) > 0 as has_interests,
      exists (select 1 from public.social_accounts s where s.publisher_id = p.id) as has_social,
      a.estimated_audience_size is not null as has_audience_size,
      exists (select 1 from public.audience_segments g where g.audience_profile_id = a.id) as has_segments,
      b.gender is not null as has_gender,
      coalesce(jsonb_array_length(b.languages), 0) > 0 as has_languages,
      a.typical_status_views is not null as has_views
    from public.publishers p
    join public.profiles pr on pr.id = p.user_id
    left join public.publisher_biodata b on b.publisher_id = p.id
    left join public.audience_profiles a on a.publisher_id = p.id and a.effective_to is null
    where p.id = p_publisher_id
  ), items as (
    select * from facts, lateral (values
      ('name', has_name, true), ('phone', has_phone, true), ('date_of_birth', has_dob, true),
      ('location', has_location, true), ('occupation', has_occupation, true),
      ('interests', has_interests, true), ('social_account', has_social, true),
      ('audience_size', has_audience_size, true), ('audience_segments', has_segments, true),
      ('gender', has_gender, false), ('languages', has_languages, false), ('status_views', has_views, false)
    ) v(item, done, required)
  )
  select jsonb_build_object(
    'percent', round(100.0 * count(*) filter (where done) / count(*)),
    'missing', coalesce(jsonb_agg(item) filter (where required and not done), '[]'::jsonb)
  ) from items;
$$;

-- Publisher ----------------------------------------------------------------------

create function public.start_publisher(p_terms_version text, p_privacy_version text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_id uuid;
begin
  perform private.accept_legal(v_user, p_terms_version, p_privacy_version);
  insert into public.publishers (user_id) values (v_user)
  on conflict (user_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from public.publishers where user_id = v_user;
    return v_id;
  end if;
  insert into public.publisher_biodata (publisher_id) values (v_id);
  perform private.give_role(v_user, 'publisher', v_user);
  perform private.audit('publisher.registered', 'publisher', v_id);
  perform private.emit('publisher.registered', 'publisher', v_id);
  return v_id;
end;
$$;

create function public.save_publisher_details(
  p_full_name text, p_phone text, p_date_of_birth date, p_gender text,
  p_state text, p_city text, p_area text,
  p_occupation text, p_employment_status text, p_industry text, p_institution text,
  p_interests text[], p_languages text[]
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_name text := nullif(btrim(p_full_name), '');
  v_old_name text;
  v_old_dob date;
  v_min_age integer := (private.setting('publisher_minimum_age'))::integer;
  v_identity_changed boolean;
begin
  if v_name is null or length(v_name) > 120 then
    raise exception 'Enter your full name.';
  end if;
  if p_phone is null or p_phone !~ '^\+[0-9]{10,15}$' then
    raise exception 'Enter a valid phone number.';
  end if;
  if p_date_of_birth is null or p_date_of_birth < date '1900-01-01' then
    raise exception 'Enter your date of birth.';
  end if;
  if p_date_of_birth > ((now() at time zone 'Africa/Lagos')::date - make_interval(years => v_min_age))::date then
    raise exception 'You must be % or older to be a publisher.', v_min_age;
  end if;
  if cardinality(p_interests) > 20 or cardinality(p_languages) > 10 then
    raise exception 'Too many choices selected.';
  end if;

  select pr.full_name, b.date_of_birth into v_old_name, v_old_dob
  from public.profiles pr join public.publisher_biodata b on b.publisher_id = v_pub.id
  where pr.id = v_pub.user_id;
  v_identity_changed := (v_name, p_date_of_birth) is distinct from (v_old_name, v_old_dob);

  if v_identity_changed and v_pub.verification_status = 'pending' then
    raise exception 'Your name and date of birth cannot change while we review your account.';
  end if;

  begin
    update public.profiles set full_name = v_name, phone = p_phone where id = v_pub.user_id;
  exception when unique_violation then
    raise exception 'That phone number is already used by another account.';
  end;

  update public.publisher_biodata set
    date_of_birth = p_date_of_birth,
    gender = nullif(btrim(p_gender), ''),
    state = nullif(left(btrim(p_state), 80), ''),
    city = nullif(left(btrim(p_city), 80), ''),
    area = nullif(left(btrim(p_area), 80), ''),
    occupation = nullif(left(btrim(p_occupation), 80), ''),
    employment_status = nullif(btrim(p_employment_status), ''),
    industry = nullif(left(btrim(p_industry), 80), ''),
    institution = nullif(left(btrim(p_institution), 120), ''),
    interests = to_jsonb(coalesce(p_interests, '{}')),
    languages = to_jsonb(coalesce(p_languages, '{}'))
  where publisher_id = v_pub.id;

  -- Verification vouches for a name and age, so changing either ends it.
  if v_identity_changed and v_pub.verification_status = 'verified' then
    update public.publishers
    set verification_status = 'unverified', publisher_status = 'pending'
    where id = v_pub.id;
    perform private.audit('publisher.verification_reset', 'publisher', v_pub.id);
  end if;

  perform private.emit('publisher.profile.updated', 'publisher', v_pub.id);
end;
$$;

create function public.save_social_account(p_platform text, p_username text, p_profile_url text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_username text := nullif(btrim(p_username), '');
  v_url text := nullif(btrim(p_profile_url), '');
begin
  if p_platform not in ('whatsapp', 'instagram', 'facebook', 'tiktok', 'x') then
    raise exception 'That platform is not supported yet.';
  end if;
  if v_username is null or length(v_username) > 80 then
    raise exception 'Enter your username or number for this platform.';
  end if;
  if v_url is not null and (v_url !~* '^https://' or length(v_url) > 300) then
    raise exception 'Profile links must start with https://';
  end if;
  insert into public.social_accounts (publisher_id, platform, username, profile_url)
  values (v_pub.id, p_platform, v_username, v_url)
  on conflict (publisher_id, platform) do update
  set username = excluded.username, profile_url = excluded.profile_url,
      -- A different account has not been checked by anyone.
      verification_status = case when public.social_accounts.username = excluded.username
        then public.social_accounts.verification_status else 'unverified' end,
      connection_status = 'declared';
end;
$$;

create function public.remove_social_account(p_platform text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
begin
  if v_pub.verification_status in ('pending', 'verified')
     and (select count(*) from public.social_accounts where publisher_id = v_pub.id) <= 1 then
    raise exception 'Keep at least one social account.';
  end if;
  delete from public.social_accounts where publisher_id = v_pub.id and platform = p_platform;
end;
$$;

-- Each save is a new version, so past matches keep the audience they were based on.
create function public.save_audience(p_estimated_size integer, p_typical_status_views integer, p_segments jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_id uuid;
  v_now timestamptz := clock_timestamp();
begin
  if p_estimated_size is null or p_estimated_size < 1 or p_estimated_size > 1000000 then
    raise exception 'Enter roughly how many people see your posts.';
  end if;
  if p_typical_status_views is not null and (p_typical_status_views < 0 or p_typical_status_views > p_estimated_size) then
    raise exception 'Typical views cannot be more than your audience.';
  end if;
  if jsonb_typeof(p_segments) is distinct from 'array'
     or jsonb_array_length(p_segments) not between 1 and 40 then
    raise exception 'Choose at least one thing that describes your audience.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_segments) s
    where coalesce(s ->> 'type', '') not in ('location', 'age_range', 'interest', 'community')
       or length(btrim(coalesce(s ->> 'value', ''))) not between 1 and 80
  ) then
    raise exception 'Some audience details are not valid.';
  end if;

  update public.audience_profiles set effective_to = v_now
  where publisher_id = v_pub.id and effective_to is null;

  insert into public.audience_profiles
    (publisher_id, version, data_source, estimated_audience_size, typical_status_views, effective_from)
  select v_pub.id, coalesce(max(version), 0) + 1, 'declared', p_estimated_size, p_typical_status_views, v_now
  from public.audience_profiles where publisher_id = v_pub.id
  returning id into v_id;

  insert into public.audience_segments (audience_profile_id, segment_type, segment_value, data_source)
  select distinct v_id, s ->> 'type', btrim(s ->> 'value'), 'declared'::public.data_provenance
  from jsonb_array_elements(p_segments) s;

  perform private.emit('publisher.audience.updated', 'publisher', v_pub.id);
end;
$$;

create function public.publisher_progress()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select private.publisher_progress(id) from public.publishers where user_id = (select auth.uid());
$$;

create function public.submit_publisher_for_verification()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
begin
  if v_pub.verification_status in ('pending', 'verified') then
    return;
  end if;
  if jsonb_array_length(private.publisher_progress(v_pub.id) -> 'missing') > 0 then
    raise exception 'Finish your profile before sending it for review.';
  end if;
  insert into public.verification_cases (user_id, verification_type) values (v_pub.user_id, 'publisher');
  update public.publishers
  set verification_status = 'pending', onboarding_completed = true
  where id = v_pub.id;
  perform private.audit('publisher.submitted', 'publisher', v_pub.id);
end;
$$;

-- Advertiser ---------------------------------------------------------------------

create function private.check_business(p_name text, p_website text)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if length(btrim(coalesce(p_name, ''))) not between 2 and 120 then
    raise exception 'Enter your business name.';
  end if;
  if nullif(btrim(p_website), '') is not null and (btrim(p_website) !~* '^https?://' or length(p_website) > 300) then
    raise exception 'Website must start with https:// or http://';
  end if;
end;
$$;

create function public.create_advertiser(
  p_business_name text, p_industry text, p_state text, p_city text,
  p_website text, p_registration_number text, p_terms_version text, p_privacy_version text
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_org uuid;
  v_id uuid;
begin
  perform private.check_business(p_business_name, p_website);
  if nullif(btrim(p_industry), '') is null or nullif(btrim(p_city), '') is null then
    raise exception 'Enter your industry and city.';
  end if;
  -- One business per owner in V1. The lock stops a double tap creating two.
  perform 1 from public.profiles where id = v_user for update;
  if exists (select 1 from public.organization_members where user_id = v_user and membership_role = 'owner') then
    raise exception 'You already have a business on this account.';
  end if;
  perform private.accept_legal(v_user, p_terms_version, p_privacy_version);

  insert into public.organizations (name, organization_type, registration_number, state, city, verification_status)
  values (btrim(p_business_name), 'business', nullif(left(btrim(p_registration_number), 40), ''),
          nullif(left(btrim(p_state), 80), ''), left(btrim(p_city), 80), 'pending')
  returning id into v_org;
  insert into public.organization_members (organization_id, user_id, membership_role)
  values (v_org, v_user, 'owner');
  insert into public.advertisers (organization_id, business_name, industry, website_url, verification_status)
  values (v_org, btrim(p_business_name), left(btrim(p_industry), 80), nullif(btrim(p_website), ''), 'pending')
  returning id into v_id;
  insert into public.verification_cases (organization_id, verification_type) values (v_org, 'advertiser');
  perform private.give_role(v_user, 'advertiser', v_user);
  perform private.audit('advertiser.registered', 'advertiser', v_id);
  return v_id;
end;
$$;

create function public.update_advertiser(
  p_advertiser_id uuid, p_business_name text, p_industry text, p_state text, p_city text,
  p_website text, p_registration_number text
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_org public.organizations;
  v_reg text := nullif(left(btrim(p_registration_number), 40), '');
begin
  select o.* into v_org
  from public.advertisers a
  join public.organizations o on o.id = a.organization_id
  join public.organization_members m on m.organization_id = o.id
  where a.id = p_advertiser_id and m.user_id = v_user
    and m.membership_status = 'active' and m.membership_role in ('owner', 'administrator')
  for update of o;
  if v_org.id is null then
    raise exception 'You cannot edit this business.';
  end if;
  if v_org.organization_status <> 'active' then
    raise exception 'This business is suspended. Contact support.';
  end if;
  perform private.check_business(p_business_name, p_website);
  if nullif(btrim(p_industry), '') is null or nullif(btrim(p_city), '') is null then
    raise exception 'Enter your industry and city.';
  end if;

  if (btrim(p_business_name), v_reg) is distinct from (v_org.name, v_org.registration_number)
     and v_org.verification_status = 'pending' then
    raise exception 'Your business name and registration number cannot change while we review them.';
  end if;

  update public.advertisers set
    business_name = btrim(p_business_name), industry = left(btrim(p_industry), 80),
    website_url = nullif(btrim(p_website), '')
  where id = p_advertiser_id;
  update public.organizations set
    name = btrim(p_business_name), registration_number = v_reg,
    state = nullif(left(btrim(p_state), 80), ''), city = left(btrim(p_city), 80)
  where id = v_org.id;

  -- A new name or number, or a rejected application being corrected, needs a fresh review.
  if v_org.verification_status = 'rejected'
     or (btrim(p_business_name), v_reg) is distinct from (v_org.name, v_org.registration_number) then
    update public.organizations set verification_status = 'pending' where id = v_org.id;
    update public.advertisers set verification_status = 'pending' where id = p_advertiser_id;
    insert into public.verification_cases (organization_id, verification_type) values (v_org.id, 'advertiser');
    perform private.audit('advertiser.submitted', 'advertiser', p_advertiser_id);
  end if;
end;
$$;

-- Staff --------------------------------------------------------------------------

create function public.my_permissions()
returns text[]
language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(name order by name), '{}')
  from public.permissions where private.has_permission(name);
$$;

create function public.decide_verification(p_case_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_case public.verification_cases;
  v_reason text := nullif(btrim(p_reason), '');
  v_status public.verification_status := case when p_approve then 'verified' else 'rejected' end;
  v_publisher uuid;
  v_notify uuid[];
begin
  if p_approve is null then
    raise exception 'Choose approve or reject.';
  end if;
  select * into v_case from public.verification_cases where id = p_case_id for update;
  -- Same answer whether the case is missing or off limits, so ids cannot be probed.
  if v_case.id is null
     or (v_case.verification_type = 'publisher' and not private.has_permission('publishers.verify'))
     or (v_case.verification_type = 'advertiser' and not private.has_permission('advertisers.verify'))
     or v_case.verification_type not in ('publisher', 'advertiser') then
    raise exception 'You do not have permission to do this.';
  end if;
  if v_case.case_status in ('resolved', 'closed') then
    raise exception 'This has already been decided.';
  end if;
  if v_case.user_id = v_user or exists (
    select 1 from public.organization_members
    where organization_id = v_case.organization_id and user_id = v_user
  ) then
    raise exception 'You cannot review your own account.';
  end if;
  if not p_approve and v_reason is null then
    raise exception 'Give a reason so they know what to fix.';
  end if;

  update public.verification_cases set
    case_status = 'resolved', decision = case when p_approve then 'approved' else 'rejected' end,
    decision_reason = left(v_reason, 500), reviewer_user_id = v_user, resolved_at = now()
  where id = p_case_id;

  if v_case.verification_type = 'publisher' then
    select id into v_publisher from public.publishers where user_id = v_case.user_id for update;
    if p_approve and jsonb_array_length(private.publisher_progress(v_publisher) -> 'missing') > 0 then
      raise exception 'This profile is no longer complete, so it cannot be approved.';
    end if;
    update public.publishers set
      verification_status = v_status,
      publisher_status = case when p_approve then 'active' else 'pending' end::public.publisher_status
    where id = v_publisher;
    v_notify := array[v_case.user_id];
  else
    update public.organizations set verification_status = v_status where id = v_case.organization_id;
    update public.advertisers set verification_status = v_status where organization_id = v_case.organization_id;
    select array_agg(user_id) into v_notify
    from public.organization_members where organization_id = v_case.organization_id;
  end if;

  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select u, 'verification',
    case when p_approve then 'You are verified' else 'We could not verify you yet' end,
    left(v_reason, 500),
    case v_case.verification_type when 'publisher' then '/publisher' else '/advertiser' end
  from unnest(v_notify) u;

  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve then 'verification.approved' else 'verification.rejected' end,
          v_case.verification_type, coalesce(v_publisher, v_case.organization_id), v_reason);
  perform private.audit('verification.decided', 'verification_case', p_case_id,
    jsonb_build_object('approved', p_approve));
end;
$$;

create function public.set_account_status(p_user_id uuid, p_suspend boolean, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('accounts.suspend');
  v_reason text := nullif(btrim(p_reason), '');
begin
  if p_suspend is null or v_reason is null then
    raise exception 'Give a reason for the record.';
  end if;
  if p_user_id = v_user then
    raise exception 'You cannot change your own account status.';
  end if;
  if exists (
    select 1 from public.user_roles ur join public.role_permissions rp on rp.role_id = ur.role_id
    where ur.user_id = p_user_id
  ) and not private.has_permission('roles.manage') then
    raise exception 'Only an administrator can suspend a staff member.';
  end if;
  update public.profiles
  set account_status = case when p_suspend then 'suspended' else 'active' end::public.account_status
  where id = p_user_id;
  if not found then
    raise exception 'That account does not exist.';
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_suspend then 'account.suspended' else 'account.reactivated' end, 'user', p_user_id, left(v_reason, 500));
end;
$$;

create function public.set_organization_status(p_organization_id uuid, p_suspend boolean, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('accounts.suspend');
  v_reason text := nullif(btrim(p_reason), '');
begin
  if p_suspend is null or v_reason is null then
    raise exception 'Give a reason for the record.';
  end if;
  if exists (select 1 from public.organization_members where organization_id = p_organization_id and user_id = v_user) then
    raise exception 'You cannot change your own business status.';
  end if;
  update public.organizations
  set organization_status = case when p_suspend then 'suspended' else 'active' end::public.account_status
  where id = p_organization_id;
  if not found then
    raise exception 'That business does not exist.';
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_suspend then 'organization.suspended' else 'organization.reactivated' end, 'organization', p_organization_id, left(v_reason, 500));
end;
$$;

create function public.set_staff_role(p_email text, p_role text, p_grant boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('roles.manage');
  v_target uuid;
begin
  if p_grant is null or p_role not in ('administrator', 'operations', 'finance', 'moderator', 'campaign_manager') then
    raise exception 'Choose a staff role.';
  end if;
  select id into v_target from auth.users
  where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v_target is null then
    raise exception 'No confirmed account uses that email. Ask them to sign up first.';
  end if;
  if p_grant then
    perform private.give_role(v_target, p_role, v_user);
  else
    -- Lock the role so two administrators cannot remove each other at the same moment.
    perform 1 from public.roles where name = p_role for update;
    if p_role = 'administrator' and (
      select count(*) from public.user_roles ur join public.roles r on r.id = ur.role_id
      where r.name = 'administrator' and ur.user_id <> v_target
    ) = 0 then
      raise exception 'There must be at least one administrator.';
    end if;
    delete from public.user_roles
    where user_id = v_target and role_id = (select id from public.roles where name = p_role);
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_grant then 'role.granted' else 'role.removed' end, 'user', v_target, p_role);
end;
$$;

create function public.list_staff()
returns table (user_id uuid, full_name text, email text, role text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('roles.manage');
  return query
    select p.id, p.full_name, u.email::text, r.name
    from public.user_roles ur
    join public.roles r on r.id = ur.role_id
    join public.profiles p on p.id = ur.user_id
    join auth.users u on u.id = p.id
    where r.name in ('administrator', 'operations', 'finance', 'moderator', 'campaign_manager')
    order by p.full_name, r.name;
end;
$$;

-- The first administrator. Run from the database only; no signed-in user can call it.
create function private.make_first_administrator(p_email text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_target uuid;
begin
  if exists (select 1 from public.user_roles ur join public.roles r on r.id = ur.role_id where r.name = 'administrator') then
    raise exception 'An administrator already exists. Use the Team page.';
  end if;
  select id into v_target from auth.users
  where lower(email) = lower(btrim(p_email)) and email_confirmed_at is not null;
  if v_target is null then
    raise exception 'No confirmed account uses that email.';
  end if;
  perform private.give_role(v_target, 'administrator', null);
  insert into public.audit_logs (action, entity_type, entity_id) values ('role.first_administrator', 'user', v_target);
end;
$$;

-- Only these functions can be called from the app ---------------------------------

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.start_publisher, public.save_publisher_details, public.save_social_account,
  public.remove_social_account, public.save_audience, public.publisher_progress,
  public.submit_publisher_for_verification, public.create_advertiser, public.update_advertiser,
  public.my_permissions, public.decide_verification, public.set_account_status,
  public.set_organization_status, public.set_staff_role, public.list_staff
to authenticated;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function
  private.has_permission, private.is_org_member, private.owns_publisher, private.can_read_audience
to authenticated;
