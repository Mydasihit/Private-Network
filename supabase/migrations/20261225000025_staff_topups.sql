-- Businesses transfer money without asking first. Staff find it in the bank and add it to the balance.
-- Mark's decision of 2026-12-27. See docs/decisions/0013. The older requests keep working until they are closed.

alter table public.funding_transactions
  add column source text not null default 'request' check (source in ('request', 'staff')),
  drop constraint funding_transactions_transaction_status_check,
  add constraint funding_transactions_transaction_status_check
    check (transaction_status in ('pending', 'succeeded', 'failed', 'cancelled', 'reversed')),
  drop constraint funding_transactions_check,
  add constraint funding_ledger_check
    check ((transaction_status in ('succeeded', 'reversed')) = (ledger_transaction_id is not null)),
  drop constraint funding_transactions_bank_reference_key;
-- One line on the bank statement counts once. After a top-up is undone, its reference can be used for the corrected one.
create unique index funding_bank_reference_once on public.funding_transactions(bank_reference) where transaction_status <> 'reversed';

-- Functions that change by a sentence or two. This refuses to run if the sentence is not found.
do $do$
declare
  v record;
  v_old text;
begin
  for v in select * from (values
    ('public.confirm_funding(uuid,numeric,text,text)',
     $a$where bank_reference = v_reference) then$a$,
     $b$where bank_reference = v_reference and transaction_status <> 'reversed') then$b$),
    -- Its ledger key is used up, so confirming it again would say yes and move nothing.
    ('public.confirm_funding(uuid,numeric,text,text)',
     $a$if (v_row.payment_provider = 'sandbox') is distinct$a$,
     $b$if v_row.transaction_status = 'reversed' then
    raise exception 'This top-up was undone. Add the money as a new one.';
  end if;
  if (v_row.payment_provider = 'sandbox') is distinct$b$),
    ('public.finance_checks()',
     $a$select sum(e.amount) from public.ledger_entries e join public.ledger_transactions t on t.id = e.ledger_transaction_id
                where t.transaction_type = 'advertiser_funding' and e.entry_side = 'credit'$a$,
     $b$select sum(case t.transaction_type when 'advertiser_funding' then e.amount else -e.amount end)
                from public.ledger_entries e join public.ledger_transactions t on t.id = e.ledger_transaction_id
                where t.transaction_type in ('advertiser_funding', 'advertiser_funding_reversal') and e.entry_side = 'credit'$b$)) x(fn, was, now_says)
  loop
    v_old := pg_get_functiondef(v.fn::regprocedure);
    if position(v.was in v_old) = 0 then
      raise exception 'Could not find the sentence to change in %', v.fn;
    end if;
    execute replace(v_old, v.was, v.now_says);
  end loop;
end;
$do$;

create or replace function private.tell_payer()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.transaction_status = 'cancelled' then return null; end if;
  insert into public.notifications (user_id, notification_type, title, body, link_path)
  select m.user_id, 'payment',
    case new.transaction_status when 'succeeded' then 'Your top-up arrived' when 'reversed' then 'A top-up was taken back' else 'We could not find your top-up' end,
    private.naira(new.amount) || case new.transaction_status when 'succeeded' then ' is in your balance.'
      when 'reversed' then ' was added by mistake. ' || coalesce(new.decision_note, '') else '. ' || coalesce(new.decision_note, '') end, '/advertiser/balance'
  from public.wallets w join public.advertisers a on a.id = w.advertiser_id
  join public.organization_members m on m.organization_id = a.organization_id and m.membership_status = 'active'
  where w.id = new.advertiser_wallet_id;
  return null;
end;
$$;

-- The WhatsApp number that "Top up" opens. Whoever answers it tells businesses what to do about money,
-- so changing it is as guarded as changing the bank account.
insert into public.platform_settings (key, value, description, is_public) values
  ('top_up_whatsapp', 'null', 'The WhatsApp number businesses message to ask for a top-up.', false);

