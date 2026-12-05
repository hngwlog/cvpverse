begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(49);

insert into auth.users (id, aud, role) values
  ('51000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated'),
  ('51000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated'),
  ('51000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated');
insert into public.cvp_memberships values ('51000000-0000-4000-8000-000000000001', 'verified');
insert into public.cvp_roles values ('51000000-0000-4000-8000-000000000003', 'moderator');
insert into public.cvp_profiles (user_id, display_name, appearance) values
  ('51000000-0000-4000-8000-000000000002', 'Sông Kiểm Thử',
   '{"hairStyle":"short","clothing":"uniform","pants":"navy","accessory":"none","skinColor":"#f9cda8","hairColor":"#24364e","accentColor":"#4b8ea8"}');

set local role anon;
select throws_ok($$select public.cvp_safety('queue', null, '{}')$$,
  '42501', 'permission denied for function cvp_safety', 'anon cannot call the safety RPC');
set local role authenticated;
set local request.jwt.claims = '{"sub":"51000000-0000-4000-8000-000000000001","role":"authenticated"}';
select throws_ok($$select public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}')$$,
  '42501', 'permission denied for function cvp_safety', 'an authenticated caller cannot impersonate a moderator');
select throws_ok($$select * from cvp_safety_private.reports$$,
  '42501', 'permission denied for schema cvp_safety_private', 'direct access to all report data is denied');
select throws_ok($$insert into public.cvp_roles values ('51000000-0000-4000-8000-000000000001', 'moderator')$$,
  '42501', 'permission denied for table cvp_roles', 'a verified member cannot grant themselves a role');
set local request.jwt.claims = '{"sub":"51000000-0000-4000-8000-000000000003","role":"authenticated"}';
select throws_ok($$select * from cvp_safety_private.decisions$$,
  '42501', 'permission denied for schema cvp_safety_private', 'even a moderator browser token cannot read the audit table directly');

set local role service_role;
select throws_ok($$select * from cvp_safety_private.reports$$,
  '42501', 'permission denied for schema cvp_safety_private', 'service integration is scoped to the RPC for evidence tables');
select is(public.cvp_safety('queue', '51000000-0000-4000-8000-000000000001', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'database role check rejects normal authenticated users');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000001', '{}'),
  '{"revision":0,"banned":false,"moderator":false,"blocks":[],"ownBlocks":[],"mutes":[],"membership":"verified","ageEligibility":"unknown"}'::jsonb,
  'verified membership does not imply age assurance or moderation privileges');
select is(public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{}'),
  '{"error":"forbidden"}'::jsonb, 'missing application session revision cannot authorize a queue read');
select is(public.cvp_safety('relationship', '51000000-0000-4000-8000-000000000001',
  '{"revision":0,"subject":"account:51000000-0000-4000-8000-000000000002","action":"block"}'),
  '{"ok":true}'::jsonb, 'account block persists');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000001', '{}') -> 'blocks',
  '["account:51000000-0000-4000-8000-000000000002"]'::jsonb, 'block affects its owner');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000002', '{}') -> 'blocks',
  '["account:51000000-0000-4000-8000-000000000001"]'::jsonb, 'block affects its target in the opposite direction');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000002', '{}') -> 'ownBlocks',
  '[]'::jsonb, 'the blocked party cannot manage the other account block');
select is(public.cvp_safety('relationship', '51000000-0000-4000-8000-000000000002',
  '{"revision":0,"subject":"account:51000000-0000-4000-8000-000000000001","action":"unblock"}'),
  '{"ok":true}'::jsonb, 'unblock is idempotent even when the caller owns no block');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000002', '{}') -> 'blocks',
  '["account:51000000-0000-4000-8000-000000000001"]'::jsonb, 'only the owner can remove their block');
select is(public.cvp_safety('relationship', '51000000-0000-4000-8000-000000000001',
  '{"revision":0,"subject":"account:51000000-0000-4000-8000-000000000002","action":"mute"}'),
  '{"ok":true}'::jsonb, 'account mute persists');
select is(public.cvp_safety('state', '51000000-0000-4000-8000-000000000002', '{}') -> 'mutes',
  '[]'::jsonb, 'mute is one-way and not disclosed to target');

