# M02 — Brand and responsive shell

## Prompt (copy into Codex)

You are implementing CVPverse milestone M02: Brand and responsive shell. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Create original brand design tokens, typography, Vietnamese copy, landing, guest entry, profile/onboarding shell, loading/error states and game shell navigation. Use React components, Zustand only for client UI state, accessible focus and touch targets. Add settings for reduced motion, sound toggle (no audio required), mobile layouts and no placeholder controls advertised as functional; mark future actions disabled with clear labels. Setup Playwright with local web/server startup; E2E smoke for desktop/mobile. No auth/network profiles yet.

### Acceptance / manual QA
Open 1440x900 and 390x844 viewports; navigation, keyboard tab, dialogs and guest path work; no clipping/scroll traps. Check mobile landscape, reload, error/loading states and accessibility. Verify e2e smoke.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M02.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(web): build CVPverse responsive application shell`. Stop after M02. Do not implement later milestones.
