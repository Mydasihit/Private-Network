-- Production only. Run once, after the migrations, on a database that has never held test money.
-- The database refuses this if it has. Businesses still cannot top up until an administrator
-- enters the receiving bank account under Admin, Settings.
update public.platform_settings set value = '"live"', updated_at = now() where key = 'payment_mode';