create function public.set_top_up_whatsapp(p_number text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_old jsonb := private.setting('top_up_whatsapp');
begin
  perform private.require_permission('settings.manage');
  if p_number is null or p_number !~ '^\+[1-9]\d{9,14}$' then
    raise exception 'Enter a WhatsApp number, like 0803 123 4567.';
  end if;
  if v_old = to_jsonb(p_number) then return; end if;
  update public.platform_settings set value = to_jsonb(p_number), updated_at = now() where key = 'top_up_whatsapp';
  perform private.audit('setting.changed', 'platform_setting', null, jsonb_build_object('key', 'top_up_whatsapp', 'from', v_old, 'to', p_number));
  perform private.notify_staff('withdrawals.manage', 'security', 'The WhatsApp number for top-ups was changed',
    p_number || '. If you did not expect this, stop and check.', '/admin/money');
end;
$$;

-- How a business tops up: where to send the money and whom to message. Only for people who run a verified one.
create function public.top_up_contact(p_advertiser_id uuid)
returns table (bank_name text, account_number text, account_name text, whatsapp text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_bank jsonb := private.setting('receiving_bank');
begin
  perform private.require_business_manager(p_advertiser_id);
  return query select v_bank ->> 'bank', v_bank ->> 'number', v_bank ->> 'name', private.setting('top_up_whatsapp') #>> '{}'
    where coalesce(private.payment_mode(), 'off') <> 'off'
      and exists (select 1 from public.advertisers where id = p_advertiser_id and verification_status = 'verified');
end;
$$;

create function private.runs_business(p_user_id uuid, p_advertiser_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.advertisers a join public.organization_members m on m.organization_id = a.organization_id
                 where a.id = p_advertiser_id and m.user_id = p_user_id);
$$;

-- Staff saw a transfer in the bank and add it. The record is made and confirmed in one step, by the
-- same function that confirms a request, so the ledger, the audit record and the alert are the same.
-- The key makes a second tap return the first result.
create function public.add_top_up(p_advertiser_id uuid, p_amount numeric, p_bank_reference text, p_key uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_max numeric := (private.setting('funding_maximum'))::numeric;
  v_wallet uuid;
  v_row public.funding_transactions;
begin
  perform private.require_payments_open();
  if p_key is null then
    raise exception 'Go back and try again.';
  end if;
  if not exists (select 1 from public.advertisers where id = p_advertiser_id and verification_status = 'verified') then
    raise exception 'Choose a verified business.';
  end if;
  if private.runs_business(v_user, p_advertiser_id) then
    raise exception 'This is your own business, so another administrator has to add the money.';
  end if;
  if p_amount is null or p_amount = 'NaN' or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter the amount that arrived.';
  end if;
  if p_amount > v_max then
    raise exception 'The most you can add at once is %. Check the amount.', private.naira(v_max);
  end if;
  v_wallet := private.ensure_wallet(p_advertiser_id, null);
  insert into public.funding_transactions
    (advertiser_wallet_id, amount, requested_amount, currency, payment_provider, provider_reference, requested_by, idempotency_key, source)
  values (v_wallet, p_amount, p_amount, 'NGN', case private.payment_mode() when 'live' then 'bank_transfer' else 'sandbox' end,
    'PN-' || private.short_code(8), v_user, p_key, 'staff')
  on conflict (idempotency_key) do nothing;
  select * into strict v_row from public.funding_transactions where idempotency_key = p_key;
  if v_row.source <> 'staff' or v_row.advertiser_wallet_id <> v_wallet or v_row.requested_amount <> p_amount then
    raise exception 'This top-up was already added with other details. Go back and check.';
  end if;
  begin
    perform public.confirm_funding(v_row.id, p_amount, p_bank_reference);
  exception when unique_violation then -- two people adding the same transfer at the same moment
    raise exception 'That bank reference is already on another top-up. Check it.';
  end;
  return v_row.id;
end;
$$;

-- Undoes a top-up entered by mistake. The ledger keeps both movements. Refused once the money is in use.
create function public.reverse_top_up(p_funding_id uuid, p_reason text)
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
  if v_row.transaction_status = 'reversed' then return; end if; -- a second tap
  if v_row.id is null or v_row.transaction_status <> 'succeeded' then
    raise exception 'This top-up has not been added, so there is nothing to undo.';
  end if;
  if private.runs_business(v_user, (select advertiser_id from public.wallets where id = v_row.advertiser_wallet_id)) then
    raise exception 'This is your own business, so another administrator has to undo it.';
  end if;
  begin
    perform private.post_transaction(
      'funding:' || v_row.id || ':reversed', 'advertiser_funding_reversal', 'Top-up undone', 'funding_transaction', v_row.id,
      jsonb_build_array(
        jsonb_build_object('account', private.wallet_account(v_row.advertiser_wallet_id), 'side', 'debit', 'amount', v_row.amount),
        jsonb_build_object('account', private.system_account('payment_clearing', v_row.currency), 'side', 'credit', 'amount', v_row.amount)));
  exception when raise_exception then
    raise exception 'They have already used some of this money, so it cannot be undone. Cancel their campaign first, or agree a correction with them.';
  end;
  update public.funding_transactions set transaction_status = 'reversed', decision_note = v_reason where id = v_row.id;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, 'funding.reversed', 'funding_transaction', v_row.id, v_reason);
  perform private.audit('funding.reversed', 'funding_transaction', v_row.id);
  perform private.emit('advertiser.funds.reversed', 'funding_transaction', v_row.id,
    jsonb_build_object('amount', v_row.amount, 'currency', v_row.currency, 'provider', v_row.payment_provider));
end;
$$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.top_up_contact, public.set_top_up_whatsapp, public.add_top_up, public.reverse_top_up from public, anon;
grant execute on function public.top_up_contact, public.set_top_up_whatsapp, public.add_top_up, public.reverse_top_up to authenticated;
