begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(53);

-- Two eligible accounts, an unknown-age member, a minor, an unverified adult, and a moderator.
insert into auth.users (id, aud, role) values
  ('52000000-0000-4000-8000-000000000001', 'authenticated', 'authenticated'),
  ('52000000-0000-4000-8000-000000000002', 'authenticated', 'authenticated'),
  ('52000000-0000-4000-8000-000000000003', 'authenticated', 'authenticated'),
  ('52000000-0000-4000-8000-000000000004', 'authenticated', 'authenticated'),
  ('52000000-0000-4000-8000-000000000005', 'authenticated', 'authenticated'),
  ('52000000-0000-4000-8000-000000000006', 'authenticated', 'authenticated');
insert into public.cvp_memberships values
  ('52000000-0000-4000-8000-000000000001', 'verified'),
  ('52000000-0000-4000-8000-000000000002', 'verified'),
  ('52000000-0000-4000-8000-000000000003', 'verified'),
  ('52000000-0000-4000-8000-000000000004', 'verified');
insert into public.cvp_age_eligibility values
  ('52000000-0000-4000-8000-000000000001', 'adult'),
  ('52000000-0000-4000-8000-000000000002', 'adult'),
  ('52000000-0000-4000-8000-000000000004', 'minor'),
  ('52000000-0000-4000-8000-000000000005', 'adult');
insert into public.cvp_roles values ('52000000-0000-4000-8000-000000000006', 'moderator');

set local role anon;
select throws_ok($$select public.cvp_chat('read', null, '{}')$$,
  '42501', 'permission denied for function cvp_chat', 'anon cannot directly subscribe to chat');
set local role authenticated;
select throws_ok($$select public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":0}')$$,
  '42501', 'permission denied for function cvp_chat', 'browser token cannot impersonate an eligible reader');
set local role service_role;
select throws_ok($$select * from cvp_safety_private.chat_messages$$,
  '42501', 'permission denied for schema cvp_safety_private', 'service integration only accesses chat via the RPC');
select is(public.cvp_chat('read', null, '{}'), '{"canSend":false,"messages":[]}'::jsonb,
  'a server-authorized guest can read but cannot send');
select is(public.cvp_chat('read', null, '{"hidden":["invalid"]}'), '{"error":"invalid"}'::jsonb,
  'malformed internal guest filters fail closed');
select is(public.cvp_chat('send', null, '{"id":"62000000-0000-4000-8000-000000000001","text":"Hi"}'),
  '{"error":"forbidden"}'::jsonb, 'a guest cannot send even at the RPC boundary');
select is(public.cvp_chat('block', null, '{"id":"62000000-0000-4000-8000-000000000001"}'),
  '{"error":"forbidden"}'::jsonb, 'chat guests cannot write moderation actions via chat');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000003', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'membership does not confer unknown-age access');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000004', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'youth chat is not approved in this release');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000004',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000001","text":"Không gửi từ tài khoản này"}'),
  '{"error":"forbidden"}'::jsonb, 'an underage member cannot send');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000005', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'adulthood does not bypass membership');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000006', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'moderators do not bypass chat eligibility');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":1}'),
  '{"error":"forbidden"}'::jsonb, 'stale revisions cannot fetch history');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  jsonb_build_object('revision', 0, 'id', '62000000-0000-4000-8000-000000000001', 'text', repeat('🌱', 301))),
  '{"error":"invalid"}'::jsonb, 'the message length cap counts Unicode characters');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  jsonb_build_object('revision', 0, 'id', '62000000-0000-4000-8000-000000000001', 'text', E'linh\nhoa')),
  '{"error":"invalid"}'::jsonb, 'control characters are not stored');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  jsonb_build_object('revision', 0, 'id', '62000000-0000-4000-8000-000000000001', 'text', U&'Một\202Ehai')),
  '{"error":"invalid"}'::jsonb, 'bidirectional formatting controls cannot spoil the stream');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  jsonb_build_object('revision', 0, 'id', '62000000-0000-4000-8000-000000000001', 'text', U&'\2003\00A0')),
  '{"error":"invalid"}'::jsonb, 'Unicode whitespace does not count as a message');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000001","text":"<b>Xin chào</b>"}'),
  '{"ok":true,"inserted":true}'::jsonb, 'the RPC accepts plain text even if it resembles markup');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000001","text":"<b>Xin chào</b>"}'),
  '{"ok":true}'::jsonb, 'a reconnect retry returns the initial send result');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000001","text":"Nội dung khác"}'),
  '{"error":"conflict"}'::jsonb, 'a nonce cannot be repurposed for another message');
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000001',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000002","text":"<b>Xin chào</b>"}'),
  '{"error":"rate_limit"}'::jsonb, 'a new nonce does not allow immediate repeated spam');

