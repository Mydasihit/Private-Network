-- Lets the backup job hand over its key by itself, so nobody has to send the key to anyone.
-- It works once, and only while a window opened by SQL is open:
--   insert into private.backup_key_window (open_until) values (now() + interval '1 hour');
create table private.backup_key_window (
  only_one boolean primary key default true check (only_one),
  open_until timestamptz not null
);
alter table private.backup_key_window enable row level security;
revoke all on private.backup_key_window from public, anon, authenticated;

create function public.register_backup_key(p_key text)
returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  if p_key is null or length(p_key) < 40 then
    return false;
  end if;
  -- Taking the window away first means two callers cannot both use it.
  delete from private.backup_key_window where open_until > now();
  if not found then
    return false;
  end if;
  insert into private.backup_key (key_hash) values (sha256(convert_to(p_key, 'UTF8')))
  on conflict (only_one) do update set key_hash = excluded.key_hash;
  return true;
end;
$$;
revoke execute on function public.register_backup_key from public, anon, authenticated;
grant execute on function public.register_backup_key to anon;
