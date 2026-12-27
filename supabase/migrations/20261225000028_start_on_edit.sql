-- Moving a scheduled campaign's start date to today starts it at once, instead of at the next check by advance_campaigns.
do $do$
declare
  v_old text := $q$  insert into public.campaign_objectives (campaign_id, objective_type) values (v_id, p_objective);
$q$;
  v_def text := pg_get_functiondef('public.save_campaign_details(uuid, uuid, text, text, text, text, date, date)'::regprocedure);
begin
  if position(v_old in v_def) = 0 then raise exception 'save_campaign_details has changed'; end if;
  execute replace(v_def, v_old, v_old || $q$  if v_campaign.campaign_status = 'scheduled' and p_start_date <= v_today then
    perform private.set_campaign_status(v_id, 'active');
    perform private.tell_business(v_id, 'Your campaign has started', null);
  end if;
$q$);
end;
$do$;
