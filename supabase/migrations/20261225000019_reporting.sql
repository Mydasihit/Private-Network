-- Results, notifications, review flags, settings and deletion of old files.

insert into public.permissions (name, description) values
  ('settings.manage', 'Change rewards, limits and time rules'),
  ('files.delete', 'Delete screenshots past their keeping time');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.name = 'administrator' and p.name in ('settings.manage', 'files.delete'))
   or (r.name = 'operations' and p.name = 'files.delete');

-- Links ---------------------------------------------------------------------------------------

-- A phone that loads the page twice within ten seconds is one click.
create or replace function public.visit_link(p_code text, p_visitor text, p_count boolean)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_link public.tracking_links;
begin
  select * into v_link from public.tracking_links where tracking_code = p_code;
  if v_link.id is not null and p_count is true and v_link.link_status = 'active' and not exists (
    select 1 from public.tracking_events where tracking_link_id = v_link.id
      and anonymous_visitor_id = left(p_visitor, 64) and occurred_at > now() - interval '10 seconds'
  ) then
    insert into public.tracking_events (tracking_link_id, event_type, anonymous_visitor_id)
    values (v_link.id, 'click', left(p_visitor, 64));
  end if;
  return v_link.destination_url;
end;
$$;

-- Results for a business ------------------------------------------------------------------------
-- Businesses see a code and a city for each post. Never a name, phone number or screenshot (plan decision 12).

create function private.campaign_clicks(p_campaign_id uuid, p_from date, p_to date)
returns table (placement_id uuid, clicks bigint, people bigint)
language sql stable security definer set search_path = ''
as $$
  select l.placement_id, count(*), count(distinct e.anonymous_visitor_id)
  from public.placements p
  join public.tracking_links l on l.placement_id = p.id
  join public.tracking_events e on e.tracking_link_id = l.id
  where p.campaign_id = p_campaign_id
    and (p_from is null or (e.occurred_at at time zone 'Africa/Lagos')::date >= p_from)
    and (p_to is null or (e.occurred_at at time zone 'Africa/Lagos')::date <= p_to)
  group by l.placement_id;
$$;

