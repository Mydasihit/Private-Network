-- Payout accounts, withdrawals, disputes, reversals, refunds and reconciliation.

insert into public.permissions (name, description) values
  ('withdrawals.manage', 'Approve withdrawals and refunds, and record bank balances'),
  ('disputes.manage', 'Settle disputes and reverse rewards');
insert into public.role_permissions (role_id, permission_id)
select r.id, p.id from public.roles r cross join public.permissions p
where (r.name = 'administrator' and p.name in ('withdrawals.manage', 'disputes.manage'))
   or (r.name = 'finance' and p.name = 'withdrawals.manage')
   or (r.name = 'operations' and p.name = 'disputes.manage');

alter table public.withdrawal_requests
  add column idempotency_key uuid not null unique,
  add column decided_by uuid references public.profiles(id) on delete restrict,
  add column decision_reason text,
  add column provider_fee numeric(20,2) not null default 0 check (provider_fee >= 0);
create unique index one_active_payout_account on public.payout_accounts(publisher_id) where is_active;
create unique index one_payout_reference on public.withdrawal_requests(payout_provider, payout_reference);
create index idx_withdrawals_open on public.withdrawal_requests(requested_at) where withdrawal_status in ('requested', 'approved', 'processing');
create unique index one_open_dispute on public.disputes(placement_id, raised_by_user_id) where dispute_status in ('open', 'under_review', 'escalated');

