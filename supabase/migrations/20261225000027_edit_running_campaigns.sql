-- A business can change a campaign after it is approved.
-- At once: who to reach, the goal, the dates, the reward and how many people. These cannot harm anyone who shares it.
-- After our review: anything people see or open. The approved version keeps running until then, so nobody can
-- get harmless content approved and then swap it.
-- People who already accepted keep the reward, content and link they agreed to (their placement holds a copy).

create table public.campaign_edits (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  -- Only the fields that differ from the live campaign.
  changes jsonb not null check (jsonb_typeof(changes) = 'object' and changes <> '{}'::jsonb),
  edit_status text not null default 'pending' check (edit_status in ('pending', 'approved', 'rejected', 'withdrawn')),
  version integer not null default 1,
  reason text,
  created_by uuid not null references public.profiles(id) on delete restrict,
  decided_by uuid references public.profiles(id) on delete restrict,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index one_pending_edit_per_campaign on public.campaign_edits(campaign_id) where edit_status = 'pending';
create index idx_campaign_edits_campaign on public.campaign_edits(campaign_id, created_at);
alter table public.campaign_edits enable row level security;
grant select on public.campaign_edits to authenticated;
create policy "Own campaign parts" on public.campaign_edits for select to authenticated using (private.can_read_campaign(campaign_id));

create function private.is_live(p_status public.campaign_status)
returns boolean
language sql immutable set search_path = ''
as $$ select p_status in ('scheduled', 'active', 'paused'); $$;

create function private.lock_editable(p_campaign_id uuid)
returns public.campaigns
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.campaigns := private.lock_own_campaign(p_campaign_id);
begin
  if v_row.campaign_status = 'pending_review' then
    raise exception 'We are reviewing this campaign. You can edit it once we finish.';
  end if;
  if v_row.campaign_status not in ('draft', 'rejected') and not private.is_live(v_row.campaign_status) then
    raise exception 'This campaign can no longer be edited.';
  end if;
  return v_row;
end;
$$;
drop function private.lock_draft(uuid);

-- Everything a publisher or a visitor sees, as it is now.
create function private.shown_content(p_campaign_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', c.name, 'product_or_service', c.product_or_service, 'description', c.description,
    'caption', c.caption, 'call_to_action', c.call_to_action, 'destination_url', c.destination_url,
    'instructions', (select h.channel_requirements ->> 'instructions' from public.campaign_channels h
                     where h.campaign_id = c.id and h.channel = 'whatsapp_status'),
    'creative_asset_id', (select k.creative_asset_id from public.campaign_creatives k where k.campaign_id = c.id and k.is_primary))
  from public.campaigns c where c.id = p_campaign_id;
$$;

-- Adds changes to the one waiting for review. Putting everything back as it was withdraws it.
create function private.propose_edit(p_campaign_id uuid, p_values jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_live jsonb := private.shown_content(p_campaign_id);
  v_open public.campaign_edits;
  v_changes jsonb;
begin
  select * into v_open from public.campaign_edits where campaign_id = p_campaign_id and edit_status = 'pending' for update;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}') into v_changes
  from jsonb_each(coalesce(v_open.changes, '{}') || p_values) e where e.value is distinct from v_live -> e.key;

  if v_changes = '{}'::jsonb then
    update public.campaign_edits set edit_status = 'withdrawn', decided_at = now(), decided_by = (select auth.uid()) where id = v_open.id;
  elsif v_open.id is null then
    insert into public.campaign_edits (campaign_id, changes, created_by) values (p_campaign_id, v_changes, (select auth.uid()));
    perform private.notify_staff('campaigns.review', 'campaign', 'A running campaign has changes to review', v_live ->> 'name', '/admin/campaigns/' || p_campaign_id);
  elsif v_changes <> v_open.changes then
    update public.campaign_edits set changes = v_changes, version = version + 1 where id = v_open.id;
  end if;
end;
$$;

create or replace function public.save_campaign_details(
  p_advertiser_id uuid, p_campaign_id uuid, p_name text, p_product text, p_description text,
  p_objective text, p_start_date date, p_end_date date
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := p_campaign_id;
  v_user uuid;
  v_campaign public.campaigns;
  v_live boolean := false;
  v_today date := (now() at time zone 'Africa/Lagos')::date;
  v_product text := nullif(left(btrim(p_product), 120), '');
  v_description text := nullif(left(btrim(p_description), 500), '');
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
    v_campaign := private.lock_editable(v_id);
    v_live := private.is_live(v_campaign.campaign_status);
  end if;

  if v_live then
    if v_product is null or v_description is null or p_start_date is null or p_end_date is null then
      raise exception 'Fill in every part. The campaign is already running.';
    end if;
    if p_start_date <> v_campaign.start_date and v_campaign.campaign_status <> 'scheduled' then
      raise exception 'The campaign has started, so its start date cannot change.';
    end if;
    if p_start_date <> v_campaign.start_date and p_start_date < v_today then
      raise exception 'The start date has passed. Choose a new one.';
    end if;
    if p_end_date < v_today then
      raise exception 'Choose an end date from today on. To stop now, cancel the campaign.';
    end if;
    if (p_start_date, p_end_date) is distinct from (v_campaign.start_date, v_campaign.end_date) then
      perform private.audit('campaign.dates_changed', 'campaign', v_id, jsonb_build_object(
        'from', jsonb_build_array(v_campaign.start_date, v_campaign.end_date), 'to', jsonb_build_array(p_start_date, p_end_date)));
    end if;
    update public.campaigns set start_date = p_start_date, end_date = p_end_date where id = v_id;
    perform private.propose_edit(v_id, jsonb_build_object('name', btrim(p_name), 'product_or_service', v_product, 'description', v_description));
  else
    update public.campaigns set
      name = btrim(p_name), product_or_service = v_product, description = v_description, start_date = p_start_date, end_date = p_end_date
    where id = v_id;
  end if;
  delete from public.campaign_objectives where campaign_id = v_id;
  insert into public.campaign_objectives (campaign_id, objective_type) values (v_id, p_objective);
  return v_id;
end;
$$;

create or replace function public.save_campaign_audience(p_campaign_id uuid, p_segments jsonb)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_editable(p_campaign_id);
begin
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
  if private.is_live(v_campaign.campaign_status) then
    perform private.audit('campaign.audience_changed', 'campaign', p_campaign_id, jsonb_build_object('to', p_segments, 'from',
      (select jsonb_agg(jsonb_build_object('type', requirement_type, 'value', requirement_value))
       from public.campaign_audience_requirements where campaign_id = p_campaign_id)));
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
create or replace function public.save_campaign_content(
  p_campaign_id uuid, p_storage_path text, p_caption text, p_call_to_action text,
  p_destination_url text, p_instructions text, p_rights_confirmed boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_editable(p_campaign_id);
  v_live boolean := private.is_live(v_campaign.campaign_status);
  v_file storage.objects;
  v_asset uuid;
  v_call text := nullif(left(btrim(p_call_to_action), 60), '');
  v_instructions text := nullif(left(btrim(p_instructions), 500), '');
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
    if not v_live then
      delete from public.campaign_creatives where campaign_id = p_campaign_id;
      insert into public.campaign_creatives (campaign_id, creative_asset_id, is_primary) values (p_campaign_id, v_asset, true);
    end if;
  elsif not exists (select 1 from public.campaign_creatives where campaign_id = p_campaign_id) then
    raise exception 'Add an image or video.';
  end if;

  if v_live then
    perform private.propose_edit(p_campaign_id, jsonb_build_object('caption', btrim(p_caption), 'call_to_action', v_call,
        'destination_url', btrim(p_destination_url), 'instructions', v_instructions)
      || case when v_asset is null then '{}'::jsonb else jsonb_build_object('creative_asset_id', v_asset) end);
    return;
  end if;
  update public.campaigns set caption = btrim(p_caption), call_to_action = v_call, destination_url = btrim(p_destination_url)
  where id = p_campaign_id;
  insert into public.campaign_channels (campaign_id, channel, channel_requirements)
  values (p_campaign_id, 'whatsapp_status', jsonb_strip_nulls(jsonb_build_object('instructions', v_instructions)))
  on conflict (campaign_id, channel) do update set channel_requirements = excluded.channel_requirements;
end;
$$;

-- Reward and number of people ------------------------------------------------------------------

create function private.check_budget(p_reward numeric, p_placements integer)
returns void
language plpgsql immutable set search_path = ''
as $$
begin
  if p_reward is null or p_reward not between 1 and 1000000 or p_reward <> round(p_reward, 2) then
    raise exception 'Enter a reward of at least ₦1.';
  end if;
  if p_placements is null or p_placements not between 1 and 100000 then
    raise exception 'Enter how many people should share it, from 1 to 100,000.';
  end if;
end;
$$;

create function private.set_reward(p_campaign_id uuid, p_reward numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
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

create or replace function public.save_campaign_budget(p_campaign_id uuid, p_reward numeric, p_placements integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_editable(p_campaign_id);
begin
  if private.is_live(v_campaign.campaign_status) then
    raise exception 'This campaign is running. Check what the change costs first.'; -- change_running_budget moves the money too
  end if;
  perform private.check_budget(p_reward, p_placements);
  update public.campaigns set max_placements = p_placements where id = p_campaign_id;
  perform private.set_reward(p_campaign_id, p_reward);
end;
$$;

-- Accepted posts keep their own price, so only places still open are priced again. A positive change comes out of
-- the balance and a negative one goes back. The fee is the one the campaign was approved with.
create function private.budget_change(p_campaign_id uuid, p_reward numeric, p_placements integer)
returns table (taken integer, fee numeric, budget numeric, change numeric)
language sql stable security definer set search_path = ''
as $$
  select t.taken, f.fee, n.budget, n.budget - b.allocated_amount
  from public.campaigns c
  join public.campaign_budgets b on b.campaign_id = c.id
  -- Everyone whose reward is held or paid. A post sent back for a new screenshot still holds its place.
  cross join lateral (select count(*)::integer as taken from public.placements p where p.campaign_id = c.id
    and (p.placement_status not in ('cancelled', 'expired', 'rejected') or (p.placement_status = 'rejected' and p.can_resubmit))) t
  cross join lateral (select round(p_reward * c.platform_fee_rate, 2) as fee) f
  cross join lateral (select b.reserved_amount + b.spent_amount + (p_reward + f.fee) * greatest(p_placements - t.taken, 0) as budget) n
  where c.id = p_campaign_id;
$$;

create function public.preview_running_budget(p_campaign_id uuid, p_reward numeric, p_placements integer)
returns table (taken integer, fee numeric, budget numeric, change numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'You cannot see this campaign.';
  end if;
  perform private.check_budget(p_reward, p_placements);
  return query select * from private.budget_change(p_campaign_id, p_reward, p_placements);
end;
$$;

-- p_expected_change is what the person saw. If someone accepted in between, it is shown again first.
create function public.change_running_budget(p_campaign_id uuid, p_reward numeric, p_placements integer, p_expected_change numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_editable(p_campaign_id);
  v_new record;
  v_allocation public.campaign_budget_allocations;
  v_before jsonb;
  v_wallet uuid;
  v_reserve uuid;
begin
  if not private.is_live(v_campaign.campaign_status) then
    raise exception 'This campaign is not running. Reload the page.';
  end if;
  perform private.check_budget(p_reward, p_placements);
  if exists (select 1 from private.campaign_quote(p_campaign_id) q where q.reward = p_reward and q.placements = p_placements) then
    return; -- a second tap
  end if;
  perform 1 from public.campaign_budgets where campaign_id = p_campaign_id for update;
  select * into strict v_new from private.budget_change(p_campaign_id, p_reward, p_placements);
  if p_placements < v_new.taken then
    raise exception '% people have already accepted, so the number cannot be lower than that.', v_new.taken;
  end if;
  if v_new.change is distinct from p_expected_change then
    raise exception 'The cost has changed since you checked. Go back and check it again.';
  end if;
  select jsonb_build_object('reward', q.reward, 'people', q.placements) into v_before from private.campaign_quote(p_campaign_id) q;

  select a.* into strict v_allocation from public.campaign_budget_allocations a join public.campaign_budgets b on b.id = a.campaign_budget_id
  where b.campaign_id = p_campaign_id and a.allocation_status = 'reserved' for update of a;
  select id into strict v_wallet from public.financial_accounts where wallet_id = v_allocation.advertiser_wallet_id;
  select id into strict v_reserve from public.financial_accounts where campaign_id = p_campaign_id;
  if v_new.change > 0 then
    begin
      -- The amount set aside so far only ever grows, so it makes each addition its own movement.
      perform private.post_transaction('campaign_reserve:' || v_allocation.id || ':' || v_allocation.allocated_amount,
        'campaign_reserve', 'More budget set aside for a campaign', 'campaign', p_campaign_id,
        jsonb_build_array(jsonb_build_object('account', v_wallet, 'side', 'debit', 'amount', v_new.change),
                          jsonb_build_object('account', v_reserve, 'side', 'credit', 'amount', v_new.change)));
    exception when raise_exception then
      raise exception 'Your balance is too low for this change. Top up, then try again.';
    end;
    update public.campaign_budget_allocations set allocated_amount = allocated_amount + v_new.change where id = v_allocation.id;
  elsif v_new.change < 0 then
    perform private.post_transaction('campaign_release:' || v_allocation.id || ':' || v_allocation.released_amount,
      'campaign_release', 'Unused campaign budget returned', 'campaign', p_campaign_id,
      jsonb_build_array(jsonb_build_object('account', v_reserve, 'side', 'debit', 'amount', -v_new.change),
                        jsonb_build_object('account', v_wallet, 'side', 'credit', 'amount', -v_new.change)));
    update public.campaign_budget_allocations set released_amount = released_amount - v_new.change where id = v_allocation.id;
  end if;
  update public.campaign_budgets set allocated_amount = v_new.budget where campaign_id = p_campaign_id;

  update public.campaigns set max_placements = p_placements where id = p_campaign_id;
  update public.distribution_opportunities set target_publisher_count = p_placements where campaign_id = p_campaign_id;
  perform private.set_reward(p_campaign_id, p_reward);
  perform private.audit('campaign.budget_changed', 'campaign', p_campaign_id, jsonb_build_object(
    'from', v_before, 'to', jsonb_build_object('reward', p_reward, 'people', p_placements), 'change', v_new.change));
  perform private.refresh_opportunity(p_campaign_id);
  perform private.finish_if_spent(p_campaign_id);
end;
$$;

-- Review ------------------------------------------------------------------------------------------

create function public.decide_campaign_edit(p_edit_id uuid, p_version integer, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('campaigns.review');
  v_reason text := nullif(left(btrim(p_reason), 500), '');
  v_edit public.campaign_edits;
  v_campaign public.campaigns;
  v_new jsonb;
begin
  if p_approve is null then
    raise exception 'Choose approve or reject.';
  end if;
  -- Campaign first, then its edit: the same order as when a business saves.
  select c.* into v_campaign from public.campaigns c where c.id = (select campaign_id from public.campaign_edits where id = p_edit_id) for update;
  select * into v_edit from public.campaign_edits where id = p_edit_id for update;
  if v_edit.id is null or v_edit.edit_status <> 'pending' then
    raise exception 'These changes are not waiting for review.';
  end if;
  if v_edit.version is distinct from p_version then
    raise exception 'The business has changed this since you opened it. Reload the page and look again.';
  end if;
  if exists (
    select 1 from public.organization_members m join public.advertisers a on a.organization_id = m.organization_id
    where a.id = v_campaign.advertiser_id and m.user_id = v_user
  ) then
    raise exception 'You cannot review your own campaign.';
  end if;

  if p_approve then
    v_new := private.shown_content(v_campaign.id) || v_edit.changes;
    update public.campaigns set name = v_new ->> 'name', product_or_service = v_new ->> 'product_or_service', description = v_new ->> 'description',
      caption = v_new ->> 'caption', call_to_action = v_new ->> 'call_to_action', destination_url = v_new ->> 'destination_url'
    where id = v_campaign.id;
    update public.campaign_channels set channel_requirements = jsonb_strip_nulls(channel_requirements || jsonb_build_object('instructions', v_new -> 'instructions'))
    where campaign_id = v_campaign.id and channel = 'whatsapp_status';
    if v_edit.changes ? 'creative_asset_id' then
      -- The old file stays, for people who accepted it.
      update public.campaign_creatives set is_primary = false where campaign_id = v_campaign.id and is_primary;
      insert into public.campaign_creatives (campaign_id, creative_asset_id, is_primary, approval_status)
      values (v_campaign.id, (v_new ->> 'creative_asset_id')::uuid, true, 'approved');
      update public.distribution_opportunities set creative_asset_id = (v_new ->> 'creative_asset_id')::uuid where campaign_id = v_campaign.id;
    end if;
    perform private.tell_business(v_campaign.id, 'Your campaign changes are live', v_new ->> 'name');
  else
    if v_reason is null then
      raise exception 'Give a reason so they know what to fix.';
    end if;
    perform private.tell_business(v_campaign.id, 'Your campaign changes were not approved', v_reason);
  end if;
  update public.campaign_edits set edit_status = case when p_approve then 'approved' else 'rejected' end,
    reason = v_reason, decided_by = v_user, decided_at = now() where id = v_edit.id;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve then 'campaign.edit_approved' else 'campaign.edit_rejected' end, 'campaign', v_campaign.id, v_reason);
end;
$$;

create function public.withdraw_campaign_edit(p_campaign_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.lock_own_campaign(p_campaign_id);
  update public.campaign_edits set edit_status = 'withdrawn', decided_at = now(), decided_by = (select auth.uid())
  where campaign_id = p_campaign_id and edit_status = 'pending';
end;
$$;

-- Nothing to review once a campaign is over.
create function private.close_edits()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  update public.campaign_edits set edit_status = 'withdrawn', decided_at = now() where campaign_id = new.id and edit_status = 'pending';
  return null;
end;
$$;
create trigger close_edits after update of campaign_status on public.campaigns for each row
when (new.campaign_status in ('completed', 'cancelled')) execute function private.close_edits();

-- Staff numbers count waiting changes too. This refuses to run if the sentence is not found.
do $do$
declare
  v_old text := pg_get_functiondef('public.staff_overview()'::regprocedure);
  v_was text := $a$(select count(*) from public.campaigns where campaign_status = 'pending_review')$a$;
begin
  if position(v_was in v_old) = 0 then
    raise exception 'Could not find the count to change in staff_overview.';
  end if;
  execute replace(v_old, v_was, $b$(select count(*) from public.campaigns where campaign_status = 'pending_review')
      + (select count(*) from public.campaign_edits where edit_status = 'pending')$b$);
end;
$do$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.preview_running_budget, public.change_running_budget, public.decide_campaign_edit, public.withdraw_campaign_edit from public, anon;
grant execute on function public.preview_running_budget, public.change_running_budget, public.decide_campaign_edit, public.withdraw_campaign_edit to authenticated;
