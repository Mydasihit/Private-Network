-- Advertiser wallets and funding.

insert into public.platform_settings (key, value, description, is_public) values
  ('payment_mode', '"off"', 'off or sandbox. Sandbox credits wallets with pretend money, so it must never be on where real money is held.', true),
  ('funding_minimum', '100', 'Smallest amount an advertiser can add, in naira.', true),
  ('funding_maximum', '10000000', 'Largest single amount, in naira. Guards against typing slips.', true);

insert into public.permissions (name, description) values
  ('finance.read', 'See the ledger, wallets and funding');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where r.name in ('administrator', 'finance') and p.name = 'finance.read';

create function private.ensure_wallet(p_advertiser_id uuid, p_publisher_id uuid, p_currency text default 'NGN')
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
  v_type text := case when p_advertiser_id is not null then 'advertiser_wallet' else 'publisher_wallet' end;
begin
  insert into public.wallets (advertiser_id, publisher_id, currency)
  values (p_advertiser_id, p_publisher_id, p_currency)
  on conflict do nothing;
  select id into strict v_id from public.wallets
  where currency = p_currency
    and (advertiser_id = p_advertiser_id or publisher_id = p_publisher_id);
  insert into public.financial_accounts (wallet_id, account_code, account_type, currency)
  values (v_id, v_type || ':' || v_id, v_type, p_currency)
  on conflict do nothing;
  return v_id;
end;
$$;

