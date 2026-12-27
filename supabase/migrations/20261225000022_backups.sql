-- A daily copy of the records, kept outside this database. The free database plan has no backups to
-- count on, and losing the record of who is owed money is the worst thing that could happen.
-- See docs/decisions/0011.

-- The backup job proves itself with a long random key. Only its fingerprint is kept here.
create table private.backup_key (
  only_one boolean primary key default true check (only_one),
  key_hash bytea not null
);
create table private.backup_runs (
  id uuid primary key default gen_random_uuid(),
  saved_at timestamptz not null default now(),
  row_count integer not null check (row_count > 0)
);
alter table private.backup_key enable row level security;
alter table private.backup_runs enable row level security;
revoke all on private.backup_key, private.backup_runs from public, anon, authenticated;

create function private.require_backup_key(p_key text)
returns void
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_key is null or length(p_key) < 40
     or not exists (select 1 from private.backup_key where key_hash = sha256(convert_to(p_key, 'UTF8'))) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
end;
$$;

-- Everything in one statement, so the ledger in the copy adds up. Left out: visits and messages, which
-- grow fast and can be lost, and passwords, which people can reset.
create function public.export_records(p_key text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_query text;
  v_result jsonb;
begin
  perform private.require_backup_key(p_key);
  select string_agg(format('select %L as name, (select coalesce(jsonb_agg(to_jsonb(t)), ''[]'') from %I.%I t) as rows',
    n.nspname || '.' || c.relname, n.nspname, c.relname), ' union all ')
  into v_query
  from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where c.relkind = 'r' and (n.nspname = 'public' or (n.nspname = 'private' and c.relname = 'payout_account_numbers'))
    and c.relname not in ('tracking_events', 'notifications', 'outbox_events');
  v_query := v_query || ' union all select ''auth.users'', (select coalesce(jsonb_agg(jsonb_build_object(
    ''id'', id, ''email'', email, ''created_at'', created_at)), ''[]'') from auth.users)';
  execute 'select jsonb_object_agg(name, rows) from (' || v_query || ') x' into v_result;
  return jsonb_build_object('taken_at', now(), 'tables', v_result);
end;
$$;

create function public.backup_saved(p_key text, p_rows integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform private.require_backup_key(p_key);
  insert into private.backup_runs (row_count) values (p_rows);
end;
$$;

-- Empty until a backup job is set up, so a local copy does not complain.
create function public.backup_status()
returns table (saved_at timestamptz, late boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform private.require_permission('finance.read');
  return query
    select r.last_saved, coalesce(r.last_saved < now() - interval '36 hours', true)
    from private.backup_key k cross join (select max(b.saved_at) as last_saved from private.backup_runs b) r;
end;
$$;

revoke execute on function private.require_backup_key from public, anon, authenticated;
revoke execute on function public.export_records, public.backup_saved, public.backup_status from public, anon, authenticated;
grant execute on function public.export_records, public.backup_saved to anon;
grant execute on function public.backup_status to authenticated;
