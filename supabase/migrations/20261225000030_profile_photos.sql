-- A person's profile photo. Private: only they and staff who may read publisher profiles can open it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

-- Each person has a folder named after their account.
create policy "People add their photo" on storage.objects for insert to authenticated
with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "People and staff see photos" on storage.objects for select to authenticated
using (bucket_id = 'photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.has_permission('publishers.read'))));
create policy "People delete their photo" on storage.objects for delete to authenticated
using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Null takes the photo away.
create function public.set_profile_photo(p_path text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_user uuid := private.require_active_user();
begin
  if p_path is not null and ((storage.foldername(p_path))[1] is distinct from v_user::text
      or not exists (select 1 from storage.objects where bucket_id = 'photos' and name = p_path)) then
    raise exception 'Choose the photo again.';
  end if;
  update public.profiles set avatar_path = p_path where id = v_user;
end;
$$;
revoke execute on function public.set_profile_photo(text) from public, anon;
grant execute on function public.set_profile_photo(text) to authenticated;
