# M03 — Single-player game core

## Prompt (copy into Codex)

You are implementing CVPverse milestone M03: Single-player game core. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Integrate one Phaser canvas into React with safe lifecycle (no duplicate canvas/listeners after remount). Add Boot/Preload/Campus scenes, placeholder dev tiles/character clearly labeled, WASD/arrows, mobile joystick, camera follow, world bounds, delta-time movement and normalized diagonal speed. Implement grid-based collision and depth sorting in pure shared helpers where reusable. Disable gameplay controls while text input/modal focused. Use nearest-neighbor rendering, resize handling and configurable scale. Add tests for movement, collision and cleanup. No actual CVP layout or multiplayer.

### Acceptance / manual QA
Move in all directions; diagonal not faster; cannot walk through walls or outside world; camera follows; mobile joystick works; keyboard focus in UI stops movement; resize, navigate away/back repeatedly, no duplicate canvases or errors.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M03.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(game): add Phaser runtime and player movement`. Stop after M03. Do not implement later milestones.