create function private.notify(p_user uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language sql security definer set search_path = ''
as $$ insert into public.notifications (user_id, notification_type, title, body, link_path) values (p_user, p_type, p_title, p_body, p_link); $$;

create function private.require_sandbox()
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if (private.setting('payment_mode') #>> '{}') is distinct from 'sandbox' then
    raise exception 'Payments are not open yet.';
  end if;
end;
$$;

create function private.wallet_account(p_wallet uuid)
returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.financial_accounts where wallet_id = p_wallet; $$;

-- Payout accounts ---------------------------------------------------------------------------

-- Banks print names in any order and often add a middle name, so two shared names are enough.
create function private.names_match(p_one text, p_two text)
returns boolean
language sql immutable security definer set search_path = ''
as $$
  with a as (select distinct w from regexp_split_to_table(lower(p_one), '[^[:alpha:]]+') w where length(w) > 1),
       b as (select distinct w from regexp_split_to_table(lower(p_two), '[^[:alpha:]]+') w where length(w) > 1)
  select count(*) >= greatest(1, least(2, (select count(*) from a))) from a join b using (w);
$$;

-- A live provider would look the number up and give us the bank's own name for it. In the sandbox the
-- person types that name. The full number is never stored.
create function public.save_payout_account(p_bank text, p_number text, p_account_name text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_name text;
begin
  perform private.require_sandbox();
  select full_name into v_name from public.profiles where id = v_pub.user_id;
  if p_number !~ '^\d{10}$' then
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
  values (v_pub.id, 'sandbox', 'SBX-' || gen_random_uuid(), btrim(p_bank), btrim(p_account_name), right(p_number, 4), true);
  perform private.audit('payout_account.changed', 'publisher', v_pub.id);
  -- Someone else changing it is how money gets stolen, so the owner always hears about it.
  perform private.notify(v_pub.user_id, 'security', 'Your bank account was changed', 'If this was not you, change your password and contact support.', '/publisher/earnings/bank');
end;
$$;

-- Withdrawals -------------------------------------------------------------------------------

create function private.move_payout(p_row public.withdrawal_requests, p_step text, p_text text, p_debit uuid, p_credit uuid)
returns uuid
language sql security definer set search_path = ''
as $$
  select private.post_transaction('withdrawal:' || p_row.id || ':' || p_step, 'withdrawal_' || p_step, p_text, 'withdrawal_request', p_row.id,
    jsonb_build_array(jsonb_build_object('account', p_debit, 'side', 'debit', 'amount', p_row.amount),
                      jsonb_build_object('account', p_credit, 'side', 'credit', 'amount', p_row.amount)));
$$;

create function public.request_withdrawal(p_amount numeric, p_key uuid)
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
  perform private.require_sandbox();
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
    raise exception 'Your wallet is on hold. Contact support.';
  end if;
  insert into public.withdrawal_requests (publisher_wallet_id, amount, currency, payout_account_id, payout_provider, idempotency_key)
  values (v_wallet, p_amount, 'NGN', v_account.id, v_account.payment_provider, p_key)
  returning * into v_row;
  -- The ledger refuses this if the wallet is short, however many requests arrive together.
  update public.withdrawal_requests set ledger_transaction_id = private.move_payout(v_row, 'held', 'Withdrawal requested',
    private.wallet_account(v_wallet), private.system_account('payout_reserve', 'NGN')) where id = v_row.id;
  perform private.emit('withdrawal.requested', 'withdrawal_request', v_row.id, jsonb_build_object('amount', p_amount, 'currency', 'NGN'));
  return v_row.id;
end;
$$;

create function private.return_withdrawal(p_row public.withdrawal_requests, p_status public.withdrawal_status, p_reason text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.move_payout(p_row, 'returned', 'Withdrawal returned to wallet',
    private.system_account('payout_reserve', p_row.currency), private.wallet_account(p_row.publisher_wallet_id));
  update public.withdrawal_requests set withdrawal_status = p_status, processed_at = now(), decision_reason = p_reason where id = p_row.id;
end;
$$;

create function private.tell_payee(p_row public.withdrawal_requests, p_title text, p_body text)
returns void
language sql security definer set search_path = ''
as $$
  select private.notify(p.user_id, 'withdrawal', p_title, p_body, '/publisher/earnings')
  from public.wallets w join public.publishers p on p.id = w.publisher_id where w.id = p_row.publisher_wallet_id;
$$;

create function public.cancel_withdrawal(p_withdrawal_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_pub public.publishers := private.my_publisher();
  v_row public.withdrawal_requests;
begin
  select r.* into v_row from public.withdrawal_requests r join public.wallets w on w.id = r.publisher_wallet_id
  where r.id = p_withdrawal_id and w.publisher_id = v_pub.id for update of r;
  if v_row.id is null then
    raise exception 'We could not find that withdrawal.';
  end if;
  if v_row.withdrawal_status = 'cancelled' then return; end if;
  if v_row.withdrawal_status <> 'requested' then
    raise exception 'This withdrawal is already being paid.';
  end if;
  perform private.return_withdrawal(v_row, 'cancelled', null);
end;
$$;

create function public.decide_withdrawal(p_withdrawal_id uuid, p_approve boolean, p_reason text default null)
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
    raise exception 'This withdrawal is not waiting for a decision.';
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
    update public.withdrawal_requests set withdrawal_status = 'processing', decided_by = v_user,
      payout_reference = 'PO-' || id where id = p_withdrawal_id;
  else
    if v_reason is null then
      raise exception 'Give a reason so they know what went wrong.';
    end if;
    perform private.return_withdrawal(v_row, 'rejected', v_reason);
    update public.withdrawal_requests set decided_by = v_user where id = p_withdrawal_id;
    perform private.tell_payee(v_row, 'Your withdrawal was not approved', v_reason || ' The money is back in your wallet.');
  end if;
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_approve then 'withdrawal.approved' else 'withdrawal.rejected' end, 'withdrawal_request', p_withdrawal_id, v_reason);
end;
$$;

-- The one place a payout result is recorded. A live provider's webhook will call this after checking
-- the signature. Safe to call any number of times.
create function private.settle_payout(p_provider text, p_reference text, p_succeeded boolean, p_fee numeric default 0)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.withdrawal_requests;
begin
  select * into v_row from public.withdrawal_requests where payout_provider = p_provider and payout_reference = p_reference for update;
  if v_row.id is null then
    raise exception 'Unknown payout reference' using errcode = 'no_data_found';
  end if;
  if v_row.withdrawal_status = (case when p_succeeded then 'paid' else 'failed' end)::public.withdrawal_status then
    return;
  end if;
  if v_row.withdrawal_status <> 'processing' then
    -- For example a bank sending money back after we were told it arrived. A person must look at it.
    raise exception 'Payout % is already %', p_reference, v_row.withdrawal_status using errcode = 'check_violation';
  end if;
  if p_succeeded then
    perform private.move_payout(v_row, 'paid', 'Withdrawal paid',
      private.system_account('payout_reserve', v_row.currency), private.system_account('payment_clearing', v_row.currency));
    if p_fee > 0 then
      perform private.post_transaction('withdrawal:' || v_row.id || ':fee', 'provider_fee', 'Payout fee', 'withdrawal_request', v_row.id,
        jsonb_build_array(jsonb_build_object('account', private.system_account('provider_fees', v_row.currency), 'side', 'debit', 'amount', p_fee),
                          jsonb_build_object('account', private.system_account('payment_clearing', v_row.currency), 'side', 'credit', 'amount', p_fee)));
    end if;
    update public.withdrawal_requests set withdrawal_status = 'paid', processed_at = now(), provider_fee = coalesce(p_fee, 0) where id = v_row.id;
    perform private.tell_payee(v_row, 'Your withdrawal was paid', '₦' || to_char(v_row.amount, 'FM999,999,990.00') || ' was sent to your bank.');
  else
    perform private.return_withdrawal(v_row, 'failed', 'The bank did not accept the payment.');
    perform private.tell_payee(v_row, 'Your withdrawal did not go through', 'The money is back in your wallet. Check your bank details and try again.');
  end if;
  perform private.emit(case when p_succeeded then 'withdrawal.processed' else 'withdrawal.failed' end, 'withdrawal_request', v_row.id,
    jsonb_build_object('amount', v_row.amount, 'currency', v_row.currency));
end;
$$;

create function public.finish_sandbox_payout(p_withdrawal_id uuid, p_succeed boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.withdrawal_requests;
begin
  perform private.require_permission('withdrawals.manage');
  perform private.require_sandbox();
  select * into v_row from public.withdrawal_requests where id = p_withdrawal_id and payout_provider = 'sandbox';
  if v_row.payout_reference is null then
    raise exception 'Approve this withdrawal first.';
  end if;
  -- Paystack's published transfer fees: 10, 25 or 50 naira by size.
  perform private.settle_payout('sandbox', v_row.payout_reference, p_succeed is true,
    case when v_row.amount <= 5000 then 10 when v_row.amount <= 50000 then 25 else 50 end);
end;
$$;

-- Refunds to a business's bank, sent by finance outside the app and recorded here (plan decision 6).
create function public.record_refund(p_advertiser_id uuid, p_amount numeric, p_reference text, p_key uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_reference text := nullif(btrim(p_reference), '');
  v_wallet uuid;
begin
  if p_amount is null or p_amount = 'NaN' or p_amount <= 0 or p_amount <> round(p_amount, 2) then
    raise exception 'Enter the amount you sent.';
  end if;
  if v_reference is null or length(v_reference) > 100 then
    raise exception 'Enter the bank reference, so this can be matched to the statement.';
  end if;
  if exists (select 1 from public.organization_members m join public.advertisers a on a.organization_id = m.organization_id
             where a.id = p_advertiser_id and m.user_id = v_user) then
    raise exception 'You cannot refund your own business.';
  end if;
  select id into v_wallet from public.wallets where advertiser_id = p_advertiser_id and currency = 'NGN';
  if v_wallet is null then
    raise exception 'There is not enough money for this.';
  end if;
  perform private.post_transaction('refund:' || p_key, 'advertiser_refund', 'Refund to a business, ' || v_reference, 'advertiser', p_advertiser_id,
    jsonb_build_array(jsonb_build_object('account', private.wallet_account(v_wallet), 'side', 'debit', 'amount', p_amount),
                      jsonb_build_object('account', private.system_account('payment_clearing', 'NGN'), 'side', 'credit', 'amount', p_amount)));
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, 'advertiser.refunded', 'advertiser', p_advertiser_id, '₦' || p_amount || ', ' || v_reference);
end;
$$;

-- Reversals and disputes --------------------------------------------------------------------

alter table public.reward_obligations
  add column reversed_at timestamptz,
  add column recovered_amount numeric(20,2) check (recovered_amount between 0 and reward_amount);

-- Takes back what the wallet still holds, never below zero, and returns it with our fee to the campaign.
create function private.reverse_reward(p_placement_id uuid, p_reason text)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_placement(p_placement_id);
  v_obligation public.reward_obligations;
  v_account uuid;
  v_recovered numeric;
  v_back numeric;
begin
  select * into v_obligation from public.reward_obligations where placement_id = p_placement_id and obligation_status = 'credited' for update;
  if v_obligation.id is null then
    raise exception 'This post has not been paid, so there is nothing to take back.';
  end if;
  v_account := private.wallet_account(v_obligation.publisher_wallet_id);
  perform 1 from public.financial_accounts where id = v_account for update; -- so no withdrawal slips in between
  v_recovered := least(v_obligation.reward_amount, private.account_balance(v_account));
  v_back := v_recovered + v_row.platform_fee;
  if v_back > 0 then
    perform private.post_transaction('reversal:' || v_obligation.id, 'reward_reversal', 'Reward taken back', 'reward_obligation', v_obligation.id,
      case when v_recovered > 0 then jsonb_build_array(jsonb_build_object('account', v_account, 'side', 'debit', 'amount', v_recovered)) else '[]'::jsonb end
      || case when v_row.platform_fee > 0 then jsonb_build_array(jsonb_build_object('account', private.system_account('platform_revenue', v_row.currency), 'side', 'debit', 'amount', v_row.platform_fee)) else '[]'::jsonb end
      || jsonb_build_array(jsonb_build_object('account', (select id from public.financial_accounts where campaign_id = v_row.campaign_id), 'side', 'credit', 'amount', v_back)));
  end if;
  update public.reward_obligations set obligation_status = 'reversed', reversed_at = now(), recovered_amount = v_recovered where id = v_obligation.id;
  update public.campaign_budgets set spent_amount = spent_amount - v_back where campaign_id = v_row.campaign_id;
  update public.placements set review_note = p_reason where id = p_placement_id;
  perform private.set_placement_status(p_placement_id, 'rejected', p_reason);
  if (select campaign_status from public.campaigns where id = v_row.campaign_id) in ('completed', 'cancelled') then
    perform private.release_unused_budget(v_row.campaign_id);
  else
    perform private.refresh_opportunity(v_row.campaign_id);
  end if;
  perform private.tell_publisher(p_placement_id, 'A reward was taken back', p_reason);
  perform private.emit('reward.reversed', 'reward_obligation', v_obligation.id, jsonb_build_object('recovered', v_recovered, 'reward', v_obligation.reward_amount));
  return v_recovered;
end;
$$;

create function public.reverse_placement(p_placement_id uuid, p_reason text)
returns numeric
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('disputes.manage');
  v_reason text := nullif(left(btrim(p_reason), 500), '');
  v_recovered numeric;
begin
  if v_reason is null then
    raise exception 'Give a reason so they know what went wrong.';
  end if;
  perform private.require_not_own_placement(v_user, (select p from public.placements p where id = p_placement_id));
  v_recovered := private.reverse_reward(p_placement_id, v_reason);
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, 'reward.reversed', 'placement', p_placement_id, v_reason);
  return v_recovered;
end;
$$;

-- A publisher can question a rejection. A business can question a post it paid for.
create function public.open_dispute(p_placement_id uuid, p_description text)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
  v_text text := nullif(left(btrim(p_description), 1000), '');
  v_row public.placements;
  v_type text;
  v_id uuid;
begin
  select * into v_row from public.placements where id = p_placement_id;
  if exists (select 1 from public.publishers where id = v_row.publisher_id and user_id = v_user) then
    v_type := 'publisher';
  elsif exists (select 1 from public.campaigns c join public.advertisers a on a.id = c.advertiser_id
                where c.id = v_row.campaign_id and private.is_org_member(a.organization_id)) then
    v_type := 'advertiser';
  else
    raise exception 'We could not find that post.';
  end if;
  if (v_type = 'publisher' and not (v_row.placement_status = 'rejected' and not v_row.can_resubmit))
     or (v_type = 'advertiser' and v_row.placement_status <> 'completed') then
    raise exception 'There is no decision to question yet.';
  end if;
  if v_text is null then
    raise exception 'Tell us what is wrong.';
  end if;
  if exists (select 1 from public.disputes where placement_id = p_placement_id and dispute_type = v_type) then
    raise exception 'You have already asked us to look at this post.';
  end if;
  insert into public.disputes (placement_id, raised_by_user_id, dispute_type, description)
  values (p_placement_id, v_user, v_type, v_text) returning id into v_id;
  perform private.emit('dispute.opened', 'dispute', v_id);
  return v_id;
end;
$$;

-- Agreeing with a publisher pays them from the campaign. Agreeing with a business takes the reward back.
create function public.resolve_dispute(p_dispute_id uuid, p_agree boolean, p_resolution text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('disputes.manage');
  v_text text := nullif(left(btrim(p_resolution), 1000), '');
  v_dispute public.disputes;
  v_row public.placements;
begin
  select * into v_dispute from public.disputes where id = p_dispute_id for update;
  if v_dispute.id is null or v_dispute.dispute_status not in ('open', 'under_review', 'escalated') then
    raise exception 'This dispute is already settled.';
  end if;
  if v_text is null then
    raise exception 'Explain the decision. They will see it.';
  end if;
  v_row := private.lock_placement(v_dispute.placement_id);
  perform private.require_not_own_placement(v_user, v_row);
  if p_agree is true and v_dispute.dispute_type = 'publisher' then
    if exists (select 1 from public.reward_obligations where placement_id = v_row.id) then
      raise exception 'This reward was already paid and taken back, so it cannot be paid again.';
    end if;
    if not exists (select 1 from public.campaign_budgets where campaign_id = v_row.campaign_id
                   and allocated_amount - reserved_amount - spent_amount >= v_row.agreed_reward + v_row.platform_fee) then
      raise exception 'The campaign has no money left for this. Ask an administrator what to do.';
    end if;
    update public.campaign_budgets set reserved_amount = reserved_amount + v_row.agreed_reward + v_row.platform_fee where campaign_id = v_row.campaign_id;
    perform private.credit_reward(v_row.id);
    perform private.refresh_opportunity(v_row.campaign_id);
  elsif p_agree is true then
    perform private.reverse_reward(v_row.id, v_text);
  end if;
  update public.disputes set dispute_status = 'resolved', resolution = v_text, resolved_by = v_user, resolved_at = now() where id = p_dispute_id;
  perform private.notify(v_dispute.raised_by_user_id, 'dispute', 'We looked at your report', v_text,
    case v_dispute.dispute_type when 'publisher' then '/publisher/posts/' || v_row.id else '/advertiser/campaigns/' || v_row.campaign_id || '/results' end);
  insert into public.administrative_actions (admin_user_id, action_type, target_type, target_id, reason)
  values (v_user, case when p_agree then 'dispute.upheld' else 'dispute.dismissed' end, 'dispute', p_dispute_id, v_text);
  perform private.emit('dispute.resolved', 'dispute', p_dispute_id, jsonb_build_object('upheld', p_agree is true));
end;
$$;

-- Reconciliation ----------------------------------------------------------------------------

create table public.reconciliations (
  id uuid primary key default gen_random_uuid(),
  statement_balance numeric(20,2) not null,
  ledger_balance numeric(20,2) not null,
  difference numeric(20,2) generated always as (statement_balance - ledger_balance) stored,
  note text,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);
alter table public.reconciliations enable row level security;
create trigger append_only before update or delete on public.reconciliations for each row execute function private.refuse_change();

create function public.record_reconciliation(p_statement_balance numeric, p_note text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_permission('withdrawals.manage');
  v_ledger numeric := private.account_balance(private.system_account('payment_clearing', 'NGN'));
begin
  if p_statement_balance is null or p_statement_balance = 'NaN' then
    raise exception 'Enter the balance on the statement.';
  end if;
  if p_statement_balance <> v_ledger and nullif(btrim(p_note), '') is null then
    raise exception 'The ledger says ₦%. Explain the difference.', to_char(v_ledger, 'FM999,999,999,990.00');
  end if;
  insert into public.reconciliations (statement_balance, ledger_balance, note, recorded_by)
  values (p_statement_balance, v_ledger, nullif(left(btrim(p_note), 500), ''), v_user);
end;
$$;

-- Compares each working record with the ledger. Every row should agree.
create function public.finance_checks()
returns table (name text, expected numeric, actual numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('finance.read');
  return query
    select 'campaign_reserve', coalesce((select sum(allocated_amount - spent_amount) from public.campaign_budgets b
        where exists (select 1 from public.campaign_budget_allocations a where a.campaign_budget_id = b.id and a.allocation_status = 'reserved')
           or b.spent_amount > 0), 0),
      coalesce((select sum(private.account_balance(id)) from public.financial_accounts where account_type = 'campaign_reserve'), 0)
    union all
    select 'payout_reserve', coalesce((select sum(amount) from public.withdrawal_requests where withdrawal_status in ('requested', 'approved', 'processing')), 0),
      private.account_balance(private.system_account('payout_reserve', 'NGN'))
    union all
    select 'publisher_wallet',
      coalesce((select sum(case when obligation_status = 'credited' then reward_amount else reward_amount - recovered_amount end)
                from public.reward_obligations where obligation_status in ('credited', 'reversed')), 0)
      - coalesce((select sum(amount) from public.withdrawal_requests where withdrawal_status in ('requested', 'approved', 'processing', 'paid')), 0),
      coalesce((select sum(private.account_balance(id)) from public.financial_accounts where account_type = 'publisher_wallet'), 0)
    union all
    select 'advertiser_funding', coalesce((select sum(amount) from public.funding_transactions where transaction_status = 'succeeded'), 0),
      coalesce((select sum(e.amount) from public.ledger_entries e join public.ledger_transactions t on t.id = e.ledger_transaction_id
                where t.transaction_type = 'advertiser_funding' and e.entry_side = 'credit'), 0);
end;
$$;

-- Access ------------------------------------------------------------------------------------

grant select on public.payout_accounts, public.withdrawal_requests, public.disputes, public.reconciliations to authenticated;
create policy "Own payout account" on public.payout_accounts for select to authenticated
using (private.owns_publisher(publisher_id) or (select private.has_permission('withdrawals.manage')));
create policy "Own withdrawals" on public.withdrawal_requests for select to authenticated using (private.can_read_wallet(publisher_wallet_id));
create policy "Own disputes" on public.disputes for select to authenticated
using (raised_by_user_id = (select auth.uid()) or (select private.has_permission('disputes.manage')));
create policy "Finance reconciliations" on public.reconciliations for select to authenticated using ((select private.has_permission('finance.read')));

revoke execute on all functions in schema private from public, anon;
grant execute on function public.save_payout_account, public.request_withdrawal, public.cancel_withdrawal, public.decide_withdrawal,
  public.finish_sandbox_payout, public.record_refund, public.reverse_placement, public.open_dispute, public.resolve_dispute,
  public.record_reconciliation, public.finance_checks to authenticated;
