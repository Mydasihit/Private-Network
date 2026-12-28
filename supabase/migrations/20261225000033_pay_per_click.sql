-- Publishers can be paid for each click on their link as well as for the post, and a campaign can be a carousel.
-- The post is always paid. Clicks are optional and have a budget of their own. Sales can be added later as another
-- reward type. See docs/decisions/0017.

-- Changes one passage of a long function, and refuses to run if the passage is not there exactly once.
create function private.patch(p_function text, p_old text, p_new text)
returns void
language plpgsql set search_path = ''
as $$
declare
  v_def text := pg_get_functiondef(p_function::regprocedure);
begin
  if (length(v_def) - length(replace(v_def, p_old, ''))) / length(p_old) <> 1 then
    raise exception '% has changed near: %', p_function, left(p_old, 80);
  end if;
  execute replace(v_def, p_old, p_new);
end;
$$;

insert into public.platform_settings (key, value, description, is_public, minimum, maximum) values
  ('reward_default_carousel', '800', 'Suggested reward for a carousel placement, in naira.', true, 1, 100000),
  ('click_default_image', '30', 'Suggested pay for a click on an image post, in naira.', true, 1, 10000),
  ('click_default_video', '40', 'Suggested pay for a click on a video post, in naira.', true, 1, 10000),
  ('click_default_carousel', '35', 'Suggested pay for a click on a carousel post, in naira.', true, 1, 10000),
  ('recommended_people', '50', 'People the recommended budget for posts pays for.', true, 1, 100000),
  ('recommended_clicks_per_post', '5', 'Clicks for each post that the recommended budget for clicks pays for.', true, 1, 1000),
  ('click_window_hours', '24', 'How long after posting a click still counts. A Status is up for 24 hours.', true, 1, 72),
  ('click_hold_days', '3', 'Days between the last click that counts and paying for clicks.', true, 0, 30),
  ('click_limit_per_post', '30', 'Most clicks one post can be paid for.', true, 1, 100000),
  ('click_limit_per_network', '3', 'Most paid clicks on one post from the same internet connection.', false, 1, 1000);

-- Content types ---------------------------------------------------------------------------------

-- choose_one: each person posts one of the files. carousel: each person posts all of them, in order.
alter table public.campaigns
  add column content_format text not null default 'choose_one' check (content_format in ('choose_one', 'carousel')),
  -- How many clicks the budget for clicks pays for. Null when the business does not pay for clicks.
  add column max_clicks integer check (max_clicks > 0);

-- Rules, budgets and records ----------------------------------------------------------------------

alter table public.campaign_reward_rules drop constraint campaign_reward_rules_reward_type_check;
alter table public.campaign_reward_rules add constraint campaign_reward_rules_reward_type_check check (reward_type in ('fixed_placement', 'per_click'));
drop index public.one_current_reward_rule;
create unique index one_current_reward_rule on public.campaign_reward_rules(campaign_id, reward_type) where effective_to is null;

-- The click part of the three amounts beside them. What is left over is for posts, so neither can spend the other's money.
alter table public.campaign_budgets
  add column click_allocated numeric(20,2) not null default 0 check (click_allocated between 0 and allocated_amount),
  add column click_reserved numeric(20,2) not null default 0 check (click_reserved between 0 and reserved_amount),
  add column click_spent numeric(20,2) not null default 0 check (click_spent between 0 and spent_amount),
  add constraint clicks_within_budget check (click_reserved + click_spent <= click_allocated),
  add constraint posts_within_budget check (reserved_amount - click_reserved + spent_amount - click_spent <= allocated_amount - click_allocated);

alter table public.placements
  -- What was agreed for clicks. Null when clicks were not paid at the time.
  add column agreed_click_reward numeric(20,2) check (agreed_click_reward > 0),
  add column click_fee numeric(20,2) check (click_fee >= 0),
  add column click_limit integer check (click_limit > 0),
  add column click_rule_id uuid,
  -- open: collecting or waiting out the hold. review: a person has to look. settled: paid, or nothing to pay. void: not paid.
  add column click_state text check (click_state in ('open', 'review', 'settled', 'void')),
  add foreign key (campaign_id, click_rule_id) references public.campaign_reward_rules(campaign_id, id) on delete restrict,
  add check (num_nulls(agreed_click_reward, click_fee, click_limit, click_rule_id, click_state) in (0, 5));
create index idx_placements_clicks on public.placements(click_state, published_at) where click_state in ('open', 'review');

-- One row for each click that earns money. tracking_events keeps every click, paid or not.
create table public.click_rewards (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null references public.placements(id) on delete restrict,
  campaign_id uuid not null references public.campaigns(id) on delete restrict,
  visitor text not null,
  -- A fingerprint of the internet connection that only works for this one link. Erased once the click is settled.
  network text,
  reward numeric(20,2) not null check (reward > 0),
  fee numeric(20,2) not null check (fee >= 0),
  click_status text not null default 'held' check (click_status in ('held', 'paid', 'void')),
  created_at timestamptz not null default now(),
  -- One paid click for each visitor.
  unique (placement_id, visitor)
);
create index idx_click_rewards_campaign on public.click_rewards(campaign_id, created_at);
alter table public.click_rewards enable row level security;
revoke all on public.click_rewards from anon, authenticated;

alter table public.reward_obligations
  add column reward_type text not null default 'fixed_placement' check (reward_type in ('fixed_placement', 'per_click'));
alter table public.reward_obligations drop constraint reward_obligations_placement_id_key;
alter table public.reward_obligations add constraint one_obligation_per_level unique (placement_id, reward_type);

-- Proves that a click came through our own server. The address book of functions is public, so without this anyone
-- could report clicks that never happened. Only the key's fingerprint is kept. Until it is set, clicks cannot be sold.
create table private.click_key (
  only_one boolean primary key default true check (only_one),
  key_hash bytea not null
);
alter table private.click_key enable row level security;
revoke all on private.click_key from public, anon, authenticated;

create function private.click_pay_open()
returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from private.click_key); $$;

create function private.click_window()
returns interval
language sql stable security definer set search_path = ''
as $$ select make_interval(hours => (private.setting('click_window_hours'))::integer); $$;

