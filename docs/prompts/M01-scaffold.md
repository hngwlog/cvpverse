# M01 — Foundation and monorepo

## Prompt (copy into Codex)

You are implementing CVPverse milestone M01: Foundation and monorepo. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Initialize pnpm workspaces, apps/web (React, Vite, TypeScript, Tailwind), apps/server (Node, Express, TypeScript), packages/shared, lockfile and compatible stable Phaser/Colyseus dependencies only as needed. Record chosen Node/pnpm versions and commands. Add minimal Vietnamese landing stub and GET /health, shared runtime config, strict TS, ESLint, formatting conventions, Vitest and GitHub Actions for lint/typecheck/test/build. Root scripts: dev, lint, typecheck, test, build; test:e2e can be added in M02. Add .gitignore, .env.example, README quickstart, development ports and graceful shutdown. No DB credentials or gameplay yet.

### Acceptance / manual QA
Fresh clone/install with pinned toolchain, pnpm dev starts both apps, web loads, /health returns success, production build succeeds, CI runs, real .env ignored. Check macOS setup instructions and no secret committed.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M01.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `chore: initialize CVPverse monorepo`. Stop after M01. Do not implement later milestones.
