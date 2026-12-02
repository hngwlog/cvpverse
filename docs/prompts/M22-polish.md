# M22 — Release polish and future expansion

## Prompt (copy into Codex)

You are implementing CVPverse milestone M22: Release polish and future expansion. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Polish existing features only: loading, texture performance, sound controls using original/licensed assets, reduced motion, keyboard/mobile accessibility, optional day/night and seasonal cosmetic themes driven by configurable dates, with no map fidelity changes without approved references. Run regression and update release notes, source/license register, known limitations, community onboarding and data deletion instructions. Document optional post-release backlog (additional minigames, club events, alumni mentoring via moderated groups, approved historic campus maps). Keep all unapproved features off; no production launch without explicit permission and review of safety/legal/asset gates.

### Acceptance / manual QA
Compare baseline screenshots, verify day/night contrast and reduced motion, performance on lower-end mobile, no regression in login/movement/chat/album/shop, privacy and rights checklist current; prepare release notes and rollback. Public launch remains manual.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M22.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(polish): refine campus experience and release controls`. Stop after M22. Do not implement later milestones.
