# Hướng dẫn Deploy CVPverse lên Cloud (`chuyenvinhphuc.homes`)

Tài liệu này mô tả cách triển khai CVPverse theo **kiến trúc Cloud chuẩn** (Cloudflare Pages + Fly.io Singapore + Supabase) cho tên miền `chuyenvinhphuc.homes`.

> **Lưu ý về cổng phát hành (Release Gate):**
> Hiện tại mã nguồn đang ở giai đoạn phát triển trước M09–M20: server đã hỗ trợ HTTPS cookie `Secure`, CORS allowlist, `/health`, `/ready` và lưu bền vững qua volume `/data`, nhưng **chưa nối PostgreSQL/Supabase và chưa verify chữ ký Google ID token ở server**. Hãy dùng bản deploy này cho **staging / preview nội bộ** (chưa mở public rộng rãi cho học sinh cho đến khi hoàn tất M09–M20 và rà soát an toàn).

---

## 1. Kiến trúc tổng thể

```mermaid
flowchart LR
  User["Trình duyệt (Desktop / Mobile)"] -->|"HTTPS chuyenvinhphuc.homes"| CF["Cloudflare DNS + Pages CDN"]
  CF -->|"Static assets (React + Phaser + Maps)"| Web["apps/web/dist"]
  CF -->|"/health, /api/* (Pages Functions Proxy)"| Fly["Fly.io Singapore (api.chuyenvinhphuc.homes)"]
  Fly -->|"Hiện tại (staging)"| Vol["Fly Volume /data/cvpverse-store.json"]
  Fly -.->|"Từ M09+"| Supa["Supabase Singapore (PostgreSQL + Auth + Storage)"]
```

- **Frontend (`apps/web`):** Deploy lên **Cloudflare Pages** (miễn phí, CDN toàn cầu tốc độ cao ở Việt Nam).
- **Same-origin reverse proxy:** `functions/health.ts` và `functions/api/[[path]].ts` tự động chuyển tiếp `/health` và `/api/*` sang `BACKEND_ORIGIN` (`https://api.chuyenvinhphuc.homes`) để trình duyệt luôn giao tiếp cùng origin `https://chuyenvinhphuc.homes` (giữ cookie `HttpOnly; Secure; SameSite=Lax` an toàn, không vướng cross-site cookie).
- **Backend (`apps/server`):** Chạy Docker Node 22.15 trên **Fly.io (region `sin` – Singapore)** với 1 machine luôn chạy (`min_machines_running = 1`), sẵn sàng mở rộng WebSocket / Colyseus cho multiplayer ở M10+.
- **Database:** Tạm dùng Fly Volume `/data` cho staging; nâng cấp sang **Supabase (region Singapore)** ở M09 với schema mẫu trong `docs/sql/001_verification_profiles.sql`.

---

## 2. Bước 1 — Chuyển DNS `chuyenvinhphuc.homes` sang Cloudflare

1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com) → chọn **Add a site** → nhập `chuyenvinhphuc.homes` → chọn gói **Free**.
2. Cloudflare sẽ cấp 2 Nameserver (dạng `xxx.ns.cloudflare.com`).
3. Vào trang quản trị nơi bạn mua tên miền `chuyenvinhphuc.homes`, đổi **Nameservers** sang 2 Nameserver của Cloudflare.
4. Đợi trạng thái tên miền trên Cloudflare chuyển sang **Active** (thường 5–30 phút).
5. Trong mục **SSL/TLS → Overview**, đặt chế độ **Full (strict)**.

---

## 3. Bước 2 — Deploy Backend lên Fly.io (Singapore)

Cài đặt Fly CLI (nếu chưa có) và đăng nhập:

```sh
brew install flyctl
fly auth login
```

### 3.1. Tạo app & persistent volume tại Singapore (`sin`)

Nếu tên `cvpverse-api` trong `fly.toml` đã có người dùng trên Fly.io, đổi trường `app = '...'` trong `fly.toml` thành tên duy nhất của bạn (ví dụ `cvpverse-api-vn`).

```sh
fly apps create cvpverse-api
fly volumes create cvpverse_data --region sin --size 1
```

### 3.2. Cấu hình secrets (không commit vào git)

Tạo một token quản trị ngẫu nhiên mạnh (`openssl rand -hex 32`) và đặt secrets trên Fly.io:

```sh
fly secrets set \
  ADMIN_REVIEW_TOKEN="$(openssl rand -hex 32)" \
  MESSENGER_ADMIN_URL="https://m.me/your-messenger-handle"
```

> Chỉ đặt `GOOGLE_CLIENT_ID` sau khi hoàn tất xác thực chữ ký Google ID token ở server (M09).

### 3.3. Deploy container từ `Dockerfile`

```sh
fly deploy
```

Kiểm tra nhanh backend chạy ổn:

```sh
curl -i https://cvpverse-api.fly.dev/health
curl -i https://cvpverse-api.fly.dev/ready
```

Kỳ vọng nhận về `200 OK` với `{"status":"ok"}` và `{"status":"ready"}`.

