-- Private test copy only, after test-copy.sql. Lets anyone who can open the copy make an account,
-- up to 200 accounts in all. Listed emails still work past that. Run it again to change the limit.
create or replace function private.require_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from auth.users) >= 200
     and not exists (select 1 from private.invited_emails where email = lower(new.email)) then
    raise exception 'This private test copy is full.';
  end if;
  return new;
end;
$$;

-- Lets a tester finish the whole journey in one sitting. Production keeps 12 hours and 1,000 naira.
update public.platform_settings set value = '0' where key = 'evidence_minimum_hours_live';
update public.platform_settings set value = '100' where key = 'withdrawal_minimum';
