# M05 — CVP exterior fidelity

## Prompt (copy into Codex)

You are implementing CVPverse milestone M05: CVP exterior fidelity. Work in the existing repository. Read AGENTS.md, docs/ROADMAP.md, current architecture and relevant code first. Inspect git status. Respect all completed milestones and implement ONLY this scope. Do not commit, push or deploy.

### Scope
Use ONLY maintainer-supplied or approved reference assets recorded in ASSET_REGISTER. Build outdoor campus map with verified relative placement of gate, main blocks, courtyard, water feature and sports/green spaces where documented. Use original pixel-art assets with consistent palette, scale and collisions; document simplifications. If essential reference missing, implement data/import hooks and labeled placeholders but report this milestone as BLOCKED for fidelity acceptance; do not invent the layout. Add minimap and landmark labels from the verified map data, interaction prompts and reachable public paths. No hidden routes or restricted room plans.

### Acceptance / manual QA
Compare map side-by-side with approved overview. Walk each public path, test entrances and collision, compare landmarks and directions, validate map; ask a CVPer to recognize layout. Do not accept authentic-map milestone until reviewer confirms references and placement.

### Deliverables
- Implement the scoped work and applicable automated tests. Run configured lint/typecheck/test/build/E2E, reporting exact commands and outcomes; state any skipped tests and why.
- Document manual QA with steps and expected results in docs/qa/M05.md. Include changed files, setup/migrations, unverified assets, risks and blockers. Mark roadmap implemented/pending manual QA only if appropriate; if blocked, say so. Do not mark maintainer acceptance yourself.
- End with a review summary and proposed commit: `feat(map): recreate verified CVP campus exterior`. Stop after M05. Do not implement later milestones.
