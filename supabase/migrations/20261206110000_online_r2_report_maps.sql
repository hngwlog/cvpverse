-- Keep the M11 authorization and rate limits unchanged; extend only the report source allowlist.
alter table cvp_safety_private.reports
  drop constraint reports_map_id_check,
  add constraint reports_map_id_check
    check (map_id in ('campus-cvp', 'room-lobby', 'room-corridor', 'room-library',
      'room-classroom', 'room-computer-lab', 'room-science-lab', 'room-lounge', 'community-chat'));

do $$
declare
  definition text := pg_get_functiondef('public.cvp_safety(text,uuid,jsonb)'::regprocedure);
  old_check constant text := 'p_data ->> ''mapId'' not in (''campus-cvp'', ''room-lobby'', ''room-corridor'', ''room-library'')';
  new_check constant text := 'p_data ->> ''mapId'' not in (''campus-cvp'', ''room-lobby'', ''room-corridor'', ''room-library'', ''room-classroom'', ''room-computer-lab'', ''room-science-lab'', ''room-lounge'')';
begin
  if strpos(definition, old_check) = 0 then
    raise exception 'Unexpected R1 report source validation; refusing to alter cvp_safety';
  end if;
  execute replace(definition, old_check, new_check);
end
$$;
