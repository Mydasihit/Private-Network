-- Advertisers top up a prepaid balance. Publishers see figures, not a wallet, and are paid by hand.
-- Mark's decision of 2026-12-25. See docs/decisions/0010. The ledger underneath is unchanged.

-- Payment modes -----------------------------------------------------------------------------

update public.platform_settings
set description = 'off, sandbox (the same steps with pretend money) or live (real money). Changed by SQL only.'
where key = 'payment_mode';
update public.permissions set description = 'Confirm top-ups, pay withdrawals, record refunds and bank balances' where name = 'withdrawals.manage';

create function private.payment_mode()
returns text
language sql stable security definer set search_path = ''
as $$ select private.setting('payment_mode') #>> '{}'; $$;

-- Real and pretend money must never share a ledger.
create function private.guard_payment_mode()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_new text := new.value #>> '{}';
begin
  if v_new is null or v_new not in ('off', 'sandbox', 'live') then
    raise exception 'Unknown payment mode %', v_new using errcode = 'check_violation';
  end if;
  if v_new = 'live' and exists (select 1 from public.funding_transactions where payment_provider <> 'bank_transfer') then
    raise exception 'This database holds test money, so it cannot go live. Start with a new one.' using errcode = 'check_violation';
  end if;
  if v_new = 'sandbox' and exists (select 1 from public.funding_transactions where payment_provider = 'bank_transfer') then
    raise exception 'This database holds real money, so it cannot take test payments.' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
create trigger guard_payment_mode before insert or update on public.platform_settings
for each row when (new.key = 'payment_mode') execute function private.guard_payment_mode();

create function private.require_payments_open()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if coalesce(private.payment_mode(), 'off') = 'off' then
    raise exception 'Payments are not open yet.';
  end if;
end;
$$;

create function private.notify_staff(p_permission text, p_type text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select distinct pr.id, p_type, p_title, p_body, p_link
  from public.profiles pr
  join public.user_roles ur on ur.user_id = pr.id
  join public.role_permissions rp on rp.role_id = ur.role_id
  join public.permissions p on p.id = rp.permission_id
  where p.name = p_permission and pr.account_status = 'active';
$$;

-- Our bank account ---------------------------------------------------------------------------
-- Businesses pay into this. Changing it could send their money elsewhere, so only an administrator
-- can, it is recorded, and everyone who handles money is told.

insert into public.platform_settings (key, value, description, is_public) values
  ('receiving_bank', 'null', 'The bank account businesses pay into.', false);

create function public.set_receiving_bank(p_bank text, p_number text, p_account_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := private.setting('receiving_bank');
  v_new jsonb;
begin
  perform private.require_permission('settings.manage');
  if p_number is null or p_number !~ '^\d{10}$' then
    raise exception 'Enter the 10-digit account number.';
  end if;
  if length(btrim(coalesce(p_bank, ''))) not between 2 and 80 or length(btrim(coalesce(p_account_name, ''))) not between 2 and 120 then
    raise exception 'Enter the bank and the name on the account.';
  end if;
  v_new := jsonb_build_object('bank', btrim(p_bank), 'number', p_number, 'name', btrim(p_account_name));
  if v_new = v_old then return; end if;
  update public.platform_settings set value = v_new, updated_at = now() where key = 'receiving_bank';
  perform private.audit('setting.changed', 'platform_setting', null, jsonb_build_object('key', 'receiving_bank', 'from', v_old, 'to', v_new));
  perform private.notify_staff('withdrawals.manage', 'security', 'The account businesses pay into was changed',
    btrim(p_bank) || ', ' || p_number || ', ' || btrim(p_account_name) || '. If you did not expect this, stop and check.', '/admin/money');
end;
$$;

-- Top-ups by bank transfer --------------------------------------------------------------------
-- pending without sent_at: they have the bank details. pending with sent_at: they say they paid.
-- succeeded: staff saw the money in the bank. Only that credits the balance.

alter table public.funding_transactions
  drop constraint funding_transactions_transaction_status_check,
  add check (transaction_status in ('pending', 'succeeded', 'failed', 'cancelled')),
  add column requested_amount numeric(20,2),
  add column sent_at timestamptz,
  add column bank_reference text unique,
  add column decided_by uuid references public.profiles(id) on delete restrict,
  add column decision_note text;
update public.funding_transactions set requested_amount = amount;
alter table public.funding_transactions alter column requested_amount set not null;
create index idx_funding_waiting on public.funding_transactions(sent_at) where transaction_status = 'pending' and sent_at is not null;

-- Short enough to type into a bank app. No letters or digits that look alike.
create function private.short_code(p_length integer)
returns text
language sql volatile security definer set search_path = ''
as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + get_byte(b, i) % 31, 1), '')
  from (select extensions.gen_random_bytes(p_length) b) x, generate_series(0, p_length - 1) i;