select is(public.cvp_safety('report', null,
  '{"reporter":"account:51000000-0000-4000-8000-000000000001","subject":"account:51000000-0000-4000-8000-000000000002","reason":"spam","mapId":"campus-cvp","targetAlias":"Khách 11111111"}'),
  '{"error":"invalid"}'::jsonb, 'guest reporting cannot impersonate an account');
select is(public.cvp_safety('report', null,
  '{"reporter":"guest:1111111111111111","subject":"account:51000000-0000-4000-8000-000000000002","reason":"spam","mapId":"campus-cvp","targetAlias":"name@example.test"}'),
  '{"error":"invalid"}'::jsonb, 'private contact data cannot be supplied in queue alias evidence');
select is(public.cvp_safety('report', '51000000-0000-4000-8000-000000000001',
  '{"revision":0,"reporter":"account:51000000-0000-4000-8000-000000000001","subject":"account:51000000-0000-4000-8000-000000000002","reason":"harassment","mapId":"campus-cvp","targetAlias":"Khách 11111111"}'),
  '{"ok":true}'::jsonb, 'an authorized report enters the queue');
select is((public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}')
    -> 'reports' -> 0) - array['id','createdAt'],
  '{"reason":"harassment","mapId":"campus-cvp","targetAlias":"Khách 11111111"}'::jsonb,
  'the queue exposes only a case reference, time, category, map and server alias');
select is(public.cvp_safety('deletion', '51000000-0000-4000-8000-000000000001', '{"revision":0}'),
  '{"ok":true}'::jsonb, 'account can request own data deletion');
select is(public.cvp_safety('deletion', '51000000-0000-4000-8000-000000000001', '{"revision":0}'),
  '{"ok":true}'::jsonb, 'retrying a deletion request is idempotent');
select is(jsonb_array_length(public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}') -> 'deletions'),
  1, 'one minimal deletion request is visible to moderators');

-- Keep case IDs out of hard-coded fixtures: these are assigned only by the database.
select set_config('test.m11_report', public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}')
  -> 'reports' -> 0 ->> 'id', true);
select set_config('test.m11_deletion', public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}')
  -> 'deletions' -> 0 ->> 'id', true);
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m11_report'), 'action', 'dismiss', 'reason', 'confirmed')),
  '{"error":"forbidden"}'::jsonb, 'ordinary accounts cannot decide even with a known case ID');
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000003',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m11_deletion'), 'action', 'complete_deletion', 'reason', 'confirmed')),
  '{"error":"conflict"}'::jsonb, 'deletion cannot be marked complete before operator removes account');
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000003',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m11_report'), 'action', 'ban', 'reason', 'safety_risk')),
  '{"subject":"account:51000000-0000-4000-8000-000000000002","action":"ban","revision":1}'::jsonb,
  'ban decision updates the account session revision');
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000003',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m11_report'), 'action', 'ban', 'reason', 'confirmed')),
  '{"error":"conflict"}'::jsonb, 'a resolved case cannot be decided twice');
select is(public.cvp_safety('deletion', '51000000-0000-4000-8000-000000000002', '{"revision":1}'),
  '{"error":"forbidden"}'::jsonb, 'a banned account cannot regain access by supplying the latest revision');
select is(public.cvp_safety('report', null,
  '{"reporter":"guest:1111111111111111","subject":"account:51000000-0000-4000-8000-000000000001","reason":"spam","mapId":"campus-cvp","targetAlias":"Khách 11111111"}'),
  '{"ok":true}'::jsonb, 'the moderator can receive a guest report about an account');
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000003',
  jsonb_build_object('revision', 0, 'id', public.cvp_safety('queue', '51000000-0000-4000-8000-000000000003', '{"revision":0}')
    -> 'reports' -> 0 ->> 'id', 'action', 'revoke', 'reason', 'confirmed')),
  '{"subject":"account:51000000-0000-4000-8000-000000000001","action":"revoke","revision":1}'::jsonb,
  'session-only revocation increments revision without issuing a ban');
