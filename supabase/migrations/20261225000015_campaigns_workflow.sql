-- Campaigns: draft, submit with money set aside, review, run, pause, cancel, finish.

insert into public.permissions (name, description) values
  ('campaigns.read', 'See every campaign'),
  ('campaigns.review', 'Approve, reject and pause campaigns');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.name in ('administrator', 'operations') and p.name in ('campaigns.read', 'campaigns.review'))
   or (r.name in ('finance', 'moderator') and p.name = 'campaigns.read');

alter table public.campaigns
  add column submitted_at timestamptz,
  -- Set when our team pauses a campaign, so the business cannot restart it.
  add column paused_by_staff boolean not null default false;

alter table public.campaign_budget_allocations
  add column released_amount numeric(20,2) not null default 0 check (released_amount between 0 and allocated_amount),
  add check (allocation_status in ('reserved', 'released'));

create table public.campaign_status_history (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  previous_status public.campaign_status,
  new_status public.campaign_status not null,
  changed_by uuid references public.profiles(id) on delete restrict,
  reason text,
  changed_at timestamptz not null default now()
);
create index idx_campaign_status_history on public.campaign_status_history(campaign_id, changed_at);
alter table public.campaign_status_history enable row level security;
create trigger append_only before update or delete on public.campaign_status_history
for each row execute function private.refuse_change();

