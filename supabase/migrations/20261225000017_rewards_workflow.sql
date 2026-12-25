-- Posting, proof, review, rewards and expiry.

alter table public.placements
  add column can_resubmit boolean not null default false,
  add column review_note text;
alter table public.placement_evidence rename column content_sha256 to content_fingerprint;
create unique index one_use_per_upload on public.placement_evidence(evidence_storage_path);
create index idx_evidence_fingerprint on public.placement_evidence(content_fingerprint);
create index idx_placements_review_queue on public.placements(updated_at) where placement_status = 'submitted';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('evidence', 'evidence', false, 8388608, array['image/jpeg', 'image/png', 'image/webp']);

create function private.owns_evidence_folder(p_folder text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.publishers p join public.profiles pr on pr.id = p.user_id and pr.account_status = 'active'
    where p.id::text = p_folder and p.user_id = (select auth.uid()));
$$;
create policy "Publishers add proof" on storage.objects for insert to authenticated
with check (bucket_id = 'evidence' and private.owns_evidence_folder((storage.foldername(name))[1]));
create policy "Publishers and reviewers see proof" on storage.objects for select to authenticated
using (bucket_id = 'evidence' and (
  private.owns_evidence_folder((storage.foldername(name))[1]) or (select private.has_permission('placements.read'))));

create function private.minimum_live()
returns interval
language sql stable security definer set search_path = ''
as $$ select make_interval(hours => (private.setting('evidence_minimum_hours_live'))::integer); $$;

create function private.naira(p_amount numeric)
returns text language sql immutable set search_path = ''
as $$ select '₦' || to_char(p_amount, case when p_amount = trunc(p_amount) then 'FM999,999,999,990' else 'FM999,999,999,990.00' end); $$;