-- When clicks on a post stop counting. Null until it is posted.
create function private.clicks_end(p_placement public.placements)
returns timestamptz
language sql stable security definer set search_path = ''
as $$ select p_placement.published_at + private.click_window(); $$;

-- Someone who was promised pay for clicks can still get some. Their money must stay where it is.
create function private.clicks_running(p_campaign_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.placements p where p.campaign_id = p_campaign_id and p.click_state = 'open'
                 and (p.published_at is null or now() < private.clicks_end(p)));
$$;

-- What a campaign costs ----------------------------------------------------------------------------

drop function private.campaign_quote(uuid);
create function private.campaign_quote(p_campaign_id uuid)
returns table (reward numeric, fee numeric, placements integer, total numeric,
               click_pay numeric, click_fee numeric, clicks integer, posts_total numeric, clicks_total numeric)
language sql stable security definer set search_path = ''
as $$
  select r.reward_amount, f.post, c.max_placements, t.posts + coalesce(t.clicks, 0),
         k.reward_amount, f.click, case when k.id is not null then c.max_clicks end, t.posts, coalesce(t.clicks, 0)
  from public.campaigns c
  join public.campaign_reward_rules r on r.campaign_id = c.id and r.reward_type = 'fixed_placement' and r.effective_to is null
  left join public.campaign_reward_rules k on k.campaign_id = c.id and k.reward_type = 'per_click' and k.effective_to is null and c.max_clicks is not null
  cross join lateral (select round(r.reward_amount * c.platform_fee_rate, 2) as post, round(k.reward_amount * c.platform_fee_rate, 2) as click) f
  cross join lateral (select (r.reward_amount + f.post) * c.max_placements as posts, (k.reward_amount + f.click) * c.max_clicks as clicks) t
  where c.id = p_campaign_id and c.max_placements is not null;
$$;

-- Money no post or click has claimed yet, for each part of the budget.
create function private.free_money(p_campaign_id uuid)
returns table (posts numeric, clicks numeric)
language sql stable security definer set search_path = ''
as $$
  select allocated_amount - click_allocated - (reserved_amount - click_reserved) - (spent_amount - click_spent),
         click_allocated - click_reserved - click_spent
  from public.campaign_budgets where campaign_id = p_campaign_id;
$$;

create or replace function private.places_left(p_campaign_id uuid)
returns integer
language sql stable security definer set search_path = ''
as $$
  select coalesce(floor(m.posts / nullif(q.reward + q.fee, 0)), 0)::integer
  from private.free_money(p_campaign_id) m cross join private.campaign_quote(p_campaign_id) q;
$$;

