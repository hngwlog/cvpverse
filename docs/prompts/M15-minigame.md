# M15 — First minigame

## Prompt (copy into Codex)

You are implementing CVPverse milestone M15: First minigame. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Implement a standalone original keep-up minigame using Phaser scene or isolated module, keyboard/touch, pause/exit, local practice and clear rules. Deterministic simulation seeded/tested; server-authoritative or verifiable challenge runs for ranked scores, reject replay/tampered score submissions and cap inputs; if verification cannot be reliable, keep score local and flag ranked mode off. Accessible alternative to timing input where feasible, reduced motion/audio settings, score history and optional leaderboard for eligible accounts with aliases and opt-out. No economy rewards yet.

### Acceptance / manual QA
Play on desktop/mobile, pause/resume, exit back to campus, restart and validate scoring; compare identical deterministic inputs; forged/replayed scores rejected or ranking explicitly disabled; verify no stale listeners.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M15.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(games): add football minigame and score validation`. Stop after M15. Do not implement later milestones.
