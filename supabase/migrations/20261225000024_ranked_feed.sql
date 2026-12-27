-- Every live campaign is shown, best match first. Matching ranks campaigns and decides who may accept, not who may look.

drop function private.match_for(uuid, uuid);

-- What the business asked for comes in up to four kinds: location, ages, interests and kinds of contacts.
-- A kind counts as matched when the person's audience has any one of the values asked for.
-- Required kinds (location) make up half of the score and preferred kinds the other half. If the business asked for
-- only one sort, that sort makes up all of it. So someone who may accept never scores below someone who may not.
-- closeness only orders equal scores: the average share of the asked-for values that the person has.
create function private.match_for(p_campaign_id uuid, p_publisher_id uuid)
returns table (fits boolean, score numeric, reasons text[], missing text[], needs text[], closeness numeric, known boolean)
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
    select requirement_type, bool_or(hit) as hit, bool_or(matching_priority = 'required') as required,
           avg(hit::integer) as share
    from wanted group by requirement_type
  ), halves as (
    select avg(hit::integer) filter (where required) as required, avg(hit::integer) filter (where not required) as preferred from kinds
  )
  select
    coalesce((select bool_and(hit) from kinds where required), true),
    round(coalesce((h.required + h.preferred) / 2, h.required, h.preferred, 1), 4),
    coalesce((select array_agg(requirement_value order by requirement_type desc, requirement_value) from wanted where hit), '{}'),
    coalesce((select array_agg(w.requirement_value order by w.requirement_type desc, w.requirement_value)
              from wanted w join kinds k using (requirement_type) where not k.hit), '{}'),
    coalesce((select array_agg(w.requirement_value order by w.requirement_type desc, w.requirement_value)
              from wanted w join kinds k using (requirement_type) where not k.hit and k.required), '{}'),
    coalesce((select avg(share) from kinds), 1),
    exists (select 1 from mine)
  from halves h;
$$;

drop function private.publisher_opportunities(uuid, uuid);

-- block says why this person may not accept: removed, own_business, location, or null when they may.
create function private.publisher_opportunities(p_publisher_id uuid, p_opportunity_id uuid default null)
returns table (
  opportunity_id uuid, campaign_id uuid, name text, business_name text, description text, reward numeric,
  asset_type text, storage_path text, caption text, call_to_action text, instructions text, destination_url text,
  end_date date, places_left integer, available boolean, fits boolean, score numeric, reasons text[],
  saved_at timestamptz, response public.match_status, placement_id uuid,
  category text, city text, verified boolean, great_match boolean, audience text[],
  match_percent integer, block text, missing text[], needs text[], closeness numeric
)
language sql stable security definer set search_path = ''
as $$
  select o.id, c.id, c.name, a.business_name, c.description, r.reward_amount,
    s.asset_type, s.storage_path, c.caption, c.call_to_action, h.channel_requirements ->> 'instructions', c.destination_url,
    c.end_date, l.places,
    o.opportunity_status = 'open' and c.campaign_status = 'active' and org.organization_status = 'active'
      and (now() at time zone 'Africa/Lagos')::date between c.start_date and c.end_date
      and l.places > 0,
    b.block is null,
    f.score, f.reasons, m.saved_at, m.response_status,
    (select pl.id from public.placements pl
     where pl.campaign_id = c.id and pl.publisher_id = p_publisher_id and pl.placement_status <> 'cancelled'
     order by pl.created_at desc limit 1),
    a.industry, org.city, a.verification_status = 'verified',
    f.fits and f.score = 1 and cardinality(f.reasons) > 0,
    array(select q.requirement_value from public.campaign_audience_requirements q where q.campaign_id = c.id
          order by q.requirement_type desc, q.requirement_value),
    -- No percentage for someone who has told us nothing about their audience.
    case when f.known then round(f.score * 100)::integer end,
    b.block, f.missing, f.needs, f.closeness
  from public.distribution_opportunities o
  join public.campaigns c on c.id = o.campaign_id
  join public.advertisers a on a.id = c.advertiser_id
  join public.organizations org on org.id = a.organization_id
  join public.campaign_reward_rules r on r.campaign_id = c.id and r.effective_to is null
  join public.creative_assets s on s.id = o.creative_asset_id
  left join public.campaign_channels h on h.campaign_id = c.id and h.channel = 'whatsapp_status'
  left join public.publisher_matches m on m.distribution_opportunity_id = o.id and m.publisher_id = p_publisher_id
  cross join lateral private.match_for(c.id, p_publisher_id) f
  cross join lateral (select private.places_left(c.id) as places) l
  cross join lateral (select case
    when m.response_status = 'withdrawn' then 'removed'
    -- People cannot be paid to share their own business.
    when exists (select 1 from public.organization_members om join public.publishers p on p.user_id = om.user_id
                 where om.organization_id = org.id and p.id = p_publisher_id) then 'own_business'
    when not f.fits and coalesce(m.allocation_source, 'rule') <> 'admin' then 'location'
  end as block) b
  where p_opportunity_id is null or o.id = p_opportunity_id;
$$;

alter type public.publisher_opportunity
  add attribute match_percent integer, add attribute block text, add attribute missing text[],
  add attribute needs text[], add attribute closeness numeric;

create or replace function public.publisher_feed(p_limit integer default 10, p_offset integer default 0, p_search text default null, p_category text default null)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_search text := lower(nullif(btrim(p_search), ''));
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.available and o.block is distinct from 'removed' and o.placement_id is null and coalesce(o.response, 'offered') <> 'declined'
      and (p_category is null or o.category = p_category)
      and (v_search is null or position(v_search in lower(concat_ws(' ', o.name, o.business_name, o.description, o.category, o.city))) > 0)
    -- A person's own campaigns come last, because they can never accept them.
    order by o.block is not distinct from 'own_business', o.score desc, o.fits desc, o.closeness desc, o.end_date, o.opportunity_id
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.publisher_categories()
returns setof text
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.category from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.available and o.block is distinct from 'removed' and o.placement_id is null and coalesce(o.response, 'offered') <> 'declined' and o.category is not null
    group by o.category order by count(*) desc, o.category;
end;
$$;

create or replace function public.publisher_opportunity(p_opportunity_id uuid)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id, p_opportunity_id) o
    where o.block is distinct from 'removed' or o.placement_id is not null;
end;
$$;

-- The next two change only who is refused and what they are told. Anyone may save or hide what they can see.
do $do$
declare
  v_old text := $q$  if v_match.opportunity_id is null or not v_match.fits then
    raise exception 'This campaign is not open to you.';
  end if;$q$;
  v_def text;
begin
  v_def := pg_get_functiondef('public.respond_to_opportunity(uuid, text)'::regprocedure);
  if position(v_old in v_def) = 0 then raise exception 'respond_to_opportunity has changed'; end if;
  execute replace(v_def, v_old, $q$  if v_match.opportunity_id is null or v_match.block = 'removed' then
    raise exception 'This campaign is not open to you.';
  end if;$q$);

  v_def := pg_get_functiondef('public.accept_opportunity(uuid, numeric)'::regprocedure);
  if position(v_old in v_def) = 0 then raise exception 'accept_opportunity has changed'; end if;
  execute replace(v_def, v_old, $q$  if v_match.block = 'own_business' then
    raise exception 'You cannot accept a campaign from your own business.';
  elsif v_match.block = 'location' then
    raise exception 'This campaign is for people with contacts in other places.';
  elsif v_match.opportunity_id is null or not v_match.fits then
    raise exception 'This campaign is not open to you.';
  end if;$q$);
end;
$do$;

revoke execute on all functions in schema private from public, anon;
