-- Fixed lists of states used across the marketplace.

create type public.account_status as enum (
  'active',
  'suspended',
  'deactivated'
);

create type public.verification_status as enum (
  'unverified',
  'pending',
  'verified',
  'rejected',
  'expired'
);

create type public.campaign_status as enum (
  'draft',
  'pending_review',
  'approved',
  'scheduled',
  'active',
  'paused',
  'completed',
  'cancelled',
  'rejected'
);

create type public.opportunity_status as enum (
  'open',
  'paused',
  'filled',
  'expired',
  'cancelled'
);

create type public.match_status as enum (
  'offered',
  'viewed',
  'accepted',
  'declined',
  'expired',
  'withdrawn'
);

create type public.placement_status as enum (
  'initiated',
  'ready_to_publish',
  'awaiting_evidence',
  'submitted',
  'under_verification',
  'approved',
  'rejected',
  'reward_pending',
  'reward_credited',
  'completed',
  'cancelled',
  'expired'
);

create type public.reward_status as enum (
  'pending',
  'approved',
  'credited',
  'reversed',
  'cancelled'
);

create type public.wallet_status as enum (
  'active',
  'frozen',
  'closed'
);

create type public.ledger_side as enum (
  'debit',
  'credit'
);

create type public.withdrawal_status as enum (
  'requested',
  'under_review',
  'approved',
  'processing',
  'paid',
  'rejected',
  'cancelled',
  'failed'
);

create type public.review_decision as enum (
  'approved',
  'rejected',
  'revision_requested'
);

create type public.case_status as enum (
  'open',
  'under_review',
  'resolved',
  'closed',
  'escalated'
);

-- A publisher starts as pending and becomes active when an admin verifies them.
create type public.publisher_status as enum (
  'pending',
  'active',
  'suspended',
  'deactivated'
);

-- Where a claim about an audience came from (Domain Model 6.5).
create type public.data_provenance as enum (
  'declared',
  'verified',
  'inferred',
  'historical'
);
