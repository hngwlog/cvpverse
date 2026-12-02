# Game design specification

Status: M00 design specification accepted by the maintainer; design details remain proposals where noted. No real campus geometry is established. CVPverse is independent and not endorsed by the school.

## Experience and loop

Explore, Connect, Play and Remember guide the experience. For the local MVP, a player opens the Vietnamese shell, chooses a guest identity and original avatar, explores an available environment with desktop or mobile controls, enters an available scene, and may export a fan-made virtual card. Unverified development environments are clearly labeled. Later milestones plan multiplayer, moderated class and alumni connections, consent-based memories, minigames, a virtual economy and optional matching; their availability is not promised by the MVP. The loop rewards curiosity and expression without gambling, real-money purchases or social popularity rankings.

## World and movement

Use a top-down orthogonal, 3/4-view pixel-art presentation with a provisional configurable 32px tile baseline. Movement, collision, interactions and scene entry must work with keyboard and touch, with accessible React alternatives where practical. Tiled maps identify collision and transition points. Map boundaries and collisions are validated, not trusted from clients in multiplayer. Placeholder scenes are fictional and labeled; approved public references are needed before claiming exterior fidelity. Do not derive restricted interiors or invent a real layout.

The design goal is a recognizable, accurately reconstructed public exterior, with documented simplifications and verified landmark placement checked against approved references. No actual CVP placement is verified yet. Authenticity review remains blocked until the necessary sources and permissions exist and a reviewer confirms the result.

## Rooms and transitions

An interaction at a marked entry requests a destination. In the local MVP, the game checks the development map manifest and loads an allowed scene and spawn point; invalid destinations fail safely and leave the player in the current scene. Later multiplayer transitions require server authorization, room capacity and eligibility checks before admission; the server owns room membership and spawn state. Guests cannot enter restricted areas. Loading, unavailable destinations and return paths need clear Vietnamese feedback. Generic classroom templates are not representations of actual rooms.

## Identity, safety and progression

Avatars and cards use original or approved assets and aliases, not official insignia, actual student IDs or private details. A CVP-inspired uniform requires approved references; otherwise it is a labeled generic placeholder. The virtual card is fan-made, with school styling only if authorized and no implication of issuance by the school. Authentication is distinct from membership and age assurance. Guests cannot write socially. Future social, memories, economy and matching remain gated by their milestone, permissions, moderation and flags; matching is off by default. No personal or social reward decision is authoritative on a client. Accessibility, visual identity, game balancing and controls require player testing; no claims of real-world fidelity are made yet.

## Acceptance

For M00, reviewers can follow the loop, identify what is local versus later, and trace scene transitions and asset restrictions to the [architecture](./ARCHITECTURE.md) and [asset register](./ASSET_REGISTER.md). Gameplay implementation and regression tests belong to later milestones.
