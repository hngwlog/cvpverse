# Architecture and decisions

Status: M00 architecture remains proposed where noted. Implemented decisions are recorded below; see the [roadmap](./ROADMAP.md) for milestone status.

## Boundaries and ownership

Proposed pnpm workspace: `apps/web` (React, Vite, TypeScript, Tailwind and Zustand for UI; Phaser 3 for rendering), `apps/server` (Node.js, Express and Colyseus in one initial process), and `packages/shared` (versioned contracts, validation and domain types). React owns accessible interface and navigation; Phaser owns game rendering, with a narrow integration boundary. Domain logic stays independent of HTTP/WebSocket transport. Browser UI is Vietnamese; internal names are English.

The client sends validated requests, never authoritative rewards or permissions. The server validates payload size, schema, rate and authorization; it owns multiplayer room membership, movement constraints, item ownership and rewards. Colyseus room state is ephemeral; PostgreSQL owns durable profiles, permissions and other persistent data. Supabase Auth and Storage are proposed, with server and database authorization including RLS where appropriate. Service credentials remain server-side. Temporary guest preferences may use local storage; they are not identity or authorization. Uploads require type and size validation; text is sanitized and unsafe HTML avoided. Admin actions require server-side authorization and audit records.

Shared protocol contracts are runtime-validated at network boundaries and versioned with map manifests. Clients may predict/interpolate movement but the server resolves state. Local development uses deterministic fixtures; external DB/auth integration is separately tested with appropriate credentials. Redis is deferred until measured need. No schema, migration, secrets or deployment is created by M00.

## Feature and trust boundaries

Feature flags for unready social modules, public UGC, messaging, economy rewards and matching default off in production. A flag is necessary but never sufficient: server and database enforce role, age, membership, consent and resource permissions. Guest social access is read-only. Login, membership verification and age assurance are independent states; unknown eligibility denies restricted operations. Matching requires an additional safety and operational review. See [privacy and safety](./PRIVACY_AND_SAFETY.md).

## Decision record

| Decision | Rationale and consequences | Status |
|---|---|---|
| Top-down orthogonal 3/4 pixel art with Tiled JSON | Editable scenes and consistent collision/transition metadata; no assertion about real campus geometry. | Proposed |
| Configurable 32px baseline | A practical starting scale, subject to art and mobile testing; assets must not depend on a fixed runtime size. | Provisional |
| Shared protocol and runtime validation | Align client and server contracts while treating every network input as untrusted. | Proposed |
| Deterministic local fixtures | Enable development without paid services or production data; real integrations need separate tests. | Proposed |
| Data minimization | Store only necessary data and separate account, membership and age decisions; retention and assurance design require review. | Required principle; details open |

## Delivery dependencies

The [PRD](./PRD.md) describes the milestone dependency chain and the [roadmap](./ROADMAP.md) governs release gates. No public launch is implied by a working local build. References and permissions gate campus fidelity; safety operations and legal review gate external beta.

## M01 foundation implementation

The M01 scaffold uses pnpm workspaces `@cvpverse/web`, `@cvpverse/server` and `@cvpverse/shared`, with Node 22.15.0 and pnpm 10.10.0 pinned for CI. The lockfile records exact dependencies: React 19, Vite 6, Tailwind 4, Express 5, TypeScript 5 and Vitest 4. Phaser, Colyseus, Zustand, database and authentication are deferred until needed by their milestones.

The shared package builds before consumers and exports the `/health` path, response type and runtime response guard. The API validates its host and port on startup and returns `{ "status": "ok" }`; the web app validates that response and displays connection state. Development uses a Vite proxy on `127.0.0.1:5173` to the API on `127.0.0.1:3001`. A production host must provide a same-origin `/health` reverse proxy. No deployment is configured. Root scripts and GitHub Actions run lint, typecheck, tests and builds; E2E is deferred to M02.

## M03 local runtime

