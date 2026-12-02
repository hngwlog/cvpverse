# M14 — Memories and album

## Prompt (copy into Codex)

You are implementing CVPverse milestone M14: Memories and album. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Create private-by-default album and memory wall with explicit sharing consent, class access checks, report/delete and signed storage URLs; validate MIME by content, size/dimensions, strip EXIF, reject unsafe file types and quarantine pending review where needed. Avoid photos of minors without appropriate consent; do not seed real student photos. Add time capsule with server-side unlock time, owner visibility, edit/delete before lock as specified; never expose locked content early. Implement access, deletion and upload tests; no public gallery by default.

### Acceptance / manual QA
Upload safe synthetic image, reject oversize/nonimage, verify EXIF stripped and unauthorized direct URL blocked; report/delete; class-only sharing; time capsule locked through API until test clock reaches unlock; check revocation and retention behavior.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M14.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(memories): add private albums and time capsules`. Stop after M14. Do not implement later milestones.
