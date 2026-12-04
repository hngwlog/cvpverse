-- M09 application data. Authentication identities remain in auth.users.
create table public.cvp_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (
    char_length(display_name) between 1 and 30
    and display_name = btrim(display_name)
    and display_name = normalize(display_name, NFC)
    and display_name ~ '[[:alpha:]]'
    and display_name !~ ' {2,}'
    and display_name !~ '[[:cntrl:][:digit:]<>@]'
  ),
  cohort text not null default '' check (
    cohort in ('', 'K30', 'K29', 'K28', 'K27', 'K26', 'K25', 'K24', 'K23', 'Cựu HS', 'Khách')
  ),
  class_name text not null default '' check (
    class_name in ('', 'Chuyên Toán', 'Chuyên Tin', 'Chuyên Lý', 'Chuyên Hóa', 'Chuyên Sinh', 'Chuyên Văn',
      'Chuyên Sử', 'Chuyên Địa', 'Chuyên Anh', 'Chuyên Pháp', 'Chuyên Nhật', 'Khác')
  ),
  appearance jsonb not null check ((
    jsonb_typeof(appearance) = 'object'
    and appearance - array['hairStyle','clothing','pants','accessory','skinColor','hairColor','accentColor'] = '{}'::jsonb
    and appearance ->> 'hairStyle' in ('short', 'long')
    and appearance ->> 'clothing' in ('uniform', 'casual')
    and appearance ->> 'pants' in ('navy', 'charcoal', 'pleated')
    and appearance ->> 'accessory' in ('none', 'glasses')
    and appearance ->> 'skinColor' ~ '^#[0-9A-Fa-f]{6}$'
    and appearance ->> 'hairColor' ~ '^#[0-9A-Fa-f]{6}$'
    and appearance ->> 'accentColor' ~ '^#[0-9A-Fa-f]{6}$'
  ) is true)
);

create table public.cvp_privacy_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  show_class_on_public_profile boolean not null default false
);
comment on table public.cvp_privacy_settings is
  'Reserved preference. M09 exposes no public account profile fields, regardless of this setting.';

create table public.cvp_memberships (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('unverified', 'verified'))
);

create table public.cvp_age_eligibility (
  user_id uuid primary key references auth.users(id) on delete cascade,
  status text not null check (status in ('unknown', 'minor', 'adult'))
);

create table public.cvp_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('moderator', 'admin')),
  primary key (user_id, role)
);

create table public.cvp_account_audit (
  id bigint generated always as identity primary key,
  changed_at timestamptz not null default now(),
  actor_id uuid,
  actor_db_role name not null,
  subject_id uuid not null,
  source_table text not null,
  operation text not null check (operation in ('INSERT', 'UPDATE', 'DELETE')),
  previous_value text,
  next_value text
);

alter table public.cvp_profiles enable row level security;
alter table public.cvp_privacy_settings enable row level security;
alter table public.cvp_memberships enable row level security;
alter table public.cvp_age_eligibility enable row level security;
alter table public.cvp_roles enable row level security;
alter table public.cvp_account_audit enable row level security;

revoke all on public.cvp_profiles, public.cvp_privacy_settings, public.cvp_memberships,
  public.cvp_age_eligibility, public.cvp_roles, public.cvp_account_audit
  from public, anon, authenticated;

grant select, insert, update on public.cvp_profiles to authenticated;
grant select on public.cvp_privacy_settings, public.cvp_memberships, public.cvp_age_eligibility to authenticated;

-- The upsert updates the conflict key too. USING and WITH CHECK both enforce ownership.
create policy own_profile_select on public.cvp_profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));
create policy own_profile_insert on public.cvp_profiles for insert to authenticated
  with check (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));
create policy own_profile_update on public.cvp_profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'))
  with check (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));

create policy own_privacy_select on public.cvp_privacy_settings for select to authenticated
  using (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));
create policy own_membership_select on public.cvp_memberships for select to authenticated
  using (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));
create policy own_age_select on public.cvp_age_eligibility for select to authenticated
  using (user_id = (select auth.uid()) and (select (auth.jwt() ->> 'is_anonymous') is distinct from 'true'));

-- No browser/admin API can modify eligibility or roles in M09. Record privileged DB changes.
create function public.cvp_audit_eligibility_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  previous_row jsonb;
  next_row jsonb;
begin
  if tg_op <> 'INSERT' then previous_row := to_jsonb(old); end if;
  if tg_op <> 'DELETE' then next_row := to_jsonb(new); end if;
  insert into public.cvp_account_audit (
    actor_id, actor_db_role, subject_id, source_table, operation, previous_value, next_value
  ) values (
    auth.uid(), session_user, coalesce(next_row ->> 'user_id', previous_row ->> 'user_id')::uuid,
    tg_table_name, tg_op, coalesce(previous_row ->> 'status', previous_row ->> 'role'),
    coalesce(next_row ->> 'status', next_row ->> 'role')
  );
  return null;
end;
$$;
revoke all on function public.cvp_audit_eligibility_change() from public, anon, authenticated;

create trigger cvp_membership_audited after insert or update or delete on public.cvp_memberships
  for each row execute function public.cvp_audit_eligibility_change();
create trigger cvp_age_eligibility_audited after insert or update or delete on public.cvp_age_eligibility
  for each row execute function public.cvp_audit_eligibility_change();
create trigger cvp_roles_audited after insert or update or delete on public.cvp_roles
  for each row execute function public.cvp_audit_eligibility_change();
