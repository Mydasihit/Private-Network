-- The feed keeps campaigns a person has accepted. Until now they left the feed and stood only under My Posts.

-- Everything one person sees in the feed. A post still being worked on stays, even when the campaign is full or paused.
create function private.feed_for(p_publisher_id uuid)
returns table (opportunity public.publisher_opportunity, post_finished boolean)
language sql stable security definer set search_path = ''
as $$
  select o::public.publisher_opportunity, coalesce(f.finished, false)
  from private.publisher_opportunities(p_publisher_id) o
  left join public.placements p on p.id = o.placement_id
  cross join lateral (select p.placement_status in ('reward_credited', 'completed', 'expired', 'cancelled')
                        or (p.placement_status = 'rejected' and not p.can_resubmit) as finished) f
  where (o.available or not f.finished)
    and (o.placement_id is not null or (o.block is distinct from 'removed' and coalesce(o.response, 'offered') <> 'declined'));
$$;

create or replace function public.publisher_feed(p_limit integer default 10, p_offset integer default 0, p_search text default null, p_category text default null)
returns setof public.publisher_opportunity
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_search text := lower(nullif(btrim(p_search), ''));
begin
  return query
    select (o).* from (select f.opportunity as o, f.post_finished from private.feed_for((private.onboarded_publisher()).id) f) x
    where (p_category is null or (o).category = p_category)
      and (v_search is null or position(v_search in lower(concat_ws(' ', (o).name, (o).business_name, (o).description, (o).category, (o).city))) > 0)
    -- Campaigns with nothing left to do come last: those already done, then the person's own, which they can never accept.
    order by (o).block is not distinct from 'own_business', x.post_finished, (o).score desc, (o).fits desc, (o).closeness desc, (o).end_date, (o).opportunity_id
    limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0);
end;
$$;

create or replace function public.publisher_categories()
returns setof text
language plpgsql stable security definer set search_path = ''
as $$
begin
  return query
    select (f.opportunity).category from private.feed_for((private.onboarded_publisher()).id) f
    where (f.opportunity).category is not null
    group by 1 order by count(*) desc, 1;
end;
$$;

revoke execute on all functions in schema private from public, anon;
