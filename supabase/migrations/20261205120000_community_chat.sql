-- M12: one channel, with no room, profile or sender location fields.
create function cvp_safety_private.valid_chat_text(body text)
returns boolean
language sql immutable strict
set search_path = ''
as $$
  -- Match the API's trim rules and control-character exclusions (including bidi controls).
  select char_length(body) between 1 and 300
    and body = btrim(body, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
    and body !~ U&'[\0001-\001F\007F-\009F\061C\200E\200F\202A-\202E\2066-\2069]';
$$;
revoke all on function cvp_safety_private.valid_chat_text(text) from public, anon, authenticated, service_role;

create table cvp_safety_private.chat_messages (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete cascade,
  send_id uuid not null,
  alias text not null check (alias ~ '^Người chơi [A-F0-9]{8}$'),
  body text not null check (cvp_safety_private.valid_chat_text(body)),
  created_at timestamptz not null default now(),
  unique (author_id, send_id)
);
create index cvp_chat_recent on cvp_safety_private.chat_messages (created_at desc, id desc);
create index cvp_chat_author_recent on cvp_safety_private.chat_messages (author_id, created_at desc);
alter table cvp_safety_private.chat_messages enable row level security;
revoke all on cvp_safety_private.chat_messages from public, anon, authenticated, service_role;

-- Keep message evidence by reference, not by copying player text into longer-lived report records.
alter table cvp_safety_private.reports
  drop constraint reports_map_id_check,
  add constraint reports_map_id_check check (map_id in ('campus-cvp', 'room-lobby', 'community-chat')),
  add column chat_message_id uuid references cvp_safety_private.chat_messages(id) on delete set null;
create index cvp_report_chat_message on cvp_safety_private.reports (chat_message_id) where chat_message_id is not null;

-- A trusted DB operator can run this even while the chat feature is off.
create function cvp_safety_private.purge_chat()
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(1129730131, 11);
  delete from cvp_safety_private.chat_messages where created_at <= now() - interval '7 days';
end;
$$;
revoke all on function cvp_safety_private.purge_chat() from public, anon, authenticated, service_role;

create function public.cvp_chat(p_action text, p_actor uuid, p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  forbidden constant jsonb := '{"error":"forbidden"}';
  invalid constant jsonb := '{"error":"invalid"}';
  missing constant jsonb := '{"error":"not_found"}';
  limited constant jsonb := '{"error":"rate_limit"}';
  ok constant jsonb := '{"ok":true}';
  uuid_pattern constant text := '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$';
  history_start constant timestamptz := now() - interval '7 days';
  actor_key text := 'account:' || p_actor::text;
  target_key text;
  actor_state jsonb;
  result jsonb;
  hidden_subjects jsonb;
  message_row cvp_safety_private.chat_messages%rowtype;
  message_body text;
  existing_body text;
  action_id uuid;
  reason_code text := p_data ->> 'reason';
  player_alias text;
begin
  if p_action is null or p_action not in ('read', 'send', 'block', 'mute', 'report', 'evidence')
    or jsonb_typeof(p_data) is distinct from 'object' then return invalid; end if;
  if p_actor is null and p_action <> 'read' then return forbidden; end if;

  -- Match M11's lock: block boundaries and case writes cannot interleave with a chat read/write.
  if p_action in ('read', 'evidence') then
    perform pg_advisory_xact_lock_shared(1129730131, 11);
  else
    perform pg_advisory_xact_lock(1129730131, 11);
  end if;
  if p_actor is not null then
    actor_state := public.cvp_safety('state', p_actor, '{}');
    if actor_state -> 'banned' is distinct from 'false'::jsonb
      or p_data -> 'revision' is distinct from actor_state -> 'revision' then return forbidden; end if;
  end if;

  if p_action = 'evidence' then
    if actor_state -> 'moderator' is distinct from 'true'::jsonb then return forbidden; end if;
    if jsonb_typeof(p_data -> 'ids') is distinct from 'array' then return invalid; end if;
    if jsonb_array_length(p_data -> 'ids') > 50 or exists (
      select 1 from jsonb_array_elements_text(p_data -> 'ids') as ids(id)
      where id is null or id !~ uuid_pattern
    ) then return invalid; end if;
    return jsonb_build_object('reports', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'chatText', m.body))
      from cvp_safety_private.reports r
      join cvp_safety_private.chat_messages m on m.id = r.chat_message_id
      where r.id in (select id::uuid from jsonb_array_elements_text(p_data -> 'ids') as ids(id))
        and r.map_id = 'community-chat' and r.resolved_at is null
        and r.reporter <> actor_key and r.subject <> actor_key and m.created_at > history_start
    ), '[]'::jsonb));
  end if;

  -- Do not infer eligibility from OAuth, an alias or moderator rights. Youth chat is not enabled.
  if p_actor is not null and (
    actor_state ->> 'membership' is distinct from 'verified'
    or actor_state ->> 'ageEligibility' is distinct from 'adult'
  ) then return forbidden; end if;

  if p_action = 'read' then
    if p_actor is null then
      -- Only the server may call this; it validates the guest session and supplies M11's temporary filters.
      hidden_subjects := coalesce(p_data -> 'hidden', '[]'::jsonb);
      if jsonb_typeof(hidden_subjects) is distinct from 'array' then return invalid; end if;
      if jsonb_array_length(hidden_subjects) > 1024 or exists (
        select 1 from jsonb_array_elements_text(hidden_subjects) as hidden(id)
        where id is null or id !~ uuid_pattern
      ) then return invalid; end if;
    else
      select coalesce(jsonb_agg(substr(subject, 9)), '[]'::jsonb) into hidden_subjects
      from jsonb_array_elements_text((actor_state -> 'blocks') || (actor_state -> 'mutes')) as hidden(subject);
    end if;
    return jsonb_build_object('canSend', p_actor is not null, 'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'alias', r.alias, 'text', r.body, 'createdAt', r.created_at,
        'own', coalesce(r.author_id = p_actor, false)
      ) order by r.created_at, r.id)
      from (
        select m.* from cvp_safety_private.chat_messages m
        where m.created_at > history_start and not (hidden_subjects ? m.author_id::text)
          and not exists (
            select 1 from cvp_safety_private.account_restrictions where user_id = m.author_id and banned
          )
        order by m.created_at desc, m.id desc
        limit 50
      ) r
    ), '[]'::jsonb));
  end if;

  if coalesce(p_data ->> 'id', '') !~ uuid_pattern then return invalid; end if;
  action_id := (p_data ->> 'id')::uuid;
  if p_action = 'send' then
    message_body := p_data ->> 'text';
    if jsonb_typeof(p_data -> 'text') is distinct from 'string'
      or not cvp_safety_private.valid_chat_text(message_body) then return invalid; end if;

    -- Bound on eligible writes as well as the operator's daily retention job.
    perform cvp_safety_private.purge_chat();
    select body into existing_body from cvp_safety_private.chat_messages where author_id = p_actor and send_id = action_id;
    if found then
      if existing_body = message_body then return ok; end if;
      return '{"error":"conflict"}'::jsonb;
    end if;
    if (
      select count(*) from cvp_safety_private.chat_messages
      where author_id = p_actor and created_at > now() - interval '10 seconds'
    ) >= 4 or exists (
      select 1 from cvp_safety_private.chat_messages
      where author_id = p_actor and created_at > now() - interval '30 seconds' and lower(body) = lower(message_body)
    ) or (
      select count(*) from cvp_safety_private.chat_messages
      where author_id = p_actor and created_at > now() - interval '1 minute'
    ) >= 12 then return limited; end if;
    select alias into player_alias from cvp_safety_private.chat_messages
      where author_id = p_actor order by created_at desc limit 1;
    player_alias := coalesce(player_alias, 'Người chơi ' || upper(left(gen_random_uuid()::text, 8)));
    insert into cvp_safety_private.chat_messages (author_id, send_id, alias, body)
      values (p_actor, action_id, player_alias, message_body);
    return ok;
  end if;

  select * into message_row from cvp_safety_private.chat_messages where id = action_id and created_at > history_start;
  if not found or message_row.author_id = p_actor then return missing; end if;
  target_key := 'account:' || message_row.author_id::text;
  if ((actor_state -> 'blocks') || (actor_state -> 'mutes')) ? target_key
    or exists (
      select 1 from cvp_safety_private.account_restrictions where user_id = message_row.author_id and banned
    ) then return missing; end if;

  if p_action in ('block', 'mute') then
    result := public.cvp_safety('relationship', p_actor, jsonb_build_object(
      'revision', actor_state -> 'revision', 'subject', target_key, 'action', p_action
    ));
    if result = ok then return result || jsonb_build_object('subject', target_key); end if;
    return result;
  end if;

  if reason_code is null or reason_code not in ('harassment', 'unsafe_behavior', 'spam', 'other') then return invalid; end if;
  if exists (
    select 1 from cvp_safety_private.reports where reporter = actor_key and chat_message_id = action_id
  ) then return ok; end if;
  -- Same cross-feature per-reporter limit as M11 room reports.
  if (
    select count(*) from cvp_safety_private.reports
    where reporter = actor_key and created_at > now() - interval '1 hour'
  ) >= 5 then return limited; end if;
  insert into cvp_safety_private.reports (reporter, subject, reason, map_id, target_alias, chat_message_id)
    values (actor_key, target_key, reason_code, 'community-chat', message_row.alias, action_id);
  return ok;
end;
$$;
revoke all on function public.cvp_chat(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cvp_chat(text, uuid, jsonb) to service_role;
