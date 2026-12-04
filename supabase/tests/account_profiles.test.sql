begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

-- Own transaction-local fixtures: this also works on an existing local stack without seed data.
insert into auth.users (id, aud, role) values
  ('33333333-3333-4333-8333-333333333333', 'authenticated', 'authenticated'),
  ('44444444-4444-4444-8444-444444444444', 'authenticated', 'authenticated');
insert into public.cvp_profiles (user_id, display_name, appearance)
  select user_id, display_name,
    '{"hairStyle":"short","clothing":"uniform","pants":"navy","accessory":"none","skinColor":"#f9cda8","hairColor":"#24364e","accentColor":"#4b8ea8"}'::jsonb
  from (values
    ('33333333-3333-4333-8333-333333333333'::uuid, 'Mây Kiểm Thử'),
    ('44444444-4444-4444-8444-444444444444'::uuid, 'Sông Kiểm Thử')
  ) as fixtures (user_id, display_name);
insert into public.cvp_memberships values ('33333333-3333-4333-8333-333333333333', 'verified');
insert into public.cvp_age_eligibility values ('44444444-4444-4444-8444-444444444444', 'adult');

set local role anon;
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name) values
    ('33333333-3333-4333-8333-333333333333', 'Khách')$$,
  '42501', 'permission denied for table cvp_profiles', 'guests cannot write profiles'
);
select throws_ok(
  $$select * from public.cvp_profiles$$,
  '42501', 'permission denied for table cvp_profiles', 'guests cannot read private profiles'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}';
select results_eq(
  $$select display_name from public.cvp_profiles$$, $$values ('Mây Kiểm Thử'::text)$$,
  'first account only sees its own profile'
);
select is(
  (select count(*) from public.cvp_profiles where user_id = '44444444-4444-4444-8444-444444444444'),
  0::bigint, 'direct selection using another account ID is blocked'
);
select lives_ok(
  $$insert into public.cvp_profiles (user_id, display_name, appearance)
    select user_id, 'Đổi Tên', appearance from public.cvp_profiles
    on conflict (user_id) do update set user_id = excluded.user_id, display_name = excluded.display_name$$,
  'upsert under the authorized owner succeeds'
);
select is((select display_name from public.cvp_profiles), 'Đổi Tên', 'authorized update persists');
select throws_ok(
  $$update public.cvp_profiles set display_name = 'player@example.test'$$,
  '23514', 'new row for relation "cvp_profiles" violates check constraint "cvp_profiles_display_name_check"',
  'contact details are rejected even through direct database writes'
);
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name, appearance)
    select user_id, 'Không Ghi Đè', appearance from public.cvp_profiles$$,
  '23505', 'duplicate key value violates unique constraint "cvp_profiles_pkey"',
  'insert-only import cannot replace an existing profile'
);
select throws_ok(
  $$update public.cvp_profiles set user_id = '44444444-4444-4444-8444-444444444444'$$,
  '42501', 'new row violates row-level security policy for table "cvp_profiles"', 'ownership cannot be reassigned'
);
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name, appearance)
    select '44444444-4444-4444-8444-444444444444', 'Mạo Danh', appearance
    from public.cvp_profiles on conflict (user_id) do update set display_name = excluded.display_name$$,
  '42501', 'new row violates row-level security policy for table "cvp_profiles"', 'cannot upsert a second account profile'
);
select results_eq(
  $$select status from public.cvp_memberships$$, $$values ('verified'::text)$$,
  'membership is separate from login and visible to its owner'
);
select is((select count(*) from public.cvp_age_eligibility), 0::bigint, 'other account age is not visible');
select throws_ok(
  $$insert into public.cvp_age_eligibility values ('33333333-3333-4333-8333-333333333333', 'adult')$$,
  '42501', 'permission denied for table cvp_age_eligibility', 'users cannot self-assert adult eligibility'
);
select throws_ok(
  $$update public.cvp_memberships set status = 'verified'$$,
  '42501', 'permission denied for table cvp_memberships', 'users cannot self-verify membership'
);
select throws_ok(
  $$insert into public.cvp_roles values ('33333333-3333-4333-8333-333333333333', 'admin')$$,
  '42501', 'permission denied for table cvp_roles', 'users cannot grant themselves roles'
);

set local request.jwt.claims = '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated"}';
select results_eq(
  $$select display_name from public.cvp_profiles$$, $$values ('Sông Kiểm Thử'::text)$$,
  'second account only sees its own profile'
);
set local request.jwt.claims = '{"sub":"44444444-4444-4444-8444-444444444444","role":"authenticated","is_anonymous":true}';
select is((select count(*) from public.cvp_profiles), 0::bigint, 'anonymous Auth JWTs do not inherit access');

reset role;
select is(
  (select count(*) from public.cvp_account_audit where subject_id in (
    '33333333-3333-4333-8333-333333333333', '44444444-4444-4444-8444-444444444444'
  )), 2::bigint, 'privileged eligibility changes produce audit records'
);
select * from finish();
rollback;
