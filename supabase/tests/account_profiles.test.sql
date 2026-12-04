begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

set local role anon;
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name) values
    ('11111111-1111-4111-8111-111111111111', 'Khách')$$,
  '42501', 'permission denied for table cvp_profiles', 'guests cannot write profiles'
);
select throws_ok(
  $$select * from public.cvp_profiles$$,
  '42501', 'permission denied for table cvp_profiles', 'guests cannot read private profiles'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}';
select results_eq(
  $$select display_name from public.cvp_profiles$$, $$values ('Mây Mẫu'::text)$$,
  'first account only sees its own profile'
);
select is(
  (select count(*) from public.cvp_profiles where user_id = '22222222-2222-4222-8222-222222222222'),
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
  $$update public.cvp_profiles set user_id = '22222222-2222-4222-8222-222222222222'$$,
  '42501', 'new row violates row-level security policy for table "cvp_profiles"', 'ownership cannot be reassigned'
);
select throws_ok(
  $$insert into public.cvp_profiles (user_id, display_name, appearance)
    select '22222222-2222-4222-8222-222222222222', 'Mạo Danh', appearance
    from public.cvp_profiles on conflict (user_id) do update set display_name = excluded.display_name$$,
  '42501', 'new row violates row-level security policy for table "cvp_profiles"', 'cannot upsert a second account profile'
);
select results_eq(
  $$select status from public.cvp_memberships$$, $$values ('verified'::text)$$,
  'membership is separate from login and visible to its owner'
);
select is((select count(*) from public.cvp_age_eligibility), 0::bigint, 'other account age is not visible');
select throws_ok(
  $$insert into public.cvp_age_eligibility values ('11111111-1111-4111-8111-111111111111', 'adult')$$,
  '42501', 'permission denied for table cvp_age_eligibility', 'users cannot self-assert adult eligibility'
);
select throws_ok(
  $$update public.cvp_memberships set status = 'verified'$$,
  '42501', 'permission denied for table cvp_memberships', 'users cannot self-verify membership'
);
select throws_ok(
  $$insert into public.cvp_roles values ('11111111-1111-4111-8111-111111111111', 'admin')$$,
  '42501', 'permission denied for table cvp_roles', 'users cannot grant themselves roles'
);

set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}';
select results_eq(
  $$select display_name from public.cvp_profiles$$, $$values ('Sông Mẫu'::text)$$,
  'second account only sees its own profile'
);
set local request.jwt.claims = '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated","is_anonymous":true}';
select is((select count(*) from public.cvp_profiles), 0::bigint, 'anonymous Auth JWTs do not inherit access');

reset role;
select is((select count(*) from public.cvp_account_audit), 2::bigint, 'privileged seed changes produce audit records');
select * from finish();
rollback;
