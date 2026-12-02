# CVPverse — repository instructions

## Product
- CVPverse is an independent, community-made 2D browser game inspired by THPT Chuyên Vĩnh Phúc. Vietnamese-first UI; desktop and mobile. Do not imply school endorsement.
- Product pillars: Explore, Connect, Play, Remember. Preserve the real CVP identity using approved reference assets only.
- Read `docs/ROADMAP.md`, `docs/ARCHITECTURE.md` (once created), and the current milestone prompt before editing. Read relevant source and tests.

## Workflow
- Implement ONLY the milestone requested. Inspect git status and existing code first. Preserve unrelated changes. Never reset, stash, overwrite or delete user work. Do not commit, push, deploy, or run destructive migrations without explicit approval.
- State a short implementation plan, then implement in the same session. Ask only for genuinely blocking input; otherwise use explicitly labeled development placeholders and document limitations. Never claim tests were run if they were not.
- Keep each change small and reviewable. Avoid unnecessary rewrites, duplicate code, new dependencies, or changing stable APIs. Document any necessary dependency or architecture change.
- TypeScript strict; avoid `any` and unchecked casts. Use shared types and runtime validation for network inputs. Use established conventions, reusable accessible UI and Vietnamese text with diacritics.
- Keep Phaser rendering separate from React UI, and game logic separate from transport. Persistent data lives in PostgreSQL; temporary guest settings can use local storage. Authoritative multiplayer and reward decisions live on the server.
- Do not hardcode secrets, API tokens, service-role credentials, personal details or private student data. Use `.env.example` and ignore real `.env` files. Never expose service credentials to the browser.
- Use original or licensed assets. Record source, license, approval and placeholder status in `docs/ASSET_REGISTER.md`. Never copy reference website code/assets. Do not invent real campus layout, official school insignia or uniforms; label unverified assets in UI and docs. Avoid publishing restricted building details.
- Guest access is read-only socially. Authentication is not school membership verification. Do not display email, exact birthdate, student ID or private account details. Prefer aliases, opt-in class info and least privilege.
- Privacy and safety: no adult/minor romantic matching or private one-to-one adult/minor messaging; unknown age is restricted; no location tracking, public crush lists, popularity rankings, age inference, or scraping student records. Romantic matching is adults-only, opt-in, mutual and off by default; age assurance and moderation required before enabling. Minors get group-based, non-romantic activities with safeguards. Admin actions must be authorized server-side and audited.
- Validate permissions on server and database (RLS where appropriate); validate file uploads, cap payloads, rate-limit abuse, sanitize text and avoid unsafe HTML. Feature flags default off for unready social modules.

## Definition of done
- Run applicable `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e` (when configured). Run targeted regression tests. Never disable tests or loosen rules to make CI pass.
- Add/adjust tests for every new behavior. Prefer deterministic fixtures, mock external services explicitly and test failure paths. No production secrets in fixtures.
- Add manual QA steps, changed files, commands/results, known limitations and migration/env instructions to `docs/qa/MXX.md` (use the current milestone ID). Keep `docs/ROADMAP.md` status accurate: implemented/pending manual QA, not accepted until maintainer confirms.
- End with a concise report: scope, files, commands actually run, pass/fail, manual QA, blockers, proposed commit message. Stop after this milestone; no commit or push.

## Multi-agent development
- The main Codex session is Tech Lead and integration owner. Follow `docs/AGENT_WORKFLOW.md` and work on one milestone at a time.
- Assign one implementation owner per file; avoid concurrent edits to shared files. Parallel read-only analysis is allowed. Avoid unnecessary nested delegation.
- Perform independent QA after implementation and security review for sensitive features. The main agent integrates and verifies all results.
- The maintainer performs manual acceptance and commits. Never automatically commit, push, or deploy.
- On macOS, Apple Git and Command Line Tools work on the host, but the default sandbox may block access. Use narrowly scoped approved execution when needed. Do not repeatedly diagnose the confirmed issue, disable sandbox protection globally, reinstall development tools, or change global settings without maintainer approval.
