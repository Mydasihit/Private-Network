-- What the Admin dashboard draws. Days and months are Nigerian ones, and quiet ones are included as zero.

-- '7d' and '30d' give a row for each day up to today. '12m' gives a row for each month up to this one.
create function public.staff_activity(p_range text)
returns table (starts date, signups bigint, accepted bigint, approved bigint, clicks bigint, spend numeric, revenue numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_money boolean := private.has_permission('finance.read');
  v_unit text := case when p_range = '12m' then 'month' else 'day' end;
  v_step interval := case when p_range = '12m' then interval '1 month' else interval '1 day' end;
  v_last timestamp := date_trunc(v_unit, now() at time zone 'Africa/Lagos');
  v_first timestamp;
  v_from timestamptz;
begin
  if not v_money and not private.has_permission('campaigns.review') then
    raise exception 'You do not have permission to do this.';
  end if;
  v_first := case p_range when '7d' then v_last - interval '6 days' when '30d' then v_last - interval '29 days'
                          when '12m' then v_last - interval '11 months' end;
  if v_first is null then
    raise exception 'Choose 7 days, 30 days or 12 months.';
  end if;
  v_from := v_first at time zone 'Africa/Lagos';
  return query
  with happened as (
    select p.created_at as at, 'signup' as what, 0::numeric as spent, 0::numeric as earned from public.profiles p where p.created_at >= v_from
    union all
    select p.initiated_at, 'accepted', 0, 0 from public.placements p where p.initiated_at >= v_from
    union all
    select p.completed_at, 'approved', 0, 0 from public.placements p where p.placement_status = 'completed' and p.completed_at >= v_from
    union all
    select e.occurred_at, 'click', 0, 0 from public.tracking_events e where e.occurred_at >= v_from
    union all
    -- From the ledger, so a reward that was taken back counts against the day it was taken back.
    select t.created_at, 'money',
      case when a.account_type <> 'campaign_reserve' then 0 when e.entry_side = 'debit' then e.amount else -e.amount end,
      case when a.account_type <> 'platform_revenue' then 0 when e.entry_side = 'credit' then e.amount else -e.amount end
    from public.ledger_transactions t
    join public.ledger_entries e on e.ledger_transaction_id = t.id
    join public.financial_accounts a on a.id = e.financial_account_id
    where v_money and t.created_at >= v_from and a.account_type in ('campaign_reserve', 'platform_revenue')
      and t.transaction_type in ('placement_reward', 'reward_reversal')
  ), totals as (
    select date_trunc(v_unit, h.at at time zone 'Africa/Lagos') as slot,
      count(*) filter (where h.what = 'signup') as signups, count(*) filter (where h.what = 'accepted') as accepted,
      count(*) filter (where h.what = 'approved') as approved, count(*) filter (where h.what = 'click') as clicks,
      sum(h.spent) as spent, sum(h.earned) as earned
    from happened h group by 1
  )
  select s.slot::date, coalesce(t.signups, 0), coalesce(t.accepted, 0), coalesce(t.approved, 0), coalesce(t.clicks, 0),
    case when v_money then coalesce(t.spent, 0) end, case when v_money then coalesce(t.earned, 0) end
  from generate_series(v_first, v_last, v_step) as s(slot) left join totals t on t.slot = s.slot
  order by s.slot;
end;
$$;

-- How many campaigns are in each state now. Drafts are left out, because nobody has sent them yet.
create function public.staff_campaign_states()
returns table (campaign_status public.campaign_status, campaigns bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.has_permission('finance.read') and not private.has_permission('campaigns.review') then
    raise exception 'You do not have permission to do this.';
  end if;
  return query select c.campaign_status, count(*) from public.campaigns c where c.campaign_status <> 'draft' group by 1;
end;
$$;

revoke execute on function public.staff_activity, public.staff_campaign_states from public, anon;
grant execute on function public.staff_activity, public.staff_campaign_states to authenticated;
