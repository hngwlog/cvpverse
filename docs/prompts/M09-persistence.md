# M09 — Database and authentication

## Prompt (copy into Codex)

You are implementing CVPverse milestone M09: Database and authentication. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Add Supabase Auth with Google OAuth and optional dev-only fixture identity behind explicit flag (never in production). Use PKCE or supported safe flow, configure callbacks, server validates tokens, logout/session expiry. Define SQL migrations for profiles, privacy settings, memberships, roles, age eligibility (minimal status, no exact DOB), audit records as needed. Add RLS or server-only access with documented boundaries; public profile fields explicitly allowlisted. Separate authenticated vs verified member vs age assured. Implement controlled guest-to-account migration with consent and ownership. No automatic school verification based on email. Add local Supabase setup/seed and tests for cross-account access, anonymous denied writes and invalid/expired tokens. Document external credentials/setup; do not fabricate configured OAuth or run remote migrations.

### Acceptance / manual QA
Run local auth fixtures plus real configured OAuth if available; two accounts cannot access each other’s private data; logout and refresh, account switch, guest upgrade and migration behavior; invalid token rejected, profile persists across browsers. Mark real OAuth pending if credentials unavailable.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M09.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(auth): add Supabase authentication and persistent profiles`. Stop after M09. Do not implement later milestones.
