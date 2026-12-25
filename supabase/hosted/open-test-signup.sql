-- Private test copy only, after test-copy.sql. Lets anyone who can open the copy make an account,
-- up to 40 accounts in all. Listed emails still work past that. Run it again to change the limit.
create or replace function private.require_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from auth.users) >= 40
     and not exists (select 1 from private.invited_emails where email = lower(new.email)) then
    raise exception 'This private test copy is full.';
  end if;
  return new;
end;
$$;