$$;

create or replace function public.start_funding(p_advertiser_id uuid, p_amount numeric, p_key uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_business_manager(p_advertiser_id);
  v_min numeric := (private.setting('funding_minimum'))::numeric;
  v_max numeric := (private.setting('funding_maximum'))::numeric;
  v_wallet uuid;
  v_row public.funding_transactions;
begin
  perform private.require_payments_open();
  if jsonb_typeof(private.setting('receiving_bank')) is distinct from 'object' then
    raise exception 'Payments are not open yet.';
  end if;
  if not exists (select 1 from public.advertisers where id = p_advertiser_id and verification_status = 'verified') then
    raise exception 'We need to verify your business before you can add money.';
  end if;
  -- "not between" also refuses NaN, which sorts above every number.
  if p_amount is null or p_amount not between v_min and v_max or p_amount <> round(p_amount, 2) then
    raise exception 'Enter an amount from ₦% to ₦%.', to_char(v_min, 'FM999,999,999'), to_char(v_max, 'FM999,999,999');
  end if;
  v_wallet := private.ensure_wallet(p_advertiser_id, null);
  if (select count(*) from public.funding_transactions where advertiser_wallet_id = v_wallet and transaction_status = 'pending' and idempotency_key <> p_key) >= 5 then
    raise exception 'You have 5 top-ups open already. Finish or cancel one first.';
  end if;
  insert into public.funding_transactions
    (advertiser_wallet_id, amount, requested_amount, currency, payment_provider, provider_reference, requested_by, idempotency_key)
  values (v_wallet, p_amount, p_amount, 'NGN', case private.payment_mode() when 'live' then 'bank_transfer' else 'sandbox' end,
    'PN-' || private.short_code(8), v_user, p_key)
  on conflict (idempotency_key) do nothing;
  select * into strict v_row from public.funding_transactions where idempotency_key = p_key;
  if v_row.advertiser_wallet_id <> v_wallet or v_row.requested_amount <> p_amount then
    raise exception 'This payment was already started. Go back and try again.';
  end if;
  return v_row.id;
end;
$$;

-- Where to pay. Only for someone paying, so our account number is not on show to everyone.
create function public.top_up_bank(p_funding_id uuid)
returns table (bank_name text, account_number text, account_name text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_bank jsonb := private.setting('receiving_bank');
begin
  perform private.require_business_manager((select w.advertiser_id from public.funding_transactions f
    join public.wallets w on w.id = f.advertiser_wallet_id where f.id = p_funding_id and f.transaction_status = 'pending'));
  return query select v_bank ->> 'bank', v_bank ->> 'number', v_bank ->> 'name' where jsonb_typeof(v_bank) = 'object';
end;
$$;

create function private.lock_own_funding(p_funding_id uuid)
returns public.funding_transactions
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.funding_transactions;
begin
  select * into v_row from public.funding_transactions where id = p_funding_id for update;
  perform private.require_business_manager((select advertiser_id from public.wallets where id = v_row.advertiser_wallet_id));
  return v_row;
end;
$$;

-- They say they paid. This tells our team and moves no money.
create function public.mark_funding_sent(p_funding_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.funding_transactions := private.lock_own_funding(p_funding_id);
begin
  if v_row.sent_at is not null then return; end if;
  if v_row.transaction_status <> 'pending' then
    raise exception 'This top-up is closed. Start a new one.';
  end if;
  update public.funding_transactions set sent_at = now() where id = v_row.id;
  perform private.notify_staff('withdrawals.manage', 'payment', 'Top-up to confirm: ' || private.naira(v_row.amount),
    (select a.business_name from public.wallets w join public.advertisers a on a.id = w.advertiser_id where w.id = v_row.advertiser_wallet_id)
      || ' says they paid. Look for ' || v_row.provider_reference || ' in the bank.', '/admin/topups/' || v_row.id);
end;
$$;

create function public.cancel_funding(p_funding_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.funding_transactions := private.lock_own_funding(p_funding_id);
begin
  if v_row.transaction_status = 'cancelled' then return; end if;
  if v_row.transaction_status <> 'pending' or v_row.sent_at is not null then
    raise exception 'You told us this was paid, so our team has to close it.';
  end if;
  update public.funding_transactions set transaction_status = 'cancelled' where id = v_row.id;
end;
$$;

-- Staff saw the money in our bank account. The balance gets what arrived, not what was asked for.
create function public.confirm_funding(p_funding_id uuid, p_received numeric, p_bank_reference text, p_note text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_reference text := upper(regexp_replace(coalesce(p_bank_reference, ''), '\s', '', 'g'));
  v_note text := nullif(left(btrim(p_note), 500), '');
  v_row public.funding_transactions;
  v_ledger uuid;
begin
  select * into v_row from public.funding_transactions where id = p_funding_id for update;
  if v_row.id is null then
    raise exception 'We could not find that top-up.';
  end if;
  if exists (select 1 from public.wallets w join public.advertisers a on a.id = w.advertiser_id
             join public.organization_members m on m.organization_id = a.organization_id
             where w.id = v_row.advertiser_wallet_id and m.user_id = v_user) then
    raise exception 'You cannot confirm a top-up for your own business.';
  end if;
  if length(v_reference) not between 4 and 100 then
    raise exception 'Enter the reference from the bank statement.';
  end if;
  if v_row.transaction_status = 'succeeded' then
    if v_row.bank_reference = v_reference and v_row.amount = p_received then return; end if; -- a second tap
    raise exception 'This top-up is already confirmed.';
  end if;
  if (v_row.payment_provider = 'sandbox') is distinct from (private.payment_mode() = 'sandbox') then
    raise exception 'Payments are not open yet.';
  end if;
  if p_received is null or p_received = 'NaN' or p_received <= 0 or p_received > 1000000000 or p_received <> round(p_received, 2) then
    raise exception 'Enter the amount that arrived.';
  end if;
  if p_received <> v_row.requested_amount and v_note is null then
    raise exception 'They asked to add %. Say why a different amount arrived.', private.naira(v_row.requested_amount);
  end if;
  if exists (select 1 from public.funding_transactions where bank_reference = v_reference) then
    raise exception 'That bank reference is already on another top-up. Check it.';
  end if;
  -- One marked as not received, or cancelled, can still be confirmed: late money is real money.
  v_ledger := private.post_transaction(
    'funding:' || v_row.id, 'advertiser_funding', 'Top-up received', 'funding_transaction', v_row.id,
    jsonb_build_array(
      jsonb_build_object('account', private.system_account('payment_clearing', v_row.currency), 'side', 'debit', 'amount', p_received),
      jsonb_build_object('account', private.wallet_account(v_row.advertiser_wallet_id), 'side', 'credit', 'amount', p_received)));
  update public.funding_transactions
  set transaction_status = 'succeeded', amount = p_received, ledger_transaction_id = v_ledger, confirmed_at = now(),
      bank_reference = v_reference, decided_by = v_user, decision_note = v_note
  where id = v_row.id;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, 'funding.confirmed', 'funding_transaction', v_row.id, coalesce(v_note, v_reference));
  perform private.audit('funding.settled', 'funding_transaction', v_row.id);
  perform private.emit('advertiser.funds.received', 'funding_transaction', v_row.id,
    jsonb_build_object('amount', p_received, 'currency', v_row.currency, 'provider', v_row.payment_provider));
end;
$$;

create function public.reject_funding(p_funding_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_reason text := nullif(left(btrim(p_reason), 500), '');
  v_row public.funding_transactions;
begin
  if v_reason is null then
    raise exception 'Give a reason so they know what went wrong.';
  end if;
  select * into v_row from public.funding_transactions where id = p_funding_id for update;
  if v_row.transaction_status = 'failed' then return; end if;
  if v_row.id is null or v_row.transaction_status <> 'pending' then
    raise exception 'This top-up is not waiting.';
  end if;
  update public.funding_transactions set transaction_status = 'failed', decided_by = v_user, decision_note = v_reason where id = v_row.id;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, 'funding.not_received', 'funding_transaction', v_row.id, v_reason);
end;
$$;

-- The pretend payment page is gone: test mode now follows the same steps as real money.
drop function public.finish_sandbox_payment(uuid, boolean);
drop function private.settle_funding(text, text, numeric, text);

create or replace function private.tell_payer()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.transaction_status = 'cancelled' then return null; end if;
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select m.user_id, 'payment', case new.transaction_status when 'succeeded' then 'Your top-up arrived' else 'We could not find your top-up' end,
    private.naira(new.amount) || case when new.transaction_status = 'succeeded' then ' is in your balance.' else '. ' || coalesce(new.decision_note, '') end, '/advertiser/balance'
  from public.wallets w join public.advertisers a on a.id = w.advertiser_id
  join public.organization_members m on m.organization_id = a.organization_id and m.membership_status = 'active'
  where w.id = new.advertiser_wallet_id;
  return null;
end;
$$;
update public.notifications set link_path = '/advertiser/balance' where link_path = '/advertiser/wallet';

-- Campaigns stop when the budget is used ------------------------------------------------------
-- While every place is taken but some proof is still being checked, nobody new can accept. Once the
-- last one is paid the campaign finishes. If a post is rejected instead, its place opens again.

create function private.finish_if_spent(p_campaign_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.campaigns where id = p_campaign_id and campaign_status in ('active', 'paused'))
     and exists (select 1 from public.campaign_budgets where campaign_id = p_campaign_id and reserved_amount = 0 and spent_amount > 0)
     and private.places_left(p_campaign_id) = 0 then
    perform private.release_unused_budget(p_campaign_id);
    perform private.set_campaign_status(p_campaign_id, 'completed', 'Budget used');
    perform private.tell_business(p_campaign_id, 'Your campaign has used its budget', 'It has stopped. Create a new one to keep going.');
  end if;
end;
$$;

create function private.finish_after_reward()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.finish_if_spent((select campaign_id from public.placements where id = new.placement_id));
  return null;
end;
$$;
-- Deferred, so the review or dispute that paid the reward finishes its own steps first.
create constraint trigger finish_after_reward after update on public.reward_obligations
deferrable initially deferred for each row
when (new.obligation_status = 'credited' and old.obligation_status is distinct from new.obligation_status)
execute function private.finish_after_reward();

-- Two long functions change by one sentence each. This refuses to run if the sentence is not found.
do $do$
declare
  v record;
  v_old text;
begin
  for v in select * from (values
    ('public.submit_campaign(uuid,numeric)', 'Your wallet does not have enough money for this campaign. Add money, then send it.', 'Your balance is too low for this campaign. Top up, then send it.'),
    ('private.advance_campaigns()', 'Any unused budget is back in your wallet.', 'Any unused budget is back in your balance.')) x(fn, was, now_says)
  loop
    v_old := pg_get_functiondef(v.fn::regprocedure);
    if position(v.was in v_old) = 0 then
      raise exception 'Could not find the sentence to change in %', v.fn;
    end if;
    execute replace(v_old, v.was, v.now_says);
  end loop;
end;
$do$;

-- Bank details ------------------------------------------------------------------------------
-- A person now types the transfer into a bank app, so the full number has to be kept. It lives apart
-- from the rest, where no browser query can reach it, and each look is recorded.

create table private.payout_account_numbers (
  payout_account_id uuid primary key references public.payout_accounts(id) on delete restrict,
  account_number text not null check (account_number ~ '^\d{10}$')
);
alter table private.payout_account_numbers enable row level security;
revoke all on private.payout_account_numbers from public, anon, authenticated;

-- Earlier accounts have no full number, so they cannot be paid. Their owners add them again.
update public.payout_accounts set is_active = false;

create or replace function public.save_payout_account(p_bank text, p_number text, p_account_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_name text;
  v_id uuid;
begin
  select full_name into v_name from public.profiles where id = v_pub.user_id;
  if p_number is null or p_number !~ '^\d{10}$' then
    raise exception 'Enter the 10-digit account number.';
  end if;
  if length(btrim(coalesce(p_bank, ''))) < 2 or length(p_bank) > 80 or length(coalesce(p_account_name, '')) > 120 then
    raise exception 'Choose your bank and enter the account name.';
  end if;
  if not coalesce(private.names_match(v_name, p_account_name), false) then
    raise exception 'The account must be in your own name, %.', v_name;
  end if;
  update public.payout_accounts set is_active = false where publisher_id = v_pub.id and is_active;
  insert into public.payout_accounts (publisher_id, payment_provider, provider_recipient_code, bank_name, account_name, account_last4, name_matches_profile)
  values (v_pub.id, 'manual', 'MAN-' || gen_random_uuid(), btrim(p_bank), btrim(p_account_name), right(p_number, 4), true)
  returning id into v_id;
  insert into private.payout_account_numbers (payout_account_id, account_number) values (v_id, p_number);
  perform private.audit('payout_account.changed', 'publisher', v_pub.id);
  -- Someone else changing it is how money gets stolen, so the owner always hears about it.
  perform private.notify(v_pub.user_id, 'security', 'Your bank account was changed', 'If this was not you, change your password and contact support.', '/publisher/earnings/bank');
end;
$$;

-- Withdrawals paid by hand ------------------------------------------------------------------
-- requested: the person can still cancel. processing: one member of staff has taken it on and is
-- sending the money. paid: staff recorded the bank reference.

drop function public.finish_sandbox_payout(uuid, boolean);
drop function private.settle_payout(text, text, boolean, numeric);

create or replace function public.request_withdrawal(p_amount numeric, p_key uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_min numeric := (private.setting('withdrawal_minimum'))::numeric;
  v_account public.payout_accounts;
  v_wallet uuid;
  v_row public.withdrawal_requests;
begin
  perform private.require_payments_open();
  select * into v_row from public.withdrawal_requests where idempotency_key = p_key;
  if v_row.id is not null then
    if v_row.amount <> p_amount or v_row.publisher_wallet_id is distinct from (select id from public.wallets where publisher_id = v_pub.id and currency = 'NGN') then
      raise exception 'This withdrawal was already started. Go back and try again.';
    end if;
    return v_row.id;
  end if;
  if v_pub.verification_status <> 'verified' or v_pub.publisher_status <> 'active' then
    raise exception 'We need to verify you before you can withdraw.';
  end if;
  select * into v_account from public.payout_accounts where publisher_id = v_pub.id and is_active;
  if v_account.id is null then
    raise exception 'Add your bank account first.';
  end if;
  if not private.names_match((select full_name from public.profiles where id = v_pub.user_id), v_account.account_name) then
    raise exception 'Your bank account name no longer matches your profile. Add it again.';
  end if;
  if p_amount is null or p_amount = 'NaN' or p_amount < v_min or p_amount <> round(p_amount, 2) then
    raise exception 'You can withdraw ₦% or more.', to_char(v_min, 'FM999,999,999');
  end if;
  v_wallet := private.ensure_wallet(null, v_pub.id);
  if (select wallet_status from public.wallets where id = v_wallet) <> 'active' then
    raise exception 'Your earnings are on hold. Contact support.';
  end if;
  insert into public.withdrawal_requests (publisher_wallet_id, amount, currency, payout_account_id, payout_provider, idempotency_key)
  values (v_wallet, p_amount, 'NGN', v_account.id, 'manual', p_key)
  returning * into v_row;
  -- The ledger refuses this if they have earned less, however many requests arrive together.
  begin
    update public.withdrawal_requests set ledger_transaction_id = private.move_payout(v_row, 'held', 'Withdrawal requested',
      private.wallet_account(v_wallet), private.system_account('payout_reserve', 'NGN')) where id = v_row.id;
  exception when raise_exception then
    raise exception 'You do not have that much ready to withdraw.';
  end;
  perform private.notify_staff('withdrawals.manage', 'withdrawal', 'Withdrawal to pay: ' || private.naira(p_amount),
    (select full_name from public.profiles where id = v_pub.user_id) || ' asked to be paid.', '/admin/withdrawals/' || v_row.id);
  perform private.emit('withdrawal.requested', 'withdrawal_request', v_row.id, jsonb_build_object('amount', p_amount, 'currency', 'NGN'));
  return v_row.id;
end;
$$;

create or replace function private.return_withdrawal(p_row public.withdrawal_requests, p_status public.withdrawal_status, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.move_payout(p_row, 'returned', 'Withdrawal returned to earnings',
    private.system_account('payout_reserve', p_row.currency), private.wallet_account(p_row.publisher_wallet_id));
  update public.withdrawal_requests set withdrawal_status = p_status, processed_at = now(), decision_reason = p_reason where id = p_row.id;
end;
$$;

-- Taking one on stops the person cancelling and stops a colleague paying it a second time.
create or replace function public.decide_withdrawal(p_withdrawal_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_reason text := nullif(left(btrim(p_reason), 500), '');
  v_row public.withdrawal_requests;
  v_owner public.profiles;
begin
  select * into v_row from public.withdrawal_requests where id = p_withdrawal_id for update;
  if v_row.id is null or v_row.withdrawal_status <> 'requested' then
    raise exception 'This withdrawal is not waiting. Someone may already be paying it.';
  end if;
  select pr.* into v_owner from public.wallets w join public.publishers p on p.id = w.publisher_id
  join public.profiles pr on pr.id = p.user_id where w.id = v_row.publisher_wallet_id;
  if v_owner.id = v_user then
    raise exception 'You cannot decide on your own withdrawal.';
  end if;
  if p_approve is true then
    if v_owner.account_status <> 'active' then
      raise exception 'This person is suspended. Settle that first.';
    end if;
    if not exists (select 1 from private.payout_account_numbers where payout_account_id = v_row.payout_account_id) then
      raise exception 'We do not have the full account number. Reject this and ask them to add their bank account again.';
    end if;
    update public.withdrawal_requests set withdrawal_status = 'processing', decided_by = v_user where id = p_withdrawal_id;
  else
    if v_reason is null then
      raise exception 'Give a reason so they know what went wrong.';
    end if;
    perform private.return_withdrawal(v_row, 'rejected', v_reason);
    update public.withdrawal_requests set decided_by = v_user where id = p_withdrawal_id;
    perform private.tell_payee(v_row, 'Your withdrawal was not approved', v_reason || ' The money is back in your earnings.');
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve is true then 'withdrawal.started' else 'withdrawal.rejected' end, 'withdrawal_request', p_withdrawal_id, v_reason);
end;
$$;

create function private.lock_payout(p_withdrawal_id uuid)
returns public.withdrawal_requests
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_row public.withdrawal_requests;
begin
  select * into v_row from public.withdrawal_requests where id = p_withdrawal_id for update;
  if v_row.id is null then
    raise exception 'We could not find that withdrawal.';
  end if;
  if exists (select 1 from public.wallets w join public.publishers p on p.id = w.publisher_id where w.id = v_row.publisher_wallet_id and p.user_id = v_user) then
    raise exception 'You cannot decide on your own withdrawal.';
  end if;
  return v_row;
end;
$$;

-- The full account number, only while the payment is being made.
create function public.payout_details(p_withdrawal_id uuid)
returns table (bank_name text, account_name text, account_number text)
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.withdrawal_requests := private.lock_payout(p_withdrawal_id);
begin
  if v_row.withdrawal_status <> 'processing' then
    raise exception 'Start the payment first.';
  end if;
  perform private.audit('payout_account.viewed', 'withdrawal_request', v_row.id);
  return query select a.bank_name, a.account_name, n.account_number
    from public.payout_accounts a join private.payout_account_numbers n on n.payout_account_id = a.id where a.id = v_row.payout_account_id;
end;
$$;

create function public.record_payout(p_withdrawal_id uuid, p_reference text, p_fee numeric default 0)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.withdrawal_requests := private.lock_payout(p_withdrawal_id);
  v_reference text := upper(regexp_replace(coalesce(p_reference, ''), '\s', '', 'g'));
  v_fee numeric := coalesce(p_fee, 0);
begin
  if length(v_reference) not between 4 and 100 then
    raise exception 'Enter the reference from your bank, so this can be matched to the statement.';
  end if;
  if v_row.withdrawal_status = 'paid' and v_row.payout_reference = v_reference then
    return; -- a second tap
  end if;
  if v_row.withdrawal_status <> 'processing' then
    raise exception 'This withdrawal is not being paid.';
  end if;
  if v_fee = 'NaN' or v_fee not between 0 and 1000 or v_fee <> round(v_fee, 2) then
    raise exception 'Enter the bank charge in naira, up to 1,000, or leave it empty.';
  end if;
  if exists (select 1 from public.withdrawal_requests where payout_reference = v_reference and id <> v_row.id) then
    raise exception 'That reference is already on another withdrawal. Check it.';
  end if;
  perform private.move_payout(v_row, 'paid', 'Withdrawal paid',
    private.system_account('payout_reserve', v_row.currency), private.system_account('payment_clearing', v_row.currency));
  if v_fee > 0 then
    perform private.post_transaction('withdrawal:' || v_row.id || ':fee', 'provider_fee', 'Bank charge on a withdrawal', 'withdrawal_request', v_row.id,
      jsonb_build_array(jsonb_build_object('account', private.system_account('provider_fees', v_row.currency), 'side', 'debit', 'amount', v_fee),
                        jsonb_build_object('account', private.system_account('payment_clearing', v_row.currency), 'side', 'credit', 'amount', v_fee)));
  end if;
  update public.withdrawal_requests set withdrawal_status = 'paid', processed_at = now(), payout_reference = v_reference, provider_fee = v_fee where id = v_row.id;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values ((select auth.uid()), 'withdrawal.paid', 'withdrawal_request', v_row.id, v_reference);
  perform private.tell_payee(v_row, 'You have been paid ' || private.naira(v_row.amount), 'Sent to your bank. Reference ' || v_reference || '.');
  perform private.emit('withdrawal.processed', 'withdrawal_request', v_row.id, jsonb_build_object('amount', v_row.amount, 'currency', v_row.currency));
end;
$$;

-- The transfer could not be made, or the bank sent the money back after it was recorded as paid.
create function public.fail_payout(p_withdrawal_id uuid, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.withdrawal_requests := private.lock_payout(p_withdrawal_id);
  v_reason text := nullif(left(btrim(p_reason), 500), '');
begin
  if v_reason is null then
    raise exception 'Give a reason so they know what went wrong.';
  end if;
  if v_row.withdrawal_status = 'failed' then
    return; -- a second tap
  elsif v_row.withdrawal_status = 'processing' then
    perform private.return_withdrawal(v_row, 'failed', v_reason);
  elsif v_row.withdrawal_status = 'paid' then
    perform private.move_payout(v_row, 'bounced', 'Withdrawal sent back by the bank',
      private.system_account('payment_clearing', v_row.currency), private.wallet_account(v_row.publisher_wallet_id));
    update public.withdrawal_requests set withdrawal_status = 'failed', processed_at = now(), decision_reason = v_reason where id = v_row.id;
  else
    raise exception 'This withdrawal is not being paid.';
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values ((select auth.uid()), 'withdrawal.failed', 'withdrawal_request', v_row.id, v_reason);
  perform private.tell_payee(v_row, 'Your withdrawal did not go through', v_reason || ' The money is back in your earnings.');
  perform private.emit('withdrawal.failed', 'withdrawal_request', v_row.id, jsonb_build_object('amount', v_row.amount, 'currency', v_row.currency));
end;
$$;

drop function private.require_sandbox();

-- What a publisher sees -----------------------------------------------------------------------
drop function public.publisher_earnings();
create function public.publisher_earnings()
returns table (available numeric, waiting numeric, lifetime numeric, requested numeric, paid_out numeric)
language sql stable security definer set search_path = ''
as $$
  select
    coalesce((select sum(private.account_balance(f.id)) from public.wallets w
              join public.financial_accounts f on f.wallet_id = w.id where w.publisher_id = p.id), 0),
    coalesce((select sum(agreed_reward) from public.placements where publisher_id = p.id
              and (placement_status in ('awaiting_evidence', 'submitted', 'under_verification') or can_resubmit)), 0),
    coalesce((select sum(r.reward_amount) from public.reward_obligations r join public.wallets w on w.id = r.publisher_wallet_id
              where w.publisher_id = p.id and r.obligation_status = 'credited'), 0),
    coalesce((select sum(q.amount) from public.withdrawal_requests q join public.wallets w on w.id = q.publisher_wallet_id
              where w.publisher_id = p.id and q.withdrawal_status in ('requested', 'approved', 'processing')), 0),
    coalesce((select sum(q.amount) from public.withdrawal_requests q join public.wallets w on w.id = q.publisher_wallet_id
              where w.publisher_id = p.id and q.withdrawal_status = 'paid'), 0)
  from public.publishers p where p.user_id = (select auth.uid());
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.set_receiving_bank, public.top_up_bank, public.mark_funding_sent, public.cancel_funding, public.confirm_funding,
  public.reject_funding, public.payout_details, public.record_payout, public.fail_payout, public.publisher_earnings from public, anon;
grant execute on function public.set_receiving_bank, public.top_up_bank, public.mark_funding_sent, public.cancel_funding, public.confirm_funding,
  public.reject_funding, public.payout_details, public.record_payout, public.fail_payout, public.publisher_earnings to authenticated;