### 3.4. Gắn subdomain `api.chuyenvinhphuc.homes`

```sh
fly certs add api.chuyenvinhphuc.homes
fly certs show api.chuyenvinhphuc.homes
```

Vào **Cloudflare DNS** của `chuyenvinhphuc.homes` và tạo bản ghi theo hướng dẫn từ lệnh `fly certs show`:
- `CNAME` cho `api` → `cvpverse-api.fly.dev` (nên chọn **DNS only / mây xám** trước để Fly cấp chứng chỉ Let's Encrypt nhanh, sau đó có thể giữ DNS only để hỗ trợ WebSocket/Colyseus mượt nhất).

Kiểm tra lại:

```sh
curl -i https://api.chuyenvinhphuc.homes/health
```

### 3.5. Tự động deploy Backend khi push lên `main` (GitHub Actions)

Repo đã có sẵn workflow `.github/workflows/deploy-api.yml`: mỗi khi bạn push vào `main` có thay đổi trong `apps/server/`, `packages/shared/`, `Dockerfile` hoặc `fly.toml`, GitHub Actions sẽ tự chạy `lint` + `typecheck` + `test` rồi tự gọi `flyctl deploy --remote-only`.

Để kích hoạt (chỉ cần làm 1 lần):
1. Tạo deploy token giới hạn riêng cho app `cvpverse-api`:
   ```sh
   fly tokens create deploy -x 999999h
   ```
2. Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**:
   - **Name:** `FLY_API_TOKEN`
   - **Secret:** dán token vừa tạo ở bước 1.

---

## 4. Bước 3 — Deploy Frontend lên Cloudflare Pages

1. Đẩy mã nguồn lên GitHub (nên để **Private** trong giai đoạn preview).
2. Vào **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, chọn repo `cvpverse`.
3. Điền cấu hình build chính xác như sau:
   - **Production branch:** `main`
   - **Root directory:** `/` *(để trống — bắt buộc ở gốc repo vì monorepo dùng `@cvpverse/shared`, `patches/phaser@3.90.0.patch`, và `functions/`)*
   - **Build command:**
     ```sh
     pnpm install --frozen-lockfile && pnpm --filter @cvpverse/shared build && pnpm --filter @cvpverse/web build
     ```
   - **Build output directory:** `apps/web/dist`
4. Trong phần **Environment variables** (cả **Production** và **Preview**):
   - `NODE_VERSION` = `22.15.0`
   - `PNPM_VERSION` = `10.10.0` *(hoặc bật Corepack theo `packageManager`)*
   - `BACKEND_ORIGIN` = `https://api.chuyenvinhphuc.homes`
5. Nhấn **Save and Deploy**.
6. Sau khi deploy xong, vào tab **Custom domains** của Cloudflare Pages project:
   - Thêm `chuyenvinhphuc.homes` (Cloudflare tự tạo bản ghi DNS CNAME flattened).
   - Thêm `www.chuyenvinhphuc.homes` (và thiết lập Redirect Rule `www.chuyenvinhphuc.homes/*` → `https://chuyenvinhphuc.homes/$1` nếu muốn gom về 1 tên miền chính).

---

## 5. Bước 4 — Chuẩn bị Supabase (cho M09+)

Khi sẵn sàng chuyển từ file JSON staging sang PostgreSQL chính thức:
1. Tạo project mới trên [Supabase](https://supabase.com) ở region **Southeast Asia (Singapore)**.
2. Mở **SQL Editor** và chạy migration nền tảng từ `docs/sql/001_verification_profiles.sql`.
3. Không bao giờ đưa `SUPABASE_SERVICE_ROLE_KEY` ra frontend (`apps/web`); chỉ lưu trong `fly secrets set`.

---

## 6. Kiểm tra sau khi deploy & Rollback

### Checklist kiểm tra nhanh
- [ ] `https://chuyenvinhphuc.homes/health` trả về `200` và `{"status":"ok"}`.
- [ ] `https://chuyenvinhphuc.homes/api/auth/config` trả về JSON hợp lệ, không lộ `ADMIN_REVIEW_TOKEN`.
- [ ] Mở `https://chuyenvinhphuc.homes` trên **Desktop** và **Mobile**: tải được bản đồ Phaser, di chuyển và chuyển phòng mượt.
- [ ] Mở DevTools → Network khi đăng nhập thử: response có header `Set-Cookie` chứa `HttpOnly; SameSite=Lax; Secure` và `Cache-Control: no-store`.
- [ ] Kiểm tra log backend: `fly logs` không in email thô hay token bí mật.

### Rollback nhanh khi có sự cố
- **Frontend (Cloudflare Pages):** Vào tab **Deployments** → chọn bản deploy ổn định trước đó → **Rollback to this deployment**.
- **Backend (Fly.io):**
  ```sh
  fly releases
  fly deploy --image <image-ref-cua-ban-on-dinh>
  ```
- **Sao lưu dữ liệu staging tạm thời:**
  ```sh
  fly sftp get /data/cvpverse-store.json ./backup-cvpverse-store.json
  ```