create function private.tell_publisher(p_placement_id uuid, p_title text, p_body text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select p.user_id, 'placement', p_title, p_body, '/publisher/posts/' || pl.id
  from public.placements pl join public.publishers p on p.id = pl.publisher_id where pl.id = p_placement_id;
$$;

-- The person says they posted. The proof has to show it was up long enough, so posting has to
-- happen early enough to leave room for that before the deadline.
create function public.mark_posted(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_own_placement(p_placement_id);
begin
  if v_row.placement_status = 'awaiting_evidence' then return; end if;
  if v_row.placement_status <> 'ready_to_publish' or now() > v_row.evidence_due_at - private.minimum_live() then
    raise exception 'The time to post this has passed.';
  end if;
  update public.placements set published_at = now() where id = p_placement_id;
  perform private.set_placement_status(p_placement_id, 'awaiting_evidence');
end;
$$;

create function public.submit_evidence(p_placement_id uuid, p_storage_path text, p_views integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_own_placement(p_placement_id);
  v_file storage.objects;
  v_duplicate boolean;
begin
  if v_row.placement_status = 'submitted' then return; end if;
  if not (v_row.placement_status = 'awaiting_evidence' or (v_row.placement_status = 'rejected' and v_row.can_resubmit)) then
    raise exception 'This post does not need proof now.';
  end if;
  if now() > v_row.evidence_due_at then
    raise exception 'The time to send proof has passed.';
  end if;
  if now() < v_row.published_at + private.minimum_live() then
    raise exception 'Wait until your post has been up for % hours, then take the screenshot.', extract(epoch from private.minimum_live())::integer / 3600;
  end if;
  if p_views < 0 or p_views > 1000000 then
    raise exception 'Enter the number of views your Status shows.';
  end if;
  select * into v_file from storage.objects where bucket_id = 'evidence' and name = p_storage_path;
  if v_file.id is null or (storage.foldername(p_storage_path))[1] <> v_row.publisher_id::text then
    raise exception 'The screenshot did not upload. Choose it again.';
  end if;
  if exists (select 1 from public.placement_evidence where evidence_storage_path = p_storage_path) then
    raise exception 'You already sent this one. Take a new screenshot.';
  end if;
  -- The fingerprint comes from storage. A match is a warning for the reviewer, not a verdict.
  v_duplicate := exists (select 1 from public.placement_evidence where content_fingerprint = v_file.metadata ->> 'eTag');
  insert into public.placement_evidence (placement_id, evidence_type, evidence_storage_path, content_fingerprint, metadata)
  values (p_placement_id, 'screenshot', p_storage_path, v_file.metadata ->> 'eTag',
          jsonb_strip_nulls(jsonb_build_object('reported_views', p_views, 'seen_before', v_duplicate)));
  update public.placements set can_resubmit = false where id = p_placement_id;
  perform private.set_placement_status(p_placement_id, 'submitted');
end;
$$;

-- Pays one approved placement, once. The obligation is unique per placement and the ledger key repeats safely.
create function private.credit_reward(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements;
  v_wallet uuid;
  v_obligation uuid;
  v_ledger uuid;
begin
  select * into strict v_row from public.placements where id = p_placement_id for update;
  perform private.set_placement_status(p_placement_id, 'approved');
  v_wallet := private.ensure_wallet(null, v_row.publisher_id, v_row.currency);
  insert into public.reward_obligations (placement_id, publisher_wallet_id, reward_amount, currency, obligation_status, approved_at)
  values (p_placement_id, v_wallet, v_row.agreed_reward, v_row.currency, 'approved', now())
  returning id into v_obligation;
  perform private.set_placement_status(p_placement_id, 'reward_pending');

  v_ledger := private.post_transaction(
    'reward:' || v_obligation, 'placement_reward', 'Reward for an approved post', 'reward_obligation', v_obligation,
    jsonb_build_array(
      jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = v_row.campaign_id),
                         'side', 'debit', 'amount', v_row.agreed_reward + v_row.platform_fee),
      jsonb_build_object('account', (select id from public.financial_accounts where wallet_id = v_wallet),
                         'side', 'credit', 'amount', v_row.agreed_reward))
    || case when v_row.platform_fee > 0 then jsonb_build_array(
      jsonb_build_object('account', private.system_account('platform_revenue', v_row.currency),
                         'side', 'credit', 'amount', v_row.platform_fee)) else '[]'::jsonb end);
  update public.reward_obligations set obligation_status = 'credited', credited_at = now(), ledger_transaction_id = v_ledger where id = v_obligation;
  if v_row.platform_fee > 0 then
    insert into public.platform_revenue (campaign_id, placement_id, amount, currency, revenue_type, ledger_transaction_id)
    values (v_row.campaign_id, p_placement_id, v_row.platform_fee, v_row.currency, 'placement_fee', v_ledger);
  end if;
  update public.campaign_budgets set
    reserved_amount = reserved_amount - v_row.agreed_reward - v_row.platform_fee,
    spent_amount = spent_amount + v_row.agreed_reward + v_row.platform_fee
  where campaign_id = v_row.campaign_id;
  perform private.set_placement_status(p_placement_id, 'reward_credited');
  perform private.set_placement_status(p_placement_id, 'completed');
  perform private.emit('reward.credited', 'reward_obligation', v_obligation,
    jsonb_build_object('amount', v_row.agreed_reward, 'currency', v_row.currency));
end;
$$;

create function private.lock_placement(p_placement_id uuid)
returns public.placements
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements;
begin
  perform 1 from public.campaigns where id = (select campaign_id from public.placements where id = p_placement_id) for update;
  select * into v_row from public.placements where id = p_placement_id for update;
  return v_row;
end;
$$;

create function private.require_not_own_placement(p_user uuid, p_placement public.placements)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.publishers where id = p_placement.publisher_id and user_id = p_user)
     or exists (select 1 from public.campaigns c join public.advertisers a on a.id = c.advertiser_id
                join public.organization_members m on m.organization_id = a.organization_id
                where c.id = p_placement.campaign_id and m.user_id = p_user) then
    raise exception 'You cannot decide on your own post or campaign.';
  end if;
end;
$$;

-- p_decision: approved pays; revision_requested allows another screenshot; rejected is final.
create function public.review_placement(p_placement_id uuid, p_decision public.review_decision, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('placements.review');
  v_row public.placements := private.lock_placement(p_placement_id);
  v_note text := nullif(left(btrim(p_note), 500), '');
begin
  if v_row.id is null or v_row.placement_status <> 'submitted' then
    raise exception 'This post is not waiting for review.';
  end if;
  perform private.require_not_own_placement(v_user, v_row);
  if p_decision is null or (p_decision <> 'approved' and v_note is null) then
    raise exception 'Give a reason so they know what went wrong.';
  end if;
  if p_decision = 'revision_requested' and (
    select count(*) from public.placement_reviews where placement_id = p_placement_id and decision = 'revision_requested'
  ) >= (private.setting('evidence_resubmissions'))::integer then
    raise exception 'They have already had another try. Approve or reject it.';
  end if;
  if p_decision = 'approved' and exists (
    select 1 from public.publishers p join public.profiles pr on pr.id = p.user_id
    where p.id = v_row.publisher_id and pr.account_status <> 'active'
  ) then
    raise exception 'This person is suspended. Settle that first.';
  end if;

  insert into public.placement_reviews (placement_id, reviewer_user_id, decision, review_notes)
  values (p_placement_id, v_user, p_decision, v_note);
  perform private.set_placement_status(p_placement_id, 'under_verification');
  update public.placements set review_note = v_note, can_resubmit = p_decision = 'revision_requested',
    evidence_due_at = case when p_decision = 'revision_requested'
      then now() + make_interval(hours => (private.setting('evidence_deadline_hours'))::integer) else evidence_due_at end
  where id = p_placement_id;

  if p_decision = 'approved' then
    perform private.credit_reward(p_placement_id);
    perform private.tell_publisher(p_placement_id, 'You earned ' || private.naira(v_row.agreed_reward), 'Your post was approved.');
  else
    perform private.set_placement_status(p_placement_id, 'rejected', v_note);
    if p_decision = 'rejected' then
      perform private.free_place(p_placement_id);
    end if;
    perform private.tell_publisher(p_placement_id,
      case when p_decision = 'rejected' then 'Your post was not approved' else 'Send a new screenshot' end, v_note);
  end if;
end;
$$;

-- Frees places held by people who did not post, or did not send proof, in time.
create function private.advance_placements()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_row public.placements;
begin
  for v_id in
    select id from public.placements
    where (placement_status = 'ready_to_publish' and now() > evidence_due_at - private.minimum_live())
       or (placement_status = 'awaiting_evidence' and now() > evidence_due_at)
       or (placement_status = 'rejected' and can_resubmit and now() > evidence_due_at)
    order by campaign_id, id
  loop
    v_row := private.lock_placement(v_id);
    -- Look again now that it is locked: proof may have just arrived.
    if (v_row.placement_status = 'ready_to_publish' and now() > v_row.evidence_due_at - private.minimum_live())
       or ((v_row.placement_status = 'awaiting_evidence' or (v_row.placement_status = 'rejected' and v_row.can_resubmit))
           and now() > v_row.evidence_due_at) then
      update public.placements set can_resubmit = false where id = v_id;
      perform private.set_placement_status(v_id, 'expired');
      perform private.free_place(v_id);
      perform private.tell_publisher(v_id, 'A post ran out of time', 'Its place went back to the campaign.');
    end if;
  end loop;
end;
$$;
select cron.schedule('advance-placements', '*/10 * * * *', 'select private.advance_placements()');

create function public.publisher_earnings()
returns table (available numeric, waiting numeric, lifetime numeric)
language sql stable security definer set search_path = ''
as $$
  select
    coalesce((select sum(private.account_balance(f.id)) from public.wallets w
              join public.financial_accounts f on f.wallet_id = w.id where w.publisher_id = p.id), 0),
    coalesce((select sum(agreed_reward) from public.placements where publisher_id = p.id
              and (placement_status in ('awaiting_evidence', 'submitted', 'under_verification') or can_resubmit)), 0),
    coalesce((select sum(r.reward_amount) from public.reward_obligations r join public.wallets w on w.id = r.publisher_wallet_id
              where w.publisher_id = p.id and r.obligation_status = 'credited'), 0)
  from public.publishers p where p.user_id = (select auth.uid());
$$;

grant select on public.placement_evidence, public.reward_obligations to authenticated;
create policy "Own proof" on public.placement_evidence for select to authenticated using (private.can_read_placement(placement_id));
create policy "Own rewards" on public.reward_obligations for select to authenticated using (private.can_read_wallet(publisher_wallet_id));

revoke execute on all functions in schema private from public, anon;
grant execute on function private.owns_evidence_folder to authenticated;
grant execute on function public.mark_posted, public.submit_evidence, public.review_placement, public.publisher_earnings to authenticated;
