-- Email for every important step. See docs/decisions/0018.
--
-- Anything that tells a person something in the app also lands in private.emails. A job on Netlify, which
-- holds the Resend key, collects what is waiting every five minutes. The database never sees that key, and
-- the job can do nothing here except collect emails and say what became of them.

alter table public.profiles
  add column email_opportunities boolean not null default true,
  add column email_updates boolean not null default true;

insert into public.platform_settings (key, value, description, is_public, minimum, maximum) values
  ('email_daily_limit', '80', 'Most emails the app sends in a day. Resend''s free plan stops at 100, and sign-up codes need the rest.', false, 1, 100000);

create table private.emails (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  email_type text not null,
  title text not null,
  body text,
  link_path text,
  email_status text not null default 'waiting' check (email_status in ('waiting', 'sending', 'sent', 'skipped', 'failed')),
  attempts integer not null default 0,
  next_try_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  provider_id text,
  last_error text,
  created_at timestamptz not null default now()
);
create index emails_waiting on private.emails(next_try_at) where email_status in ('waiting', 'sending');
create index emails_person on private.emails(user_id, email_type, title);
create index emails_sent on private.emails(sent_at) where email_status = 'sent';

-- The link that stops emails works without signing in, so it holds a random token instead of an address.
create table private.email_tokens (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  token uuid not null unique default gen_random_uuid()
);
create table private.email_job (
  only_one boolean primary key default true check (only_one),
  last_seen_at timestamptz not null,
  problem text
);
-- One reminder of each kind for each post.
create table private.reminders (
  placement_id uuid not null references public.placements(id) on delete cascade,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (placement_id, kind)
);
alter table private.emails enable row level security;
alter table private.email_tokens enable row level security;
alter table private.email_job enable row level security;
alter table private.reminders enable row level security;
revoke all on private.emails, private.email_tokens, private.email_job, private.reminders from public, anon, authenticated;

-- Lower goes first. When the day's limit is near, money and security still get through.
create function private.email_rank(p_type text)
returns integer
language sql immutable set search_path = ''
as $$
  select case p_type when 'security' then 1 when 'account' then 1 when 'withdrawal' then 2 when 'payment' then 2
    when 'verification' then 3 when 'dispute' then 3 when 'opportunity' then 9 else 5 end;
$$;

