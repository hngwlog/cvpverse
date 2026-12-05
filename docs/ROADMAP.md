# CVPverse — Roadmap

> Dù đi đâu, CVP vẫn là nhà. Independent community project; not an official school product.

## How to use
1. Copy this kit into a new repository named `cvpverse` (do not overwrite existing files without reviewing). Read AGENTS.md.
2. Run one prompt in `docs/prompts/` at a time, in order. Each prompt is scoped to one reviewable commit; split further if the diff is too large.
3. Run automated checks and manual QA. If any acceptance item fails, use `FIX_AND_REVIEW.md` before moving on.
4. Review `git status`, `git diff`, stage only milestone changes, then commit using the suggested message. Mark acceptance after your own check, optionally in the same commit. Start a fresh Codex session for the next milestone.
5. No public launch until M20 passes. M13–M19 may be feature-flagged off; M21 is optional and must remain disabled until safety prerequisites are verified.

## Architecture decisions (proposal)
- React + Vite + TypeScript + Tailwind CSS + Zustand for web UI; Phaser 3 for game rendering; orthogonal Tiled JSON, top-down 3/4 pixel art (32px tile baseline, configurable).
- pnpm workspaces: `apps/web`, `apps/server`, `packages/shared`. Node.js + Express + Colyseus, same server process for HTTP and WebSocket initially. PostgreSQL with SQL migrations, Supabase Auth and Storage. Choose compatible stable versions and lock them in M01, document in architecture. Local dev uses fixtures; real DB auth integration tested separately. No paid dependencies required for local demo.
- Server-authoritative room state, movement constraints, permissions, item ownership and rewards. Client predicts/interpolates movement as appropriate. PostgreSQL for persistent data; Colyseus rooms for ephemeral gameplay. No need for Redis until measured scaling requires it.
- Browser-facing UI in Vietnamese; internal names in English. Asset provenance in `docs/ASSET_REGISTER.md`, map manifest/version, feature flags, testable shared contracts. Public campus overview only; avoid private interiors or restricted access details.
- Guests may explore and play local games, not chat, post, upload, send gifts or access restricted areas. Authentication, school membership and age assurance are separate states. Collect minimum data; no real school IDs or exact DOB stored/displayed. Restricted features deny unknown age/eligibility. Start with adult-only closed beta if safe youth moderation is not ready.
- All flags for public UGC, messaging, economy rewards, matching, etc. off in production until reviewed. No real-money transactions. No monetization or gambling mechanics in initial scope.

## Milestones

| ID | Module | Primary visible result | Suggested commit | Status |
|---|---|---|---|---|
| M00 | Product specification | PRD, GDD and architecture | `docs: define CVPverse product and architecture` | Accepted by maintainer |
| M01 | Foundation and monorepo | Running web + API skeleton | `chore: initialize CVPverse monorepo` | Accepted by maintainer |
| M02 | Brand and responsive shell | Landing, onboarding shell, navigation | `feat(web): build CVPverse responsive application shell` | Accepted by maintainer |
| M03 | Single-player game core | Controllable avatar in dev map | `feat(game): add Phaser runtime and player movement` | Accepted by maintainer |
| M04 | Campus map pipeline | Editable Tiled dev map + map validation | `feat(map): establish Tiled campus asset pipeline` | Accepted by maintainer |
| M05 | CVP exterior fidelity | Real-inspired outdoor campus | `feat(map): recreate verified CVP campus exterior` | M05.1 visual research pending; M05.2 approved exterior artwork integrated into a development test map; M05.3 playable approximation accepted by the maintainer for technical QA on 2026-12-03; the playtest includes the expanded public frontage and seven stylized classroom units. Complete exterior building coverage is pending; current CVP conditions and exact landmark placement remain unverified. Full M05 fidelity acceptance awaits approved references and CVP reviewer confirmation |
| M06 | Rooms and transitions | Public interior scenes and classroom templates | `feat(game): add campus rooms and scene transitions` | Implemented; pending manual QA |
| M07 | Character customization | Original CVP avatar builder | `feat(avatar): add customizable student characters` | Implemented; [pending manual QA](./qa/M07.md). Generic uniform placeholder; authenticity unverified |
| M08 | Identity presentation | Downloadable CVPverse virtual card | `feat(profile): add virtual student card and onboarding` | Implemented; [pending manual QA](./qa/M08.md) |
| M09 | Database and authentication | Google sign-in + persistent private profile | `feat(auth): add Supabase authentication and persistent profiles` | Implemented; [pending manual QA and real OAuth verification](./qa/M09.md) |
| M10 | Realtime rooms | Two browsers see each other | `feat(multiplayer): synchronize authoritative campus rooms` | Implemented for the campus and main lobby; [pending manual QA](./qa/M10.md) |
| M11 | Safety and administration | Reports, blocks and role-based admin | `feat(safety): establish moderation and access controls` | Implemented; [pending manual QA and Supabase integration verification](./qa/M11.md) |
| M12 | Community chat (partial scope) | One moderated channel: Sân trường CVP | `feat(social): add moderated campus chat` | Chat implemented, flag off; [pending manual QA and operations review](./qa/M12.md). Private groups, friends, emotes, social cards, DMs and media deferred. |
| M13 | Class communities | Class hub and controlled chalkboard | `feat(community): add class hubs and shared chalkboards` | Not started |
| M14 | Memories and album | Class album, time capsule, memory wall | `feat(memories): add private albums and time capsules` | Not started |
| M15 | First minigame | Campus football keep-up challenge | `feat(games): add football minigame and score validation` | Not started |
| M16 | Virtual rewards and shop | Coin balance, inventory, gifting | `feat(economy): add virtual coin ledger and cosmetic shop` | Not started |
| M17 | Events and confessions | Moderated notice board and events | `feat(community): add moderated announcements and events` | Not started |
| M18 | CVP identity and exploration | Landmark quests, clubs, hall of fame | `feat(cvp): add heritage quests and community showcases` | Not started |
| M19 | Quality and beta readiness | Reliable staging release candidate | `test: harden CVPverse for closed beta` | Not started |
| M20 | Staging and closed beta | Deployable staging configuration | `chore(deploy): prepare CVPverse closed beta release` | Not started |
| M21 | Optional CVP Connect matching | Opt-in safe matching | `feat(connect): add consent-based matching behind feature flag` | Not started |
| M22 | Release polish and future expansion | Seasonal content and production-ready release checklist | `feat(polish): refine campus experience and release controls` | Manual seasonal themes and optional campus background music implemented; pending maintainer QA ([M22 QA](./qa/M22.md)). Remaining M22 polish not covered by this update. |

