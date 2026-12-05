-- Distinguish a fresh send from an idempotent retry without changing public chat results.
do $$
declare
  definition text := pg_get_functiondef('public.cvp_chat(text,uuid,jsonb)'::regprocedure);
  previous text := 'values (p_actor, action_id, player_alias, message_body);' || chr(10) || '    return ok;';
  next text := 'values (p_actor, action_id, player_alias, message_body);' || chr(10)
    || '    return ok || ''{"inserted":true}''::jsonb;';
begin
  if strpos(definition, previous) = 0 then
    raise exception 'Unexpected chat insert; refusing to alter cvp_chat';
  end if;
  execute replace(definition, previous, next);
end
$$;
