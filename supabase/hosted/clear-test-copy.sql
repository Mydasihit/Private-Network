-- ERASES EVERYTHING this app put in the project: accounts, records, files and scheduled jobs.
-- Cannot be undone. Only for turning the test copy into production, and only with Mark's yes.
-- It refuses to run on a database that takes real money.
begin;
do $$
begin
  if exists (select 1 from public.platform_settings where key = 'payment_mode' and value = '"live"')
     or exists (select 1 from public.funding_transactions where payment_provider = 'bank_transfer') then
    raise exception 'This database takes real money. Nothing was erased.';
  end if;
end $$;

select cron.unschedule(jobid) from cron.job where jobname in ('advance-campaigns', 'advance-placements');

-- Storage normally refuses deletes by SQL. The rows go here; the few sample pictures behind them cannot be reached again.
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects;
delete from storage.buckets;
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'storage' loop
    execute format('drop policy %I on storage.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Everything in private goes, with the triggers on auth.users. The public schema itself stays, with its permissions.
drop schema private cascade;
do $$
declare r record;
begin
  for r in select c.relname, c.relkind from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'v', 'p', 'm') loop
    execute format('drop %s if exists public.%I cascade', case r.relkind when 'v' then 'view' when 'm' then 'materialized view' else 'table' end, r.relname);
  end loop;
  for r in select p.oid::regprocedure::text f from pg_proc p where p.pronamespace = 'public'::regnamespace loop
    execute 'drop routine if exists ' || r.f || ' cascade';
  end loop;
  for r in select t.typname from pg_type t left join pg_class c on c.oid = t.typrelid
           where t.typnamespace = 'public'::regnamespace and (t.typtype in ('e', 'd') or c.relkind = 'c') loop
    execute format('drop type if exists public.%I cascade', r.typname);
  end loop;
end $$;

delete from auth.users;
truncate supabase_migrations.schema_migrations;
commit;

-- Every number has to be 0 before the migrations are applied.
select (select count(*) from auth.users) as accounts,
  (select count(*) from pg_class where relnamespace = 'public'::regnamespace) as public_relations,
  (select count(*) from pg_proc where pronamespace = 'public'::regnamespace) as public_functions,
  (select count(*) from pg_type where typnamespace = 'public'::regnamespace) as public_types,
  (select count(*) from pg_namespace where nspname = 'private') as private_schema,
  (select count(*) from storage.objects) + (select count(*) from storage.buckets) as files,
  (select count(*) from cron.job) as jobs;
