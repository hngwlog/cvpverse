# M17 — Events and confessions

## Prompt (copy into Codex)

You are implementing CVPverse milestone M17: Events and confessions. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Add event calendar, opt-in RSVP, admin publishing, and optional confession submissions under premoderation. Confession anonymity is public-facing only, authorized moderator accountability under documented policy; no public identifiers or private data. No accusations/harassment/doxxing; plain text, report, edit/remove, rate limits, admin audit, disabled public UGC by default. Support time zones, future/past, cancellation and role checks. Use synthetic sample events only. Keep reminders in app optional, no unsolicited external messages.

### Acceptance / manual QA
Create/cancel event as moderator, RSVP/un-RSVP, timezone display, unauthorized publication rejected; submission not public before approval, reject/report/delete works, no author identity leaks in public API, no XSS.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M17.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(community): add moderated announcements and events`. Stop after M17. Do not implement later milestones.
