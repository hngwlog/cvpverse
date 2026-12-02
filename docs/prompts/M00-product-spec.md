# M00 — Product specification

## Prompt (copy into Codex)

You are implementing CVPverse milestone M00: Product specification. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Only create/update project documentation; do not scaffold app code. Write docs/PRD.md, docs/GDD.md, docs/ARCHITECTURE.md, docs/ASSET_REGISTER.md and docs/PRIVACY_AND_SAFETY.md. Use ROADMAP and AGENTS as constraints. Specify MVP/non-goals, user roles (guest, account, verified member, moderator/admin), routes, game loop, room transitions, data ownership, feature flags, security boundaries, acceptance and dependency graph. Include a decision record for top-down orthogonal pixel art, provisional 32px tiles, shared protocol, dev fixtures and data minimization. Create an asset inventory and map reference checklist: approved overview, aerial images, school uniform, student card, logos, landmarks, classroom references. Separate confirmed facts from assumptions; do not generate a factual map without source. Define member/age verification as separate from Google login, with unknown users restricted. Document open questions and a plan to review applicable Vietnamese privacy/child safety requirements before external beta. Do not mark placeholder references as authentic.

### Acceptance / manual QA
Review the docs for coherent scope, feature dependencies, no official-school claim, no invented layout, and a clear MVP. Confirm names, stack, guest behavior and security policy. No app build required yet.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M00.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `docs: define CVPverse product and architecture`. Stop after M00. Do not implement later milestones.
