-- Local SQL fixtures only: no email, password, provider identity or login credentials.
insert into auth.users (id, aud, role) values
  ('11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated'),
  ('22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated');

insert into public.cvp_profiles (user_id, display_name, appearance) values
  ('11111111-1111-4111-8111-111111111111', 'Mây Mẫu',
    '{"hairStyle":"short","clothing":"uniform","pants":"navy","accessory":"none","skinColor":"#f9cda8","hairColor":"#24364e","accentColor":"#4b8ea8"}'),
  ('22222222-2222-4222-8222-222222222222', 'Sông Mẫu',
    '{"hairStyle":"long","clothing":"casual","pants":"charcoal","accessory":"glasses","skinColor":"#c68b61","hairColor":"#2a1d17","accentColor":"#b85d4b"}');

insert into public.cvp_memberships (user_id, status) values
  ('11111111-1111-4111-8111-111111111111', 'verified');

insert into public.cvp_age_eligibility (user_id, status) values
  ('22222222-2222-4222-8222-222222222222', 'adult');