select set_config('test.m12_read', public.cvp_chat('read', '52000000-0000-4000-8000-000000000002', '{"revision":0}')::text, true);
select is(jsonb_array_length(current_setting('test.m12_read')::jsonb -> 'messages'), 1,
  'the same channel has one distinct message after retry');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":0}') -> 'messages' -> 0 -> 'own',
  'true'::jsonb, 'the sender sees an ownership indicator without private account data');
select is((current_setting('test.m12_read')::jsonb -> 'messages' -> 0) - array['id','createdAt','alias'],
  '{"text":"<b>Xin chào</b>","own":false}'::jsonb, 'text is returned as data and no identity or map fields are exposed');
select matches(current_setting('test.m12_read')::jsonb -> 'messages' -> 0 ->> 'alias', '^Người chơi [A-F0-9]{8}$',
  'chat uses a generated alias, not profile data');
select set_config('test.m12_message', current_setting('test.m12_read')::jsonb -> 'messages' -> 0 ->> 'id', true);
select isnt(current_setting('test.m12_message'), '62000000-0000-4000-8000-000000000001',
  'the public message reference is not the private retry nonce');
select is(public.cvp_chat('read', null, '{"hidden":["52000000-0000-4000-8000-000000000001"]}'),
  '{"canSend":false,"messages":[]}'::jsonb, 'guest read applies validated server-side M11 filters');
