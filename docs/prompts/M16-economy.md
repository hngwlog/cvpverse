# M16 — Virtual rewards and shop

## Prompt (copy into Codex)

You are implementing CVPverse milestone M16: Virtual rewards and shop. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Implement non-monetary CVC ledger and server-owned balance, daily capped rewards (Asia/Ho_Chi_Minh date boundary), item catalog, inventory and equip cosmetic items; no purchases with real money, betting, loot boxes, streak pressure or pay-to-win. Atomic transactions, idempotency keys, nonnegative balance and unique reward constraints, concurrent purchase tests. Optional gift requests only between eligible verified connections with consent, abuse caps, block rules and no adult/minor private gift messaging. Add UI and audit for ledger; flag gifting off until reviewed.

### Acceptance / manual QA
Claim reward twice including two tabs; only one credit, simultaneous purchases cannot overspend, equip item persists, forged client balance ignored; insufficient funds handled, transaction rollback, prohibited gift rejected, time boundary tested.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M16.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(economy): add virtual coin ledger and cosmetic shop`. Stop after M16. Do not implement later milestones.
