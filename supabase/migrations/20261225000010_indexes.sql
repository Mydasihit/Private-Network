-- Indexes for foreign keys and common queries.

-- Publisher intelligence
create index idx_social_accounts_publisher
on public.social_accounts(publisher_id);

create index idx_audience_profiles_publisher
on public.audience_profiles(publisher_id);

create index idx_audience_segments_profile
on public.audience_segments(audience_profile_id);

-- Campaign management
create index idx_campaigns_advertiser
on public.campaigns(advertiser_id);

create index idx_campaigns_status
on public.campaigns(campaign_status);

create index idx_campaign_creatives_campaign
on public.campaign_creatives(campaign_id);

create index idx_campaign_channels_campaign
on public.campaign_channels(campaign_id);

-- Distribution
create index idx_opportunities_campaign
on public.distribution_opportunities(campaign_id);

create index idx_opportunities_status
on public.distribution_opportunities(opportunity_status);

create index idx_publisher_matches_publisher
on public.publisher_matches(publisher_id);

create index idx_placements_publisher
on public.placements(publisher_id);

create index idx_placements_campaign
on public.placements(campaign_id);

create index idx_placements_status
on public.placements(placement_status);

create index idx_placement_evidence_placement
on public.placement_evidence(placement_id);

-- Attribution
create index idx_tracking_events_link
on public.tracking_events(tracking_link_id);

create index idx_tracking_events_occurred
on public.tracking_events(occurred_at);

create index idx_conversion_events_campaign
on public.conversion_events(campaign_id);

create index idx_attribution_conversion
on public.attribution_records(conversion_event_id);

-- Finance
create index idx_ledger_entries_transaction
on public.ledger_entries(ledger_transaction_id);

create index idx_ledger_entries_account
on public.ledger_entries(financial_account_id);

create index idx_funding_transactions_wallet
on public.funding_transactions(advertiser_wallet_id);

create index idx_reward_obligations_wallet
on public.reward_obligations(publisher_wallet_id);

create index idx_withdrawals_wallet
on public.withdrawal_requests(publisher_wallet_id);

-- Operations
create index idx_verification_cases_status
on public.verification_cases(case_status);

create index idx_moderation_cases_status
on public.moderation_cases(case_status);

create index idx_disputes_placement
on public.disputes(placement_id);
