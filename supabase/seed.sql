-- Local development only. Never run this against a shared or live project:
-- it lets people credit their wallets with pretend money.
update public.platform_settings set value = '"sandbox"' where key = 'payment_mode';
