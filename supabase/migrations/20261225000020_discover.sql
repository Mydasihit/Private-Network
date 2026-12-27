-- What the Discover screen needs: category, city, a match label, who the campaign is for, and search.

drop function private.publisher_opportunities(uuid, uuid);

create function private.publisher_opportunities(p_publisher_id uuid, p_opportunity_id uuid default null)
returns table (
  opportunity_id uuid, campaign_id uuid, name text, business_name text, description text, reward numeric,
  asset_type text, storage_path text, caption text, call_to_action text, instructions text, destination_url text,
  end_date date, places_left integer, available boolean, fits boolean, score numeric, reasons text[],
  saved_at timestamptz, response public.match_status, placement_id uuid,
  category text, city text, verified boolean, great_match boolean, audience text[]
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
     order by pl.created_at desc limit 1),
    a.industry, org.city, a.verification_status = 'verified',
    -- A label only: every kind of contact the business asked for is in this person's audience.
    f.fits and f.score = 1 and cardinality(f.reasons) > 0,
    array(select q.requirement_value from public.campaign_audience_requirements q where q.campaign_id = c.id
          order by q.requirement_type desc, q.requirement_value)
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

alter type public.publisher_opportunity
  add attribute category text, add attribute city text, add attribute verified boolean,
  add attribute great_match boolean, add attribute audience text[];

drop function public.publisher_feed(integer, integer);

create function public.publisher_feed(p_limit integer default 10, p_offset integer default 0, p_search text default null, p_category text default null)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_search text := lower(nullif(btrim(p_search), ''));
begin
  return query
    select o.* from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.available and o.fits and o.placement_id is null and coalesce(o.response, 'offered') <> 'declined'
      and (p_category is null or o.category = p_category)
      and (v_search is null or position(v_search in lower(concat_ws(' ', o.name, o.business_name, o.description, o.category, o.city))) > 0)
    order by o.score desc, o.end_date, o.opportunity_id
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end;
$$;

-- Only categories with something to show, so a filter never leads to an empty page.
create function public.publisher_categories()
returns setof text
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select o.category from private.publisher_opportunities((private.onboarded_publisher()).id) o
    where o.available and o.fits and o.placement_id is null and coalesce(o.response, 'offered') <> 'declined' and o.category is not null
    group by o.category order by count(*) desc, o.category;
end;
$$;

revoke execute on function public.publisher_feed, public.publisher_categories from public, anon;
grant execute on function public.publisher_feed, public.publisher_categories to authenticated;

revoke execute on all functions in schema private from public, anon;
