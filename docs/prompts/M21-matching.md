# M21 — Optional CVP Connect matching

## Prompt (copy into Codex)

You are implementing CVPverse milestone M21: Optional CVP Connect matching. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Optional after M11/M19 and closed-beta operation. Implement group-based non-romantic Study Buddy/Game Buddy with verified eligible users, coarse interest tags, no exact location, no public suggestions based on private data; minors only age-appropriate moderated groups, no direct adult/minor or unknown-age pairing. Romantic Secret Crush/Mystery Match is a separate ADULT-ONLY, verified/age-assured, opt-in feature flag default OFF in all environments outside tests. Never infer age or enable from self-declared age alone; if reliable age assurance is not configured, adult romantic feature remains unavailable. Mutual consent only, no disclosure of unreciprocated likes, no count/probing/enumeration, no ranking, no unsolicited notifications; allow withdraw/block/report, expiration, deletion and rate limits. Server eligibility on all paths, no public participant lists, minimal persistence and retention. Show shared interests rather than misleading compatibility percentages. Add exhaustive matrix tests for adult/minor/unknown/unverified, opt-out/block/revocation, concurrent matching and unauthorized API probing. Do not enable production flag or deploy.

### Acceptance / manual QA
Test synthetic verified-adult accounts, eligible moderated groups and prohibited pairings. One-sided interest reveals nothing; reciprocal adult consent creates one match; withdraw/block removes access; minor/unknown/unverified rejected server-side; no enumeration via IDs, no public list. Confirm flag off and age assurance/moderation operational prerequisites documented.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M21.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(connect): add consent-based matching behind feature flag`. Stop after M21. Do not implement later milestones.
