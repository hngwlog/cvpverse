# M06 — Rooms and transitions

## Prompt (copy into Codex)

You are implementing CVPverse milestone M06: Rooms and transitions. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Build room registry, portal transitions, spawn/return handling and camera changes for generic classrooms, library and community spaces. Only recreate real public room appearances where approved; generic interiors are labeled. Data-driven reusable classroom template, class IDs configurable by era; do not expose exact current student classroom assignments or restricted facilities. Implement interact key/tap, seating points, sit/stand, exit and scene loading fallback. Unit-test portal registry and scene cleanup. No multiplayer occupancy yet.

### Acceptance / manual QA
Enter/leave each room multiple times, return to correct spawn, cannot get stuck, no phantom collisions or duplicate canvas, mobile interactions work, missing portal/room produces safe fallback.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M06.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(game): add campus rooms and scene transitions`. Stop after M06. Do not implement later milestones.
