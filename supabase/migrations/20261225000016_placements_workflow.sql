-- Matching, the publisher feed, accepting, and tracking links.

insert into public.permissions (name, description) values
  ('matching.manage', 'Add people to a campaign or remove them'),
  ('placements.read', 'See every placement and its proof'),
  ('placements.review', 'Approve or reject proof');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.name in ('administrator', 'operations') and p.name in ('matching.manage', 'placements.read', 'placements.review'))
   or (r.name = 'moderator' and p.name = 'placements.read');

create unique index one_opportunity_per_campaign on public.distribution_opportunities(campaign_id);

-- Every status change goes through here, so an impossible jump is refused.
create function private.set_placement_status(p_placement_id uuid, p_status public.placement_status, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old public.placement_status;
begin
  select placement_status into strict v_old from public.placements where id = p_placement_id for update;
  if not (v_old, p_status) in (
    ('initiated', 'ready_to_publish'), ('initiated', 'cancelled'),
    ('ready_to_publish', 'awaiting_evidence'), ('ready_to_publish', 'cancelled'), ('ready_to_publish', 'expired'),
    ('awaiting_evidence', 'submitted'), ('awaiting_evidence', 'cancelled'), ('awaiting_evidence', 'expired'),
    ('submitted', 'under_verification'), ('under_verification', 'approved'), ('under_verification', 'rejected'),
    -- A second try, an upheld dispute, and a reversed reward.
    ('rejected', 'submitted'), ('rejected', 'approved'), ('rejected', 'expired'), ('completed', 'rejected'),
    ('approved', 'reward_pending'), ('reward_pending', 'reward_credited'), ('reward_credited', 'completed')
  ) then
    raise exception 'A placement cannot go from % to %', v_old, p_status using errcode = 'check_violation';
  end if;
  update public.placements set placement_status = p_status,
    completed_at = case when p_status = 'completed' then now() else completed_at end
  where id = p_placement_id;
  insert into public.placement_status_history (placement_id, previous_status, new_status, changed_by, reason)
  values (p_placement_id, v_old, p_status, (select auth.uid()), p_reason);
  perform private.emit('placement.' || p_status, 'placement', p_placement_id);
end;
$$;

-- An opportunity follows its campaign.
create or replace function private.set_campaign_status(p_campaign_id uuid, p_status public.campaign_status, p_reason text default null)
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
  if p_status = 'active' then
    insert into public.distribution_opportunities (campaign_id, creative_asset_id, target_publisher_count)
    select c.id, k.creative_asset_id, c.max_placements
    from public.campaigns c join public.campaign_creatives k on k.campaign_id = c.id and k.is_primary
    where c.id = p_campaign_id
    on conflict (campaign_id) do update set opportunity_status = 'open';
    perform private.refresh_opportunity(p_campaign_id);
  elsif p_status in ('paused', 'completed', 'cancelled') then
    update public.distribution_opportunities
    set opportunity_status = case p_status when 'paused' then 'paused' when 'completed' then 'expired' else 'cancelled' end::public.opportunity_status
    where campaign_id = p_campaign_id;
  end if;
  perform private.emit('campaign.' || p_status, 'campaign', p_campaign_id);
end;
$$;

-- Places left always come from the money left, so nobody can accept a post that cannot be paid.
create function private.places_left(p_campaign_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(floor((b.allocated_amount - b.reserved_amount - b.spent_amount) / nullif(q.reward + q.fee, 0)), 0)::integer
  from public.campaign_budgets b cross join private.campaign_quote(p_campaign_id) q
  where b.campaign_id = p_campaign_id;
$$;

create function private.refresh_opportunity(p_campaign_id uuid)
returns void
language sql security definer set search_path = ''
as $$
  update public.distribution_opportunities
  set opportunity_status = case when private.places_left(p_campaign_id) > 0 then 'open' else 'filled' end::public.opportunity_status
  where campaign_id = p_campaign_id and opportunity_status in ('open', 'filled');
$$;

-- Gives a place back. If the campaign is over, the money returns to the business.
create function private.free_place(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements;
  v_status public.campaign_status;
begin
  select * into strict v_row from public.placements where id = p_placement_id;
  select campaign_status into v_status from public.campaigns where id = v_row.campaign_id for update;
  update public.campaign_budgets set reserved_amount = reserved_amount - v_row.agreed_reward - v_row.platform_fee
  where campaign_id = v_row.campaign_id;
  if v_status in ('completed', 'cancelled') then
    perform private.release_unused_budget(v_row.campaign_id);
  else
    perform private.refresh_opportunity(v_row.campaign_id);
  end if;
end;
$$;

-- Matching ---------------------------------------------------------------------------------
-- Rules (plan decision 10): contacts in one of the campaign's states are required. Ages, interests and
-- kinds of contacts raise the score. Our team can add someone the rules left out, or remove someone.

create function private.match_for(p_campaign_id uuid, p_publisher_id uuid)
returns table (fits boolean, score numeric, reasons text[])
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select g.segment_type, g.segment_value from public.audience_profiles a
    join public.audience_segments g on g.audience_profile_id = a.id
    where a.publisher_id = p_publisher_id and a.effective_to is null
  ), wanted as (
    select r.requirement_type, r.requirement_value, r.matching_priority,
           exists (select 1 from mine m where m.segment_type = r.requirement_type and m.segment_value = r.requirement_value) as hit
    from public.campaign_audience_requirements r where r.campaign_id = p_campaign_id
  ), kinds as (
    select requirement_type, bool_or(hit) as hit, bool_or(matching_priority = 'required') as required
    from wanted group by requirement_type
  )
  select
    coalesce((select bool_and(hit) from kinds where required), true),
    round((1 + (select count(*) from kinds where hit and not required))::numeric
          / (1 + (select count(*) from kinds where not required)), 4),
    coalesce((select array_agg(requirement_value order by requirement_type desc, requirement_value) from wanted where hit), '{}');
$$;

create function private.publisher_opportunities(p_publisher_id uuid, p_opportunity_id uuid default null)
returns table (
  opportunity_id uuid, campaign_id uuid, name text, business_name text, description text, reward numeric,
  asset_type text, storage_path text, caption text, call_to_action text, instructions text, destination_url text,
  end_date date, places_left integer, available boolean, fits boolean, score numeric, reasons text[],
  saved_at timestamptz, response public.match_status, placement_id uuid
)
language sql stable security definer set search_path = ''
as $$
  select o.id, c.id, c.name, a.business_name, c.description, r.reward_amount,
    s.asset_type, s.storage_path, c.caption, c.call_to_action, h.channel_requirements ->> 'instructions', c.destination_url,
    c.end_date, private.places_left(c.id),
    o.opportunity_status = 'open' and c.campaign_status = 'active' and org.organization_status = 'active'
      and (now() at time zone 'Africa/Lagos')::date between c.start_date and c.end_date
      and private.places_left(c.id) > 0,
    -- People cannot be paid to share their own business.
    not exists (select 1 from public.organization_members om join public.publishers p on p.user_id = om.user_id
                where om.organization_id = org.id and p.id = p_publisher_id)
      and coalesce(m.response_status, 'offered') <> 'withdrawn'
      and (f.fits or coalesce(m.allocation_source, 'rule') = 'admin'),
    f.score, f.reasons, m.saved_at, m.response_status,
    (select pl.id from public.placements pl
     where pl.campaign_id = c.id and pl.publisher_id = p_publisher_id and pl.placement_status <> 'cancelled'
     order by pl.created_at desc limit 1)
  from public.distribution_opportunities o
  join public.campaigns c on c.id = o.campaign_id
  join public.advertisers a on a.id = c.advertiser_id
  join public.organizations org on org.id = a.organization_id
  join public.campaign_reward_rules r on r.campaign_id = c.id and r.effective_to is null
  join public.creative_assets s on s.id = o.creative_asset_id
  left join public.campaign_channels h on h.campaign_id = c.id and h.channel = 'whatsapp_status'
  left join public.publisher_matches m on m.distribution_opportunity_id = o.id and m.publisher_id = p_publisher_id
  cross join lateral private.match_for(c.id, p_publisher_id) f
  where p_opportunity_id is null or o.id = p_opportunity_id;
$$;

create type public.publisher_opportunity as (
  opportunity_id uuid, campaign_id uuid, name text, business_name text, description text, reward numeric,
  asset_type text, storage_path text, caption text, call_to_action text, instructions text, destination_url text,
  end_date date, places_left integer, available boolean, fits boolean, score numeric, reasons text[],
  saved_at timestamptz, response public.match_status, placement_id uuid
);

create function private.onboarded_publisher()
returns public.publishers
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_row public.publishers;
begin
  select * into v_row from public.publishers where user_id = v_user;
  if v_row.id is null or not v_row.onboarding_completed then
    raise exception 'Finish your profile to see campaigns.';
  end if;
  return v_row;
end;
$$;

create function public.publisher_feed(p_limit integer default 10, p_offset integer default 0)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.available and o.fits and o.placement_id is null and coalesce(o.response, 'offered') <> 'declined'
    order by o.score desc, o.end_date, o.opportunity_id
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end;
$$;

create function public.publisher_saved()
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.saved_at is not null order by o.available desc, o.saved_at desc limit 100;
end;
$$;

create function public.publisher_opportunity(p_opportunity_id uuid)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id, p_opportunity_id) o
    where o.fits or o.placement_id is not null;
end;
$$;

-- p_action: save, unsave, decline or undo_decline.
create function public.respond_to_opportunity(p_opportunity_id uuid, p_action text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.onboarded_publisher();
  v_match record;
begin
  select * into v_match from private.publisher_opportunities(v_pub.id, p_opportunity_id);
  if v_match.opportunity_id is null or not v_match.fits then
    raise exception 'This campaign is not open to you.';
  end if;
  if p_action not in ('save', 'unsave', 'decline', 'undo_decline') then
    raise exception 'Choose save or not for me.';
  end if;
  insert into public.publisher_matches (distribution_opportunity_id, publisher_id, match_score, match_reason)
  values (p_opportunity_id, v_pub.id, v_match.score, jsonb_build_object('matched', v_match.reasons))
  on conflict (distribution_opportunity_id, publisher_id) do nothing;
  update public.publisher_matches set
    saved_at = case p_action when 'save' then coalesce(saved_at, now()) when 'unsave' then null else saved_at end,
    response_status = case
      when p_action = 'decline' and response_status in ('offered', 'viewed') then 'declined'
      when p_action = 'undo_decline' and response_status = 'declined' then 'offered'
      else response_status end,
    responded_at = case when p_action = 'decline' then now() else responded_at end
  where distribution_opportunity_id = p_opportunity_id and publisher_id = v_pub.id;
end;
$$;

-- Accepting ---------------------------------------------------------------------------------

-- Ten characters without look-alikes such as 0 and O: about a quadrillion codes, so they cannot be guessed.
create function private.new_tracking_code()
returns text
language sql volatile set search_path = ''
as $$
  select string_agg(substr('23456789abcdefghjkmnpqrstuvwxyz', 1 + get_byte(b, i) % 31, 1), '')
  from (select extensions.gen_random_bytes(10) b) x, generate_series(0, 9) i;
$$;

-- One tap: checks the person, holds the money, creates the placement and its own link.
create function public.accept_opportunity(p_opportunity_id uuid, p_expected_reward numeric)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher(); -- locks this person's row, so two taps wait in line
  v_match record;
  v_campaign public.campaigns;
  v_quote record;
  v_placement uuid;
  v_rule public.campaign_reward_rules;
begin
  select c.* into v_campaign from public.campaigns c
  join public.distribution_opportunities o on o.campaign_id = c.id
  where o.id = p_opportunity_id for update of c;
  select * into v_match from private.publisher_opportunities(v_pub.id, p_opportunity_id);
  if v_match.opportunity_id is null or not v_match.fits then
    raise exception 'This campaign is not open to you.';
  end if;
  if v_match.placement_id is not null
     and (select placement_status from public.placements where id = v_match.placement_id) in ('initiated', 'ready_to_publish') then
    return v_match.placement_id; -- a second tap
  end if;
  if v_pub.verification_status <> 'verified' or v_pub.publisher_status <> 'active' then
    raise exception 'We need to verify you before you can accept a campaign.';
  end if;
  if (select count(*) from public.placements where campaign_id = v_campaign.id and publisher_id = v_pub.id
      and placement_status <> 'cancelled') >= v_campaign.max_placements_per_publisher then
    raise exception 'You have already taken part in this campaign.';
  end if;
  if not v_match.available then
    raise exception 'All places are taken, or the campaign has ended.';
  end if;
  if v_match.reward is distinct from p_expected_reward then
    raise exception 'The reward has changed. Check it and accept again.';
  end if;

  select * into strict v_quote from private.campaign_quote(v_campaign.id);
  -- The budget table refuses to go over what was set aside.
  update public.campaign_budgets set reserved_amount = reserved_amount + v_quote.reward + v_quote.fee
  where campaign_id = v_campaign.id;
  select * into strict v_rule from public.campaign_reward_rules where campaign_id = v_campaign.id and effective_to is null;

  insert into public.placements (
    campaign_id, publisher_id, creative_asset_id, campaign_channel_id, distribution_opportunity_id, reward_rule_id,
    agreed_reward, platform_fee, currency, evidence_due_at, reward_rule_snapshot, creative_snapshot)
  select v_campaign.id, v_pub.id, o.creative_asset_id, h.id, o.id, v_rule.id,
    v_quote.reward, v_quote.fee, v_campaign.currency, now() + make_interval(hours => v_campaign.evidence_deadline_hours),
    to_jsonb(v_rule),
    jsonb_build_object('name', v_match.name, 'business_name', v_match.business_name, 'description', v_match.description,
      'caption', v_match.caption, 'call_to_action', v_match.call_to_action, 'instructions', v_match.instructions,
      'asset_type', v_match.asset_type, 'storage_path', v_match.storage_path, 'destination_url', v_match.destination_url)
  from public.distribution_opportunities o
  join public.campaign_channels h on h.campaign_id = o.campaign_id and h.channel = 'whatsapp_status'
  where o.id = p_opportunity_id
  returning id into strict v_placement;
  insert into public.placement_status_history (placement_id, new_status, changed_by) values (v_placement, 'initiated', v_pub.user_id);

  insert into public.tracking_links (placement_id, tracking_code, destination_url)
  values (v_placement, private.new_tracking_code(), v_match.destination_url);
  insert into public.publisher_matches (distribution_opportunity_id, publisher_id, match_score, match_reason, response_status, responded_at)
  values (p_opportunity_id, v_pub.id, v_match.score, jsonb_build_object('matched', v_match.reasons), 'accepted', now())
  on conflict (distribution_opportunity_id, publisher_id) do update set response_status = 'accepted', responded_at = now();
  perform private.set_placement_status(v_placement, 'ready_to_publish');
  perform private.refresh_opportunity(v_campaign.id);
  return v_placement;
end;
$$;

create function private.lock_own_placement(p_placement_id uuid)
returns public.placements
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_row public.placements;
begin
  -- Campaign first, then placement: the same order everywhere, so nothing can block.
  perform 1 from public.campaigns where id = (select campaign_id from public.placements where id = p_placement_id and publisher_id = v_pub.id) for update;
  select * into v_row from public.placements where id = p_placement_id and publisher_id = v_pub.id for update;
  if v_row.id is null then
    raise exception 'We could not find that post.';
  end if;
  return v_row;
end;
$$;

create function public.cancel_placement(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_own_placement(p_placement_id);
begin
  if v_row.placement_status = 'cancelled' then return; end if;
  if v_row.placement_status not in ('initiated', 'ready_to_publish', 'awaiting_evidence') then
    raise exception 'This post can no longer be cancelled.';
  end if;
  perform private.set_placement_status(p_placement_id, 'cancelled');
  update public.tracking_links set link_status = 'inactive' where placement_id = p_placement_id;
  update public.publisher_matches set response_status = 'offered'
  where distribution_opportunity_id = v_row.distribution_opportunity_id and publisher_id = v_row.publisher_id;
  perform private.free_place(p_placement_id);
end;
$$;

-- Staff matching ----------------------------------------------------------------------------

create function public.campaign_candidates(p_campaign_id uuid, p_search text default null)
returns table (publisher_id uuid, full_name text, city text, state text, audience_size integer, verified boolean,
               fits boolean, score numeric, reasons text[], response public.match_status, added_by_team boolean, placed boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('matching.manage');
  return query
    select p.id, pr.full_name, b.city, b.state, a.estimated_audience_size, p.verification_status = 'verified',
      f.fits, f.score, f.reasons, m.response_status, coalesce(m.allocation_source = 'admin', false),
      exists (select 1 from public.placements pl where pl.campaign_id = p_campaign_id and pl.publisher_id = p.id and pl.placement_status <> 'cancelled')
    from public.publishers p
    join public.profiles pr on pr.id = p.user_id and pr.account_status = 'active'
    left join public.publisher_biodata b on b.publisher_id = p.id
    left join public.audience_profiles a on a.publisher_id = p.id and a.effective_to is null
    left join public.distribution_opportunities o on o.campaign_id = p_campaign_id
    left join public.publisher_matches m on m.distribution_opportunity_id = o.id and m.publisher_id = p.id
    cross join lateral private.match_for(p_campaign_id, p.id) f
    where p.onboarding_completed
      and (nullif(btrim(p_search), '') is null or position(lower(btrim(p_search)) in lower(coalesce(pr.full_name, '') || ' ' || coalesce(b.city, ''))) > 0)
    order by (f.fits or coalesce(m.allocation_source = 'admin', false)) desc, f.score desc, pr.full_name
    limit 100;
end;
$$;

create function public.set_campaign_match(p_campaign_id uuid, p_publisher_id uuid, p_add boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('matching.manage');
  v_opportunity uuid;
begin
  select id into v_opportunity from public.distribution_opportunities where campaign_id = p_campaign_id;
  if v_opportunity is null then
    raise exception 'People can be added once the campaign has started.';
  end if;
  if p_add is not true and exists (select 1 from public.placements where campaign_id = p_campaign_id
      and publisher_id = p_publisher_id and placement_status not in ('cancelled')) then
    raise exception 'This person has already accepted, so they cannot be removed.';
  end if;
  insert into public.publisher_matches (distribution_opportunity_id, publisher_id, allocation_source, response_status)
  values (v_opportunity, p_publisher_id, case when p_add then 'admin' else 'rule' end,
          case when p_add then 'offered' else 'withdrawn' end::public.match_status)
  on conflict (distribution_opportunity_id, publisher_id) do update set
    allocation_source = case when p_add then 'admin' else public.publisher_matches.allocation_source end,
    response_status = case when public.publisher_matches.response_status = 'accepted' then 'accepted' else excluded.response_status end;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_add then 'match.added' else 'match.removed' end, 'publisher', p_publisher_id, 'Campaign ' || p_campaign_id);
end;
$$;

-- Tracking ----------------------------------------------------------------------------------

create index idx_tracking_events_link_visitor on public.tracking_events(tracking_link_id, anonymous_visitor_id);

-- Open to everyone, because the people who tap a link have no account. It gives back only the page
-- to open. Clicks never pay anyone, so inflating them earns nothing.
create function public.visit_link(p_code text, p_visitor text, p_count boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_link public.tracking_links;
begin
  select * into v_link from public.tracking_links where tracking_code = p_code;
  if v_link.id is not null and p_count is true and v_link.link_status = 'active' then
    insert into public.tracking_events (tracking_link_id, event_type, anonymous_visitor_id)
    values (v_link.id, 'click', left(p_visitor, 64));
  end if;
  return v_link.destination_url;
end;
$$;

-- Reading -----------------------------------------------------------------------------------

create function private.can_read_placement(p_placement_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission('placements.read') or exists (
    select 1 from public.placements pl join public.publishers p on p.id = pl.publisher_id
    where pl.id = p_placement_id and p.user_id = (select auth.uid()));
$$;

create function public.placement_visits(p_placement_id uuid)
returns table (clicks bigint, people bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_placement(p_placement_id) then
    raise exception 'We could not find that post.';
  end if;
  return query select count(*), count(distinct e.anonymous_visitor_id)
    from public.tracking_events e join public.tracking_links l on l.id = e.tracking_link_id
    where l.placement_id = p_placement_id;
end;
$$;

-- Approved content, for people who can see it in the feed or already accepted it.
create function private.can_view_shared_file(p_path text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.publishers p
    join public.profiles pr on pr.id = p.user_id and pr.account_status = 'active'
    join public.creative_assets s on s.storage_path = p_path
    join public.campaign_creatives k on k.creative_asset_id = s.id and k.approval_status = 'approved'
    where p.user_id = (select auth.uid()) and p.onboarding_completed
      and (exists (select 1 from public.campaigns c where c.id = k.campaign_id and c.campaign_status in ('active', 'paused'))
        or exists (select 1 from public.placements pl where pl.campaign_id = k.campaign_id and pl.publisher_id = p.id)));
$$;
create policy "Publishers see content they can share" on storage.objects for select to authenticated
using (bucket_id = 'creatives' and private.can_view_shared_file(name));

grant select on public.placements, public.tracking_links, public.placement_status_history, public.distribution_opportunities to authenticated;
create policy "Readable with the campaign" on public.distribution_opportunities for select to authenticated using (private.can_read_campaign(campaign_id));
create policy "Own placements" on public.placements for select to authenticated using (private.can_read_placement(id));
create policy "Own links" on public.tracking_links for select to authenticated using (private.can_read_placement(placement_id));
create policy "Own placement history" on public.placement_status_history for select to authenticated using (private.can_read_placement(placement_id));

revoke execute on all functions in schema private from public, anon;
grant execute on function private.can_read_placement, private.can_view_shared_file to authenticated;
grant execute on function public.publisher_feed, public.publisher_saved, public.publisher_opportunity,
  public.respond_to_opportunity, public.accept_opportunity, public.cancel_placement, public.campaign_candidates,
  public.set_campaign_match, public.placement_visits to authenticated;
grant execute on function public.visit_link to anon, authenticated;
