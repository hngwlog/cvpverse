# M18 — CVP identity and exploration

## Prompt (copy into Codex)

You are implementing CVPverse milestone M18: CVP identity and exploration. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Add original campus exploration quest with verified landmarks and accessible alternatives, collectible noncompetitive badges, configurable club directory, hall-of-fame entries only from approved/public attributable records with review, correction/removal workflow. Never fabricate names/results or expose private students; seed fictional examples clearly labeled. Server validates quest progression; no secret restricted locations, no ranking minors by popularity. Include content editor with moderator roles, source and permission metadata, and feature flags.

### Acceptance / manual QA
Visit landmarks in any permitted order, complete quest once, badge persists, fake completion denied, verify approved sources/content; unauthorized edits rejected, remove/correct hall entry and see public update.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M18.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(cvp): add heritage quests and community showcases`. Stop after M18. Do not implement later milestones.