drop function public.campaign_summary(uuid);
create function public.campaign_summary(p_campaign_id uuid)
returns table (reward numeric, fee numeric, placements integer, total numeric, missing text[], set_aside numeric,
               click_pay numeric, click_fee numeric, clicks integer, posts_total numeric, clicks_total numeric, clicks_offered boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'You cannot see this campaign.';
  end if;
  return query
    select q.reward, q.fee, q.placements, q.total, private.campaign_missing(p_campaign_id),
      coalesce(private.account_balance((select id from public.financial_accounts where campaign_id = p_campaign_id)), 0),
      q.click_pay, q.click_fee, q.clicks, q.posts_total, q.clicks_total, private.click_pay_open()
    from (select 1) x left join private.campaign_quote(p_campaign_id) q on true;
end;
$$;

-- Null pay means the business does not pay for clicks.
create function private.check_clicks(p_click_pay numeric, p_clicks integer)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_click_pay is null and p_clicks is null then
    return;
  end if;
  if not private.click_pay_open() then
    raise exception 'Paying for clicks is not open yet. Leave it out for now.';
  end if;
  if p_click_pay is null or p_click_pay not between 1 and 100000 or p_click_pay <> round(p_click_pay, 2) then
    raise exception 'Enter at least ₦1 for each click.';
  end if;
  if p_clicks is null or p_clicks not between 1 and 1000000 then
    raise exception 'The budget for clicks has to pay for 1 to 1,000,000 clicks.';
  end if;
end;
$$;

drop function private.set_reward(uuid, numeric);
-- Every price a campaign has had is kept. A null amount ends that kind of reward.
create function private.set_reward(p_campaign_id uuid, p_reward numeric, p_type text default 'fixed_placement')
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
begin
  if exists (select 1 from public.campaign_reward_rules
             where campaign_id = p_campaign_id and reward_type = p_type and effective_to is null and reward_amount = p_reward) then
    return;
  end if;
  update public.campaign_reward_rules set effective_to = v_now where campaign_id = p_campaign_id and reward_type = p_type and effective_to is null;
  if p_reward is not null then
    insert into public.campaign_reward_rules (campaign_id, reward_type, reward_amount, rule_version, effective_from, trigger_condition)
    select p_campaign_id, p_type, p_reward, coalesce(max(rule_version), 0) + 1, v_now,
      jsonb_build_object('when', case p_type when 'per_click' then 'click_counted' else 'placement_approved' end)
    from public.campaign_reward_rules where campaign_id = p_campaign_id and reward_type = p_type;
  end if;
end;
$$;

drop function public.save_campaign_budget(uuid, numeric, integer);
create function public.save_campaign_budget(p_campaign_id uuid, p_reward numeric, p_placements integer,
                                            p_click_pay numeric default null, p_clicks integer default null)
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
  perform private.check_clicks(p_click_pay, p_clicks);
  update public.campaigns set max_placements = p_placements, max_clicks = p_clicks where id = p_campaign_id;
  perform private.set_reward(p_campaign_id, p_reward);
  perform private.set_reward(p_campaign_id, p_click_pay, 'per_click');
end;
$$;

select private.patch('public.submit_campaign(uuid, numeric)', $q$  returning id into v_budget;
$q$, $q$  returning id into v_budget;
  update public.campaign_budgets set click_allocated = click_allocated + (select clicks_total from private.campaign_quote(p_campaign_id))
  where id = v_budget;
$q$);

-- Money no placement has claimed goes back. Money for clicks stays while someone who accepted can still get clicks.
create or replace function private.release_unused_budget(p_campaign_id uuid)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_budget public.campaign_budgets;
  v_allocation public.campaign_budget_allocations;
  v_kept numeric := 0;
  v_unused numeric;
begin
  select * into v_budget from public.campaign_budgets where campaign_id = p_campaign_id for update;
  if v_budget.id is null then
    return 0;
  end if;
  if private.clicks_running(p_campaign_id) then
    v_kept := v_budget.click_allocated - v_budget.click_reserved - v_budget.click_spent;
  end if;
  v_unused := v_budget.allocated_amount - v_budget.reserved_amount - v_budget.spent_amount - v_kept;
  if v_unused <= 0 then
    return 0;
  end if;
  -- Money can still come back after everything was released, when a reward is taken back later.
  select * into strict v_allocation from public.campaign_budget_allocations
  where campaign_budget_id = v_budget.id order by allocation_status = 'reserved' desc, created_at desc limit 1 for update;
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
      allocation_status = case when v_budget.reserved_amount + v_kept = 0 then 'released' else 'reserved' end
  where id = v_allocation.id;
  update public.campaign_budgets set allocated_amount = allocated_amount - v_unused,
    click_allocated = click_reserved + click_spent + v_kept where id = v_budget.id;
  return v_unused;
end;
$$;

-- Changing the budget of a running campaign ----------------------------------------------------------

-- What accepted posts and counted clicks have already claimed, so the app can turn a budget into numbers.
create function public.running_budget(p_campaign_id uuid)
returns table (taken integer, posts_used numeric, posts_budget numeric, clicks_counted integer, clicks_used numeric, clicks_budget numeric, clicks_running boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'You cannot see this campaign.';
  end if;
  return query
    select
      -- Everyone whose reward is held or paid. A post sent back for a new screenshot still holds its place.
      (select count(*)::integer from public.placements p where p.campaign_id = p_campaign_id
        and (p.placement_status not in ('cancelled', 'expired', 'rejected') or (p.placement_status = 'rejected' and p.can_resubmit))),
      b.reserved_amount - b.click_reserved + b.spent_amount - b.click_spent, b.allocated_amount - b.click_allocated,
      (select count(*)::integer from public.click_rewards k where k.campaign_id = p_campaign_id and k.click_status <> 'void'),
      b.click_reserved + b.click_spent, b.click_allocated, private.clicks_running(p_campaign_id)
    from public.campaign_budgets b where b.campaign_id = p_campaign_id;
end;
$$;

drop function private.budget_change(uuid, numeric, integer);
drop function public.preview_running_budget(uuid, numeric, integer);
drop function public.change_running_budget(uuid, numeric, integer, numeric);

-- Accepted posts and counted clicks keep their own price, so only what is still open is priced again. A positive
-- change comes out of the balance and a negative one goes back. The fee is the one the campaign was approved with.
create function private.budget_change(p_campaign_id uuid, p_reward numeric, p_placements integer, p_click_pay numeric, p_clicks integer)
returns table (taken integer, fee numeric, budget numeric, change numeric, clicks_counted integer, click_fee numeric, click_budget numeric)
language sql stable security definer set search_path = ''
as $$
  select r.taken, f.post, n.posts + n.clicks, n.posts + n.clicks - r.posts_budget - r.clicks_budget, r.clicks_counted, f.click, n.clicks
  from public.campaigns c
  cross join lateral public.running_budget(c.id) r
  cross join lateral (select round(p_reward * c.platform_fee_rate, 2) as post, round(p_click_pay * c.platform_fee_rate, 2) as click) f
  cross join lateral (select r.posts_used + (p_reward + f.post) * greatest(p_placements - r.taken, 0) as posts,
                             r.clicks_used + coalesce((p_click_pay + f.click) * greatest(p_clicks - r.clicks_counted, 0), 0) as clicks) n
  where c.id = p_campaign_id;
$$;

create function public.preview_running_budget(p_campaign_id uuid, p_reward numeric, p_placements integer,
                                              p_click_pay numeric default null, p_clicks integer default null)
returns table (taken integer, fee numeric, budget numeric, change numeric, clicks_counted integer, click_fee numeric, click_budget numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_campaign(p_campaign_id) then
    raise exception 'You cannot see this campaign.';
  end if;
  perform private.check_budget(p_reward, p_placements);
  perform private.check_clicks(p_click_pay, p_clicks);
  return query select * from private.budget_change(p_campaign_id, p_reward, p_placements, p_click_pay, p_clicks);
end;
$$;

-- p_expected_change is what the person saw. If someone accepted or clicked in between, it is shown again first.
create function public.change_running_budget(p_campaign_id uuid, p_reward numeric, p_placements integer, p_expected_change numeric,
                                             p_click_pay numeric default null, p_clicks integer default null)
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
  if exists (select 1 from private.campaign_quote(p_campaign_id) q where q.reward = p_reward and q.placements = p_placements
             and q.click_pay is not distinct from p_click_pay and q.clicks is not distinct from p_clicks) then
    return; -- a second tap
  end if;
  perform private.check_clicks(p_click_pay, p_clicks);
  perform 1 from public.campaign_budgets where campaign_id = p_campaign_id for update;
  select * into strict v_new from private.budget_change(p_campaign_id, p_reward, p_placements, p_click_pay, p_clicks);
  if p_placements < v_new.taken then
    raise exception '% people have already accepted, so the number cannot be lower than that.', v_new.taken;
  end if;
  if p_clicks < v_new.clicks_counted then
    raise exception '% clicks have already been counted, so the budget for clicks has to cover them.', v_new.clicks_counted;
  end if;
  -- People were told there was this much for clicks when they accepted.
  if v_new.click_budget < (select click_allocated from public.campaign_budgets where campaign_id = p_campaign_id)
     and private.clicks_running(p_campaign_id) then
    raise exception 'People who accepted are still getting clicks, so the budget for clicks cannot go down yet. Pause the campaign, and lower it once their posts have ended.';
  end if;
  if v_new.change is distinct from p_expected_change then
    raise exception 'The cost has changed since you checked. Go back and check it again.';
  end if;
  select jsonb_build_object('reward', q.reward, 'people', q.placements, 'click_pay', q.click_pay, 'clicks', q.clicks)
  into v_before from private.campaign_quote(p_campaign_id) q;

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
  update public.campaign_budgets set allocated_amount = v_new.budget, click_allocated = v_new.click_budget where campaign_id = p_campaign_id;

  update public.campaigns set max_placements = p_placements, max_clicks = p_clicks where id = p_campaign_id;
  update public.distribution_opportunities set target_publisher_count = p_placements where campaign_id = p_campaign_id;
  perform private.set_reward(p_campaign_id, p_reward);
  perform private.set_reward(p_campaign_id, p_click_pay, 'per_click');
  perform private.audit('campaign.budget_changed', 'campaign', p_campaign_id, jsonb_build_object(
    'from', v_before, 'to', jsonb_build_object('reward', p_reward, 'people', p_placements, 'click_pay', p_click_pay, 'clicks', p_clicks),
    'change', v_new.change));
  perform private.refresh_opportunity(p_campaign_id);
  perform private.finish_if_spent(p_campaign_id);
end;
$$;

-- Carousels ----------------------------------------------------------------------------------------

select private.patch('private.shown_content(uuid)', $q$'creative_asset_ids', (select$q$, $q$'content_format', c.content_format,
    'creative_asset_ids', (select$q$);

do $do$
declare
  v_def text := pg_get_functiondef('public.save_campaign_content(uuid, text[], text, text, text, text, boolean)'::regprocedure);
  v_old text;
begin
  v_old := 'p_rights_confirmed boolean)';
  if position(v_old in v_def) = 0 then raise exception 'save_campaign_content has changed'; end if;
  v_def := replace(v_def, v_old, 'p_rights_confirmed boolean, p_carousel boolean DEFAULT false)');
  drop function public.save_campaign_content(uuid, text[], text, text, text, text, boolean);
  execute v_def;
end;
$do$;
select private.patch('public.save_campaign_content(uuid, text[], text, text, text, text, boolean, boolean)', $q$  if v_live then
    perform private.propose_edit(p_campaign_id, jsonb_build_object($q$, $q$  if p_carousel is true and coalesce(cardinality(nullif(v_assets, '{}')),
       (select count(*) from public.campaign_creatives where campaign_id = p_campaign_id and is_current)) < 2 then
    raise exception 'A carousel needs at least 2 images or videos.';
  end if;

  if v_live then
    perform private.propose_edit(p_campaign_id, jsonb_build_object('content_format', case when p_carousel then 'carousel' else 'choose_one' end,
        $q$);
select private.patch('public.save_campaign_content(uuid, text[], text, text, text, text, boolean, boolean)',
  $q$destination_url = btrim(p_destination_url)
  where id$q$, $q$destination_url = btrim(p_destination_url),
    content_format = case when p_carousel then 'carousel' else 'choose_one' end
  where id$q$);
select private.patch('public.decide_campaign_edit(uuid, integer, boolean, text)',
  $q$destination_url = v_new ->> 'destination_url'$q$, $q$destination_url = v_new ->> 'destination_url', content_format = v_new ->> 'content_format'$q$);

-- What publishers see, and accepting ------------------------------------------------------------------

do $do$
declare
  v_def text := pg_get_functiondef('private.publisher_opportunities(uuid, uuid)'::regprocedure);
  v_parts text[][] := array[
    ['files jsonb)', 'files jsonb, carousel boolean, click_pay numeric, click_limit integer, clicks_left integer)'],
    ['where k.campaign_id = c.id and k.is_current)', $q$where k.campaign_id = c.id and k.is_current),
    c.content_format = 'carousel', q.click_pay, case when q.click_pay is not null then (private.setting('click_limit_per_post'))::integer end,
    floor(money.clicks / (q.click_pay + q.click_fee))::integer$q$],
    ['r.campaign_id = c.id and r.effective_to is null', $q$r.campaign_id = c.id and r.reward_type = 'fixed_placement' and r.effective_to is null$q$],
    ['cross join lateral private.match_for(c.id, p_publisher_id) f', $q$cross join lateral private.match_for(c.id, p_publisher_id) f
  left join lateral private.campaign_quote(c.id) q on true
  left join lateral private.free_money(c.id) money on true$q$]];
  i integer;
begin
  for i in 1 .. array_length(v_parts, 1) loop
    if position(v_parts[i][1] in v_def) = 0 then raise exception 'publisher_opportunities has changed near %', v_parts[i][1]; end if;
    v_def := replace(v_def, v_parts[i][1], v_parts[i][2]);
  end loop;
  drop function private.publisher_opportunities(uuid, uuid);
  alter type public.publisher_opportunity add attribute carousel boolean, add attribute click_pay numeric,
    add attribute click_limit integer, add attribute clicks_left integer;
  execute v_def;

  v_def := pg_get_functiondef('public.accept_opportunity(uuid, numeric, uuid)'::regprocedure);
  if position('p_creative_asset_id uuid DEFAULT NULL::uuid)' in v_def) = 0 then raise exception 'accept_opportunity has changed'; end if;
  drop function public.accept_opportunity(uuid, numeric, uuid);
  execute replace(v_def, 'p_creative_asset_id uuid DEFAULT NULL::uuid)',
    'p_creative_asset_id uuid DEFAULT NULL::uuid, p_expected_click_pay numeric DEFAULT NULL::numeric)');
end;
$do$;

select private.patch('public.accept_opportunity(uuid, numeric, uuid, numeric)', v.was, v.now)
from (values
  ($q$  if v_match.reward is distinct from p_expected_reward then$q$,
   $q$  if v_match.reward is distinct from p_expected_reward or v_match.click_pay is distinct from p_expected_click_pay then$q$),
  -- Everyone posts the whole of a carousel, so there is nothing to choose. The first file stands for it.
  ($q$  where f ->> 'id' = p_creative_asset_id::text or (p_creative_asset_id is null and jsonb_array_length(v_match.files) = 1);$q$,
   $q$  where case when v_match.carousel then f = v_match.files -> 0
    else f ->> 'id' = p_creative_asset_id::text or (p_creative_asset_id is null and jsonb_array_length(v_match.files) = 1) end;$q$),
  ($q$where campaign_id = v_campaign.id and effective_to is null;$q$,
   $q$where campaign_id = v_campaign.id and reward_type = 'fixed_placement' and effective_to is null;$q$),
  ($q$reward_rule_snapshot, creative_snapshot)$q$,
   $q$reward_rule_snapshot, creative_snapshot,
    agreed_click_reward, click_fee, click_limit, click_rule_id, click_state)$q$),
  ($q$'destination_url', v_match.destination_url)
$q$, $q$'destination_url', v_match.destination_url)
      || case when v_match.carousel then jsonb_build_object('files', v_match.files) else '{}'::jsonb end,
    v_match.click_pay, case when v_match.click_pay is not null then v_quote.click_fee end, v_match.click_limit,
    (select k.id from public.campaign_reward_rules k where k.campaign_id = v_campaign.id and k.reward_type = 'per_click'
     and k.effective_to is null and v_match.click_pay is not null),
    case when v_match.click_pay is not null then 'open' end
$q$)) v(was, now);

select private.patch('private.announce_opportunity()', v.was, v.now)
from (values
  ($q$r.campaign_id = c.id and r.effective_to is null$q$, $q$r.campaign_id = c.id and r.reward_type = 'fixed_placement' and r.effective_to is null
  left join public.campaign_reward_rules k on k.campaign_id = c.id and k.reward_type = 'per_click' and k.effective_to is null$q$),
  ($q$' for an approved post.'$q$, $q$' for an approved post' || coalesce(' and ' || private.naira(k.reward_amount) || ' for each click', '') || '.'$q$)) v(was, now);

-- Counting clicks -----------------------------------------------------------------------------------

-- Sets money aside for one click, or returns why it earns nothing. Null means that it earned, or that clicks are not paid here.
create function private.earn_click(p_placement_id uuid, p_visitor text, p_network text, p_key text)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements;
  v_user uuid := (select auth.uid());
  v_price numeric;
begin
  select * into v_row from public.placements where id = p_placement_id;
  if v_row.click_state is distinct from 'open' then
    return null;
  end if;
  if p_key is null or p_network is null or p_visitor is null
     or not exists (select 1 from private.click_key where key_hash = sha256(convert_to(p_key, 'UTF8'))) then
    return 'unproven';
  end if;
  if exists (select 1 from public.publishers where id = v_row.publisher_id and user_id = v_user)
     or exists (select 1 from public.campaigns c join public.advertisers a on a.id = c.advertiser_id
                join public.organization_members m on m.organization_id = a.organization_id
                where c.id = v_row.campaign_id and m.user_id = v_user) then
    return 'own';
  end if;

  v_row := private.lock_placement(p_placement_id); -- one click at a time, so the budget and the limits hold
  if v_row.click_state <> 'open' or now() >= private.clicks_end(v_row)
     or not (v_row.placement_status in ('ready_to_publish', 'awaiting_evidence', 'submitted', 'completed') or v_row.can_resubmit) then
    return 'ended';
  end if;
  if (select count(*) from public.click_rewards where placement_id = p_placement_id) >= v_row.click_limit then
    return 'post_limit';
  end if;
  if (select count(*) from public.click_rewards where placement_id = p_placement_id and network = p_network)
     >= (private.setting('click_limit_per_network'))::integer then
    return 'network';
  end if;
  v_price := v_row.agreed_click_reward + v_row.click_fee;
  if (select clicks from private.free_money(v_row.campaign_id)) < v_price then
    return 'budget';
  end if;
  insert into public.click_rewards (placement_id, campaign_id, visitor, network, reward, fee)
  values (p_placement_id, v_row.campaign_id, p_visitor, p_network, v_row.agreed_click_reward, v_row.click_fee)
  on conflict (placement_id, visitor) do nothing;
  if not found then
    return 'repeat';
  end if;
  update public.campaign_budgets set reserved_amount = reserved_amount + v_price, click_reserved = click_reserved + v_price
  where campaign_id = v_row.campaign_id;
  return null;
end;
$$;

drop function public.visit_link(text, text, boolean);
-- p_network and p_key come from our server. Without them a click is counted but earns nothing.
create function public.visit_link(p_code text, p_visitor text, p_count boolean, p_network text default null, p_key text default null)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_link public.tracking_links;
  v_visitor text := left(p_visitor, 64);
  v_last timestamptz;
  v_event uuid;
  v_unpaid text;
begin
  select * into v_link from public.tracking_links where tracking_code = p_code;
  if v_link.id is null or p_count is not true or v_link.link_status <> 'active' then
    return v_link.destination_url;
  end if;
  select max(occurred_at) into v_last from public.tracking_events where tracking_link_id = v_link.id and anonymous_visitor_id = v_visitor;
  -- A phone that loads the page twice within ten seconds is one click.
  if v_last > now() - interval '10 seconds' then
    return v_link.destination_url;
  end if;
  insert into public.tracking_events (tracking_link_id, event_type, anonymous_visitor_id)
  values (v_link.id, 'click', v_visitor) returning id into v_event;
  if v_last is null then -- only a visitor's first click can earn
    begin
      v_unpaid := private.earn_click(v_link.placement_id, v_visitor, left(p_network, 64), p_key);
    exception when others then
      -- The visitor still has to reach the page.
      raise warning 'Could not pay for a click on %: %', p_code, sqlerrm;
      v_unpaid := 'error';
    end;
    if v_unpaid is not null then
      update public.tracking_events set event_metadata = jsonb_build_object('unpaid', v_unpaid) where id = v_event;
    end if;
  end if;
  return v_link.destination_url;
end;
$$;

-- Paying for clicks ----------------------------------------------------------------------------------

-- Gives money held for clicks back to the campaign's budget for clicks.
create function private.void_clicks(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign uuid;
  v_amount numeric;
begin
  update public.placements set click_state = 'void' where id = p_placement_id and click_state in ('open', 'review') returning campaign_id into v_campaign;
  if v_campaign is null then return; end if;
  with gone as (
    update public.click_rewards set click_status = 'void', network = null where placement_id = p_placement_id and click_status = 'held' returning reward + fee as amount
  ) select coalesce(sum(amount), 0) into v_amount from gone;
  update public.campaign_budgets set reserved_amount = reserved_amount - v_amount, click_reserved = click_reserved - v_amount where campaign_id = v_campaign;
end;
$$;

-- After a rejection is overturned, its clicks count again, as far as the budget for clicks still reaches.
create function private.restore_clicks(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements;
  v_click record;
begin
  select * into v_row from public.placements where id = p_placement_id;
  if v_row.click_state is distinct from 'void' then return; end if;
  update public.placements set click_state = 'open' where id = p_placement_id;
  for v_click in select id, reward + fee as price from public.click_rewards where placement_id = p_placement_id and click_status = 'void' order by created_at, id loop
    exit when (select clicks from private.free_money(v_row.campaign_id)) < v_click.price;
    update public.click_rewards set click_status = 'held' where id = v_click.id;
    update public.campaign_budgets set reserved_amount = reserved_amount + v_click.price, click_reserved = click_reserved + v_click.price
    where campaign_id = v_row.campaign_id;
  end loop;
end;
$$;

-- Pays everything held for one post's clicks, once. The obligation is unique and the ledger key repeats safely.
create function private.pay_clicks(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_placement(p_placement_id);
  v_clicks integer;
  v_reward numeric;
  v_fee numeric;
  v_wallet uuid;
  v_obligation uuid;
  v_ledger uuid;
begin
  if v_row.click_state not in ('open', 'review') or v_row.placement_status <> 'completed' then
    raise exception 'The clicks on this post cannot be paid now.';
  end if;
  update public.placements set click_state = 'settled' where id = p_placement_id;
  select count(*), sum(reward), sum(fee) into v_clicks, v_reward, v_fee from public.click_rewards where placement_id = p_placement_id and click_status = 'held';
  if v_clicks = 0 then return; end if;

  v_wallet := private.ensure_wallet(null, v_row.publisher_id, v_row.currency);
  insert into public.reward_obligations (placement_id, publisher_wallet_id, reward_type, reward_amount, currency, obligation_status, approved_at)
  values (p_placement_id, v_wallet, 'per_click', v_reward, v_row.currency, 'approved', now()) returning id into v_obligation;
  v_ledger := private.post_transaction(
    'reward:' || v_obligation, 'placement_reward', 'Reward for clicks', 'reward_obligation', v_obligation,
    jsonb_build_array(
      jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = v_row.campaign_id), 'side', 'debit', 'amount', v_reward + v_fee),
      jsonb_build_object('account', private.wallet_account(v_wallet), 'side', 'credit', 'amount', v_reward))
    || case when v_fee > 0 then jsonb_build_array(
      jsonb_build_object('account', private.system_account('platform_revenue', v_row.currency), 'side', 'credit', 'amount', v_fee)) else '[]'::jsonb end);
  if v_fee > 0 then
    insert into public.platform_revenue (campaign_id, placement_id, amount, currency, revenue_type, ledger_transaction_id)
    values (v_row.campaign_id, p_placement_id, v_fee, v_row.currency, 'click_fee', v_ledger);
  end if;
  update public.click_rewards set click_status = 'paid', network = null where placement_id = p_placement_id and click_status = 'held';
  update public.campaign_budgets set
    reserved_amount = reserved_amount - v_reward - v_fee, click_reserved = click_reserved - v_reward - v_fee,
    spent_amount = spent_amount + v_reward + v_fee, click_spent = click_spent + v_reward + v_fee
  where campaign_id = v_row.campaign_id;
  update public.reward_obligations set obligation_status = 'credited', credited_at = now(), ledger_transaction_id = v_ledger where id = v_obligation;
  perform private.tell_publisher(p_placement_id, 'You earned ' || private.naira(v_reward) || ' from clicks',
    v_clicks || case when v_clicks = 1 then ' click' else ' clicks' end || ' on your link counted.');
  perform private.emit('reward.credited', 'reward_obligation', v_obligation,
    jsonb_build_object('amount', v_reward, 'currency', v_row.currency, 'type', 'per_click', 'clicks', v_clicks));
end;
$$;

-- Reasons for a person to look before clicks are paid.
create function private.click_flags(p_placement_id uuid)
returns text[]
language sql stable security definer set search_path = ''
as $$
  with mine as (
    select created_at from public.click_rewards where placement_id = p_placement_id and click_status <> 'void'
  ), total as (select count(*) as clicks from mine)
  select array_remove(array[
    case when t.clicks >= 10 and t.clicks * 2 > (select (e.metadata ->> 'reported_views')::integer from public.placement_evidence e
      where e.placement_id = p_placement_id order by e.submitted_at desc limit 1) then 'clicks_above_views' end,
    case when exists (select 1 from mine a where (select count(*) from mine b where b.created_at between a.created_at and a.created_at + interval '5 minutes') >= 15)
      then 'click_burst' end,
    case when (select count(*) from public.tracking_events e join public.tracking_links l on l.id = e.tracking_link_id
      where l.placement_id = p_placement_id and e.event_metadata ->> 'unpaid' = 'network') >= greatest(10, t.clicks) then 'click_networks' end
  ], null) from total t;
$$;
select private.patch('public.placement_flags(uuid)', E'  return v_flags;\n', E'  return v_flags || private.click_flags(p_placement_id);\n');

-- Pays for clicks once they can no longer change and the hold is over. Anything odd waits for a person.
create function private.settle_clicks()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_row public.placements;
  v_hold interval := make_interval(days => (private.setting('click_hold_days'))::integer);
begin
  for v_id in
    select p.id from public.placements p
    join public.publishers u on u.id = p.publisher_id join public.profiles pr on pr.id = u.user_id and pr.account_status = 'active'
    where p.click_state = 'open' and p.placement_status = 'completed' and now() >= private.clicks_end(p) + v_hold
      and not exists (select 1 from public.disputes d where d.placement_id = p.id and d.dispute_status in ('open', 'under_review', 'escalated'))
    order by p.campaign_id, p.id
  loop
    v_row := private.lock_placement(v_id);
    if v_row.click_state = 'open' and v_row.placement_status = 'completed' then
      if cardinality(private.click_flags(v_id)) > 0 then
        update public.placements set click_state = 'review' where id = v_id;
        perform private.notify_staff('placements.review', 'placement', 'Clicks to check before paying', v_row.creative_snapshot ->> 'name', '/admin/placements/' || v_id);
      else
        perform private.pay_clicks(v_id);
      end if;
    end if;
  end loop;

  -- Campaigns that were only waiting for clicks to end.
  for v_id in
    select c.id from public.campaigns c join public.campaign_budgets b on b.campaign_id = c.id
    where b.click_allocated > 0 and c.campaign_status in ('active', 'paused', 'completed', 'cancelled')
      and b.allocated_amount > b.reserved_amount + b.spent_amount and not private.clicks_running(c.id)
    order by c.id for update of c skip locked
  loop
    if (select campaign_status from public.campaigns where id = v_id) in ('completed', 'cancelled') then
      perform private.release_unused_budget(v_id);
    else
      perform private.finish_if_spent(v_id);
    end if;
  end loop;
end;
$$;
select cron.schedule('settle-clicks', '*/10 * * * *', 'select private.settle_clicks()');

create function public.review_clicks(p_placement_id uuid, p_approve boolean, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('placements.review');
  v_row public.placements := private.lock_placement(p_placement_id);
  v_note text := nullif(left(btrim(p_note), 500), '');
begin
  if v_row.id is null or v_row.click_state is null or v_row.click_state not in ('open', 'review') then
    raise exception 'The clicks on this post are already settled.';
  end if;
  perform private.require_not_own_placement(v_user, v_row);
  if p_approve is true then
    if v_row.click_state <> 'review' then
      raise exception 'These clicks are paid by themselves once the waiting time is over.';
    end if;
    if exists (select 1 from public.publishers p join public.profiles pr on pr.id = p.user_id where p.id = v_row.publisher_id and pr.account_status <> 'active') then
      raise exception 'This person is suspended. Settle that first.';
    end if;
    perform private.pay_clicks(p_placement_id);
  else
    if v_note is null then
      raise exception 'Give a reason so they know what went wrong.';
    end if;
    perform private.void_clicks(p_placement_id);
    perform private.tell_publisher(p_placement_id, 'The clicks on your post will not be paid', v_note);
    -- The sweep in settle_clicks returns the money if the campaign is over.
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve then 'clicks.approved' else 'clicks.rejected' end, 'placement', p_placement_id, v_note);
end;
$$;

-- What a person has earned from clicks on one post.
create function public.placement_clicks(p_placement_id uuid)
returns table (counted bigint, amount numeric, pay numeric, most integer, state text, ends_at timestamptz, pays_at timestamptz, budget_used_up boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not private.can_read_placement(p_placement_id) then
    raise exception 'We could not find that post.';
  end if;
  return query
    select k.n, k.amount, p.agreed_click_reward, p.click_limit, p.click_state, private.clicks_end(p),
      private.clicks_end(p) + make_interval(days => (private.setting('click_hold_days'))::integer),
      coalesce((select m.clicks < p.agreed_click_reward + p.click_fee from private.free_money(p.campaign_id) m), true)
    from public.placements p
    cross join lateral (select count(*) as n, coalesce(sum(r.reward), 0) as amount from public.click_rewards r
                        where r.placement_id = p.id and r.click_status <> 'void') k
    where p.id = p_placement_id and p.agreed_click_reward is not null;
end;
$$;

-- The rest of the money rules ---------------------------------------------------------------------------

select private.patch('private.free_place(uuid)', $q$  if v_status in ('completed', 'cancelled') then$q$, $q$  perform private.void_clicks(p_placement_id);
  if v_status in ('completed', 'cancelled') then$q$);
-- A campaign is not finished while someone can still get clicks it promised to pay for.
select private.patch('private.finish_if_spent(uuid)', $q$and private.places_left(p_campaign_id) = 0 then$q$,
  $q$and private.places_left(p_campaign_id) = 0 and not private.clicks_running(p_campaign_id) then$q$);

select private.patch('public.resolve_dispute(uuid, boolean, text)', v.was, v.now)
from (values
  ($q$if not exists (select 1 from public.campaign_budgets where campaign_id = v_row.campaign_id
                   and allocated_amount - reserved_amount - spent_amount >= v_row.agreed_reward + v_row.platform_fee) then$q$,
   $q$if coalesce((select posts from private.free_money(v_row.campaign_id)), 0) < v_row.agreed_reward + v_row.platform_fee then$q$),
  ($q$    perform private.credit_reward(v_row.id);$q$, $q$    perform private.restore_clicks(v_row.id);
    perform private.credit_reward(v_row.id);$q$)) v(was, now);

-- Takes back what the wallet still holds, never below zero, for the post and for its clicks, and returns it with our
-- fee to the part of the budget it came from.
create or replace function private.reverse_reward(p_placement_id uuid, p_reason text)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_placement(p_placement_id);
  v_obligation public.reward_obligations;
  v_account uuid;
  v_fee numeric;
  v_recovered numeric;
  v_total numeric := 0;
  v_back numeric;
  v_found boolean := false;
begin
  for v_obligation in select * from public.reward_obligations where placement_id = p_placement_id and obligation_status = 'credited' order by reward_type for update loop
    v_found := true;
    v_account := private.wallet_account(v_obligation.publisher_wallet_id);
    perform 1 from public.financial_accounts where id = v_account for update; -- so no withdrawal slips in between
    v_recovered := least(v_obligation.reward_amount, private.account_balance(v_account));
    v_fee := case when v_obligation.reward_type = 'per_click'
      then (select coalesce(sum(fee), 0) from public.click_rewards where placement_id = p_placement_id and click_status = 'paid') else v_row.platform_fee end;
    v_back := v_recovered + v_fee;
    if v_back > 0 then
      perform private.post_transaction('reversal:' || v_obligation.id, 'reward_reversal', 'Reward taken back', 'reward_obligation', v_obligation.id,
        case when v_recovered > 0 then jsonb_build_array(jsonb_build_object('account', v_account, 'side', 'debit', 'amount', v_recovered)) else '[]'::jsonb end
        || case when v_fee > 0 then jsonb_build_array(jsonb_build_object('account', private.system_account('platform_revenue', v_row.currency), 'side', 'debit', 'amount', v_fee)) else '[]'::jsonb end
        || jsonb_build_array(jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = v_row.campaign_id), 'side', 'credit', 'amount', v_back)));
    end if;
    update public.reward_obligations set obligation_status = 'reversed', reversed_at = now(), recovered_amount = v_recovered where id = v_obligation.id;
    update public.campaign_budgets set spent_amount = spent_amount - v_back,
      click_spent = click_spent - case when v_obligation.reward_type = 'per_click' then v_back else 0 end where campaign_id = v_row.campaign_id;
    perform private.emit('reward.reversed', 'reward_obligation', v_obligation.id, jsonb_build_object('recovered', v_recovered, 'reward', v_obligation.reward_amount));
    v_total := v_total + v_recovered;
  end loop;
  if not v_found then
    raise exception 'This post has not been paid, so there is nothing to take back.';
  end if;
  update public.click_rewards set click_status = 'void' where placement_id = p_placement_id and click_status = 'paid';
  perform private.void_clicks(p_placement_id);
  update public.placements set review_note = p_reason where id = p_placement_id;
  perform private.set_placement_status(p_placement_id, 'rejected', p_reason);
  if (select campaign_status from public.campaigns where id = v_row.campaign_id) in ('completed', 'cancelled') then
    perform private.release_unused_budget(v_row.campaign_id);
  else
    perform private.refresh_opportunity(v_row.campaign_id);
  end if;
  perform private.tell_publisher(p_placement_id, 'A reward was taken back', p_reason);
  return v_total;
end;
$$;

-- Figures -------------------------------------------------------------------------------------------------

select private.patch('public.publisher_earnings()', $q$or can_resubmit)), 0),$q$, $q$or can_resubmit)), 0)
    + coalesce((select sum(k.reward) from public.click_rewards k join public.placements pl on pl.id = k.placement_id
                where pl.publisher_id = p.id and k.click_status = 'held'), 0),$q$);
