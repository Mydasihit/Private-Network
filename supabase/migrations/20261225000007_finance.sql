-- Context 6: wallets, ledger, rewards and withdrawals.
-- Tables only. Posting functions and ledger immutability arrive in phase 2,
-- and nothing can write here until then.

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  advertiser_id uuid references public.advertisers(id) on delete restrict,
  publisher_id uuid references public.publishers(id) on delete restrict,
  currency char(3) not null default 'NGN',
  wallet_status public.wallet_status not null default 'active',
  created_at timestamptz not null default now(),
  check (
    (advertiser_id is not null and publisher_id is null)
    or
    (advertiser_id is null and publisher_id is not null)
  ),
  unique (advertiser_id, currency),
  unique (publisher_id, currency)
);

create table public.financial_accounts (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid unique references public.wallets(id) on delete restrict,
  account_code text not null unique,
  account_type text not null,
  currency char(3) not null,
  created_at timestamptz not null default now(),
  campaign_id uuid unique references public.campaigns(id) on delete restrict,
  check (account_type in ('payment_clearing', 'advertiser_wallet', 'campaign_reserve', 'publisher_wallet', 'payout_reserve', 'platform_revenue', 'provider_fees')),
  check ((account_type in ('advertiser_wallet', 'publisher_wallet')) = (wallet_id is not null)),
  check ((account_type = 'campaign_reserve') = (campaign_id is not null))
);

create table public.ledger_transactions (
  id uuid primary key default gen_random_uuid(),
  transaction_reference text not null unique,
  transaction_type text not null,
  transaction_status text not null default 'pending',
  idempotency_key text not null unique,
  description text,
  source_type text,
  source_id uuid,
  created_at timestamptz not null default now(),
  posted_at timestamptz
);

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  ledger_transaction_id uuid not null references public.ledger_transactions(id) on delete restrict,
  financial_account_id uuid not null references public.financial_accounts(id) on delete restrict,
  entry_side public.ledger_side not null,
  amount numeric(20,2) not null,
  currency char(3) not null,
  created_at timestamptz not null default now(),
  check (amount > 0)
);

create table public.funding_transactions (
  id uuid primary key default gen_random_uuid(),
  advertiser_wallet_id uuid not null references public.wallets(id) on delete restrict,
  amount numeric(20,2) not null,
  currency char(3) not null,
  payment_provider text not null,
  provider_reference text not null,
  transaction_status text not null default 'pending',
  ledger_transaction_id uuid references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  check (amount > 0),
  unique (payment_provider, provider_reference)
);

create table public.campaign_budget_allocations (
  id uuid primary key default gen_random_uuid(),
  campaign_budget_id uuid not null references public.campaign_budgets(id) on delete restrict,
  advertiser_wallet_id uuid not null references public.wallets(id) on delete restrict,
  allocated_amount numeric(20,2) not null,
  allocation_status text not null default 'reserved',
  ledger_transaction_id uuid references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (allocated_amount > 0)
);

create table public.reward_obligations (
  id uuid primary key default gen_random_uuid(),
  placement_id uuid not null unique references public.placements(id) on delete restrict,
  publisher_wallet_id uuid not null references public.wallets(id) on delete restrict,
  reward_amount numeric(20,2) not null,
  currency char(3) not null,
  obligation_status public.reward_status not null default 'pending',
  ledger_transaction_id uuid references public.ledger_transactions(id) on delete restrict,
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  credited_at timestamptz,
  check (reward_amount >= 0)
);

-- Bank details live with the payment provider; only a token and the last digits are kept.
create table public.payout_accounts (
  id uuid primary key default gen_random_uuid(),
  publisher_id uuid not null references public.publishers(id) on delete restrict,
  payment_provider text not null,
  provider_recipient_code text not null,
  bank_name text not null,
  account_name text not null,
  account_last4 char(4) not null,
  name_matches_profile boolean not null default false,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (payment_provider, provider_recipient_code)
);

create table public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  publisher_wallet_id uuid not null references public.wallets(id) on delete restrict,
  amount numeric(20,2) not null,
  currency char(3) not null,
  withdrawal_status public.withdrawal_status not null default 'requested',
  payout_provider text,
  payout_reference text,
  ledger_transaction_id uuid references public.ledger_transactions(id) on delete restrict,
  requested_at timestamptz not null default now(),
  processed_at timestamptz,
  check (amount > 0),
  payout_account_id uuid not null references public.payout_accounts(id) on delete restrict
);

create table public.platform_revenue (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete restrict,
  placement_id uuid references public.placements(id) on delete restrict,
  amount numeric(20,2) not null,
  currency char(3) not null,
  revenue_type text not null,
  ledger_transaction_id uuid references public.ledger_transactions(id) on delete restrict,
  recorded_at timestamptz not null default now(),
  check (amount >= 0)
);