select is(public.cvp_safety('deletion', '51000000-0000-4000-8000-000000000001', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'a request carrying the previous revision cannot mutate after revocation');
select is(public.cvp_safety('deletion', '51000000-0000-4000-8000-000000000001', '{"revision":1}'),
  '{"ok":true}'::jsonb, 'a fresh application session can write again after session-only revocation');

reset role;
select is((select count(*) from cvp_safety_private.decisions where case_id = current_setting('test.m11_report')::uuid
    and actor_id = '51000000-0000-4000-8000-000000000003' and action = 'ban' and reason = 'safety_risk'),
  1::bigint, 'a successful moderation decision is audited exactly once');
set local role authenticated;
set local request.jwt.claims = '{"sub":"51000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is((select count(*) from public.cvp_profiles), 0::bigint, 'even a still-valid provider JWT cannot read a banned profile');
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name, appearance) values
    ('51000000-0000-4000-8000-000000000002', 'Sông Kiểm Thử',
     '{"hairStyle":"short","clothing":"uniform","pants":"navy","accessory":"none","skinColor":"#f9cda8","hairColor":"#24364e","accentColor":"#4b8ea8"}')
    on conflict (user_id) do update set display_name = excluded.display_name$$,
  '42501', 'new row violates row-level security policy "moderation_profile_gate" for table "cvp_profiles"',
  'banned users cannot upsert directly');
reset role;
delete from auth.users where id = '51000000-0000-4000-8000-000000000001';
set local role service_role;
select is(public.cvp_safety('decision', '51000000-0000-4000-8000-000000000003',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m11_deletion'), 'action', 'complete_deletion', 'reason', 'confirmed')),
  '{"subject":null,"action":"complete_deletion"}'::jsonb, 'operator completion has no subject in its response');
reset role;
select is((select user_id from cvp_safety_private.deletion_requests where id = current_setting('test.m11_deletion')::uuid),
  null::uuid, 'completed data deletion request removes its account link');

set local role service_role;
select public.cvp_safety('report', null,
  '{"reporter":"guest:1111111111111111","subject":"guest:2222222222222222","reason":"spam","mapId":"room-lobby","targetAlias":"Khách 22222222"}')
  from generate_series(1, 5);
select is(public.cvp_safety('report', null,
  '{"reporter":"guest:1111111111111111","subject":"guest:2222222222222222","reason":"spam","mapId":"room-lobby","targetAlias":"Khách 22222222"}'),
  '{"error":"rate_limit"}'::jsonb, 'guest report rate limiting is enforced in the database');

select is(public.cvp_safety('report', null,
  '{"reporter":"guest:3333333333333333","subject":"guest:2222222222222222","reason":"spam","mapId":"room-corridor","targetAlias":"Khách 22222222"}'),
  '{"ok":true}'::jsonb, 'R1 corridor source is accepted');
select is(public.cvp_safety('report', null,
  '{"reporter":"guest:3333333333333333","subject":"guest:2222222222222222","reason":"spam","mapId":"room-library","targetAlias":"Khách 22222222"}'),
  '{"ok":true}'::jsonb, 'R1 library source is accepted');
select is(public.cvp_safety('report', null,
  '{"reporter":"guest:3333333333333333","subject":"guest:2222222222222222","reason":"spam","mapId":"room-dorm-room","targetAlias":"Khách 22222222"}'),
  '{"error":"invalid"}'::jsonb, 'unreleased maps remain rejected');
select is(public.cvp_safety('report', null,
  jsonb_build_object('reporter', 'guest:4444444444444444', 'subject', 'guest:2222222222222222',
    'reason', 'spam', 'mapId', source, 'targetAlias', 'Khách 22222222')),
  '{"ok":true}'::jsonb, 'R2 source is accepted: ' || source)
  from unnest(array['room-classroom', 'room-computer-lab', 'room-science-lab', 'room-lounge']) as maps(source);

select is(public.cvp_safety('report', null,
  jsonb_build_object('reporter', 'guest:5555555555555555', 'subject', 'guest:2222222222222222',
    'reason', 'spam', 'mapId', source, 'targetAlias', 'Khách 22222222')),
  '{"ok":true}'::jsonb, 'R3 source is accepted: ' || source)
  from unnest(array['room-community', 'room-sports-hall', 'room-pool']) as maps(source);

reset role;
select * from finish();
rollback;