-- Dates filter posts by when they were accepted, and clicks by when they happened.
create function public.campaign_results(p_campaign_id uuid, p_from date default null, p_to date default null)
returns table (accepted bigint, posted bigint, in_review bigint, approved bigint, rejected bigint, clicks bigint, people bigint,
               spent numeric, held numeric, remaining numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'We could not find that campaign.';
  end if;
  return query
    with mine as (
      select * from public.placements p where p.campaign_id = p_campaign_id
        and (p_from is null or (p.initiated_at at time zone 'Africa/Lagos')::date >= p_from)
        and (p_to is null or (p.initiated_at at time zone 'Africa/Lagos')::date <= p_to)
    )
    select count(*) filter (where placement_status not in ('cancelled', 'expired')),
      count(*) filter (where published_at is not null and placement_status not in ('cancelled', 'expired')),
      count(*) filter (where placement_status in ('submitted', 'under_verification')),
      count(*) filter (where placement_status in ('approved', 'reward_pending', 'reward_credited', 'completed')),
      count(*) filter (where placement_status = 'rejected'),
      (select coalesce(sum(k.clicks), 0)::bigint from private.campaign_clicks(p_campaign_id, p_from, p_to) k),
      (select coalesce(sum(k.people), 0)::bigint from private.campaign_clicks(p_campaign_id, p_from, p_to) k),
      coalesce(sum(m.agreed_reward + m.platform_fee) filter (where placement_status = 'completed'), 0),
      (select reserved_amount from public.campaign_budgets where campaign_id = p_campaign_id),
      (select allocated_amount - reserved_amount - spent_amount from public.campaign_budgets where campaign_id = p_campaign_id)
    from mine m;
end;
$$;

create function public.campaign_posts(p_campaign_id uuid)
returns table (placement_id uuid, code text, city text, placement_status public.placement_status, can_resubmit boolean,
               published_at timestamptz, clicks bigint, people bigint, reported boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'We could not find that campaign.';
  end if;
  return query
    select p.id, upper(left(replace(p.id::text, '-', ''), 6)), b.city, p.placement_status, p.can_resubmit, p.published_at,
      coalesce(k.clicks, 0), coalesce(k.people, 0),
      exists (select 1 from public.disputes d where d.placement_id = p.id and d.dispute_type = 'advertiser')
    from public.placements p
    left join public.publisher_biodata b on b.publisher_id = p.publisher_id
    left join private.campaign_clicks(p_campaign_id, null, null) k on k.placement_id = p.id
    where p.campaign_id = p_campaign_id and p.placement_status not in ('cancelled', 'expired')
    order by p.initiated_at desc limit 500;
end;
$$;

create function public.advertiser_overview(p_advertiser_id uuid)
returns table (campaigns bigint, running bigint, finished bigint, spent numeric, remaining numeric, approved bigint, clicks bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.advertisers a where a.id = p_advertiser_id and private.is_org_member(a.organization_id)) then
    raise exception 'You cannot do this for this business.';
  end if;
  return query
    select count(*), count(*) filter (where c.campaign_status = 'active'), count(*) filter (where c.campaign_status = 'completed'),
      coalesce(sum(b.spent_amount), 0), coalesce(sum(b.allocated_amount - b.spent_amount), 0),
      (select count(*) from public.placements p join public.campaigns x on x.id = p.campaign_id where x.advertiser_id = p_advertiser_id and p.placement_status = 'completed'),
      (select count(*) from public.tracking_events e join public.tracking_links l on l.id = e.tracking_link_id
       join public.placements p on p.id = l.placement_id join public.campaigns x on x.id = p.campaign_id where x.advertiser_id = p_advertiser_id)
    from public.campaigns c left join public.campaign_budgets b on b.campaign_id = c.id where c.advertiser_id = p_advertiser_id;
end;
$$;

-- Overview for staff. Money shows only to people who may see it.
create function public.staff_overview()
returns table (publishers bigint, verified_publishers bigint, active_publishers bigint, businesses bigint, running_campaigns bigint,
               approved_posts bigint, waiting_people bigint, waiting_campaigns bigint, waiting_proof bigint, waiting_disputes bigint,
               waiting_withdrawals bigint, campaign_spend numeric, rewards numeric, revenue numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_money boolean := private.has_permission('finance.read');
begin
  if not v_money and not private.has_permission('campaigns.review') then
    raise exception 'You do not have permission to do this.';
  end if;
  return query select
    (select count(*) from public.publishers),
    (select count(*) from public.publishers where verification_status = 'verified'),
    -- Active means accepted something in the last 30 days.
    (select count(distinct publisher_id) from public.placements where initiated_at > now() - interval '30 days'),
    (select count(*) from public.advertisers),
    (select count(*) from public.campaigns where campaign_status = 'active'),
    (select count(*) from public.placements where placement_status = 'completed'),
    (select count(*) from public.verification_cases where case_status in ('open', 'under_review', 'escalated')),
    (select count(*) from public.campaigns where campaign_status = 'pending_review'),
    (select count(*) from public.placements where placement_status = 'submitted'),
    (select count(*) from public.disputes where dispute_status in ('open', 'under_review', 'escalated')),
    (select count(*) from public.withdrawal_requests where withdrawal_status in ('requested', 'processing')),
    case when v_money then (select coalesce(sum(spent_amount), 0) from public.campaign_budgets) end,
    case when v_money then (select coalesce(sum(reward_amount), 0) from public.reward_obligations where obligation_status = 'credited') end,
    case when v_money then private.account_balance(private.system_account('platform_revenue', 'NGN')) end;
end;
$$;

-- Review flags --------------------------------------------------------------------------------
-- Reasons to look harder. Nothing is rejected automatically.

create function public.placement_flags(p_placement_id uuid)
returns text[]
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_row public.placements;
  v_views integer;
  v_flags text[] := '{}';
  v_clicks record;
begin
  perform private.require_permission('placements.review');
  select * into v_row from public.placements where id = p_placement_id;
  if exists (select 1 from public.placement_evidence where placement_id = p_placement_id and metadata ->> 'seen_before' = 'true') then
    v_flags := v_flags || 'reused_screenshot'::text;
  end if;
  select (metadata ->> 'reported_views')::integer into v_views from public.placement_evidence
  where placement_id = p_placement_id order by submitted_at desc limit 1;
  if v_views > (select estimated_audience_size from public.audience_profiles where publisher_id = v_row.publisher_id and effective_to is null) then
    v_flags := v_flags || 'views_above_audience'::text;
  end if;
  select count(*) as clicks, count(distinct e.anonymous_visitor_id) as people into v_clicks
  from public.tracking_events e join public.tracking_links l on l.id = e.tracking_link_id where l.placement_id = p_placement_id;
  if v_clicks.clicks >= 20 and v_clicks.people * 5 <= v_clicks.clicks then
    v_flags := v_flags || 'repeated_clicks'::text;
  end if;
  if (select count(*) from public.placements where publisher_id = v_row.publisher_id and placement_status = 'rejected' and id <> p_placement_id) >= 2 then
    v_flags := v_flags || 'past_rejections'::text;
  end if;
  if exists (select 1 from public.payout_accounts a join public.payout_accounts b
             on b.publisher_id <> a.publisher_id and b.bank_name = a.bank_name and b.account_last4 = a.account_last4
               and private.names_match(a.account_name, b.account_name)
             where a.publisher_id = v_row.publisher_id) then
    v_flags := v_flags || 'shared_bank_account'::text;
  end if;
  return v_flags;
end;
$$;

-- Notifications ---------------------------------------------------------------------------------

create function public.mark_notifications_read()
returns void
language sql security definer set search_path = ''
as $$ update public.notifications set read_at = now() where user_id = (select auth.uid()) and read_at is null; $$;

-- Tells verified people whose contacts match, once, when a campaign first opens.
create function private.announce_opportunity()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select p.user_id, 'opportunity', 'New campaign for you',
    c.name || ', ₦' || to_char(r.reward_amount, 'FM999,999,990.##') || ' for an approved post.', '/publisher/campaigns/' || new.id
  from public.publishers p
  join public.profiles pr on pr.id = p.user_id and pr.account_status = 'active'
  join public.campaigns c on c.id = new.campaign_id
  join public.campaign_reward_rules r on r.campaign_id = c.id and r.effective_to is null
  cross join lateral private.match_for(c.id, p.id) f
  where p.publisher_status = 'active' and f.fits
    and not exists (select 1 from public.organization_members m join public.advertisers a on a.organization_id = m.organization_id
                    where a.id = c.advertiser_id and m.user_id = p.user_id);
  return null;
end;
$$;
create trigger announce after insert on public.distribution_opportunities for each row execute function private.announce_opportunity();

create function private.tell_payer()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select m.user_id, 'payment', case new.transaction_status when 'succeeded' then 'Money added to your wallet' else 'A payment did not go through' end,
    '₦' || to_char(new.amount, 'FM999,999,990.00'), '/advertiser/wallet'
  from public.wallets w join public.advertisers a on a.id = w.advertiser_id
  join public.organization_members m on m.organization_id = a.organization_id and m.membership_status = 'active'
  where w.id = new.advertiser_wallet_id;
  return null;
end;
$$;
create trigger tell_payer after update of transaction_status on public.funding_transactions for each row
when (old.transaction_status is distinct from new.transaction_status) execute function private.tell_payer();

create function private.tell_when_nearly_full()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Only when it crosses 80%, so giving a place back and taking it again near the line is the one repeat.
  if new.allocated_amount > 0 and new.reserved_amount + new.spent_amount >= new.allocated_amount * 0.8
     and old.reserved_amount + old.spent_amount < old.allocated_amount * 0.8 and new.allocated_amount = old.allocated_amount then
    perform private.tell_business(new.campaign_id, 'Your campaign is nearly full', 'At least 80% of its budget is spent or held for accepted posts.');
  end if;
  return null;
end;
$$;
create trigger nearly_full after update on public.campaign_budgets for each row execute function private.tell_when_nearly_full();

-- Settings --------------------------------------------------------------------------------------
-- Only the numbers Mark's defaults cover. Payment mode and legal versions stay out of the app on purpose.

alter table public.platform_settings add column minimum numeric, add column maximum numeric;
update public.platform_settings s set minimum = v.lo, maximum = v.hi
from (values ('platform_fee_rate', 0, 1), ('reward_default_image', 1, 100000), ('reward_default_video', 1, 100000),
  ('withdrawal_minimum', 1, 100000), ('evidence_minimum_hours_live', 1, 23), ('evidence_deadline_hours', 24, 168),
  ('evidence_resubmissions', 0, 5), ('evidence_retention_days', 1, 3650), ('funding_minimum', 1, 1000000), ('funding_maximum', 1, 1000000000)) v(key, lo, hi)
where s.key = v.key;

create function public.change_setting(p_key text, p_value numeric)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.platform_settings;
begin
  perform private.require_permission('settings.manage');
  select * into v_row from public.platform_settings where key = p_key for update;
  if v_row.key is null or v_row.minimum is null then
    raise exception 'This setting cannot be changed here.';
  end if;
  if p_value is null or p_value not between v_row.minimum and v_row.maximum
     or (p_key <> 'platform_fee_rate' and p_value <> trunc(p_value)) then
    raise exception 'Use a value from % to %.', v_row.minimum, v_row.maximum;
  end if;
  update public.platform_settings set value = to_jsonb(p_value), updated_at = now() where key = p_key;
  perform private.audit('setting.changed', 'platform_setting', null, jsonb_build_object('key', p_key, 'from', v_row.value, 'to', p_value));
end;
$$;

-- Deleting old files ------------------------------------------------------------------------------
-- Screenshots go 90 days after the campaign closes, later if a dispute is open (plan decision 13).
-- Uploads that were never used go after two days. The app deletes them as the signed-in staff member,
-- so no service key is needed. The records of the review stay.

create function private.file_expired(p_bucket text, p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case p_bucket
    when 'evidence' then coalesce(
      (select c.campaign_status in ('completed', 'cancelled')
          and p.placement_status in ('completed', 'rejected', 'expired', 'cancelled')
          and (select max(h.changed_at) from public.campaign_status_history h where h.campaign_id = c.id)
              < now() - make_interval(days => (private.setting('evidence_retention_days'))::integer)
          and not exists (select 1 from public.disputes d where d.placement_id = p.id and d.dispute_status in ('open', 'under_review', 'escalated'))
       from public.placement_evidence e join public.placements p on p.id = e.placement_id join public.campaigns c on c.id = p.campaign_id
       where e.evidence_storage_path = p_name),
      (select o.created_at < now() - interval '2 days' from storage.objects o where o.bucket_id = 'evidence' and o.name = p_name), false)
    when 'creatives' then
      not exists (select 1 from public.creative_assets where storage_path = p_name)
      and coalesce((select o.created_at < now() - interval '2 days' from storage.objects o where o.bucket_id = 'creatives' and o.name = p_name), false)
    else false end;
$$;

create function public.expired_files()
returns table (bucket text, name text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('files.delete');
  return query select o.bucket_id, o.name from storage.objects o
    where o.bucket_id in ('evidence', 'creatives') and private.file_expired(o.bucket_id, o.name) order by o.created_at limit 200;
end;
$$;

create policy "Staff see expired files" on storage.objects for select to authenticated
using (bucket_id in ('evidence', 'creatives') and (select private.has_permission('files.delete')) and private.file_expired(bucket_id, name));
create policy "Staff delete expired files" on storage.objects for delete to authenticated
using (bucket_id in ('evidence', 'creatives') and (select private.has_permission('files.delete')) and private.file_expired(bucket_id, name));

alter table public.placement_evidence add column file_deleted_at timestamptz;

-- Marks records whose file is really gone. Returns how many.
create function public.note_deleted_files()
returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v_count integer;
begin
  perform private.require_permission('files.delete');
  update public.placement_evidence e set file_deleted_at = now()
  where file_deleted_at is null and not exists (select 1 from storage.objects o where o.bucket_id = 'evidence' and o.name = e.evidence_storage_path);
  get diagnostics v_count = row_count;
  if v_count > 0 then
    perform private.audit('files.deleted', 'placement_evidence', null, jsonb_build_object('count', v_count));
  end if;
  return v_count;
end;
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on function private.file_expired to authenticated;
grant execute on function public.campaign_results, public.campaign_posts, public.advertiser_overview, public.staff_overview,
  public.placement_flags, public.mark_notifications_read, public.change_setting, public.expired_files, public.note_deleted_files to authenticated;