-- Who can see a campaign: the business, staff with the permission, and assigned managers.
create function private.can_read_campaign(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission('campaigns.read')
    or exists (
      select 1 from public.campaigns c join public.advertisers a on a.id = c.advertiser_id
      where c.id = p_campaign_id and private.is_org_member(a.organization_id))
    or exists (
      select 1 from public.campaign_assignments m
      join public.profiles p on p.id = m.user_id and p.account_status = 'active'
      join public.user_roles ur on ur.user_id = m.user_id
      join public.roles r on r.id = ur.role_id and r.name = 'campaign_manager'
      where m.campaign_id = p_campaign_id and m.user_id = (select auth.uid()));
$$;

create function private.can_read_asset(p_advertiser_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission('campaigns.read') or exists (
    select 1 from public.advertisers a
    where a.id = p_advertiser_id and private.is_org_member(a.organization_id));
$$;

create function private.can_upload_for(p_folder text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.advertisers a
    join public.organizations o on o.id = a.organization_id and o.organization_status = 'active'
    join public.organization_members m on m.organization_id = o.id and m.user_id = (select auth.uid())
    join public.profiles p on p.id = m.user_id and p.account_status = 'active'
    where a.id::text = p_folder
      and m.membership_status = 'active' and m.membership_role in ('owner', 'administrator'));
$$;

-- Content files live in a private bucket, in a folder named after the business.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('creatives', 'creatives', false, 16777216, array['image/jpeg', 'image/png', 'image/webp', 'video/mp4']);

create policy "Businesses add content" on storage.objects for insert to authenticated
with check (bucket_id = 'creatives' and private.can_upload_for((storage.foldername(name))[1]));
create policy "Businesses and reviewers see content" on storage.objects for select to authenticated
using (bucket_id = 'creatives' and (
  private.can_upload_for((storage.foldername(name))[1]) or (select private.has_permission('campaigns.read'))));

-- Helpers -------------------------------------------------------------------------------

create function private.set_campaign_status(p_campaign_id uuid, p_status public.campaign_status, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.campaign_status;
begin
  select campaign_status into strict v_old from public.campaigns where id = p_campaign_id for update;
  update public.campaigns set campaign_status = p_status where id = p_campaign_id;
  insert into public.campaign_status_history (campaign_id, previous_status, new_status, changed_by, reason)
  values (p_campaign_id, v_old, p_status, (select auth.uid()), p_reason);
  perform private.emit('campaign.' || p_status, 'campaign', p_campaign_id);
end;
$$;

create function private.lock_own_campaign(p_campaign_id uuid)
returns public.campaigns
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.campaigns;
begin
  select * into v_row from public.campaigns where id = p_campaign_id for update;
  perform private.require_business_manager(v_row.advertiser_id);
  return v_row;
end;
$$;

create function private.lock_draft(p_campaign_id uuid)
returns public.campaigns
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.campaigns := private.lock_own_campaign(p_campaign_id);
begin
  if v_row.campaign_status not in ('draft', 'rejected') then
    raise exception 'This campaign can no longer be edited.';
  end if;
  return v_row;
end;
$$;

-- What one campaign costs. The fee is worked out per placement, then multiplied.
create function private.campaign_quote(p_campaign_id uuid)
returns table (reward numeric, fee numeric, placements integer, total numeric)
language sql stable security definer set search_path = ''
as $$
  select r.reward_amount, round(r.reward_amount * c.platform_fee_rate, 2), c.max_placements,
         (r.reward_amount + round(r.reward_amount * c.platform_fee_rate, 2)) * c.max_placements
  from public.campaigns c
  join public.campaign_reward_rules r on r.campaign_id = c.id and r.effective_to is null
  where c.id = p_campaign_id and c.max_placements is not null;
$$;

create function private.campaign_missing(p_campaign_id uuid)
returns text[]
language sql stable security definer set search_path = ''
as $$
  select array_remove(array[
    case when c.description is null or c.product_or_service is null
           or not exists (select 1 from public.campaign_objectives o where o.campaign_id = c.id) then 'details' end,
    case when c.start_date is null or c.end_date is null then 'dates' end,
    case when not exists (select 1 from public.campaign_audience_requirements a where a.campaign_id = c.id) then 'audience' end,
    case when c.destination_url is null or c.caption is null
           or not exists (select 1 from public.campaign_creatives k where k.campaign_id = c.id) then 'content' end,
    case when not exists (select 1 from private.campaign_quote(c.id)) then 'budget' end
  ], null)
  from public.campaigns c where c.id = p_campaign_id;
$$;

-- Returns money no placement has claimed. Safe to repeat: the second call finds nothing left.
create function private.release_unused_budget(p_campaign_id uuid)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_budget public.campaign_budgets;
  v_allocation public.campaign_budget_allocations;
  v_unused numeric;
begin
  select * into v_budget from public.campaign_budgets where campaign_id = p_campaign_id for update;
  v_unused := v_budget.allocated_amount - v_budget.reserved_amount - v_budget.spent_amount;
  if v_budget.id is null or v_unused <= 0 then
    return 0;
  end if;
  select * into strict v_allocation from public.campaign_budget_allocations
  where campaign_budget_id = v_budget.id and allocation_status = 'reserved' for update;
  perform private.post_transaction(
    -- What was already released makes each release its own movement.
    'campaign_release:' || v_allocation.id || ':' || v_allocation.released_amount,
    'campaign_release', 'Unused campaign budget returned', 'campaign', p_campaign_id,
    jsonb_build_array(
      jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = p_campaign_id),
                         'side', 'debit', 'amount', v_unused),
      jsonb_build_object('account', (select id from public.financial_accounts where wallet_id = v_allocation.advertiser_wallet_id),
                         'side', 'credit', 'amount', v_unused)));
  update public.campaign_budget_allocations
  set released_amount = released_amount + v_unused,
      allocation_status = case when v_budget.reserved_amount = 0 then 'released' else 'reserved' end
  where id = v_allocation.id;
  update public.campaign_budgets set allocated_amount = allocated_amount - v_unused where id = v_budget.id;
  return v_unused;
end;
$$;

create function private.tell_business(p_campaign_id uuid, p_title text, p_body text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select m.user_id, 'campaign', p_title, p_body, '/advertiser/campaigns/' || c.id
  from public.campaigns c
  join public.advertisers a on a.id = c.advertiser_id
  join public.organization_members m on m.organization_id = a.organization_id and m.membership_status = 'active'
  where c.id = p_campaign_id;
$$;

-- Drafting ------------------------------------------------------------------------------

create function public.save_campaign_details(
  p_advertiser_id uuid, p_campaign_id uuid, p_name text, p_product text, p_description text,
  p_objective text, p_start_date date, p_end_date date
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_campaign_id;
  v_user uuid;
begin
  if length(btrim(coalesce(p_name, ''))) not between 3 and 80 then
    raise exception 'Give the campaign a name of 3 to 80 characters.';
  end if;
  if p_objective is null or p_objective not in ('awareness', 'visits', 'enquiries', 'sales') then
    raise exception 'Choose what you want from this campaign.';
  end if;
  if p_end_date < p_start_date then
    raise exception 'The end date cannot be before the start date.';
  end if;
  if v_id is null then
    v_user := private.require_business_manager(p_advertiser_id);
    insert into public.campaigns (advertiser_id, name, platform_fee_rate, created_by,
                                  evidence_deadline_hours, max_placements_per_publisher)
    values (p_advertiser_id, btrim(p_name), (private.setting('platform_fee_rate'))::numeric, v_user,
            (private.setting('evidence_deadline_hours'))::integer, (private.setting('placements_per_publisher'))::integer)
    returning id into v_id;
    insert into public.campaign_status_history (campaign_id, new_status, changed_by) values (v_id, 'draft', v_user);
  else
    perform private.lock_draft(v_id);
  end if;
  update public.campaigns set
    name = btrim(p_name), product_or_service = nullif(left(btrim(p_product), 120), ''),
    description = nullif(left(btrim(p_description), 500), ''), start_date = p_start_date, end_date = p_end_date
  where id = v_id;
  delete from public.campaign_objectives where campaign_id = v_id;
  insert into public.campaign_objectives (campaign_id, objective_type) values (v_id, p_objective);
  return v_id;
end;
$$;

create function public.save_campaign_audience(p_campaign_id uuid, p_segments jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_draft(p_campaign_id);
  if jsonb_typeof(p_segments) is distinct from 'array' or jsonb_array_length(p_segments) not between 1 and 60 then
    raise exception 'Choose at least one thing that describes who you want to reach.';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_segments) s
    where coalesce(s ->> 'type', '') not in ('location', 'age_range', 'interest', 'community')
       or length(btrim(coalesce(s ->> 'value', ''))) not between 1 and 80
  ) then
    raise exception 'Some audience details are not valid.';
  end if;
  delete from public.campaign_audience_requirements where campaign_id = p_campaign_id;
  -- Location decides who can take part. The rest decides who fits best.
  insert into public.campaign_audience_requirements (campaign_id, requirement_type, requirement_value, matching_priority)
  select distinct p_campaign_id, s ->> 'type', btrim(s ->> 'value'),
    case when s ->> 'type' = 'location' then 'required' else 'preferred' end
  from jsonb_array_elements(p_segments) s;
end;
$$;

-- p_storage_path is null when the words change but the file stays.
create function public.save_campaign_content(
  p_campaign_id uuid, p_storage_path text, p_caption text, p_call_to_action text,
  p_destination_url text, p_instructions text, p_rights_confirmed boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_draft(p_campaign_id);
  v_file storage.objects;
  v_asset uuid;
begin
  if length(btrim(coalesce(p_caption, ''))) not between 1 and 600 then
    raise exception 'Write the words people will share, up to 600 characters.';
  end if;
  if p_destination_url is null or p_destination_url !~* '^https://[^/\s]+\.[^/\s]+' or length(p_destination_url) > 500 then
    raise exception 'Enter the web page people should open, starting with https://';
  end if;
  if p_rights_confirmed is not true then
    raise exception 'Confirm that you have the right to use this content.';
  end if;

  if p_storage_path is not null then
    select * into v_file from storage.objects where bucket_id = 'creatives' and name = p_storage_path;
    if v_file.id is null or (storage.foldername(p_storage_path))[1] <> v_campaign.advertiser_id::text then
      raise exception 'The file did not upload. Choose it again.';
    end if;
    -- Type and size come from storage, not from what the browser says.
    insert into public.creative_assets (advertiser_id, title, asset_type, storage_path, mime_type, file_size_bytes,
                                        created_by, rights_confirmed_by, rights_confirmed_at)
    values (v_campaign.advertiser_id, v_campaign.name,
            case when v_file.metadata ->> 'mimetype' like 'video/%' then 'video' else 'image' end,
            p_storage_path, v_file.metadata ->> 'mimetype', (v_file.metadata ->> 'size')::bigint,
            (select auth.uid()), (select auth.uid()), now())
    returning id into v_asset;
    delete from public.campaign_creatives where campaign_id = p_campaign_id;
    insert into public.campaign_creatives (campaign_id, creative_asset_id, is_primary) values (p_campaign_id, v_asset, true);
  elsif not exists (select 1 from public.campaign_creatives where campaign_id = p_campaign_id) then
    raise exception 'Add an image or video.';
  end if;

  update public.campaigns set
    caption = btrim(p_caption), call_to_action = nullif(left(btrim(p_call_to_action), 60), ''),
    destination_url = btrim(p_destination_url)
  where id = p_campaign_id;
  insert into public.campaign_channels (campaign_id, channel, channel_requirements)
  values (p_campaign_id, 'whatsapp_status',
          jsonb_strip_nulls(jsonb_build_object('instructions', nullif(left(btrim(p_instructions), 500), ''))))
  on conflict (campaign_id, channel) do update set channel_requirements = excluded.channel_requirements;
end;
$$;

create function public.save_campaign_budget(p_campaign_id uuid, p_reward numeric, p_placements integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  perform private.lock_draft(p_campaign_id);
  if p_reward is null or p_reward not between 1 and 1000000 or p_reward <> round(p_reward, 2) then
    raise exception 'Enter a reward of at least ₦1.';
  end if;
  if p_placements is null or p_placements not between 1 and 100000 then
    raise exception 'Enter how many people should share it, from 1 to 100,000.';
  end if;
  update public.campaigns set max_placements = p_placements where id = p_campaign_id;
  if exists (select 1 from public.campaign_reward_rules
             where campaign_id = p_campaign_id and effective_to is null and reward_amount = p_reward) then
    return;
  end if;
  update public.campaign_reward_rules set effective_to = v_now where campaign_id = p_campaign_id and effective_to is null;
  insert into public.campaign_reward_rules (campaign_id, reward_type, reward_amount, rule_version, effective_from, trigger_condition)
  select p_campaign_id, 'fixed_placement', p_reward, coalesce(max(rule_version), 0) + 1, v_now, '{"when": "placement_approved"}'
  from public.campaign_reward_rules where campaign_id = p_campaign_id;
end;
$$;

create unique index one_current_reward_rule on public.campaign_reward_rules(campaign_id) where effective_to is null;

create function public.campaign_summary(p_campaign_id uuid)
returns table (reward numeric, fee numeric, placements integer, total numeric, missing text[], set_aside numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'You cannot see this campaign.';
  end if;
  return query
    select q.reward, q.fee, q.placements, q.total, private.campaign_missing(p_campaign_id),
      coalesce(private.account_balance((select id from public.financial_accounts where campaign_id = p_campaign_id)), 0)
    from (select 1) x left join private.campaign_quote(p_campaign_id) q on true;
end;
$$;

-- Submitting sets the whole budget aside, so a reviewer only sees campaigns that can pay.
-- p_expected_total is what the person saw. A changed fee must be shown again before it is charged.
create function public.submit_campaign(p_campaign_id uuid, p_expected_total numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_own_campaign(p_campaign_id);
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_total numeric;
  v_wallet uuid;
  v_budget uuid;
  v_allocation uuid;
  v_ledger uuid;
begin
  if v_campaign.campaign_status = 'pending_review' then
    return; -- a second tap
  end if;
  if v_campaign.campaign_status not in ('draft', 'rejected') then
    raise exception 'This campaign has already been sent.';
  end if;
  if not exists (select 1 from public.advertisers where id = v_campaign.advertiser_id and verification_status = 'verified') then
    raise exception 'We need to verify your business before you can send a campaign.';
  end if;
  if cardinality(private.campaign_missing(p_campaign_id)) > 0 then
    raise exception 'Finish every section before sending the campaign.';
  end if;
  if v_campaign.start_date < v_today then
    raise exception 'The start date has passed. Choose a new one.';
  end if;

  update public.campaigns
  set platform_fee_rate = (private.setting('platform_fee_rate'))::numeric, submitted_at = now(), rejection_reason = null
  where id = p_campaign_id;
  select total into strict v_total from private.campaign_quote(p_campaign_id);
  if v_total is distinct from p_expected_total then
    raise exception 'The cost has changed. Check the new total and send it again.';
  end if;

  v_wallet := private.ensure_wallet(v_campaign.advertiser_id, null);
  insert into public.financial_accounts (campaign_id, account_code, account_type, currency)
  values (p_campaign_id, 'campaign_reserve:' || p_campaign_id, 'campaign_reserve', v_campaign.currency)
  on conflict do nothing;
  insert into public.campaign_budgets (campaign_id, allocated_amount, currency)
  values (p_campaign_id, v_total, v_campaign.currency)
  on conflict (campaign_id) do update set allocated_amount = public.campaign_budgets.allocated_amount + excluded.allocated_amount
  returning id into v_budget;
  insert into public.campaign_budget_allocations (campaign_budget_id, advertiser_wallet_id, allocated_amount)
  values (v_budget, v_wallet, v_total) returning id into v_allocation;
  begin
    v_ledger := private.post_transaction(
      'campaign_reserve:' || v_allocation, 'campaign_reserve', 'Budget set aside for a campaign', 'campaign', p_campaign_id,
      jsonb_build_array(
        jsonb_build_object('account', (select id from public.financial_accounts where wallet_id = v_wallet), 'side', 'debit', 'amount', v_total),
        jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = p_campaign_id), 'side', 'credit', 'amount', v_total)));
  exception when raise_exception then
    raise exception 'Your wallet does not have enough money for this campaign. Add money, then send it.';
  end;
  update public.campaign_budget_allocations set ledger_transaction_id = v_ledger where id = v_allocation;
  perform private.set_campaign_status(p_campaign_id, 'pending_review');
end;
$$;

-- Review and running ---------------------------------------------------------------------

create function public.decide_campaign(p_campaign_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('campaigns.review');
  v_campaign public.campaigns;
  v_reason text := nullif(left(btrim(p_reason), 500), '');
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  if p_approve is null then
    raise exception 'Choose approve or reject.';
  end if;
  select * into v_campaign from public.campaigns where id = p_campaign_id for update;
  if v_campaign.id is null or v_campaign.campaign_status <> 'pending_review' then
    raise exception 'This campaign is not waiting for review.';
  end if;
  if exists (
    select 1 from public.organization_members m join public.advertisers a on a.organization_id = m.organization_id
    where a.id = v_campaign.advertiser_id and m.user_id = v_user
  ) then
    raise exception 'You cannot review your own campaign.';
  end if;

  if p_approve then
    if not exists (
      select 1 from public.advertisers a join public.organizations o on o.id = a.organization_id
      where a.id = v_campaign.advertiser_id and a.verification_status = 'verified' and o.organization_status = 'active'
    ) then
      raise exception 'This business is not verified and active, so its campaign cannot run.';
    end if;
    if v_campaign.end_date < v_today then
      raise exception 'This campaign has already ended. Reject it so they can choose new dates.';
    end if;
    update public.campaign_creatives set approval_status = 'approved' where campaign_id = p_campaign_id;
    perform private.set_campaign_status(p_campaign_id, 'approved');
    perform private.set_campaign_status(p_campaign_id,
      case when v_campaign.start_date > v_today then 'scheduled' else 'active' end::public.campaign_status);
    perform private.tell_business(p_campaign_id, 'Your campaign was approved', v_campaign.name);
  else
    if v_reason is null then
      raise exception 'Give a reason so they know what to fix.';
    end if;
    update public.campaigns set rejection_reason = v_reason where id = p_campaign_id;
    perform private.release_unused_budget(p_campaign_id);
    perform private.set_campaign_status(p_campaign_id, 'rejected', v_reason);
    perform private.tell_business(p_campaign_id, 'Your campaign needs changes', v_reason);
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve then 'campaign.approved' else 'campaign.rejected' end, 'campaign', p_campaign_id, v_reason);
end;
$$;

create function public.set_campaign_paused(p_campaign_id uuid, p_pause boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns;
  v_staff boolean := private.has_permission('campaigns.review');
  v_reason text := nullif(left(btrim(p_reason), 500), '');
begin
  if v_staff then
    select * into v_campaign from public.campaigns where id = p_campaign_id for update;
    if v_campaign.id is null then raise exception 'You cannot see this campaign.'; end if;
    if v_reason is null then raise exception 'Give a reason for the record.'; end if;
  else
    v_campaign := private.lock_own_campaign(p_campaign_id);
  end if;
  if p_pause is true and v_campaign.campaign_status = 'active' then
    update public.campaigns set paused_by_staff = v_staff where id = p_campaign_id;
    perform private.set_campaign_status(p_campaign_id, 'paused', v_reason);
  elsif p_pause is false and v_campaign.campaign_status = 'paused' then
    if v_campaign.paused_by_staff and not v_staff then
      raise exception 'Our team paused this campaign. Contact support to restart it.';
    end if;
    update public.campaigns set paused_by_staff = false where id = p_campaign_id;
    perform private.set_campaign_status(p_campaign_id, 'active', v_reason);
  else
    raise exception 'This campaign has changed. Reload the page.';
  end if;
  if v_staff then
    insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
    values ((select auth.uid()), case when p_pause then 'campaign.paused' else 'campaign.resumed' end, 'campaign', p_campaign_id, v_reason);
    perform private.tell_business(p_campaign_id,
      case when p_pause then 'Our team paused your campaign' else 'Your campaign is running again' end, v_reason);
  end if;
end;
$$;

-- New people can no longer accept. Placements already accepted keep their money and are honoured.
create function public.cancel_campaign(p_campaign_id uuid)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_own_campaign(p_campaign_id);
  v_returned numeric;
begin
  if v_campaign.campaign_status = 'cancelled' then
    return 0; -- a second tap
  end if;
  if v_campaign.campaign_status = 'completed' then
    raise exception 'This campaign has already finished.';
  end if;
  v_returned := private.release_unused_budget(p_campaign_id);
  perform private.set_campaign_status(p_campaign_id, 'cancelled');
  return v_returned;
end;
$$;

-- Starts campaigns on their first day and finishes them after their last, Lagos time.
create function private.advance_campaigns()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row record;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
begin
  for v_row in
    select id, end_date from public.campaigns
    where (campaign_status = 'scheduled' and start_date <= v_today)
       or (campaign_status in ('active', 'paused') and end_date < v_today)
    order by id for update skip locked
  loop
    if v_row.end_date < v_today then
      perform private.release_unused_budget(v_row.id);
      perform private.set_campaign_status(v_row.id, 'completed');
      perform private.tell_business(v_row.id, 'Your campaign has finished', 'Any unused budget is back in your wallet.');
    else
      perform private.set_campaign_status(v_row.id, 'active');
      perform private.tell_business(v_row.id, 'Your campaign has started', null);
    end if;
  end loop;
end;
$$;

create extension if not exists pg_cron;
select cron.schedule('advance-campaigns', '*/10 * * * *', 'select private.advance_campaigns()');

-- Reading -----------------------------------------------------------------------------------

grant select on public.campaigns, public.campaign_objectives, public.campaign_audience_requirements,
  public.campaign_channels, public.campaign_creatives, public.campaign_reward_rules, public.campaign_budgets,
  public.campaign_status_history, public.creative_assets to authenticated;

create policy "Own campaigns" on public.campaigns for select to authenticated using (private.can_read_campaign(id));
create policy "Own campaign parts" on public.campaign_objectives for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_audience_requirements for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_channels for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_creatives for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_reward_rules for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_budgets for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own campaign parts" on public.campaign_status_history for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own content" on public.creative_assets for select to authenticated using (private.can_read_asset(advertiser_id));

update public.platform_settings set is_public = true where key in ('reward_default_image', 'reward_default_video');

revoke execute on all functions in schema private from public, anon;
grant execute on function private.can_read_campaign, private.can_read_asset, private.can_upload_for to authenticated;
grant execute on function public.save_campaign_details, public.save_campaign_audience, public.save_campaign_content,
  public.save_campaign_budget, public.campaign_summary, public.submit_campaign, public.decide_campaign,
  public.set_campaign_paused, public.cancel_campaign to authenticated;
