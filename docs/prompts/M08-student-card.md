# M08 — Identity presentation

## Prompt (copy into Codex)

You are implementing CVPverse milestone M08: Identity presentation. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Build profile creation/editing and virtual ID card based on original design; use approved school style only if authorized. Use alias/display name, optional class/cohort (user self-reported), avatar and random non-sensitive game ID. Clearly mark as virtual/fan-made, not school-issued; avoid official seals, barcode or verification marks that imply official ID. Export PNG client-side with safe image sources; make class/cohort sharing optional, default private, export preview and consent. Validate lengths, unicode, invalid input; save guest profile locally only. Add E2E onboarding and export test.

### Acceptance / manual QA
Create guest profile, Vietnamese accents render correctly, edit avatar/class, export and inspect PNG; no email, real student ID, QR/official seal, private fields by default; reload restores guest profile; keyboard/mobile usability.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M08.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(profile): add virtual student card and onboarding`. Stop after M08. Do not implement later milestones.