## Release gates
- Local MVP: M00–M08 (M05 fidelity cannot pass without approved references). No backend account or social functionality promised.
- Closed multiplayer prototype: M09–M12; production chat still gated.
- Feature-complete beta candidate: M13–M19, modules may remain disabled if not safe or ready.
- Closed staging beta: M20 only after M19 and human review.
- Optional matching: M21, separately reviewed and default OFF.
- Public launch: M22 plus explicit approval and real operational review, no fixed date assumed.

## QA commands after scaffold
```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e # after M02
pnpm dev
```
Use configured local services and test fixtures; real external tests require credentials. Record commands unavailable or skipped. Review `git diff --check`, `git status --short`, `git diff`, and `git diff --cached` after staging.

## Asset gate
Before M05, provide approved public-campus overview and landmark references with permission; before M07/M08, provide approved uniform/card references with personal details redacted. No official marks or impersonation. If missing, continue only with clearly labeled placeholders and record fidelity as pending; you may defer M05 authenticity sign-off and work on generic engine features. Do not silently mark M05 complete.

## Phạm vi playtest hiện tại

Chế độ Khách không cần tài khoản; tài khoản và duyệt huy hiệu mẫu chỉ phục vụ kiểm thử cục bộ. M09 bổ sung Google OAuth có cấu hình và hồ sơ riêng tư; chưa triển khai ra môi trường từ xa.

## Chuỗi mốc phát hành online — chuyenvinhphuc.homes

Chuỗi này bổ sung M10–M12 và M19–M20, không đánh dấu các mốc đó đã được chấp nhận. Phạm vi cụ thể và lý do đóng từng khu nằm trong [ma trận chơi đơn → online](./ONLINE_PARITY.md). Thực hiện lần lượt; không mở cụm tiếp theo trước khi cụm trước đạt QA.

| ID | Phạm vi | Cổng hoàn thành | Trạng thái |
|---|---|---|---|
| R0 | Kiểm kê và chốt ma trận online | Đủ bản đồ, cổng, tầng, tương tác, ngoại lệ và đường kiểm thử | Đã lập; [QA R0](./qa/R0.md), chờ maintainer rà soát |
| R1 | Nền tảng và cụm sân–sảnh–hành lang–thư viện | Room key theo map/tầng/phòng; giao dịch chuyển phòng giữ nguồn nếu đích lỗi/đầy; thử reconnect, tất cả cầu thang, lối thư viện và ghế của cụm | Đã triển khai cục bộ; [chờ QA thủ công và migration DB thử nghiệm](./qa/R1.md) |
| R2 | Phòng học, phòng Tin, phòng chờ, lab | Từng cửa/tầng từ ma trận, cả lối về, ghế, phòng dùng lại mẫu không thấy nhau; kiểm lại R1 | Đã triển khai cục bộ; [chờ QA thủ công và migration DB thử nghiệm](./qa/R2.md) |
| R3 | Nhà ăn, nhà đa năng, bể bơi; tương tác công khai còn lại | Đủ đường từ sân và giữa nhà đa năng/bể, tương tác cho phép; từ chối KTX/B1 và mọi lối tắt; kiểm lại R1/R2 | Đã triển khai cục bộ; [chờ QA thủ công và migration DB thử nghiệm](./qa/R3.md) |
| R4 | Staging riêng và vận hành | Production build/Node production; kiểm HTTP đặt chỗ, Origin, WSS qua tuyến Cloudflare/Fly; cờ tắt multiplayer/chat riêng, rollback phiên bản và cấu hình, tài khoản thử tách biệt. Chỉ thao tác từ xa khi được phê duyệt | Đã chuẩn bị và smoke production cục bộ; [chờ staging thật](./qa/R4.md) |
| R5 | M12, duy nhất **Sân trường CVP** | Duyệt quyền và moderation trên staging thật, thử chặn/tắt tiếng/báo cáo/quyết định/thu hồi, bản nháp và chat qua phòng/tầng; không DM/kết bạn/nhóm riêng. Cờ tắt cho tới khi đạt | Đã triển khai cục bộ; [chờ nghiệm thu và Supabase thật](./qa/R5.md) |
| R6 | Phát hành và nghiệm thu đầu cuối | Phê duyệt trước deploy/DNS/migration; hai thiết bị trên Wi‑Fi và 4G/5G chạy toàn bộ ma trận đã mở trên tên miền thật, gồm mất mạng/vào lại, rollback nếu không đạt | Chưa phát hành/kiểm chứng trong chuỗi này |
