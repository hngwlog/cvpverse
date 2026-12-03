-- CVPverse M09-ready PostgreSQL schema blueprint for Gmail accounts & Messenger badge verification.
-- Privacy-first: raw email is kept private in auth provider / hashed key; public views expose ONLY alias, optional class cohort, and verified badge status.

CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY,
  email_hash TEXT NOT NULL UNIQUE,
  display_name VARCHAR(30) NOT NULL,
  class_cohort VARCHAR(24),
  verification_code VARCHAR(16) NOT NULL UNIQUE,
  verification_status VARCHAR(16) NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  messenger_handle VARCHAR(80),
  reviewed_at TIMESTAMPTZ,
  review_note VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS verification_requests (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  verification_code VARCHAR(16) NOT NULL,
  messenger_handle VARCHAR(80) NOT NULL,
  class_cohort VARCHAR(24),
  note VARCHAR(160),
  status VARCHAR(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'verified', 'rejected')),
  reviewed_by TEXT,
  reviewed_at TIMESTAMPTZ,
  review_note VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS admin_verification_audit (
  id UUID PRIMARY KEY,
  request_id UUID NOT NULL REFERENCES verification_requests(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  actor TEXT NOT NULL,
  previous_status VARCHAR(16) NOT NULL,
  next_status VARCHAR(16) NOT NULL CHECK (next_status IN ('verified', 'rejected')),
  review_note VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE verification_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_verification_audit ENABLE ROW LEVEL SECURITY;
