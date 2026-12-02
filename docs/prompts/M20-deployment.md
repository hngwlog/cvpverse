# M20 — Staging and closed beta

## Prompt (copy into Codex)

You are implementing CVPverse milestone M20: Staging and closed beta. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Prepare Cloudflare Pages web build and Node WebSocket-capable hosting config (Docker or documented VPS), Supabase migrations, CI, health/readiness, env validation, HTTPS/WSS, exact CORS/origin allowlist, logs with PII redaction, rollback and backup/runbook. Create preview/staging setup with synthetic data, version labels and invitation-only beta, age/verification controls and privacy/community notices. No actual external deployment, DNS changes, remote migrations or account creation without explicit approval. Document deployment commands and manual verification. Set risky features off, monitor abuse, staff moderation, rights and applicable privacy requirements before any public launch. Use one backend replica initially unless shared room routing tested.

### Acceptance / manual QA
Deploy manually to staging if credentials available; verify HTTPS, WSS, health, OAuth redirect, two accounts, mobile, DB persistence, flags, logs, backup and rollback; otherwise record deployment pending. Require maintainer acceptance and operational safety review before public access.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M20.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `chore(deploy): prepare CVPverse closed beta release`. Stop after M20. Do not implement later milestones.