select private.patch('public.staff_overview()', $q$(select count(*) from public.placements where placement_status = 'submitted')$q$,
  $q$(select count(*) from public.placements where placement_status = 'submitted' or click_state = 'review')$q$);
-- Each held click has its money in a campaign.
select private.patch('public.finance_checks()', $q$    union all
    select 'payout_reserve'$q$, $q$    union all
    select 'click_holds', coalesce((select sum(k.reward + k.fee) from public.click_rewards k where k.click_status = 'held'), 0),
      coalesce((select sum(b.click_reserved) from public.campaign_budgets b), 0)
    union all
    select 'payout_reserve'$q$);

do $do$
declare
  v_def text := pg_get_functiondef('public.campaign_results(uuid, date, date)'::regprocedure);
begin
  if position('remaining numeric)' in v_def) = 0 then raise exception 'campaign_results has changed'; end if;
  drop function public.campaign_results(uuid, date, date);
  execute replace(v_def, 'remaining numeric)', 'remaining numeric, paid_clicks bigint, click_cost numeric)');
  v_def := pg_get_functiondef('public.campaign_posts(uuid)'::regprocedure);
  if position('reported boolean)' in v_def) = 0 then raise exception 'campaign_posts has changed'; end if;
  drop function public.campaign_posts(uuid);
  execute replace(v_def, 'reported boolean)', 'reported boolean, paid_clicks bigint)');
