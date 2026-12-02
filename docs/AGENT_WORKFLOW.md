# CVPverse agent workflow

This is project infrastructure, not M01 implementation. The main Codex session is the Tech Lead and integration owner. Work on one milestone at a time, in roadmap order; the maintainer manually accepts and commits each milestone. Never automatically commit, push or deploy.

## Roles

| Role | Responsibility |
|---|---|
| Tech Lead (main session) | Read scope and status, assign ownership, integrate results, resolve conflicts, run checks and report to the maintainer. |
| architect | Read-only by default: architecture, plans, contracts, dependencies and decisions. |
| frontend | Assigned React, TypeScript, Vite, Tailwind, Zustand, responsive and accessible Vietnamese UI and branding. |
| game_developer | Assigned Phaser, Tiled, sprites, movement, collision, scenes and minigames; only approved verified CVP assets may support fidelity claims. Label fictional placeholders. |
| backend | Assigned Node, Express, Colyseus, PostgreSQL and Supabase work, authentication, authorization, validation and server authority. |
| qa_engineer | Independent post-implementation review and unit, integration, browser, E2E and regression checks; reproducible findings. Does not modify application implementation. |
| security | Review identity, authorization, database policies, privacy, student safety, abuse and secrets. Does not modify application implementation. |

Project agent definitions use the [documented standalone TOML format](https://learn.chatgpt.com/docs/agent-configuration/subagents). The project cap is three concurrent spawned threads, excluding the main session, in supported clients. Models inherit from the parent; reasoning effort is medium for frontend and high for deeper architecture, game, backend and review work. Availability and supported effort depend on the selected model and client. Instructions to avoid edits are behavioral constraints, not a separate read-only sandbox: agents inherit parent permissions. Do not use nested delegation unless necessary and explicitly coordinated.

## Milestone assignments

Assignments are planning guidance, not permission to implement future milestones. Tech Lead integrates; QA independently reviews every milestone after implementation. Security reviews sensitive features and release gates. Each file has exactly one implementation owner at a time.

| Milestone | Implementation owner(s), by separate files | Additional analysis / review |
|---|---|---|
| M01 foundation | frontend, backend | architect, security |
| M02 shell | frontend | architect |
| M03 game core | game_developer, frontend | architect |
| M04 map pipeline | game_developer | architect |
| M05 exterior fidelity | game_developer | architect; approved references and human fidelity review required |
| M06 rooms | game_developer, frontend | architect |
| M07 avatar | game_developer, frontend | architect; approved assets required for fidelity claims |
| M08 virtual card | frontend, game_developer | security; approved references if used |
| M09 authentication | backend, frontend | architect, security |
| M10 multiplayer | backend, game_developer | architect, security |
| M11 safety and administration | backend, frontend | architect, security |
| M12 chat and groups | backend, frontend | architect, security |
| M13 class communities | backend, frontend | security |
| M14 memories | backend, frontend | security |
| M15 minigame | game_developer, backend | security for score authority |
| M16 rewards and shop | backend, frontend | architect, security |
| M17 events and confessions | backend, frontend | security |
| M18 identity and exploration | game_developer, frontend, backend | security; approved references for fidelity |
| M19 hardening | Tech Lead assigns non-overlapping fixes | architect, QA, security |
| M20 staging | Tech Lead assigns configuration work | architect, QA, security; deployment requires explicit approval |
| M21 optional matching | backend, frontend | architect, security; separate safety approval, default off |
| M22 polish | frontend, game_developer, backend | architect, QA, security; release approval required |

## Delegation, integration and review

1. Read the roadmap, architecture, milestone prompt, relevant source and tests; inspect Git status and preserve existing work. The Tech Lead defines scope, acceptance, file ownership and handoffs before edits. Shared contracts and documentation have one owner; sequence work on them.
2. Run independent read-only analysis in parallel where useful. Assign implementation agents disjoint files, with no concurrent edits to shared files. Agents report changes, commands, failures and unresolved decisions. The Tech Lead integrates and reviews all output.
3. After implementation, assign QA independently to compare changes with requirements and exercise success, failure and regression paths. Security independently reviews sensitive features including identity, social features, data, rewards and deployment. Reviewers must not modify application implementation; coordinate any test or documentation edits with the file owner.
4. The Tech Lead resolves findings and runs applicable lint, typecheck, unit/integration tests, build and E2E, plus targeted regression checks. Record actual results, skipped checks, migrations, environment variables, limitations and manual QA steps in the current milestone QA record. Never weaken tests to pass.
5. Mark only implemented/pending manual QA when warranted. The maintainer performs manual acceptance and decides whether to commit. Stop at the milestone boundary; no automatic commit, push or deployment.

## Example prompts

> Implement only M01 using `docs/prompts/M01-scaffold.md`. Inspect status and documentation first. Assign frontend and backend non-overlapping files, have architect review contracts, then request independent QA and security review. Integrate and report actual checks and manual QA. Do not commit, push, deploy or start M02.

> For M05, use game_developer on the assigned map files and independent QA on fidelity and placeholders. Require approved public references before claiming a real campus layout. Report missing evidence and leave authenticity pending. Do not start another milestone.

> For M09, assign backend and frontend separate files. Ask security to independently review authorization, database policies, secrets and failure paths, and QA to review after implementation. Keep login separate from membership and age assurance. Do not enable later social features.

## Known environment limitations

Apple Git and Command Line Tools work on the host; the default macOS sandbox may block access and misleadingly report an invalid developer path. Use narrowly scoped approved execution when necessary. Do not repeatedly diagnose this confirmed issue, disable sandbox protection globally, reinstall development tools or change global settings without maintainer approval. Record actual command outcomes. This repository has no application scaffold before M01, so pnpm application checks are not yet configured.

Custom agent discovery depends on the client and version, project trust and configuration loading. A running session may not reload new definitions; verify discovery in a fresh supported session. If the client cannot select a named custom agent, a role-prompted subagent is useful for analysis but does not prove custom-agent discovery.
