-- The ledger: every movement of money is one balanced, permanent transaction.
-- Balances are always worked out from entries. Nothing stores a balance.

-- A transaction is written once, already posted. Corrections are new transactions.
alter table public.ledger_transactions
  alter column transaction_status set default 'posted',
  add check (transaction_status = 'posted'),
  alter column posted_at set default now(),
  alter column posted_at set not null;

alter table public.funding_transactions
  add column requested_by uuid references public.profiles(id) on delete restrict,
  add column idempotency_key uuid not null unique,
  add check (transaction_status in ('pending', 'succeeded', 'failed')),
  add check ((transaction_status = 'succeeded') = (ledger_transaction_id is not null));

create index idx_funding_wallet_created on public.funding_transactions(advertiser_wallet_id, created_at desc);

insert into public.financial_accounts (account_code, account_type, currency) values
  ('payment_clearing:NGN', 'payment_clearing', 'NGN'),
  ('payout_reserve:NGN', 'payout_reserve', 'NGN'),
  ('platform_revenue:NGN', 'platform_revenue', 'NGN'),
  ('provider_fees:NGN', 'provider_fees', 'NGN');

-- Permanent -----------------------------------------------------------------------

create trigger append_only before update or delete on public.ledger_transactions
for each row execute function private.refuse_change();
create trigger append_only before update or delete on public.ledger_entries
for each row execute function private.refuse_change();
create trigger no_truncate before truncate on public.ledger_transactions
for each statement execute function private.refuse_change();
create trigger no_truncate before truncate on public.ledger_entries
for each statement execute function private.refuse_change();

-- Balanced -------------------------------------------------------------------------
-- Checked when the database transaction commits, whichever code wrote the rows.

create function private.check_ledger_transaction()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  if tg_table_name = 'ledger_transactions' then v_id := new.id; else v_id := new.ledger_transaction_id; end if;
  if (select count(*) from public.ledger_entries where ledger_transaction_id = v_id) < 2
     or exists (
       select 1 from public.ledger_entries where ledger_transaction_id = v_id
       group by currency
       having sum(case entry_side when 'debit' then amount else -amount end) <> 0
     )
     or exists (
       select 1 from public.ledger_entries e
       join public.financial_accounts a on a.id = e.financial_account_id
       where e.ledger_transaction_id = v_id and a.currency <> e.currency
     ) then
    raise exception 'Ledger transaction % does not balance', v_id using errcode = 'check_violation';
  end if;
  return null;
end;
$$;

create constraint trigger must_balance after insert on public.ledger_transactions
deferrable initially deferred for each row execute function private.check_ledger_transaction();
create constraint trigger must_balance after insert on public.ledger_entries
deferrable initially deferred for each row execute function private.check_ledger_transaction();

-- Balances ---------------------------------------------------------------------------

-- Money we hold or have spent grows with debits. Money we owe or earned grows with credits.
create function private.account_balance(p_account_id uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(
    case when (e.entry_side = 'debit') = (a.account_type in ('payment_clearing', 'provider_fees'))
      then e.amount else -e.amount end), 0)
  from public.financial_accounts a
  left join public.ledger_entries e on e.financial_account_id = a.id
  where a.id = p_account_id;
$$;

-- The only way to move money. Entries look like {"account": uuid, "side": "debit", "amount": 100}.
-- Calling it again with the same key returns the first result and moves nothing.
create function private.post_transaction(
  p_key text, p_type text, p_description text, p_source_type text, p_source_id uuid, p_entries jsonb
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_existing public.ledger_transactions;
  v_account record;
begin
  if p_source_type is null or p_source_id is null then
    raise exception 'A ledger transaction needs a source' using errcode = 'check_violation';
  end if;

  insert into public.ledger_transactions
    (transaction_reference, transaction_type, idempotency_key, description, source_type, source_id)
  values ('LT-' || gen_random_uuid(), p_type, p_key, p_description, p_source_type, p_source_id)
  on conflict (idempotency_key) do nothing
  returning id into v_id;

  if v_id is null then
    select * into v_existing from public.ledger_transactions where idempotency_key = p_key;
    if (v_existing.transaction_type, v_existing.source_type, v_existing.source_id)
       is distinct from (p_type, p_source_type, p_source_id) then
      raise exception 'Ledger key % was already used for something else', p_key using errcode = 'unique_violation';
    end if;
    return v_existing.id;
  end if;

  -- Always lock in the same order, so two transfers cannot block each other or spend the same money.
  perform 1 from public.financial_accounts
  where id in (select (e ->> 'account')::uuid from jsonb_array_elements(p_entries) e)
  order by id for update;

  insert into public.ledger_entries (ledger_transaction_id, financial_account_id, entry_side, amount, currency)
  select v_id, a.id, (e ->> 'side')::public.ledger_side, (e ->> 'amount')::numeric, a.currency
  from jsonb_array_elements(p_entries) e
  left join public.financial_accounts a on a.id = (e ->> 'account')::uuid;

  -- Wallets and reserves can never go below zero.
  for v_account in
    select distinct a.id from public.financial_accounts a
    join public.ledger_entries e on e.financial_account_id = a.id
    where e.ledger_transaction_id = v_id
      and a.account_type in ('advertiser_wallet', 'publisher_wallet', 'campaign_reserve', 'payout_reserve')
  loop
    if private.account_balance(v_account.id) < 0 then
      raise exception 'There is not enough money for this.';
    end if;
  end loop;
  return v_id;
end;
$$;

create function private.system_account(p_type text, p_currency text)
returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.financial_accounts where account_code = p_type || ':' || p_currency; $$;