Phaser 3.90.0 is loaded dynamically only for the game view. React owns navigation, HUD, touch controls and loading/error UI; a small mount handle owns game input and destruction. Phaser owns Boot, Preload and Campus scenes, the camera and rendering. A fictional procedural world and character are temporary, independent of M02 concept artwork and replaceable in later milestones. Local movement uses normalized vectors, elapsed time and an occupancy grid; this is not a multiplayer authority or a Tiled pipeline. No network profile or new backend contract was added.

The workspace applies `patches/phaser@3.90.0.patch`: Phaser 3.90's visibility handler retained a document listener after game destruction and overwrote window focus handlers. The patch uses instance-owned event listeners and removes them on Phaser's destroy event. Reassess and remove the patch when upgrading Phaser after verifying the upstream lifecycle; frozen pnpm installs apply it automatically.

## M04 map pipeline

Finite orthogonal Tiled JSON is the editable and runtime source, with 32-pixel tiles, independently authored collision rectangles and point spawns. A portable validator is shared by the browser and `pnpm validate:maps`; map and PNG files are discovered from the game asset directories. Phaser draws terrain below y-sorted objects and the player, with a foreground above them. Portals are metadata only. See [map authoring](./MAP_AUTHORING_GUIDE.md) for the supported subset and [M04 QA](./qa/M04.md) for verification and limitations. The demo and fixture are fictional, not campus geometry. No server authority, transitions, environment variables or migrations are added.

## M09 authentication and private persistence

Express is the OAuth client: Google sign-in goes through Supabase Auth with PKCE, and Express keeps provider credentials in server-side sessions. The browser uses an opaque HttpOnly session cookie on the same origin. Protected endpoints validate the Supabase identity server-side, and PostgreSQL receives the user's access token so RLS independently scopes access to the account. No service-role credential or provider token is exposed to the web app. Sessions are process-local for the single API instance; account profiles are durable. See [M09 QA](./qa/M09.md) for configuration and verification limits.

Account identity, school membership, role and age eligibility are independent. Missing eligibility remains unverified/unknown, regardless of email or provider. M09 exposes only a private self-profile and opt-in guest import; the sample Gmail and badge flow remains a development/test fixture, not an alternative production sign-in.

## M10 local realtime playtest

Colyseus 0.16 runs alongside Express in development/test. Vite proxies HTTP admission and WebSocket traffic to the loopback API; no account login or database is involved. The server issues an in-memory temporary guest credential, uses one-time room seats, and isolates the campus and lobby in separate bounded Colyseus rooms. Only the current room's public avatar snapshots are sent to a client. The versioned contract and collision math live in the shared package; the server reads collision, portal, and spawn metadata from the same Tiled files used by Phaser. Clients send sequenced directional input and a proximity-based interaction request, then render authoritative positions. The single-player runtime remains available independently. See [M10 QA](./qa/M10.md) for LAN setup and limits.

## M11 kiểm duyệt và ràng buộc phiên

Express tái sử dụng cookie M09 và phiên/ghế M10. Khi cấu hình M11, phiên tài khoản mang thế hệ phiên từ PostgreSQL; thay đổi thế hệ vô hiệu hóa phiên cũ và cấm ứng dụng từ chối phiên mới. Mã avatar tạm chỉ được phân giải trong phòng hiện tại. Snapshot lọc chặn hai chiều và tắt tiếng một chiều theo từng người nhận; không gửi định danh tài khoản, vai trò, tuổi, quan hệ hoặc bằng chứng. WebSocket kiểm tra quyền xuyên suốt vòng đời và thu hồi ngay trong cùng tiến trình.

Dữ liệu an toàn nằm trong schema riêng có RLS và không cấp bảng cho client. Chỉ Express gọi RPC bằng khóa server; giới hạn đầu vào và quyền ở cả Express và RPC. Quyết định, mã lý do, thay đổi hạn chế và audit dùng cùng giao dịch SQL. Quan hệ giữa hai tài khoản bền vững; liên quan tới khách thì theo phiên tạm, không có dấu vân tay. Hồ sơ M09 giữ quyền sở hữu RLS và thêm ràng buộc cấm. Không có mở tính năng xã hội; xem [QA M11](./qa/M11.md) và [quy trình vận hành](./PRIVACY_AND_SAFETY.md).

