# M10 — Realtime rooms

## Prompt (copy into Codex)

You are implementing CVPverse milestone M10: Realtime rooms. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Add Colyseus rooms per map/instance, server validates auth/guest session, bounded input intent, movement speed, collision, spawn and transitions. Clients send input sequence not authoritative position; implement server tick, interpolation and reconciliation as needed, disconnect/reconnect and room cleanup, bounded room capacity and network payload rate. Use canonical map collision from M04; share schemas and protocol versions. Only safe avatar/name fields broadcast; guest aliases generated without PII. Add integration tests for room join/leave, spoofed coords, invalid inputs, wall collision, portal, reconnect and capacity. Document local 2-client and scripted simulated load checks; no scaling claims without measurements.

### Acceptance / manual QA
Open normal and incognito sessions; both see movement, leave/rejoin, switch rooms; no cross-room ghosting; simulate lag/disconnect, invalid movement rejected server-side, canvas stable, memory/listeners not growing on repeated joins.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M10.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(multiplayer): synchronize authoritative campus rooms`. Stop after M10. Do not implement later milestones.
