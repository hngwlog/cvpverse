# M04 — Campus map pipeline

## Prompt (copy into Codex)

You are implementing CVPverse milestone M04: Campus map pipeline. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Create orthogonal Tiled source/export workflow, tileset metadata, ground/decoration/collision/object layers and typed object schema for spawns, landmarks, interactions, portals. Use one canonical collision representation readable by web and future server. Add map validation CLI (layer existence, valid tiles, unique IDs, valid destinations and walkable spawn). Create only a small explicitly fictional development map if approved references are missing. Document how to convert approved aerial/overview/ground images to maps, source coordinates, map scale, texture atlas, versioning and provenance. Keep images optimized; avoid detailed restricted facilities. No live student positions or scraping.

### Acceptance / manual QA
Edit a tile/object in Tiled, export JSON, reload and see change. Validation rejects broken portal, blocked spawn and missing layer. Check render ordering and collisions. Confirm fixture is visibly labeled non-authentic.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M04.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(map): establish Tiled campus asset pipeline`. Stop after M04. Do not implement later milestones.
