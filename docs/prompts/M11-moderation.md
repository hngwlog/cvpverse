# M11 — Safety and administration

## Prompt (copy into Codex)

You are implementing CVPverse milestone M11: Safety and administration. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Before any social content, implement server-side eligibility matrix (guest/auth/member/age assured/roles) and feature flags, report/blocked-user model, mute controls, admin/moderator queue, reason codes, audit trail, rate limit, data deletion requests and session revocation/bans. Use least privilege; only authorized moderator sees necessary evidence, no public reports or email lookup for ordinary users. Define controlled membership/age verification workflow without storing identity docs in app; unresolved status denies sensitive interactions. Document retention and escalation policy, youth safety and how to disable features quickly. Add tests for privilege escalation, block both directions, revoked sessions, unauthorized moderation and audit. No open social features yet.

### Acceptance / manual QA
Test guest vs verified fixture vs moderator. Report enters queue, block hides/prevents interaction, ban/revoke stops writes, normal user cannot view reports or grant roles, flags default off in production. Check sensitive data never appears in client response.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M11.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(safety): establish moderation and access controls`. Stop after M11. Do not implement later milestones.
