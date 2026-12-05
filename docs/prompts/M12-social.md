# M12 — Community chat (partial scope)

## Prompt (copy into Codex)

Implement only community chat for M12, after M11. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Do not commit, push or deploy.

### Scope
Provide one shared channel, **Sân trường CVP**, from desktop and mobile HUD. Preserve channel and draft across maps/floors; gameplay keys do not move or interact when typing. Show only alias, text and time. Enforce M11 on reads and writes; eligible guests only read. Apply rate limits, plain-text rendering, block, mute, report and retention. On disconnect show status; on reconnect recheck rights and avoid duplicate sends or display. Defer groups/invites, friends, emotes, social profile cards, DMs and media. Keep flags off until access and moderation operations review.

### Acceptance / manual QA
Use two eligible test users (A at campus, B in lobby), guests, unauthorized account fixtures and an independent moderator. Verify cross-area messaging, draft persistence during transitions, focus isolation, HTML as text, no guest writes, mute/block filtering, report decisions and no duplicate after reconnect.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M12.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(social): add moderated campus chat`. Do not mark the entire milestone accepted or implement later milestones.
