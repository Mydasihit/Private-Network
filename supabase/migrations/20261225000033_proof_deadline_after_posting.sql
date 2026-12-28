-- A Status lasts 24 hours and the screenshot is taken between hours 12 and 24. The deadline counted only
-- from accepting, so someone who posted late had less than that. Posting now guarantees 36 hours: the
-- whole life of the Status, and 12 more to send the screenshot. It never shortens a deadline.
create function private.proof_deadline(p_due timestamptz, p_posted timestamptz)
returns timestamptz
language sql immutable set search_path = ''
as $$ select greatest(p_due, p_posted + interval '36 hours'); $$;
revoke execute on function private.proof_deadline from public, anon, authenticated;

create or replace function public.mark_posted(p_placement_id uuid)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_row public.placements := private.lock_own_placement(p_placement_id);
begin
  if v_row.placement_status = 'awaiting_evidence' then return; end if;
  if v_row.placement_status <> 'ready_to_publish' or now() > v_row.evidence_due_at - private.minimum_live() then
    raise exception 'The time to post this has passed.';
  end if;
  update public.placements set published_at = now(), evidence_due_at = private.proof_deadline(evidence_due_at, now())
  where id = p_placement_id;
  perform private.set_placement_status(p_placement_id, 'awaiting_evidence');
end;
$$;

-- People who have posted and still owe proof get the same time.
update public.placements set evidence_due_at = private.proof_deadline(evidence_due_at, published_at)
where placement_status = 'awaiting_evidence' and now() <= evidence_due_at
  and evidence_due_at < private.proof_deadline(evidence_due_at, published_at);