select is(public.cvp_chat('report', '52000000-0000-4000-8000-000000000001',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_message'), 'reason', 'spam')),
  '{"error":"not_found"}'::jsonb, 'a sender cannot report their own message');
select is(public.cvp_chat('report', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_message'), 'reason', 'spam')),
  '{"ok":true}'::jsonb, 'report targets a message the reporter can see');
select is(public.cvp_chat('report', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_message'), 'reason', 'spam')),
  '{"ok":true}'::jsonb, 'retried reports do not create duplicate cases');
select set_config('test.m12_queue', (public.cvp_safety('queue', '52000000-0000-4000-8000-000000000006', '{"revision":0}')
  -> 'reports')::text, true);
select is(jsonb_array_length(current_setting('test.m12_queue')::jsonb), 1, 'the existing M11 queue contains one case');
select is(current_setting('test.m12_queue')::jsonb -> 0 ->> 'mapId', 'community-chat',
  'moderation sees the channel, not the sender or reporter location');
select set_config('test.m12_case', current_setting('test.m12_queue')::jsonb -> 0 ->> 'id', true);
select is(public.cvp_chat('evidence', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'ids', jsonb_build_array(current_setting('test.m12_case')))),
  '{"error":"forbidden"}'::jsonb, 'regular chat accounts cannot read report evidence');
select is(public.cvp_chat('evidence', '52000000-0000-4000-8000-000000000006',
  jsonb_build_object('revision', 0, 'ids', jsonb_build_array(current_setting('test.m12_case')))) -> 'reports' -> 0 ->> 'chatText',
  '<b>Xin chào</b>', 'a moderator resolves private evidence by open case reference');
reset role;
insert into public.cvp_roles values ('52000000-0000-4000-8000-000000000002', 'moderator');
set local role service_role;
select is(public.cvp_chat('evidence', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'ids', jsonb_build_array(current_setting('test.m12_case')))),
  '{"reports":[]}'::jsonb, 'M11 conflict-of-interest checks still exclude a moderator reporter');

select is(public.cvp_chat('mute', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_message'))),
  '{"ok":true,"subject":"account:52000000-0000-4000-8000-000000000001"}'::jsonb, 'mute creates the M11 relationship');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000002', '{"revision":0}'),
  '{"canSend":true,"messages":[]}'::jsonb, 'mute hides prior posts for its owner');
select is(jsonb_array_length(public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":0}') -> 'messages'),
  1, 'mute is one way');
select is(public.cvp_safety('relationship', '52000000-0000-4000-8000-000000000002',
  '{"revision":0,"action":"unmute","subject":"account:52000000-0000-4000-8000-000000000001"}'),
  '{"ok":true}'::jsonb, 'M11 removes the chat mute');
select is(public.cvp_chat('block', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_message'))),
  '{"ok":true,"subject":"account:52000000-0000-4000-8000-000000000001"}'::jsonb, 'block creates the M11 relationship');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000002', '{"revision":0}'),
  '{"canSend":true,"messages":[]}'::jsonb, 'block hides the target for its owner');
select public.cvp_chat('send', '52000000-0000-4000-8000-000000000002',
  '{"revision":0,"id":"62000000-0000-4000-8000-000000000001","text":"Tin thử thứ hai"}');
select is(jsonb_array_length(public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":0}') -> 'messages'),
  1, 'block also hides the owner from the blocked account');

select is(public.cvp_safety('decision', '52000000-0000-4000-8000-000000000006',
  jsonb_build_object('revision', 0, 'id', current_setting('test.m12_case'), 'action', 'revoke', 'reason', 'safety_risk'))
  -> 'revision', '1'::jsonb, 'M11 can decide against the reported account and revoke its old sessions');
select is(public.cvp_chat('read', '52000000-0000-4000-8000-000000000001', '{"revision":0}'),
  '{"error":"forbidden"}'::jsonb, 'revoked session may not reconnect to chat');
select is(public.cvp_chat('evidence', '52000000-0000-4000-8000-000000000006',
  jsonb_build_object('revision', 0, 'ids', jsonb_build_array(current_setting('test.m12_case')))),
  '{"reports":[]}'::jsonb, 'resolved reports no longer expose message content');

reset role;
update cvp_safety_private.chat_messages set created_at = now() - interval '7 days'
  where id = current_setting('test.m12_message')::uuid;
select is(jsonb_array_length(public.cvp_chat('read', null, '{}') -> 'messages'), 1,
  'expired content is hidden even before cleanup runs');
select cvp_safety_private.purge_chat();
select is((select count(*) from cvp_safety_private.chat_messages where id = current_setting('test.m12_message')::uuid),
  0::bigint, 'operator purge physically removes expired messages');
select is((select chat_message_id from cvp_safety_private.reports where id = current_setting('test.m12_case')::uuid),
  null::uuid, 'purge detaches evidence while preserving the report metadata');

set local role service_role;
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', gen_random_uuid(), 'text', 'Tin thử thêm ' || number)),
  '{"ok":true,"inserted":true}'::jsonb, 'the account can send within the short burst limit')
  from generate_series(1, 3) as fixture(number);
select is(public.cvp_chat('send', '52000000-0000-4000-8000-000000000002',
  jsonb_build_object('revision', 0, 'id', gen_random_uuid(), 'text', 'Tin vượt giới hạn')),
  '{"error":"rate_limit"}'::jsonb, 'a fifth distinct send inside ten seconds is throttled');
reset role;
insert into cvp_safety_private.account_restrictions values ('52000000-0000-4000-8000-000000000002', 1, true);
set local role service_role;
select is(public.cvp_chat('read', null, '{}'),
  '{"canSend":false,"messages":[]}'::jsonb, 'past posts from banned authors are hidden from the channel');

reset role;
select * from finish();
rollback;
