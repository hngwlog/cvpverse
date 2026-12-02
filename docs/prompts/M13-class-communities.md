# M13 — Class communities

## Prompt (copy into Codex)

You are implementing CVPverse milestone M13: Class communities. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Add era-aware class/cohort catalog (maintainer editable, not guessed as fact), optional membership requests, class hub with announcements and shared chalkboard (text and simple drawing commands). Verify permissions server-side; class changes auditable and approval-based where appropriate. Board events capped, sanitized and persisted with revision, limited undo, moderation/reset and conflict handling. Public classroom map not tied to private current class membership. Use seeded synthetic classes only for tests. Gate writing behind verified appropriate eligibility and moderation.

### Acceptance / manual QA
Two class members see same board; unrelated user cannot read private board or draw; guest view allowed only explicitly public; test undo/revision conflict, rate limit, moderator clear and reload; mobile drawing works.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M13.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(community): add class hubs and shared chalkboards`. Stop after M13. Do not implement later milestones.
