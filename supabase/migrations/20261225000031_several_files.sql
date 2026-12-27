-- A campaign can hold up to five images and videos. Each person who accepts chooses the one they will post.

alter table public.campaign_creatives
  -- Files that were replaced stay, for the people who accepted them, but are no longer offered.
  add column is_current boolean not null default true,
  add column position smallint not null default 1;
update public.campaign_creatives set is_current = is_primary;

-- Waiting changes used to name one file.
update public.campaign_edits
set changes = changes - 'creative_asset_id' || jsonb_build_object('creative_asset_ids', jsonb_build_array(changes -> 'creative_asset_id'))
where changes ? 'creative_asset_id';

create or replace function private.shown_content(p_campaign_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('name', c.name, 'product_or_service', c.product_or_service, 'description', c.description,
    'caption', c.caption, 'call_to_action', c.call_to_action, 'destination_url', c.destination_url,
    'instructions', (select h.channel_requirements ->> 'instructions' from public.campaign_channels h
                     where h.campaign_id = c.id and h.channel = 'whatsapp_status'),
    'creative_asset_ids', (select jsonb_agg(k.creative_asset_id order by k.position) from public.campaign_creatives k
                           where k.campaign_id = c.id and k.is_current))
  from public.campaigns c where c.id = p_campaign_id;
$$;

-- Makes these the campaign's files, in this order. The first one is its cover.
create function private.set_campaign_files(p_campaign_id uuid, p_assets uuid[], p_approval text)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.campaign_creatives set is_primary = false, is_current = false where campaign_id = p_campaign_id;
  insert into public.campaign_creatives (campaign_id, creative_asset_id, is_primary, position, approval_status)
  select p_campaign_id, a.id, a.n = 1, a.n, p_approval from unnest(p_assets) with ordinality a(id, n)
  on conflict (campaign_id, creative_asset_id) do update
    set is_current = true, is_primary = excluded.is_primary, position = excluded.position, approval_status = excluded.approval_status;
end;
$$;

-- p_files lists every file the campaign should have, by its place in storage. Null keeps the files as they are.
create function public.save_campaign_content(
  p_campaign_id uuid, p_files text[], p_caption text, p_call_to_action text,
  p_destination_url text, p_instructions text, p_rights_confirmed boolean
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_campaign public.campaigns := private.lock_editable(p_campaign_id);
  v_live boolean := private.is_live(v_campaign.campaign_status);
  v_path text;
  v_file storage.objects;
  v_asset uuid;
  v_assets uuid[] := '{}';
  v_call text := nullif(left(btrim(p_call_to_action), 60), '');
  v_instructions text := nullif(left(btrim(p_instructions), 500), '');
begin
  if length(btrim(coalesce(p_caption, ''))) not between 1 and 600 then
    raise exception 'Write the words people will share, up to 600 characters.';
  end if;
  if p_destination_url is null or p_destination_url !~* '^https://[^/\s]+\.[^/\s]+' or length(p_destination_url) > 500 then
    raise exception 'Enter the web page people should open, starting with https://';
  end if;
  if p_rights_confirmed is not true then
    raise exception 'Confirm that you have the right to use this content.';
  end if;
  if cardinality(p_files) = 0
     or (p_files is null and not exists (select 1 from public.campaign_creatives where campaign_id = p_campaign_id)) then
    raise exception 'Add an image or video.';
  end if;
  if cardinality(p_files) > 5 then
    raise exception 'Use 5 images and videos or fewer.';
  end if;

  foreach v_path in array coalesce(p_files, '{}') loop
    select id into v_asset from public.creative_assets
    where storage_path = v_path and advertiser_id = v_campaign.advertiser_id order by created_at limit 1;
    if v_asset is null then
      select * into v_file from storage.objects where bucket_id = 'creatives' and name = v_path;
      if v_file.id is null or (storage.foldername(v_path))[1] <> v_campaign.advertiser_id::text then
        raise exception 'A file did not upload. Choose it again.';
      end if;
      -- Type and size come from storage, not from what the browser says.
      insert into public.creative_assets (advertiser_id, title, asset_type, storage_path, mime_type, file_size_bytes,
                                          created_by, rights_confirmed_by, rights_confirmed_at)
      values (v_campaign.advertiser_id, v_campaign.name,
              case when v_file.metadata ->> 'mimetype' like 'video/%' then 'video' else 'image' end,
              v_path, v_file.metadata ->> 'mimetype', (v_file.metadata ->> 'size')::bigint,
              (select auth.uid()), (select auth.uid()), now())
      returning id into v_asset;
    end if;
    if v_asset <> all (v_assets) then
      v_assets := v_assets || v_asset;
    end if;
  end loop;

  if v_live then
    perform private.propose_edit(p_campaign_id, jsonb_build_object('caption', btrim(p_caption), 'call_to_action', v_call,
        'destination_url', btrim(p_destination_url), 'instructions', v_instructions)
      || case when p_files is null then '{}'::jsonb else jsonb_build_object('creative_asset_ids', to_jsonb(v_assets)) end);
    return;
  end if;
  if p_files is not null then
    -- Nobody has accepted a campaign that was never approved, so files taken out can go.
    delete from public.campaign_creatives where campaign_id = p_campaign_id;
    perform private.set_campaign_files(p_campaign_id, v_assets, 'pending');
  end if;
  update public.campaigns set caption = btrim(p_caption), call_to_action = v_call, destination_url = btrim(p_destination_url)
  where id = p_campaign_id;
  insert into public.campaign_channels (campaign_id, channel, channel_requirements)
  values (p_campaign_id, 'whatsapp_status', jsonb_strip_nulls(jsonb_build_object('instructions', v_instructions)))
  on conflict (campaign_id, channel) do update set channel_requirements = excluded.channel_requirements;
end;
$$;

do $do$
declare
  v_old text;
  v_def text;
begin
  -- Approving changes.
  v_def := pg_get_functiondef('public.decide_campaign_edit(uuid, integer, boolean, text)'::regprocedure);
  v_old := substring(v_def from $q$    if v_edit\.changes \? 'creative_asset_id' then.*?    end if;\n$q$);
  if v_old is null then raise exception 'decide_campaign_edit has changed'; end if;
  execute replace(v_def, v_old, $q$    if v_edit.changes ? 'creative_asset_ids' then
      perform private.set_campaign_files(v_campaign.id, array(select jsonb_array_elements_text(v_new -> 'creative_asset_ids'))::uuid[], 'approved');
      update public.distribution_opportunities set creative_asset_id = (v_new -> 'creative_asset_ids' ->> 0)::uuid where campaign_id = v_campaign.id;
    end if;
$q$);

  -- What publishers see.
  v_def := pg_get_functiondef('private.publisher_opportunities(uuid, uuid)'::regprocedure);
  v_old := 'b.block, f.missing, f.needs, f.closeness';
  if position(v_old in v_def) = 0 or position('closeness numeric)' in v_def) = 0 then raise exception 'publisher_opportunities has changed'; end if;
  v_def := replace(replace(v_def, 'closeness numeric)', 'closeness numeric, files jsonb)'), v_old, v_old || $q$,
    (select jsonb_agg(jsonb_build_object('id', cs.id, 'type', cs.asset_type, 'path', cs.storage_path) order by k.position)
     from public.campaign_creatives k join public.creative_assets cs on cs.id = k.creative_asset_id
     where k.campaign_id = c.id and k.is_current)$q$);
  drop function private.publisher_opportunities(uuid, uuid);
  alter type public.publisher_opportunity add attribute files jsonb;
  execute v_def;

  -- Accepting.
  v_def := pg_get_functiondef('public.accept_opportunity(uuid, numeric)'::regprocedure);
  v_old := v_def;
  v_def := replace(v_def, 'p_expected_reward numeric)', 'p_expected_reward numeric, p_creative_asset_id uuid DEFAULT NULL::uuid)');
  v_def := replace(v_def, E'  v_rule public.campaign_reward_rules;\n', E'  v_rule public.campaign_reward_rules;\n  v_file jsonb;\n');
  v_def := replace(v_def, E'  select * into strict v_quote from', $q$  select f into v_file from jsonb_array_elements(v_match.files) f
  where f ->> 'id' = p_creative_asset_id::text or (p_creative_asset_id is null and jsonb_array_length(v_match.files) = 1);
  if v_file is null then
    raise exception 'Choose the image or video you will post.';
  end if;

  select * into strict v_quote from$q$);
  v_def := replace(v_def, 'v_pub.id, o.creative_asset_id, h.id', $q$v_pub.id, (v_file ->> 'id')::uuid, h.id$q$);
  v_def := replace(v_def, $q$'asset_type', v_match.asset_type, 'storage_path', v_match.storage_path$q$, $q$'asset_type', v_file ->> 'type', 'storage_path', v_file ->> 'path'$q$);
  if (length(v_def) - length(replace(v_def, 'v_file', ''))) / 6 <> 6 or position('p_creative_asset_id uuid' in v_def) = 0 then
    raise exception 'accept_opportunity has changed';
  end if;
  drop function public.accept_opportunity(uuid, numeric);
  execute v_def;
end;
$do$;

revoke execute on all functions in schema private from public, anon;
revoke execute on function public.save_campaign_content(uuid, text[], text, text, text, text, boolean), public.accept_opportunity from public, anon;
grant execute on function public.save_campaign_content(uuid, text[], text, text, text, text, boolean), public.accept_opportunity to authenticated;