create function private.can_read_wallet(p_wallet_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select private.has_permission('finance.read') or exists (
    select 1 from public.wallets w
    left join public.advertisers a on a.id = w.advertiser_id
    left join public.publishers p on p.id = w.publisher_id
    where w.id = p_wallet_id
      and (p.user_id = (select auth.uid()) or private.is_org_member(a.organization_id))
  );
$$;

create function private.require_business_manager(p_advertiser_id uuid)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_status public.account_status;
begin
  select o.organization_status into v_status
  from public.advertisers a
  join public.organizations o on o.id = a.organization_id
  join public.organization_members m on m.organization_id = o.id
  where a.id = p_advertiser_id and m.user_id = v_user
    and m.membership_status = 'active' and m.membership_role in ('owner', 'administrator');
  if v_status is null then
    raise exception 'You cannot do this for this business.';
  end if;
  if v_status <> 'active' then
    raise exception 'This business is suspended. Contact support.';
  end if;
  return v_user;
end;
$$;

-- Asking to add money moves nothing. The key makes a double tap return the same request.
create function public.start_funding(p_advertiser_id uuid, p_amount numeric, p_key uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_business_manager(p_advertiser_id);
  v_mode text := private.setting('payment_mode') #>> '{}';
  v_min numeric := (private.setting('funding_minimum'))::numeric;
  v_max numeric := (private.setting('funding_maximum'))::numeric;
  v_wallet uuid;
  v_row public.funding_transactions;
begin
  if v_mode is distinct from 'sandbox' then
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
  insert into public.funding_transactions
    (advertiser_wallet_id, amount, currency, payment_provider, provider_reference, requested_by, idempotency_key)
  values (v_wallet, p_amount, 'NGN', 'sandbox', 'PN-' || gen_random_uuid(), v_user, p_key)
  on conflict (idempotency_key) do nothing;
  select * into strict v_row from public.funding_transactions where idempotency_key = p_key;
  if v_row.advertiser_wallet_id <> v_wallet or v_row.amount <> p_amount then
    raise exception 'This payment was already started. Go back and try again.';
  end if;
  return v_row.id;
end;
$$;

-- The one place a payment turns into wallet money. A live provider's webhook will call this
-- after checking the provider's signature. Safe to call any number of times.
create function private.settle_funding(p_provider text, p_reference text, p_amount numeric, p_currency text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.funding_transactions;
  v_ledger uuid;
begin
  select * into v_row from public.funding_transactions
  where payment_provider = p_provider and provider_reference = p_reference for update;
  if v_row.id is null then
    raise exception 'Unknown payment reference' using errcode = 'no_data_found';
  end if;
  if (v_row.amount, v_row.currency::text) is distinct from (p_amount, p_currency) then
    raise exception 'Payment % does not match the amount requested', p_reference using errcode = 'check_violation';
  end if;
  if v_row.transaction_status = 'succeeded' then
    return;
  end if;
  -- A late success after a reported failure is still real money, so it is credited.
  v_ledger := private.post_transaction(
    'funding:' || v_row.id, 'advertiser_funding', 'Money added to wallet', 'funding_transaction', v_row.id,
    jsonb_build_array(
      jsonb_build_object('account', private.system_account('payment_clearing', v_row.currency), 'side', 'debit', 'amount', v_row.amount),
      jsonb_build_object('account', (select id from public.financial_accounts where wallet_id = v_row.advertiser_wallet_id),
                         'side', 'credit', 'amount', v_row.amount)));
  update public.funding_transactions
  set transaction_status = 'succeeded', ledger_transaction_id = v_ledger, confirmed_at = now()
  where id = v_row.id;
  perform private.audit('funding.settled', 'funding_transaction', v_row.id);
  perform private.emit('advertiser.funds.received', 'funding_transaction', v_row.id,
    jsonb_build_object('amount', v_row.amount, 'currency', v_row.currency, 'provider', p_provider));
end;
$$;

-- Stands in for a payment provider. Refuses unless sandbox mode is on.
create function public.finish_sandbox_payment(p_funding_id uuid, p_succeed boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.funding_transactions;
begin
  if (private.setting('payment_mode') #>> '{}') is distinct from 'sandbox' then
    raise exception 'Test payments are switched off.';
  end if;
  select * into v_row from public.funding_transactions
  where id = p_funding_id and payment_provider = 'sandbox' for update;
  if v_row.id is null then
    raise exception 'You cannot do this for this business.';
  end if;
  perform private.require_business_manager((select advertiser_id from public.wallets where id = v_row.advertiser_wallet_id));
  if v_row.transaction_status <> 'pending' then
    return;
  end if;
  if p_succeed is true then
    perform private.settle_funding('sandbox', v_row.provider_reference, v_row.amount, v_row.currency);
  else
    update public.funding_transactions set transaction_status = 'failed' where id = v_row.id;
  end if;
end;
$$;

-- What an advertiser has: money free to use, and money already set aside for campaigns.
create function public.advertiser_balance(p_advertiser_id uuid)
returns table (available numeric, reserved numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.advertisers a where a.id = p_advertiser_id and private.is_org_member(a.organization_id))
     and not private.has_permission('finance.read') then
    raise exception 'You cannot do this for this business.';
  end if;
  return query select
    coalesce((select sum(private.account_balance(f.id)) from public.financial_accounts f
              join public.wallets w on w.id = f.wallet_id where w.advertiser_id = p_advertiser_id), 0),
    coalesce((select sum(private.account_balance(f.id)) from public.financial_accounts f
              join public.campaigns c on c.id = f.campaign_id where c.advertiser_id = p_advertiser_id), 0);
end;
$$;

-- Totals by kind of account. Money held has to equal money owed plus money earned.
create function public.finance_overview()
returns table (account_type text, accounts bigint, balance numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('finance.read');
  return query
    select a.account_type, count(*), coalesce(sum(private.account_balance(a.id)), 0)
    from public.financial_accounts a group by a.account_type order by a.account_type;
end;
$$;

grant select on public.wallets, public.financial_accounts, public.funding_transactions,
  public.ledger_transactions, public.ledger_entries to authenticated;

create policy "Own wallets" on public.wallets for select to authenticated
using (private.can_read_wallet(id));
create policy "Own funding" on public.funding_transactions for select to authenticated
using (private.can_read_wallet(advertiser_wallet_id));
create policy "Finance accounts" on public.financial_accounts for select to authenticated
using ((select private.has_permission('finance.read')));
create policy "Finance ledger" on public.ledger_transactions for select to authenticated
using ((select private.has_permission('finance.read')));
create policy "Finance entries" on public.ledger_entries for select to authenticated
using ((select private.has_permission('finance.read')));

revoke execute on all functions in schema private from public, anon;
grant execute on function private.can_read_wallet to authenticated;
grant execute on function public.start_funding, public.finish_sandbox_payment,
  public.advertiser_balance, public.finance_overview to authenticated;
