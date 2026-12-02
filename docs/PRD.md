# CVPverse product requirements

Status: M00 specification, pending maintainer review. CVPverse is an independent, community-made browser game inspired by THPT Chuyên Vĩnh Phúc; it is not an official school product and implies no endorsement.

## Evidence and assumptions

The project identity, four pillars, proposed stack, safety constraints and milestone order are confirmed **project requirements** in [AGENTS.md](../AGENTS.md) and [ROADMAP.md](./ROADMAP.md), not independently verified facts about the school. No campus layout, landmark, uniform, card or mark has been verified in this repository. Expected user demand, participation, operating capacity and suitability of any reference remain assumptions pending research and approval.

## Purpose and scope

Vietnamese-first, accessible desktop and mobile experiences support **Explore** (visit a public-inspired environment), **Connect** (safe community interaction), **Play** (small games), and **Remember** (consensual shared memories). The local MVP is M00–M08: a responsive shell, local game runtime and map pipeline, approved public exterior where available, generic rooms, avatar customization and a downloadable fictional card. M05 authenticity remains pending without approved references; development placeholders must be visibly identified. No backend account or social capability is promised in this MVP.

The intended CVP identity includes an accurate reconstruction of the publicly accessible campus exterior, CVP-inspired uniforms and a virtual student card, subject to approved references and permission. Campus placement, uniform and card details are currently **unverified**. M05 must compare documented relative placement with approved sources and obtain human review; it must not invent missing layout or expose restricted details. M07 may represent a uniform only from approved references. M08's card is an original, clearly fan-made virtual card; approved school styling may be used only if authorized, without official seals or implied school issuance. Generic labeled placeholders are used until those conditions are met.

Beyond the local MVP, the roadmap intends server-authoritative multiplayer, moderated class/cohort communities and connections across alumni and cohorts, consensual memories, minigames, a non-monetary virtual economy and optional matching. Class catalogs and affiliation must not be guessed; alumni status and eligibility are not established by login. These are planned capabilities, not completed features or guarantees of release. Each depends on its milestone, permissions and safety readiness; matching additionally requires adults-only age assurance, mutual opt-in, moderation and separate approval.

Non-goals for the initial scope: school affiliation or membership claims, real-money transactions, gambling, location tracking, private campus detail, scraping records, popularity rankings, public crush lists, and unrestricted user-generated content. Matching is optional M21, not an MVP feature. No public launch before the roadmap release gates and operational review.

## Roles and access

| Role | Intended access and boundary |
|---|---|
| Guest | Explore and play local games; temporary settings may stay locally. Social access is read-only: no chat, posts, uploads, gifts or restricted areas. |
| Account | Authentication establishes control of an account, not school membership or age. Access to future social features also requires eligibility, moderation and enabled flags. |
| Verified member | A separate, future membership decision may permit designated community spaces; method, evidence, retention and appeals are undecided. Never treat Google login as proof. |
| Moderator/admin | Explicit server-authorized, least-privilege roles for approved moderation or administration; actions are audited. An account or membership alone grants no role. |

Age assurance is separate from authentication and membership. Unknown age or eligibility is restricted. Minors have safeguarded, group-based non-romantic activities; private one-to-one adult/minor messaging and adult/minor romantic matching are prohibited. Adults-only matching requires opt-in, mutual consent, age assurance, moderation and a separately reviewed flag defaulting off.

## Proposed navigation and acceptance

Routes are design targets, not implemented URLs: `/` introduction; `/play` game and local onboarding; `/settings` accessibility and guest preferences; `/profile` fictional avatar/card; later `/community`, `/memories`, `/events`, and `/admin` are gated by milestone, permission and feature flag. Direct navigation must enforce the same permissions as UI entry points. Routes and Vietnamese labels require design review in their milestones.

MVP acceptance: a guest can navigate the responsive Vietnamese shell, operate the local game on desktop and mobile, move between authorized development scenes, customize an original avatar and export a clearly fictional card. Maps and assets have recorded provenance, and unverified content is labeled. Accessibility, collision and export behavior are tested in the implementing milestones. M00 acceptance is documentary: coherent scope, dependencies and safeguards, no school endorsement or fabricated layout, and explicit unresolved decisions. Maintainer review is required before acceptance.

## Dependencies and open questions

M01 foundation → M02 shell → M03 runtime → M04 map pipeline → M05 approved exterior and M06 transitions → M07 avatar → M08 card. M05 fidelity depends on approved references; generic engine work can continue with labeled placeholders. M09 identity/persistence → M10 authoritative rooms → M11 moderation → M12 social; M13–M18 follow in roadmap order, with community features requiring appropriate identity and moderation. M19 hardening precedes M20 closed staging; M21 matching requires separate safety review and stays off; M22 release requires explicit operational approval. The [roadmap](./ROADMAP.md) is authoritative for ordering and release gates.

Open decisions: who approves references and membership; eligibility and age assurance methods; moderation staffing, appeals and incident response; supported accessibility targets; hosting, retention periods and operating costs; and consent for memories involving others. Validate these with community stakeholders and qualified advisers before external beta.