-- An email must never stop the thing it is about, so a fault here is a warning and not an error.
create function private.queue_email(p_user uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_from timestamptz := now();
begin
  if p_type = 'review' then
    -- Staff get one email an hour for each kind of work. One already waiting covers the new item too.
    if exists (select 1 from private.emails where user_id = p_user and email_type = p_type and title = p_title and email_status = 'waiting') then
      return;
    end if;
    select greatest(now(), max(coalesce(sent_at, claimed_at)) + interval '1 hour') into v_from from private.emails
    where user_id = p_user and email_type = p_type and title = p_title and email_status in ('sending', 'sent');
  end if;
  insert into private.emails (user_id, email_type, title, body, link_path, next_try_at)
  values (p_user, p_type, p_title, p_body, p_link, coalesce(v_from, now()));
exception when others then
  raise warning 'An email was not queued: %', sqlerrm;
end;
$$;

create function private.email_notification()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.queue_email(new.user_id, new.notification_type, new.title, new.body, new.link_path);
  return null;
end;
$$;
create trigger email_notification after insert on public.notifications
for each row execute function private.email_notification();

-- Steps that had no message ------------------------------------------------------------------------
-- Receipts for something the person just did go by email only. The app already shows it to them.

create function private.lagos_time(p_at timestamptz)
returns text
language sql stable set search_path = ''
as $$ select to_char(p_at at time zone 'Africa/Lagos', 'FMDy FMDD FMMon, FMHH12:MI AM'); $$;

create function private.email_business(p_organization uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$
  select private.queue_email(user_id, p_type, p_title, p_body, p_link)
  from public.organization_members where organization_id = p_organization and membership_status = 'active';
$$;

create function private.welcome()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'publishers' then
    perform private.queue_email(new.user_id, 'welcome', 'Welcome to Private Network',
      'Add your details, tell us about your contacts, then send your profile for review. Once we verify you, you can accept campaigns.', '/publisher');
  else
    perform private.email_business(new.organization_id, 'welcome', 'Welcome to Private Network',
      'We are checking ' || new.business_name || ' now and will email you when it is done. You can start writing your first campaign while you wait.', '/advertiser');
  end if;
  return null;
end;
$$;
create trigger welcome after insert on public.publishers for each row execute function private.welcome();
create trigger welcome after insert on public.advertisers for each row execute function private.welcome();

create function private.tell_reviewers()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text;
begin
  if new.organization_id is null then
    select full_name into v_name from public.profiles where id = new.user_id;
    perform private.notify_staff('publishers.verify', 'review', 'A person to verify', v_name, '/admin/cases/' || new.id);
  else
    select business_name into v_name from public.advertisers where organization_id = new.organization_id;
    perform private.notify_staff('advertisers.verify', 'review', 'A business to verify', v_name, '/admin/cases/' || new.id);
  end if;
  return null;
end;
$$;
create trigger tell_reviewers after insert on public.verification_cases
for each row execute function private.tell_reviewers();

create function private.campaign_moved()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from public.advertisers where id = new.advertiser_id;
  if new.campaign_status = 'pending_review' then
    perform private.email_business(v_org, 'campaign', 'We are reviewing your campaign',
      new.name || ' is with our team. Its budget is set aside, and comes back to your balance if we do not approve it.', '/advertiser/campaigns/' || new.id);
    perform private.notify_staff('campaigns.review', 'review', 'A campaign to review', new.name, '/admin/campaigns/' || new.id);
  else
    perform private.email_business(v_org, 'campaign', 'Your campaign was cancelled',
      new.name || ' is closed to new people. Money not held for posts already accepted is back in your balance.', '/advertiser/campaigns/' || new.id);
  end if;
  return null;
end;
$$;
create trigger campaign_moved after update of campaign_status on public.campaigns for each row
when (old.campaign_status is distinct from new.campaign_status and new.campaign_status in ('pending_review', 'cancelled'))
execute function private.campaign_moved();

create function private.placement_moved()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := (select name from public.campaigns where id = new.campaign_id);
begin
  if new.placement_status = 'ready_to_publish' then
    perform private.queue_email((select user_id from public.publishers where id = new.publisher_id), 'placement', 'You accepted ' || v_name,
      'Put it on your WhatsApp Status before ' || private.lagos_time(new.evidence_due_at - private.minimum_live())
      || '. You earn ' || private.naira(new.agreed_reward) || ' once we approve your post.', '/publisher/posts/' || new.id);
  else
    perform private.notify_staff('placements.review', 'review', 'A post to check', v_name, '/admin/placements/' || new.id);
  end if;
  return null;
end;
$$;
create trigger placement_moved after update of placement_status on public.placements for each row
when (old.placement_status is distinct from new.placement_status and new.placement_status in ('ready_to_publish', 'submitted'))
execute function private.placement_moved();

create function private.dispute_opened()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.notify_staff('disputes.manage', 'review', 'A dispute to settle', left(new.description, 300), '/admin/placements/' || new.placement_id);
  return null;
end;
$$;
create trigger dispute_opened after insert on public.disputes for each row execute function private.dispute_opened();

create function private.withdrawal_asked()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.queue_email((select p.user_id from public.wallets w join public.publishers p on p.id = w.publisher_id where w.id = new.publisher_wallet_id),
    'withdrawal', 'We have your withdrawal request', private.naira(new.amount)
    || ' is waiting to be paid to your bank. We will email you when it is sent. If you did not ask for this, change your password and contact us.', '/publisher/earnings');
  return null;
end;
$$;
create trigger withdrawal_asked after insert on public.withdrawal_requests for each row execute function private.withdrawal_asked();

-- The reason staff give is for the record, so it stays out of the email.
create function private.account_moved()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_table_name = 'profiles' then
    perform private.queue_email(new.id, 'account',
      case new.account_status when 'active' then 'Your account is open again' else 'Your account is suspended' end,
      case new.account_status when 'active' then 'You can sign in and carry on.' else 'You cannot use Private Network for now. Contact us if you think this is a mistake.' end, '/');
  else
    perform private.email_business(new.id, 'account',
      case new.organization_status when 'active' then 'Your business account is open again' else 'Your business account is suspended' end,
      case new.organization_status when 'active' then 'You can run campaigns again.' else 'You cannot run campaigns for now. Contact us if you think this is a mistake.' end, '/advertiser');
  end if;
  return null;
end;
$$;
create trigger account_moved after update of account_status on public.profiles for each row
when (old.account_status is distinct from new.account_status) execute function private.account_moved();
create trigger account_moved after update of organization_status on public.organizations for each row
when (old.organization_status is distinct from new.organization_status) execute function private.account_moved();

create function private.password_changed()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.queue_email(new.id, 'security', 'Your password was changed', 'If this was not you, choose a new password now and contact us.', '/forgot');
  return null;
end;
$$;
create trigger password_changed after update of encrypted_password on auth.users for each row
when (old.encrypted_password <> '' and old.encrypted_password is distinct from new.encrypted_password)
execute function private.password_changed();

-- Reminders ----------------------------------------------------------------------------------------

create function private.send_reminders()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row record;
  v_live interval := private.minimum_live();
begin
  for v_row in
    select * from (
      select p.id, c.name, p.evidence_due_at, case
        when p.placement_status = 'ready_to_publish' and now() between p.evidence_due_at - v_live - interval '6 hours' and p.evidence_due_at - v_live then 'post_soon'
        when p.placement_status = 'awaiting_evidence' and now() between p.evidence_due_at - interval '3 hours' and p.evidence_due_at then 'proof_last'
        when p.placement_status = 'awaiting_evidence' and now() between p.published_at + v_live and p.published_at + interval '24 hours' then 'proof_open'
      end as kind
      from public.placements p join public.campaigns c on c.id = p.campaign_id
      where p.placement_status in ('ready_to_publish', 'awaiting_evidence')) due
    where kind is not null and not exists (select 1 from private.reminders r where r.placement_id = due.id and r.kind = due.kind)
  loop
    insert into private.reminders (placement_id, kind) values (v_row.id, v_row.kind) on conflict do nothing;
    continue when not found;
    perform private.tell_publisher(v_row.id,
      case v_row.kind when 'post_soon' then 'Post soon to keep your place' when 'proof_last' then 'Last chance to send your screenshot' else 'Take your screenshot now' end,
      case v_row.kind
        when 'post_soon' then 'Put ' || v_row.name || ' on your WhatsApp Status before ' || private.lagos_time(v_row.evidence_due_at - v_live) || ', or your place goes to someone else.'
        when 'proof_last' then 'Send the screenshot for ' || v_row.name || ' before ' || private.lagos_time(v_row.evidence_due_at) || ', or you will not be paid for it.'
        else 'Your post for ' || v_row.name || ' has been up long enough. Take the screenshot before the Status disappears, then send it to get paid.' end);
  end loop;
end;
$$;
select cron.schedule('send-reminders', '*/10 * * * *', 'select private.send_reminders()');

-- The sender ---------------------------------------------------------------------------------------
-- It proves itself with the same key as the daily backup. Both run in the same place.

create function public.claim_emails(p_key text, p_most integer)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  v_limit integer := (private.setting('email_daily_limit'))::integer;
  v_day timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'; -- Resend counts days in UTC.
  v_sent integer;
  v_sent_optional integer;
  v_ids uuid[];
  v_more uuid[];
begin
  perform private.require_backup_key(p_key);
  insert into private.email_job (last_seen_at) values (now()) on conflict (only_one) do update set last_seen_at = now();
  delete from private.emails where created_at < now() - interval '90 days' and email_status in ('sent', 'skipped', 'failed');

  -- Old news helps nobody, and people who opted out or cannot use the app hear only about their account.
  update private.emails e set email_status = 'skipped'
  from public.profiles p
  where p.id = e.user_id and e.email_status = 'waiting' and (
    e.created_at < now() - case e.email_type when 'opportunity' then interval '1 day' else interval '3 days' end
    or (e.email_type = 'opportunity' and not p.email_opportunities)
    or (e.email_type in ('campaign', 'placement') and not p.email_updates)
    or (e.email_type not in ('account', 'security') and p.account_status <> 'active'));

  select count(*), count(*) filter (where email_type = 'opportunity') into v_sent, v_sent_optional
  from private.emails where email_status = 'sent' and sent_at >= v_day;

  select coalesce(array_agg(id), '{}') into v_ids from (
    select id from private.emails
    where email_type <> 'opportunity' and next_try_at <= now()
      and (email_status = 'waiting' or (email_status = 'sending' and claimed_at < now() - interval '10 minutes'))
    order by private.email_rank(email_type), created_at
    limit greatest(0, least(p_most, v_limit - v_sent)) for update skip locked) x;
  -- New campaigns may use half the day's emails at most.
  select coalesce(array_agg(id), '{}') into v_more from (
    select id from private.emails
    where email_type = 'opportunity' and next_try_at <= now()
      and (email_status = 'waiting' or (email_status = 'sending' and claimed_at < now() - interval '10 minutes'))
    order by created_at
    limit greatest(0, least(p_most - cardinality(v_ids), v_limit - v_sent - cardinality(v_ids), v_limit / 2 - v_sent_optional)) for update skip locked) x;
  v_ids := v_ids || v_more;

  update private.emails set email_status = 'sending', claimed_at = now(), attempts = attempts + 1 where id = any (v_ids);
  insert into private.email_tokens (user_id) select distinct user_id from private.emails where id = any (v_ids) on conflict do nothing;

  return (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'to', u.email, 'name', p.full_name, 'type', e.email_type,
      'title', e.title, 'body', e.body, 'link', e.link_path, 'token', t.token)
      order by private.email_rank(e.email_type), e.created_at), '[]')
    from private.emails e join auth.users u on u.id = e.user_id join public.profiles p on p.id = e.user_id join private.email_tokens t on t.user_id = e.user_id
    where e.id = any (v_ids));
