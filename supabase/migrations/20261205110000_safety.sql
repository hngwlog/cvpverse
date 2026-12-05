-- M11: moderation tables are not exposed by PostgREST. The RPC is service-role only.
create schema cvp_safety_private;
revoke all on schema cvp_safety_private from public, anon, authenticated, service_role;

create table cvp_safety_private.account_restrictions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision integer not null check (revision > 0),
  banned boolean not null
);

create table cvp_safety_private.relationships (
  actor_id uuid not null references auth.users(id) on delete cascade,
  subject_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('block', 'mute')),
  primary key (actor_id, subject_id, kind),
  check (actor_id <> subject_id)
);
create index cvp_safety_relationship_reverse on cvp_safety_private.relationships (subject_id, kind, actor_id);

create table cvp_safety_private.reports (
  id uuid primary key default gen_random_uuid(),
  reporter text not null,
  subject text not null,
  reason text not null check (reason in ('harassment', 'unsafe_behavior', 'spam', 'other')),
  map_id text not null check (map_id in ('campus-cvp', 'room-lobby')),
  target_alias text not null check (target_alias ~ '^(Khách|Người chơi) [A-F0-9]{8}$'),
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (reporter <> subject)
);
create index cvp_safety_reports_rate on cvp_safety_private.reports (reporter, created_at);
create index cvp_safety_reports_pending on cvp_safety_private.reports (created_at, id) where resolved_at is null;

-- Preserve an outstanding request across Auth deletion until an operator confirms it.
create table cvp_safety_private.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid,
  created_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (resolved_at is not null or user_id is not null)
);
create unique index cvp_safety_one_pending_deletion
  on cvp_safety_private.deletion_requests (user_id) where resolved_at is null;

create table cvp_safety_private.decisions (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  case_id uuid not null,
  action text not null check (action in ('dismiss', 'revoke', 'ban', 'complete_deletion', 'dismiss_deletion')),
  reason text not null check (reason in ('confirmed', 'insufficient_evidence', 'safety_risk')),
  decided_at timestamptz not null default now()
);

alter table cvp_safety_private.account_restrictions enable row level security;
alter table cvp_safety_private.relationships enable row level security;
alter table cvp_safety_private.reports enable row level security;
alter table cvp_safety_private.deletion_requests enable row level security;
alter table cvp_safety_private.decisions enable row level security;
revoke all on all tables in schema cvp_safety_private from public, anon, authenticated, service_role;

-- Preserve M09 ownership policies while also denying direct JWT access once banned.
-- This helper cannot look up another account.
create function public.cvp_current_account_not_banned()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select not exists (
    select 1 from cvp_safety_private.account_restrictions
    where user_id = (select auth.uid()) and banned
  );
$$;
revoke all on function public.cvp_current_account_not_banned() from public, anon;
grant execute on function public.cvp_current_account_not_banned() to authenticated;

create policy moderation_profile_gate on public.cvp_profiles
  as restrictive for all to authenticated
  using ((select public.cvp_current_account_not_banned()))
  with check ((select public.cvp_current_account_not_banned()));

create function public.cvp_safety(p_action text, p_actor uuid, p_data jsonb)
returns jsonb
language plpgsql security definer
set search_path = ''
as $$
declare
  forbidden constant jsonb := '{"error":"forbidden"}';
  invalid constant jsonb := '{"error":"invalid"}';
  missing constant jsonb := '{"error":"not_found"}';
  conflict constant jsonb := '{"error":"conflict"}';
  limited constant jsonb := '{"error":"rate_limit"}';
  ok constant jsonb := '{"ok":true}';
  subject_pattern constant text := '^(guest:[a-f0-9]{16}|account:[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12})$';
  uuid_pattern constant text := '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$';
  actor_key text := 'account:' || p_actor::text;
  target_key text := p_data ->> 'subject';
  reporter_key text := p_data ->> 'reporter';
  action_code text := p_data ->> 'action';
  reason_code text := p_data ->> 'reason';
  age_status text;
  membership_status text;
  is_moderator boolean;
  current_revision integer;
  next_revision integer;
  is_banned boolean;
  relationship_kind text;
  target_account uuid;
  case_id uuid;
  report_row cvp_safety_private.reports%rowtype;
  deletion_row cvp_safety_private.deletion_requests%rowtype;
