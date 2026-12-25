-- Private test copy only. Run once, after the migrations, on a hosted project that
-- nobody outside the team can use. Never run it on a project that holds real money.

begin;

-- 1. Only invited emails can get an account. The database refuses everyone else, so
--    calling Supabase's sign-up address directly does not get around the closed door.
create table private.invited_emails (
  email text primary key check (email = lower(btrim(email))),
  invited_at timestamptz not null default now()
);
alter table private.invited_emails enable row level security;
revoke all on private.invited_emails from public, anon, authenticated;

create function private.require_invitation()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from private.invited_emails where email = lower(new.email)) then
    raise exception 'This is a private test copy. Sign-up is by invitation.';
  end if;
  return new;
end;
$$;
revoke execute on function private.require_invitation() from public, anon, authenticated;

create trigger require_invitation
before insert or update of email on auth.users
for each row execute function private.require_invitation();

-- 2. Pretend payments, clearly labelled as test money in the app.
update public.platform_settings set value = '"sandbox"' where key = 'payment_mode';

commit;