## M12 kênh cộng đồng (phạm vi một phần)

HUD React giữ kênh và bản nháp trong phiên chơi, độc lập với cảnh Phaser và phòng Colyseus. Khi mở, HUD lấy snapshot đã lọc tối đa 50 tin qua Express khoảng mỗi 3 giây; đây là một kênh chung chứ không thuê bao phòng hay định vị người chơi. Mỗi lần đọc/gửi kiểm tra lại phiên M09/M11 (hoặc phiên Khách M10 chỉ đọc đã được bật riêng), rồi PostgreSQL kiểm tra lại quyền tài khoản, lọc quan hệ và giới hạn thao tác. Snapshot thay thế luồng cũ; lần thử lại một lần gửi giữ mã idempotency, khác với mã công khai của tin. Không giữ hàng gửi tự động khi mất mạng.

Chat lưu trong schema M11 riêng; báo cáo tái dùng hàng đợi và quyết định M11, có tham chiếu đến tin thay vì sao chép nội dung. Chỉ bật bằng cờ dev/test, mặc định tắt; xem [QA M12](./qa/M12.md) và [lưu giữ thử nghiệm](./PRIVACY_AND_SAFETY.md#quy-trình-m12-thử-nội-bộ-chưa-duyệt-beta).

## R1 — Định tuyến realtime theo tầng

R1 đăng ký sáu phòng Colyseus cố định cho sân, sảnh, ba tầng hành lang và thư viện T2. Registry chia sẻ ánh xạ tên phòng sang map/tầng; server chỉ mở danh sách cổng R1 và lấy va chạm, spawn, ghế từ Tiled. Chuyển cảnh giữ occupant nguồn trong lúc đặt chỗ; chỉ sau khi socket đích xác nhận vào phòng thì server xóa occupant nguồn trước khi phát snapshot đích. Client kiểm map trước khi kết nối, chờ snapshot đích rồi đổi cảnh; hủy chỗ chưa xác nhận nếu lỗi mà nguồn còn kết nối. Quyền nhắm moderator theo đúng phòng chứ không chỉ map. Xem [QA R1](./qa/R1.md).

## R2 — Phòng nội thất dùng chung mẫu Tiled

Danh tính nội thất lấy từ tầng và cửa đã vào, không lấy từ tên JSON. Client và server dùng chung quy tắc chọn mẫu; server giữ khóa phòng qua reconnect và dùng nó để định tuyến snapshot, ghế và roster. Server tạo instance khi cần từ danh sách hữu hạn, chia sẻ yêu cầu tạo cùng khóa và trả đúng spawn của cửa gốc. Báo cáo chỉ lưu loại map. Xem [QA R2](./qa/R2.md).

## R3 — Cụm công cộng và hoạt động cá nhân

Nhà ăn mẫu, Nhà đa năng và Bể bơi dùng registry và route Tiled giống R1–R2. Cổng vào KTX/B1 bị loại khỏi danh sách cho phép cả server lẫn game client. NPC và minigame tập cá nhân chỉ chạy trong trình duyệt, không gửi sự kiện xã hội hay ghi điểm/thưởng online. Xem [QA R3](./qa/R3.md).

## R4 — Giao thông production

Pages chuyển tiếp HTTP cùng origin và WebSocket tới cùng một Fly Machine. Origin chính xác và khóa Pages–Fly giữ API staging sau Cloudflare Access; trình duyệt không được cấp khóa. Production mặc định tắt multiplayer và chat; bật cờ multiplayer không mở chat. Bản web production không chứa các bản đồ nội thất KTX/B1. Xem [QA R4 và rollback](./qa/R4.md).

## R5 — Bong bóng chat trong phòng online

Feed M12 vẫn độc lập với bản đồ. Tin đã được RPC ghi mới có thể gắn bản xem trước ngắn với phiên avatar xác thực của người gửi. Server lọc bong bóng theo quyền chat và quyền thấy người chơi trong snapshot hiện tại, không gửi token phòng hoặc định danh tài khoản trong snapshot. Cờ hosted mặc định tắt; xem [QA R5](./qa/R5.md) trước khi bật.
