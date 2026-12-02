# M07 — Character customization

## Prompt (copy into Codex)

You are implementing CVPverse milestone M07: Character customization. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Implement layered pixel sprite system with validated IDs for hair, skin, clothing, pants and accessories; four directional walk/idle frames, aligned anchors and preview. Add CVP-inspired uniform only based on approved references; otherwise clearly mark generic uniform as placeholder, with no official logos. Record asset provenance and create asset manifest; persist guest preferences locally with schema version and defaults. Allow inclusive options without requiring gender. Avoid uploading real photos. Reuse same composition in UI and game. Add tests for invalid or missing asset IDs and saved schema migration.

### Acceptance / manual QA
Select each clothing/hair option, walk and turn in four directions, preview matches in-game avatar, no layer offsets or missing textures, reload retains appearance, corrupted settings reset safely; compare approved uniform photos before claiming authenticity.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M07.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(avatar): add customizable student characters`. Stop after M07. Do not implement later milestones.
