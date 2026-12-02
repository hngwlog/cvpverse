# M19 — Quality and beta readiness

## Prompt (copy into Codex)

You are implementing CVPverse milestone M19: Quality and beta readiness. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Do not add features. Audit auth, RLS, role checks, rate limits, abuse paths, uploads, block/report, privacy, dependencies, CSP/security headers, secrets, WebSocket origin/auth, migrations and feature flags. Run CI plus Playwright desktop/mobile end-to-end, local Supabase policies, two-user multiplayer and documented synthetic load (report measured p50/p95, memory, concurrency and machine specs). Test recovery/backups, offline/reconnect and graceful failure. Add release checklist, threat model, operating moderation plan, consent/rights checklist and legal review gate (no claim of legal compliance). Fix regressions narrowly, record remaining risks. No public deployment.

### Acceptance / manual QA
Run all checks from clean install; complete guest flow and enabled verified-user flow; try unauthorized routes/inputs; inspect browser console, mobile layout, performance and reconnect; verify backup restore in dev and default feature flags. Closed-beta gate fails if critical issues unresolved.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M19.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `test: harden CVPverse for closed beta`. Stop after M19. Do not implement later milestones.