begin
  if p_action is null or p_action not in ('state', 'report', 'relationship', 'queue', 'decision', 'deletion')
    or jsonb_typeof(p_data) is distinct from 'object' then
    return invalid;
  end if;
  if p_actor is null and p_action <> 'report' then return forbidden; end if;

  -- Serialize the small mutation RPCs in this single-process playtest. Check revision,
  -- authorization and case status after acquiring the lock, before performing any write.
  if p_action not in ('state', 'queue') then
    perform pg_advisory_xact_lock(1129730131, 11);
  end if;
  if p_actor is not null then
    if not exists (select 1 from auth.users where id = p_actor and not is_anonymous) then return forbidden; end if;
    select revision, banned into current_revision, is_banned
      from cvp_safety_private.account_restrictions where user_id = p_actor;
    current_revision := coalesce(current_revision, 0);
    is_banned := coalesce(is_banned, false);
    select exists (select 1 from public.cvp_roles where user_id = p_actor and role = 'moderator')
      into is_moderator;
    if p_action <> 'state' and (is_banned or p_data -> 'revision' is distinct from to_jsonb(current_revision)) then
      return forbidden;
    end if;
  end if;

  if p_action = 'state' then
    select status into age_status from public.cvp_age_eligibility where user_id = p_actor;
    select status into membership_status from public.cvp_memberships where user_id = p_actor;
    return jsonb_build_object(
      'revision', current_revision,
      'banned', is_banned,
      'moderator', is_moderator and not is_banned,
      'membership', coalesce(membership_status, 'unverified'),
      'ageEligibility', coalesce(age_status, 'unknown'),
      'blocks', coalesce((
        select jsonb_agg('account:' || related_id::text order by related_id)
        from (
          select subject_id as related_id from cvp_safety_private.relationships
            where actor_id = p_actor and kind = 'block'
          union
          select actor_id from cvp_safety_private.relationships
            where subject_id = p_actor and kind = 'block'
        ) related
      ), '[]'::jsonb),
      'ownBlocks', coalesce((
        select jsonb_agg('account:' || subject_id::text order by subject_id)
        from cvp_safety_private.relationships where actor_id = p_actor and kind = 'block'
      ), '[]'::jsonb),
      'mutes', coalesce((
        select jsonb_agg('account:' || subject_id::text order by subject_id)
        from cvp_safety_private.relationships where actor_id = p_actor and kind = 'mute'
      ), '[]'::jsonb)
    );
  end if;

  if p_action = 'report' then
    if reporter_key is null or reporter_key !~ subject_pattern
      or (p_actor is null and reporter_key not like 'guest:%')
      or (p_actor is not null and reporter_key <> actor_key)
      or target_key is null or target_key !~ subject_pattern or target_key = reporter_key
      or reason_code is null or reason_code not in ('harassment', 'unsafe_behavior', 'spam', 'other')
      or p_data ->> 'mapId' is null or p_data ->> 'mapId' not in ('campus-cvp', 'room-lobby')
      or p_data ->> 'targetAlias' is null or p_data ->> 'targetAlias' !~ '^(Khách|Người chơi) [A-F0-9]{8}$' then
      return invalid;
    end if;
    if target_key like 'account:%' and not exists (
      select 1 from auth.users where id = substring(target_key from 9)::uuid and not is_anonymous
    ) then return missing; end if;
    if (
      select count(*) from cvp_safety_private.reports
      where reporter = reporter_key and created_at > now() - interval '1 hour'
    ) >= 5 then return limited; end if;
    insert into cvp_safety_private.reports (reporter, subject, reason, map_id, target_alias)
    values (reporter_key, target_key, reason_code, p_data ->> 'mapId', p_data ->> 'targetAlias');
    return ok;
  end if;

  if p_action = 'relationship' then
    if action_code is null or action_code not in ('block', 'unblock', 'mute', 'unmute')
      or target_key is null or target_key !~ subject_pattern or target_key not like 'account:%'
      or target_key = actor_key then return invalid; end if;
    target_account := substring(target_key from 9)::uuid;
    relationship_kind := case when action_code in ('block', 'unblock') then 'block' else 'mute' end;
    if action_code in ('block', 'mute') then
      if not exists (select 1 from auth.users where id = target_account and not is_anonymous) then return missing; end if;
      if exists (
        select 1 from cvp_safety_private.relationships
        where actor_id = p_actor and subject_id = target_account and kind = relationship_kind
      ) then return ok; end if;
      if (select count(*) from cvp_safety_private.relationships where actor_id = p_actor) >= 250 then return limited; end if;
      insert into cvp_safety_private.relationships (actor_id, subject_id, kind)
      values (p_actor, target_account, relationship_kind);
    else
      delete from cvp_safety_private.relationships
        where actor_id = p_actor and subject_id = target_account and kind = relationship_kind;
    end if;
    return ok;
  end if;

  if p_action = 'deletion' then
    if exists (
      select 1 from cvp_safety_private.deletion_requests where user_id = p_actor
        and (resolved_at is null or created_at > now() - interval '1 day')
    ) then return ok; end if;
    insert into cvp_safety_private.deletion_requests (user_id) values (p_actor);
    return ok;
  end if;

  if not is_moderator then return forbidden; end if;
  if p_action = 'queue' then
    return jsonb_build_object(
      'reports', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', r.id, 'reason', r.reason, 'createdAt', r.created_at, 'mapId', r.map_id, 'targetAlias', r.target_alias
        ) order by r.created_at, r.id)
        from (
          select id, reason, created_at, map_id, target_alias from cvp_safety_private.reports
          where resolved_at is null and reporter <> actor_key and subject <> actor_key
          order by created_at, id limit 50
        ) r
      ), '[]'::jsonb),
      'deletions', coalesce((
        select jsonb_agg(jsonb_build_object('id', d.id, 'createdAt', d.created_at) order by d.created_at, d.id)
        from (
          select id, created_at from cvp_safety_private.deletion_requests
          where resolved_at is null and user_id <> p_actor order by created_at, id limit 50
        ) d
      ), '[]'::jsonb)
    );
  end if;

  -- A trusted DB operator can remove the moderator role; hold it until the decision commits.
  perform 1 from public.cvp_roles where user_id = p_actor and role = 'moderator' for share;
  if not found then return forbidden; end if;
  if action_code is null or action_code not in ('dismiss', 'revoke', 'ban', 'complete_deletion', 'dismiss_deletion')
    or reason_code is null or reason_code not in ('confirmed', 'insufficient_evidence', 'safety_risk')
    or p_data ->> 'id' is null or p_data ->> 'id' !~ uuid_pattern then
    return invalid;
  end if;
  case_id := (p_data ->> 'id')::uuid;
  if action_code in ('complete_deletion', 'dismiss_deletion') then
    select * into deletion_row from cvp_safety_private.deletion_requests where id = case_id for update;
    if not found then return missing; end if;
    if deletion_row.user_id = p_actor then return forbidden; end if;
    if deletion_row.resolved_at is not null then return conflict; end if;
    if action_code = 'complete_deletion' and exists (
      select 1 from auth.users where id = deletion_row.user_id
    ) then return conflict; end if;
    update cvp_safety_private.deletion_requests
      set resolved_at = now(), user_id = case when action_code = 'complete_deletion' then null else user_id end
      where id = case_id;
    target_key := null;
  else
    select * into report_row from cvp_safety_private.reports where id = case_id for update;
    if not found then return missing; end if;
    if report_row.subject = actor_key or report_row.reporter = actor_key then return forbidden; end if;
    if report_row.resolved_at is not null then return conflict; end if;
    target_key := report_row.subject;
    if action_code <> 'dismiss' and target_key like 'account:%' then
      target_account := substring(target_key from 9)::uuid;
      if not exists (select 1 from auth.users where id = target_account) then return missing; end if;
      insert into cvp_safety_private.account_restrictions as current_restriction (user_id, revision, banned)
      values (target_account, 1, action_code = 'ban')
      on conflict (user_id) do update
        set revision = current_restriction.revision + 1, banned = current_restriction.banned or excluded.banned
      returning revision into next_revision;
    end if;
    update cvp_safety_private.reports set resolved_at = now() where id = case_id;
  end if;
  insert into cvp_safety_private.decisions (actor_id, case_id, action, reason)
    values (p_actor, case_id, action_code, reason_code);
  return jsonb_build_object('subject', target_key, 'action', action_code)
    || case when next_revision is null then '{}'::jsonb else jsonb_build_object('revision', next_revision) end;
end;
$$;
revoke all on function public.cvp_safety(text, uuid, jsonb) from public, anon, authenticated;
grant execute on function public.cvp_safety(text, uuid, jsonb) to service_role;