end;
$do$;
-- "Spent" is money that has been paid out. Clicks still on hold show in their own count and in what is held.
select private.patch('public.campaign_results(uuid, date, date)', v.was, v.now)
from (values
  ($q$    select count(*) filter (where placement_status not in ('cancelled', 'expired')),$q$, $q$    , paid as (
      select r.reward + r.fee as cost, r.click_status from public.click_rewards r where r.campaign_id = p_campaign_id and r.click_status <> 'void'
        and (p_from is null or (r.created_at at time zone 'Africa/Lagos')::date >= p_from)
        and (p_to is null or (r.created_at at time zone 'Africa/Lagos')::date <= p_to)
    )
    select count(*) filter (where placement_status not in ('cancelled', 'expired')),$q$),
  ($q$filter (where placement_status = 'completed'), 0),$q$, $q$filter (where placement_status = 'completed'), 0)
        + (select coalesce(sum(cost), 0) from paid where click_status = 'paid'),$q$),
  ($q$(select allocated_amount - reserved_amount - spent_amount from public.campaign_budgets where campaign_id = p_campaign_id)$q$,
   $q$(select allocated_amount - reserved_amount - spent_amount from public.campaign_budgets where campaign_id = p_campaign_id),
      (select count(*) from paid), (select coalesce(sum(cost), 0) from paid)$q$)) v(was, now);
select private.patch('public.campaign_posts(uuid)', $q$and d.dispute_type = 'advertiser')$q$, $q$and d.dispute_type = 'advertiser'),
      (select count(*) from public.click_rewards r where r.placement_id = p.id and r.click_status <> 'void')$q$);

drop function private.patch(text, text, text);

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.campaign_summary, public.save_campaign_budget, public.running_budget, public.preview_running_budget,
  public.change_running_budget, public.save_campaign_content, public.accept_opportunity, public.visit_link, public.review_clicks,
  public.placement_clicks, public.campaign_results, public.campaign_posts from public, anon;
grant execute on function public.campaign_summary, public.save_campaign_budget, public.running_budget, public.preview_running_budget,
  public.change_running_budget, public.save_campaign_content, public.accept_opportunity, public.visit_link, public.review_clicks,
  public.placement_clicks, public.campaign_results, public.campaign_posts to authenticated;
grant execute on function public.visit_link to anon;