end;
$$;

-- sent: Resend took it. refused: this email can never go. later: nothing wrong with it, try again.
create function public.finish_emails(p_key text, p_results jsonb, p_problem text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_backup_key(p_key);
  insert into private.email_job (last_seen_at, problem) values (now(), left(p_problem, 300))
  on conflict (only_one) do update set last_seen_at = now(), problem = excluded.problem;
  update private.emails e set
    email_status = case when r.outcome = 'sent' then 'sent' when r.outcome = 'later' then 'waiting' else 'failed' end,
    sent_at = case when r.outcome = 'sent' then now() end,
    provider_id = r.detail,
    -- Waiting for a limit or a missing key is not the email's fault. After three days it is dropped as old news.
    next_try_at = case when r.outcome = 'later' then now() + least(e.attempts, 12) * interval '5 minutes' else e.next_try_at end,
    last_error = case when r.outcome <> 'sent' then left(r.error, 300) end
  from jsonb_to_recordset(p_results) as r(id uuid, outcome text, detail text, error text)
  where e.id = r.id and e.email_status = 'sending';
end;
$$;

-- For people ---------------------------------------------------------------------------------------

create function public.save_email_choices(p_opportunities boolean, p_updates boolean)
returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set email_opportunities = coalesce(p_opportunities, false), email_updates = coalesce(p_updates, false)
  where id = private.require_active_user();
$$;

-- From the link in an email, without signing in. It can only stop emails, never start them or show anything.
create function public.stop_emails(p_token uuid, p_kind text)
returns void
language sql security definer set search_path = ''
as $$
  update public.profiles set
    email_opportunities = email_opportunities and p_kind is distinct from 'opportunities',
    email_updates = email_updates and p_kind is distinct from 'updates'
  where id = (select user_id from private.email_tokens where token = p_token);
$$;

-- For administrators -------------------------------------------------------------------------------

create function public.email_health()
returns table (last_seen_at timestamptz, problem text, sent_today bigint, waiting bigint, failed bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('settings.manage');
  return query select
    (select j.last_seen_at from private.email_job j), (select j.problem from private.email_job j),
    count(*) filter (where e.email_status = 'sent' and e.sent_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'),
    count(*) filter (where e.email_status in ('waiting', 'sending')),
    count(*) filter (where e.email_status = 'failed' and e.created_at > now() - interval '7 days')
  from private.emails e;
end;
$$;

create function public.send_test_email()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('settings.manage');
begin
  if exists (select 1 from private.emails where user_id = v_user and email_type = 'account' and title = 'Emails are working'
             and email_status in ('waiting', 'sending')) then
    raise exception 'A test is already on its way.';
  end if;
  perform private.queue_email(v_user, 'account', 'Emails are working', 'This is the test you asked for from Settings.', '/admin/settings');
end;
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function private.email_rank, private.queue_email, private.email_notification, private.lagos_time, private.email_business,
  private.welcome, private.tell_reviewers, private.campaign_moved, private.placement_moved, private.dispute_opened, private.withdrawal_asked,
  private.account_moved, private.password_changed, private.send_reminders from authenticated;
revoke execute on function public.claim_emails, public.finish_emails, public.save_email_choices, public.stop_emails, public.email_health,
  public.send_test_email from public, anon, authenticated;
grant execute on function public.claim_emails, public.finish_emails, public.stop_emails to anon;
grant execute on function public.stop_emails, public.save_email_choices, public.email_health, public.send_test_email to authenticated;
