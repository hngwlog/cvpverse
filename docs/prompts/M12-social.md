# M12 — Chat and friend groups

## Prompt (copy into Codex)

You are implementing CVPverse milestone M12: Chat and friend groups. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Implement opt-in age-appropriate room chat, emotes, friend requests/accept/reject and safe profile card. Server enforces M11 policy on every send/read; no adult-minor private messaging, unknown-age restricted, minors only approved moderated group interactions; direct messages may be deferred to adult-only verified users. Guest cannot send; rate limit, plain-text escaping, max length, spam controls, block/mute/report; avoid contact/location sharing prompts. Persist only what policy requires and enforce retention. No proximity/location leakage across rooms. Add tests for prohibited age pairs, blocking, spam, XSS and reconnect. Feature flags remain off until operational review.

### Acceptance / manual QA
Use two eligible test users and guest/unknown-age/minor/adult fixtures. Verify group chat, message visibility, friend request consent, mute/block/report, no guest writes, prohibited private chats denied both via UI and forged request, spam throttled, HTML rendered as text.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M12.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(social): add moderated chat and friend connections`. Stop after M12. Do not implement later milestones.
